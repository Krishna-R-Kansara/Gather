import { Channel, ID, Permission, Query, Role } from 'appwrite'
import { presences, realtime } from '../../appwrite.js'

const presenceIds = new Map()

function presencePermissions(userId) {
  return [
    // A client session cannot grant a resource directly to an unrelated
    // user's role. Share read access with signed-in users, then filter events
    // by the active partner and conversation in useChatRealtime.
    Permission.read(Role.users()),
    Permission.update(Role.user(userId)),
    Permission.delete(Role.user(userId)),
  ]
}

function getPresenceId(userId, conversationId) {
  const key = `${userId}:${conversationId}`
  if (!presenceIds.has(key)) presenceIds.set(key, ID.unique())
  return presenceIds.get(key)
}

export async function upsertChatPresence(user, conversationId, partnerId, status) {
  if (!realtime) throw new Error('Appwrite Realtime is not configured for chat presence.')
  if (!user?.$id || !conversationId || !partnerId) return

  await realtime.upsertPresence({
    presenceId: getPresenceId(user.$id, conversationId),
    status,
    metadata: { conversationId },
    permissions: presencePermissions(user.$id),
  })
}

export async function removeChatPresence(userId, conversationId, partnerId) {
  if (!realtime || !userId || !conversationId || !partnerId) return
  const presenceId = getPresenceId(userId, conversationId)
  await realtime.upsertPresence({
    presenceId,
    status: 'offline',
    metadata: { conversationId },
    permissions: presencePermissions(userId),
  })
  if (!presences) return
  try {
    await presences.delete({ presenceId })
  } catch (error) {
    if (error?.code !== 404) throw error
  }
}

export function subscribeToPresenceEvents(callback) {
  if (!realtime) throw new Error('Appwrite Realtime is not configured for chat presence.')
  return realtime.subscribe(Channel.presences(), callback)
}

export async function listChatPresence() {
  if (!presences) throw new Error('Appwrite Presences is not configured for chat.')
  const result = await presences.list({ queries: [Query.limit(100)], ttl: 0 })
  return result.presences
}
