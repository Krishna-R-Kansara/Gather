import { Channel, Query } from 'appwrite'
import { chatConversationsTable, chatDatabase, chatMessagesTable, realtime } from '../../appwrite.js'

export function subscribeToMessages(conversationId, onEvent) {
  if (!realtime || !chatDatabase || !chatMessagesTable) {
    throw new Error('Appwrite Realtime is not configured for chat.')
  }
  return realtime.subscribe(
    Channel.tablesdb(chatDatabase).table(chatMessagesTable).row(),
    onEvent,
    [Query.equal('conversationId', conversationId)],
  )
}

export function subscribeToConversations(userId, onEvent) {
  if (!realtime || !chatDatabase || !chatConversationsTable) throw new Error('Appwrite Realtime is not configured for chat.')
  return realtime.subscribe(
    Channel.tablesdb(chatDatabase).table(chatConversationsTable).row(),
    onEvent,
    [Query.contains('participants', userId)],
  )
}
