import { useCallback, useEffect, useRef, useState } from 'react'
import { clearChatForCurrentUser, createMessage, getChatClearTime, listMessages } from '../../services/chat/messageService.js'
import { subscribeToMessages } from '../../services/chat/chatRealtime.js'

function mergeMessage(current, incoming) {
  if (!incoming?.$id) return current
  const next = current.filter((message) => message.$id !== incoming.$id)
  return [...next, incoming].sort((first, second) => first.$createdAt.localeCompare(second.$createdAt))
}

export default function useMessages(conversation, user) {
  const [messagesByConversation, setMessagesByConversation] = useState({})
  const [loadedConversations, setLoadedConversations] = useState({})
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const clearTimesRef = useRef({})
  const conversationId = conversation?.$id
  const messages = conversationId ? messagesByConversation[conversationId] || [] : []
  const loading = Boolean(conversationId && !loadedConversations[conversationId])

  useEffect(() => {
    if (!conversationId) return undefined
    let cancelled = false
    let subscription
    setError('')
    async function loadVisibleMessages() {
      const clearedAt = await getChatClearTime(conversationId)
      const latestCutoff = clearTimesRef.current[conversationId]
      if (!latestCutoff || (clearedAt && Date.parse(clearedAt) > Date.parse(latestCutoff))) {
        clearTimesRef.current[conversationId] = clearedAt
      }
      const items = await listMessages(conversationId)
      if (!cancelled) {
        const cutoff = clearTimesRef.current[conversationId] || clearedAt
        setMessagesByConversation((current) => ({
          ...current,
          [conversationId]: items
            .filter((message) => !cutoff || Date.parse(message.$createdAt) > Date.parse(cutoff))
            .reduce(mergeMessage, current[conversationId] || []),
        }))
      }
    }
    loadVisibleMessages().catch((loadError) => {
      if (!cancelled) setError(loadError.message || 'Could not load messages.')
    }).finally(() => {
      if (!cancelled) setLoadedConversations((current) => ({ ...current, [conversationId]: true }))
    })
    subscribeToMessages(conversationId, (event) => {
      const item = event.payload
      const cutoff = clearTimesRef.current[conversationId]
      if (cutoff && Date.parse(item.$createdAt) <= Date.parse(cutoff)) return
      if (event.events.some((name) => name.includes('.delete'))) {
        setMessagesByConversation((current) => ({
          ...current,
          [conversationId]: (current[conversationId] || []).filter((message) => message.$id !== item.$id),
        }))
      } else {
        setMessagesByConversation((current) => ({
          ...current,
          [conversationId]: mergeMessage(current[conversationId] || [], item),
        }))
      }
    }).then((result) => {
      subscription = result
      if (cancelled) subscription.unsubscribe()
    }).catch((loadError) => {
      if (!cancelled) setError(loadError.message || 'Could not connect to live messages.')
    })
    return () => {
      cancelled = true
      subscription?.unsubscribe().catch(() => {})
    }
  }, [conversationId])

  const send = useCallback(async (body, file) => {
    if (!conversation || !user) return false
    setSending(true)
    setError('')
    try {
      const message = await createMessage(conversation, user, body, file)
      setMessagesByConversation((current) => ({
        ...current,
        [conversation.$id]: mergeMessage(current[conversation.$id] || [], message),
      }))
      return true
    } catch (sendError) {
      setError(sendError.message || 'Could not send this message.')
      return false
    } finally {
      setSending(false)
    }
  }, [conversation, user])

  const clear = useCallback(async () => {
    if (!conversation || !user) return false
    setError('')
    try {
      const clearedAt = await clearChatForCurrentUser(conversation.$id)
      clearTimesRef.current[conversation.$id] = clearedAt
      setMessagesByConversation((current) => ({
        ...current,
        [conversation.$id]: (current[conversation.$id] || []).filter(
          (message) => Date.parse(message.$createdAt) > Date.parse(clearedAt),
        ),
      }))
      return true
    } catch (clearError) {
      setError(clearError.message || 'Could not clear this chat for you.')
      return false
    }
  }, [conversation, user])

  return { messages, loading, sending, error, setError, send, clear }
}
