import { chatDatabase, chatFriendRequestsTable, tablesDB } from '../../appwrite.js'
import { runChatWriteFunction } from './chatWriteFunction.js'

function requireFriendRequests() {
  if (!tablesDB || !chatDatabase || !chatFriendRequestsTable) {
    throw new Error('Friend requests are not configured. Add VITE_APPWRITE_CHAT_FRIEND_REQUESTS_TABLE_ID and create the Appwrite table.')
  }
}

export async function getRelationship(profileUserId) {
  requireFriendRequests()
  return runChatWriteFunction({ action: 'getRelationship', otherUserId: profileUserId })
}

export async function listFriendRequests() {
  requireFriendRequests()
  return runChatWriteFunction({ action: 'listFriendRequests' })
}

export async function listAcceptedFriendIds(userId) {
  const { friends } = await listFriendRequests()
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
