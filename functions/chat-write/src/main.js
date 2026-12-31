const { Client, ID, Permission, Query, Role, Storage, TablesDB } = require('node-appwrite')

function json(res, status, body) {
  return res.json(body, status)
}

function participantPermissions(participantIds, includeDelete = false) {
  return participantIds.flatMap((userId) => [
    Permission.read(Role.user(userId)),
    Permission.update(Role.user(userId)),
    ...(includeDelete ? [Permission.delete(Role.user(userId))] : []),
  ])
}

function friendRequestPermissions(requesterId, recipientId) {
  return [
    Permission.read(Role.user(requesterId)),
    Permission.read(Role.user(recipientId)),
  ]
}

module.exports = async ({ req, res, log, error }) => {
  const callerId = req.headers['x-appwrite-user-id']
  if (!callerId) return json(res, 401, { message: 'Sign in before using chat.' })

  const endpoint = process.env.APPWRITE_FUNCTION_API_ENDPOINT
  const projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID
  const apiKey = req.headers['x-appwrite-key'] || process.env.APPWRITE_API_KEY
  const databaseId = process.env.CHAT_DATABASE_ID
  const profilesTableId = process.env.CHAT_PROFILES_TABLE_ID
  const conversationsTableId = process.env.CHAT_CONVERSATIONS_TABLE_ID
  const messagesTableId = process.env.CHAT_MESSAGES_TABLE_ID
  const friendRequestsTableId = process.env.CHAT_FRIEND_REQUESTS_TABLE_ID
  const bucketId = process.env.CHAT_BUCKET_ID
  if (!endpoint || !projectId || !databaseId || !profilesTableId || !conversationsTableId || !messagesTableId || !friendRequestsTableId) {
    const missing = [
      ['APPWRITE_FUNCTION_API_ENDPOINT', endpoint],
      ['APPWRITE_FUNCTION_PROJECT_ID', projectId],
      ['CHAT_DATABASE_ID', databaseId],
      ['CHAT_PROFILES_TABLE_ID', profilesTableId],
      ['CHAT_CONVERSATIONS_TABLE_ID', conversationsTableId],
      ['CHAT_MESSAGES_TABLE_ID', messagesTableId],
      ['CHAT_FRIEND_REQUESTS_TABLE_ID', friendRequestsTableId],
    ].filter(([, value]) => !value).map(([name]) => name)
    error(`Chat write function is missing variables: ${missing.join(', ')}`)
    return json(res, 500, { message: 'Chat writes are not configured in Appwrite yet.' })
  }
  if (!apiKey) {
    error('Appwrite did not provide x-appwrite-key. Enable rows.read and rows.write under this function’s Settings → Scopes.')
    return json(res, 500, { message: 'Appwrite did not provide a function API key. Check the function scopes and redeploy.' })
  }

  log(`Chat function connecting to ${endpoint} for project ${projectId}; function key present.`)

  const client = new Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey)
  const tablesDB = new TablesDB(client)
  const storage = new Storage(client)

  async function listPairRequests(requesterId, recipientId) {
    const result = await tablesDB.listRows({
      databaseId,
      tableId: friendRequestsTableId,
      queries: [
        Query.equal('requesterId', requesterId),
        Query.equal('recipientId', recipientId),
        Query.limit(100),
      ],
    })
    return result.rows
  }

  async function areFriends(firstUserId, secondUserId) {
    const [forward, reverse] = await Promise.all([
      listPairRequests(firstUserId, secondUserId),
      listPairRequests(secondUserId, firstUserId),
    ])
    return [...forward, ...reverse].some((request) => request.status === 'accepted')
  }

  async function listRequestsForUser(field, userId, status) {
    const result = await tablesDB.listRows({
      databaseId,
      tableId: friendRequestsTableId,
      queries: [
        Query.equal(field, userId),
        Query.equal('status', status),
        Query.orderDesc('$createdAt'),
        Query.limit(100),
      ],
    })
    return result.rows
  }

  try {
    const payload = req.bodyJson || {}
    if (payload.action === 'getProfile') {
      const userId = typeof payload.userId === 'string' ? payload.userId.trim() : ''
      if (!userId) return json(res, 400, { message: 'Choose a profile to view.' })
      const profile = await tablesDB.getRow({ databaseId, tableId: profilesTableId, rowId: userId })
      return json(res, 200, {
        userId: profile.userId,
        displayName: profile.displayName,
        avatarFileId: profile.avatarFileId || '',
      })
    }

    if (payload.action === 'getRelationship') {
      const otherUserId = typeof payload.otherUserId === 'string' ? payload.otherUserId.trim() : ''
      if (!otherUserId || otherUserId === callerId) return json(res, 400, { message: 'Choose another Gather member.' })
      const [outgoing, incoming] = await Promise.all([
        listPairRequests(callerId, otherUserId),
        listPairRequests(otherUserId, callerId),
      ])
      const accepted = [...outgoing, ...incoming].find((request) => request.status === 'accepted')
      if (accepted) return json(res, 200, { status: 'friends', request: accepted })
      const sent = outgoing.find((request) => request.status === 'pending')
      if (sent) return json(res, 200, { status: 'outgoing', request: sent })
      const received = incoming.find((request) => request.status === 'pending')
      if (received) return json(res, 200, { status: 'incoming', request: received })
      return json(res, 200, { status: 'none', request: null })
    }

    if (payload.action === 'listFriendRequests') {
      const [incoming, outgoing, acceptedByUser, acceptedByOther] = await Promise.all([
        listRequestsForUser('recipientId', callerId, 'pending'),
        listRequestsForUser('requesterId', callerId, 'pending'),
        listRequestsForUser('recipientId', callerId, 'accepted'),
        listRequestsForUser('requesterId', callerId, 'accepted'),
      ])
      return json(res, 200, {
        incoming,
        outgoing,
        friends: [...acceptedByUser, ...acceptedByOther],
      })
    }

    if (payload.action === 'syncProfile') {
      const displayName = typeof payload.displayName === 'string'
        ? payload.displayName.trim().slice(0, 128) || 'Gather member'
        : 'Gather member'
      const hasAvatar = Object.prototype.hasOwnProperty.call(payload, 'avatarFileId')
      const avatarFileId = typeof payload.avatarFileId === 'string' ? payload.avatarFileId : ''

      if (hasAvatar && avatarFileId) {
        if (!bucketId) return json(res, 500, { message: 'Set CHAT_BUCKET_ID on the chat function before saving profile pictures.' })
        const file = await storage.getFile({ bucketId, fileId: avatarFileId })
        if (!file.$permissions?.includes(Permission.delete(Role.user(callerId)))) {
          return json(res, 403, { message: 'You can only use a profile picture that you uploaded.' })
        }
      }

      const profileData = {
        userId: callerId,
        displayName,
        ...(hasAvatar ? { avatarFileId } : {}),
      }
      const permissions = [
        Permission.read(Role.any()),
        Permission.update(Role.user(callerId)),
        Permission.delete(Role.user(callerId)),
      ]

      try {
        return json(res, 200, await tablesDB.updateRow({
          databaseId,
          tableId: profilesTableId,
          rowId: callerId,
          data: profileData,
          permissions,
        }))
      } catch (profileError) {
        if (profileError?.code !== 404) throw profileError
        try {
          return json(res, 201, await tablesDB.createRow({
            databaseId,
            tableId: profilesTableId,
            rowId: callerId,
            data: profileData,
            permissions,
          }))
        } catch (createError) {
          if (createError?.code !== 409) throw createError
          return json(res, 200, await tablesDB.updateRow({
            databaseId,
            tableId: profilesTableId,
            rowId: callerId,
            data: profileData,
            permissions,
          }))
        }
      }
    }

    if (payload.action === 'createConversation') {
      const otherUserId = typeof payload.otherUserId === 'string' ? payload.otherUserId.trim() : ''
      if (!otherUserId || otherUserId === callerId) return json(res, 400, { message: 'Choose another member to chat with.' })
      const otherProfile = await tablesDB.getRow({ databaseId, tableId: profilesTableId, rowId: otherUserId })
      if (otherProfile.userId !== otherUserId) return json(res, 404, { message: 'That Gather member could not be found.' })
      if (!await areFriends(callerId, otherUserId)) {
        return json(res, 403, { message: 'You can start a chat after this member accepts your friend request.' })
      }

      const participants = [callerId, otherUserId].sort()
      const found = await tablesDB.listRows({
        databaseId,
        tableId: conversationsTableId,
        queries: [Query.contains('participants', callerId), Query.limit(100)],
      })
      const existing = found.rows.find((row) =>
        row.participants.length === 2 && participants.every((id) => row.participants.includes(id)),
      )
      if (existing) return json(res, 200, existing)

      const conversation = await tablesDB.createRow({
        databaseId,
        tableId: conversationsTableId,
        rowId: ID.unique(),
        data: { participants, lastMessage: '', lastMessageAt: new Date().toISOString() },
        permissions: participantPermissions(participants, true),
      })
      return json(res, 201, conversation)
    }

    if (payload.action === 'sendFriendRequest') {
      const otherUserId = typeof payload.otherUserId === 'string' ? payload.otherUserId.trim() : ''
      if (!otherUserId || otherUserId === callerId) return json(res, 400, { message: 'Choose another Gather member.' })
      const otherProfile = await tablesDB.getRow({ databaseId, tableId: profilesTableId, rowId: otherUserId })
      if (otherProfile.userId !== otherUserId) return json(res, 404, { message: 'That Gather member could not be found.' })

      const [outgoing, incoming] = await Promise.all([
        listPairRequests(callerId, otherUserId),
        listPairRequests(otherUserId, callerId),
      ])
      if ([...outgoing, ...incoming].some((request) => request.status === 'accepted')) {
        return json(res, 409, { message: 'You are already friends with this member.' })
      }
      if (incoming.some((request) => request.status === 'pending')) {
        return json(res, 409, { message: 'This member has already sent you a request. Accept it from their profile.' })
      }
      const existingRequest = outgoing.find((request) => request.status === 'pending')
      if (existingRequest) return json(res, 200, existingRequest)

      const request = await tablesDB.createRow({
        databaseId,
        tableId: friendRequestsTableId,
        rowId: ID.unique(),
        data: { requesterId: callerId, recipientId: otherUserId, status: 'pending' },
        permissions: friendRequestPermissions(callerId, otherUserId),
      })
      return json(res, 201, request)
    }

    if (payload.action === 'respondFriendRequest') {
      const requestId = typeof payload.requestId === 'string' ? payload.requestId.trim() : ''
      const status = payload.status
      if (!requestId || !['accepted', 'declined'].includes(status)) {
        return json(res, 400, { message: 'Choose a valid friend request and response.' })
      }
      const request = await tablesDB.getRow({ databaseId, tableId: friendRequestsTableId, rowId: requestId })
      if (request.recipientId !== callerId) return json(res, 403, { message: 'Only the recipient can respond to this friend request.' })
      if (request.status !== 'pending') {
        if (request.status === status) return json(res, 200, request)
        return json(res, 409, { message: 'This friend request has already been handled.' })
      }
      const updatedRequest = await tablesDB.updateRow({
        databaseId,
        tableId: friendRequestsTableId,
        rowId: requestId,
        data: { status },
        permissions: friendRequestPermissions(request.requesterId, request.recipientId),
      })
      return json(res, 200, updatedRequest)
    }

    if (payload.action === 'cancelFriendRequest') {
      const requestId = typeof payload.requestId === 'string' ? payload.requestId.trim() : ''
      if (!requestId) return json(res, 400, { message: 'Choose a friend request to cancel.' })
      const request = await tablesDB.getRow({ databaseId, tableId: friendRequestsTableId, rowId: requestId })
      if (request.requesterId !== callerId) return json(res, 403, { message: 'Only the sender can cancel this friend request.' })
      if (request.status !== 'pending') return json(res, 409, { message: 'This friend request has already been handled.' })
      const updatedRequest = await tablesDB.updateRow({
        databaseId,
        tableId: friendRequestsTableId,
        rowId: requestId,
        data: { status: 'cancelled' },
        permissions: friendRequestPermissions(request.requesterId, request.recipientId),
      })
      return json(res, 200, updatedRequest)
    }

    if (payload.action === 'createMessage') {
      const conversationId = typeof payload.conversationId === 'string' ? payload.conversationId : ''
      const body = typeof payload.body === 'string' ? payload.body.trim() : ''
      const attachmentId = typeof payload.attachmentId === 'string' ? payload.attachmentId : ''
      if (!conversationId || (!body && !attachmentId) || body.length > 4000) {
        return json(res, 400, { message: 'Messages need text or a file and text must be 4,000 characters or fewer.' })
      }

      const conversation = await tablesDB.getRow({ databaseId, tableId: conversationsTableId, rowId: conversationId })
      if (!conversation.participants.includes(callerId)) return json(res, 403, { message: 'You are not a member of this conversation.' })
      const otherUserId = conversation.participants.find((userId) => userId !== callerId)
      if (conversation.participants.length !== 2 || !otherUserId || !await areFriends(callerId, otherUserId)) {
        return json(res, 403, { message: 'You can send messages after both members accept the friend request.' })
      }

      let attachment
      if (attachmentId) {
        if (!bucketId) return json(res, 500, { message: 'Set CHAT_BUCKET_ID on the chat function before sending files.' })
        const file = await storage.getFile({ bucketId, fileId: attachmentId })
        if (!file.$permissions?.includes(Permission.delete(Role.user(callerId)))) {
          return json(res, 403, { message: 'You can only attach files you uploaded.' })
        }
        await storage.updateFile({
          bucketId,
          fileId: file.$id,
          name: file.name,
          permissions: [
            ...conversation.participants.map((userId) => Permission.read(Role.user(userId))),
            Permission.update(Role.user(callerId)),
            Permission.delete(Role.user(callerId)),
          ],
        })
        attachment = file
      }

      const message = await tablesDB.createRow({
        databaseId,
        tableId: messagesTableId,
        rowId: ID.unique(),
        data: {
          conversationId,
          senderId: callerId,
          senderName: (typeof payload.senderName === 'string' ? payload.senderName : 'Gather member').trim().slice(0, 128) || 'Gather member',
          body,
          ...(attachment ? { attachmentId: attachment.$id, attachmentName: attachment.name } : {}),
        },
        permissions: [
          ...conversation.participants.map((userId) => Permission.read(Role.user(userId))),
          Permission.delete(Role.user(callerId)),
        ],
      })

      await tablesDB.updateRow({
        databaseId,
        tableId: conversationsTableId,
        rowId: conversationId,
        data: { lastMessage: (body || `📎 ${attachment.name}`).slice(0, 500), lastMessageAt: message.$createdAt },
      })
      return json(res, 201, message)
    }

    return json(res, 400, { message: 'Unknown chat write action.' })
  } catch (cause) {
    error(JSON.stringify({
      message: cause?.message || String(cause),
      cause: cause?.cause?.message || cause?.cause?.code || null,
      code: cause?.code || null,
      stack: cause?.stack || null,
    }))
    return json(res, cause?.code === 404 ? 404 : 500, { message: cause?.message || 'Chat write failed.' })
  }
}
