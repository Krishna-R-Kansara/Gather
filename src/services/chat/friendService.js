import { Query } from 'appwrite'
import {
  chatDatabase, chatFriendRequestsTable, tablesDB,
} from '../../appwrite.js'
import { runChatWriteFunction } from './chatWriteFunction.js'

function requireFriendRequests() {
  if (!tablesDB || !chatDatabase || !chatFriendRequestsTable) {
    throw new Error('Friend requests are not configured. Add VITE_APPWRITE_CHAT_FRIEND_REQUESTS_TABLE_ID and create the Appwrite table.')
  }
}

async function listPairRequests(requesterId, recipientId) {
  const result = await tablesDB.listRows({
    databaseId: chatDatabase,
    tableId: chatFriendRequestsTable,
    queries: [
      Query.equal('requesterId', requesterId),
      Query.equal('recipientId', recipientId),
      Query.limit(100),
    ],
  })
  return result.rows.sort((first, second) => second.$createdAt.localeCompare(first.$createdAt))
}

export async function getRelationship(currentUserId, profileUserId) {
  requireFriendRequests()
  const [outgoing, incoming] = await Promise.all([
    listPairRequests(currentUserId, profileUserId),
    listPairRequests(profileUserId, currentUserId),
  ])
  const accepted = [...outgoing, ...incoming].find((request) => request.status === 'accepted')
  if (accepted) return { status: 'friends', request: accepted }
  const sent = outgoing.find((request) => request.status === 'pending')
  if (sent) return { status: 'outgoing', request: sent }
  const received = incoming.find((request) => request.status === 'pending')
  if (received) return { status: 'incoming', request: received }
  return { status: 'none', request: null }
}

export async function listFriendRequests(userId) {
  requireFriendRequests()
  const [incomingResult, outgoingResult, incomingFriends, outgoingFriends] = await Promise.all([
    tablesDB.listRows({
      databaseId: chatDatabase,
      tableId: chatFriendRequestsTable,
      queries: [Query.equal('recipientId', userId), Query.equal('status', 'pending'), Query.orderDesc('$createdAt'), Query.limit(100)],
    }),
    tablesDB.listRows({
      databaseId: chatDatabase,
      tableId: chatFriendRequestsTable,
      queries: [Query.equal('requesterId', userId), Query.equal('status', 'pending'), Query.orderDesc('$createdAt'), Query.limit(100)],
    }),
    tablesDB.listRows({
      databaseId: chatDatabase,
      tableId: chatFriendRequestsTable,
      queries: [Query.equal('recipientId', userId), Query.equal('status', 'accepted'), Query.orderDesc('$updatedAt'), Query.limit(100)],
    }),
    tablesDB.listRows({
      databaseId: chatDatabase,
      tableId: chatFriendRequestsTable,
      queries: [Query.equal('requesterId', userId), Query.equal('status', 'accepted'), Query.orderDesc('$updatedAt'), Query.limit(100)],
    }),
  ])
  return {
    incoming: incomingResult.rows,
    outgoing: outgoingResult.rows,
    friends: [...incomingFriends.rows, ...outgoingFriends.rows],
  }
}

export async function listAcceptedFriendIds(userId) {
  const { friends } = await listFriendRequests(userId)
  return [...new Set(friends.map((request) => (
    request.requesterId === userId ? request.recipientId : request.requesterId
  )))]
}

export function sendFriendRequest(otherUserId) {
  requireFriendRequests()
  return runChatWriteFunction({ action: 'sendFriendRequest', otherUserId })
}

export function respondToFriendRequest(requestId, status) {
  requireFriendRequests()
  if (!['accepted', 'declined'].includes(status)) throw new Error('Choose whether to accept or decline the request.')
  return runChatWriteFunction({ action: 'respondFriendRequest', requestId, status })
}

export function cancelFriendRequest(requestId) {
  requireFriendRequests()
  return runChatWriteFunction({ action: 'cancelFriendRequest', requestId })
}
