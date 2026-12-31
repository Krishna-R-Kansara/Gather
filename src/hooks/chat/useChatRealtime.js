import { useEffect, useState } from 'react'
import { removeChatPresence, subscribeToPresenceEvents, upsertChatPresence } from '../../services/chat/presenceService.js'

export default function useChatRealtime(user, conversation, partnerId) {
  const [presence, setPresence] = useState({ conversationId: '', online: false, typing: false })
  const conversationId = conversation?.$id

  useEffect(() => {
    if (!user || !conversationId || !partnerId) return undefined
    let cancelled = false
    let subscription
    let heartbeat
    async function connect() {
      try {
        subscription = await subscribeToPresenceEvents((event) => {
          const presence = event.payload
          if (presence?.userId !== partnerId || presence?.metadata?.conversationId !== conversationId) return
          const deleted = event.events.some((name) => name.includes('.delete'))
          const online = !deleted && presence.status !== 'offline'
          setPresence({ conversationId, online, typing: online && presence.status === 'typing' })
        })
        if (cancelled) {
          await subscription.unsubscribe()
          return
        }
        await upsertChatPresence(user, conversationId, partnerId, 'online')
        heartbeat = window.setInterval(() => {
          upsertChatPresence(user, conversationId, partnerId, 'online').catch(() => {})
        }, 25_000)
        if (cancelled) {
          window.clearInterval(heartbeat)
          await subscription.unsubscribe()
          await removeChatPresence(user.$id, conversationId, partnerId)
        }
      } catch (error) {
        console.error('Could not connect chat presence:', error)
      }
    }
    connect()
    return () => {
      cancelled = true
      window.clearInterval(heartbeat)
      subscription?.unsubscribe().catch(() => {})
      removeChatPresence(user.$id, conversationId, partnerId).catch(() => {})
    }
  }, [conversationId, partnerId, user])

  function markTyping() {
    if (!conversationId || !partnerId) return
    upsertChatPresence(user, conversationId, partnerId, 'typing').catch((error) => {
      console.error('Could not send chat typing presence:', error)
    })
  }

  function markOnline() {
    if (!conversationId || !partnerId) return
    upsertChatPresence(user, conversationId, partnerId, 'online').catch((error) => {
      console.error('Could not clear chat typing presence:', error)
    })
  }

  return {
    peerOnline: presence.conversationId === conversationId && presence.online,
    peerTyping: presence.conversationId === conversationId && presence.typing,
    markTyping,
    markOnline,
  }
}
