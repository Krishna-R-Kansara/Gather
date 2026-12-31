import { Query } from 'appwrite'
import {
  chatConversationsTable, chatDatabase, chatFriendRequestsTable, chatProfilesTable, tablesDB,
} from '../../appwrite.js'
import { runChatWriteFunction } from './chatWriteFunction.js'

function requireChatDatabase() {
  if (!tablesDB || !chatDatabase || !chatConversationsTable || !chatFriendRequestsTable || !chatProfilesTable) {
    throw new Error('Chat is not configured yet. Add your TablesDB ID and profile, conversation, message, and friend-request table IDs to .env, then restart the dev server.')
  }
}

export async function ensureOwnProfile(user) {
  requireChatDatabase()
  return runChatWriteFunction({
    action: 'syncProfile',
    displayName: user.name?.trim() || 'Gather member',
  })
}

export async function updateOwnProfileAvatar(user, avatarFileId) {
  requireChatDatabase()
  return runChatWriteFunction({
    action: 'syncProfile',
    displayName: user.name?.trim() || 'Gather member',
    avatarFileId,
  })
}

export async function searchProfiles(searchText, currentUserId) {
  requireChatDatabase()
  const term = searchText.trim()
  if (term.length < 2) return []
  const result = await tablesDB.listRows({
    databaseId: chatDatabase,
    tableId: chatProfilesTable,
    queries: [Query.search('displayName', term), Query.limit(10)],
  })
  return result.rows.filter((profile) => profile.userId !== currentUserId)
}

export async function listConversations(userId) {
  requireChatDatabase()
  const result = await tablesDB.listRows({
    databaseId: chatDatabase,
    tableId: chatConversationsTable,
    queries: [Query.contains('participants', userId), Query.orderDesc('$updatedAt'), Query.limit(100)],
  })
  return result.rows
}

export async function getProfiles(userIds) {
  requireChatDatabase()
  if (!userIds.length) return []
  const result = await tablesDB.listRows({
    databaseId: chatDatabase,
    tableId: chatProfilesTable,
    queries: [Query.equal('userId', userIds), Query.limit(Math.min(userIds.length, 100))],
  })
  return result.rows
}

export async function getProfile(userId) {
  requireChatDatabase()
  try {
    return await tablesDB.getRow({ databaseId: chatDatabase, tableId: chatProfilesTable, rowId: userId })
  } catch (error) {
    if (error?.code === 404) return null
    throw error
  }
}

export async function getOrCreateConversation(currentUser, otherProfile) {
  requireChatDatabase()
  if (!otherProfile?.userId || otherProfile.userId === currentUser.$id) {
    throw new Error('Choose another Gather member to start a conversation.')
  }
  return runChatWriteFunction({ action: 'createConversation', otherUserId: otherProfile.userId })
}
