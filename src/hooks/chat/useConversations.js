import { useCallback, useEffect, useState } from 'react'
import { ensureOwnProfile, getOrCreateConversation, getProfiles, listConversations } from '../../services/chat/conversationService.js'
import { getChatClearTimes } from '../../services/chat/messageService.js'
import { subscribeToConversations } from '../../services/chat/chatRealtime.js'
import { listChatPresence, subscribeToPresenceEvents } from '../../services/chat/presenceService.js'

function chatLoadError(step, error) {
  const detail = error?.message || 'Unknown Appwrite error.'
  if (error?.code === 401 || error?.code === 403 || /not authorized|permission/i.test(detail)) {
    return `Appwrite denied ${step}. Check chat_profiles has Any → Read with Row Security on, and confirm the active chat-write deployment grants owner access to profile rows. Conversations and messages must keep Row Security on, with participant access granted by the function. (${detail})`
  }
  return `${step}: ${detail}`
}

export default function useConversations(user) {
  const [conversations, setConversations] = useState([])
  const [profiles, setProfiles] = useState({})
  const [presenceRows, setPresenceRows] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    if (!user) return
    const documents = await listConversations(user.$id)
    const clearTimes = await getChatClearTimes(documents.map((conversation) => conversation.$id)).catch(() => ({}))
    const visibleDocuments = documents.map((conversation) => {
      const clearedAt = clearTimes[conversation.$id]
      const lastMessageIsCleared = clearedAt && conversation.lastMessageAt
        && Date.parse(conversation.lastMessageAt) <= Date.parse(clearedAt)
      return lastMessageIsCleared
        ? { ...conversation, lastMessage: '', lastMessageAt: '' }
        : conversation
    })
    setConversations(visibleDocuments)
    const profileIds = [...new Set([...documents.flatMap((conversation) => conversation.participants), user.$id])]
    try {
      const profileDocuments = await getProfiles(profileIds)
      setProfiles(Object.fromEntries(profileDocuments.map((profile) => [profile.userId, profile])))
    } catch (profileError) {
      setError(chatLoadError('reading chat profiles', profileError))
    }
  }, [user])

  useEffect(() => {
    if (!user) return undefined
    let cancelled = false
    let subscription
    async function initializePresence() {
      let loadingSnapshot = true
      const pendingEvents = []
      function applyPresenceEvent(rows, event) {
        const presence = event.payload
        if (!presence?.userId || !presence.$id) return rows
        const deleted = event.events.some((name) => name.includes('.delete'))
        const next = { ...rows }
        if (deleted) delete next[presence.$id]
        else next[presence.$id] = presence
        return next
      }
      try {
        subscription = await subscribeToPresenceEvents((event) => {
          if (loadingSnapshot) pendingEvents.push(event)
          else setPresenceRows((current) => applyPresenceEvent(current, event))
        })
        const currentPresence = await listChatPresence()
        if (!cancelled) {
          const rows = Object.fromEntries(currentPresence.map((presence) => [presence.$id, presence]))
          setPresenceRows(pendingEvents.reduce(applyPresenceEvent, rows))
          loadingSnapshot = false
        } else {
          loadingSnapshot = false
          await subscription.unsubscribe()
        }
      } catch (presenceError) {
        loadingSnapshot = false
        if (!cancelled) {
          setPresenceRows((current) => pendingEvents.reduce(applyPresenceEvent, current))
        }
        console.warn('Could not load chat presence:', presenceError)
      }
    }
    initializePresence()
    return () => {
      cancelled = true
      subscription?.unsubscribe().catch(() => {})
    }
  }, [user?.$id])

  useEffect(() => {
    if (!user) return undefined
    let cancelled = false
    let subscription
    async function initialize() {
      setLoading(true)
      setError('')
      try {
        try {
          await ensureOwnProfile(user)
        } catch (profileError) {
          // A stale profile row permission should not prevent existing conversations from loading.
          if (!cancelled) setError(chatLoadError('updating your chat profile', profileError))
        }
        await refresh()
        subscription = await subscribeToConversations(user.$id, (event) => {
          const conversation = event.payload
          if (conversation?.participants?.includes(user.$id)) refresh().catch(() => {})
        })
        if (cancelled) await subscription.unsubscribe()
      } catch (loadError) {
        if (!cancelled) setError(chatLoadError('loading your conversations', loadError))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    initialize()
    return () => {
      cancelled = true
      subscription?.unsubscribe().catch(() => {})
    }
  }, [refresh, user])

  const startConversation = useCallback(async (otherProfile) => {
    setError('')
    try {
      const conversation = await getOrCreateConversation(user, otherProfile)
      const clearTimes = await getChatClearTimes([conversation.$id]).catch(() => ({}))
      const clearedAt = clearTimes[conversation.$id]
      const visibleConversation = clearedAt && conversation.lastMessageAt && Date.parse(conversation.lastMessageAt) <= Date.parse(clearedAt)
        ? { ...conversation, lastMessage: '', lastMessageAt: '' }
        : conversation
      setProfiles((current) => ({ ...current, [otherProfile.userId]: otherProfile }))
      setConversations((current) => [visibleConversation, ...current.filter((item) => item.$id !== conversation.$id)])
      return visibleConversation
    } catch (startError) {
      setError(startError.message || 'Could not start this conversation.')
      return null
    }
  }, [user])

  const onlineUserIds = new Set(Object.values(presenceRows)
    .filter((presence) => presence.status !== 'offline')
    .map((presence) => presence.userId))

  return { conversations, profiles, onlineUserIds, loading, error, setError, refresh, startConversation }
}
