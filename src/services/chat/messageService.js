import { ID, Permission, Query, Role } from 'appwrite'
import { account, appwriteBucketId, chatConversationsTable, chatDatabase, chatMessagesTable, storage, tablesDB } from '../../appwrite.js'
import { runChatWriteFunction } from './chatWriteFunction.js'

function requireChatMessages() {
  if (!tablesDB || !chatDatabase || !chatMessagesTable || !chatConversationsTable) {
    throw new Error('Chat is not configured yet. Add your TablesDB ID and chat table IDs to .env, then restart the dev server.')
  }
}

const CHAT_CLEAR_PREF = 'gatherChatClearedAt'

export async function getChatClearTime(conversationId) {
  const clearTimes = await getChatClearTimes([conversationId])
  return clearTimes[conversationId] || ''
}

export async function getChatClearTimes(conversationIds) {
  if (!account) throw new Error('Sign in to load this conversation.')
  const prefs = await account.getPrefs()
  const saved = prefs?.[CHAT_CLEAR_PREF] || {}
  return Object.fromEntries(conversationIds.map((id) => [id, typeof saved[id] === 'string' ? saved[id] : '']))
}

export async function clearChatForCurrentUser(conversationId) {
  if (!account) throw new Error('Sign in to clear this conversation.')
  const prefs = await account.getPrefs()
  const clearedMap = prefs?.[CHAT_CLEAR_PREF] && typeof prefs[CHAT_CLEAR_PREF] === 'object'
    ? prefs[CHAT_CLEAR_PREF]
    : {}
  const now = new Date().toISOString()
  const updated = await account.updatePrefs({
    prefs: { ...prefs, [CHAT_CLEAR_PREF]: { ...clearedMap, [conversationId]: now } },
  })
  return updated?.$updatedAt || now
}

export async function listMessages(conversationId) {
  requireChatMessages()
  const result = await tablesDB.listRows({
    databaseId: chatDatabase,
    tableId: chatMessagesTable,
    queries: [Query.equal('conversationId', conversationId), Query.orderDesc('$createdAt'), Query.limit(100)],
  })
  return result.rows.reverse()
}

export async function createMessage(conversation, sender, body, file = null) {
  requireChatMessages()
  const cleanBody = body.trim()
  if (!cleanBody && !file) throw new Error('Write a message or attach a file before sending.')
  if (cleanBody.length > 4000) throw new Error('Messages can be up to 4,000 characters.')

  let uploadedFile
  try {
    if (file) {
      if (!storage || !appwriteBucketId) throw new Error('Chat file uploads need VITE_APPWRITE_BUCKET_ID in .env.')
      uploadedFile = await storage.createFile({
        bucketId: appwriteBucketId,
        fileId: ID.unique(),
        file,
        permissions: [
          Permission.read(Role.user(sender.$id)),
          Permission.update(Role.user(sender.$id)),
          Permission.delete(Role.user(sender.$id)),
        ],
      })
    }

    return await runChatWriteFunction({
      action: 'createMessage',
      conversationId: conversation.$id,
      senderName: sender.name?.trim() || 'Gather member',
      body: cleanBody,
      ...(uploadedFile ? { attachmentId: uploadedFile.$id } : {}),
    })
  } catch (error) {
    if (uploadedFile) {
      await storage.deleteFile({ bucketId: appwriteBucketId, fileId: uploadedFile.$id }).catch(() => {})
    }
    throw error
  }
}

