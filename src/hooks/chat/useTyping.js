import { useEffect, useRef } from 'react'

export default function useTyping({ markTyping, markOnline }) {
  const idleTimer = useRef(null)
  const sendHeartbeat = useRef(null)
  const lastTypingAt = useRef(0)
  const typingActive = useRef(false)
  const markOnlineRef = useRef(markOnline)
  markOnlineRef.current = markOnline

  useEffect(() => () => {
    window.clearTimeout(idleTimer.current)
    window.clearInterval(sendHeartbeat.current)
    if (sendHeartbeat.current && typingActive.current) markOnlineRef.current()
  }, [])

  function onTyping() {
    const now = Date.now()
    if (now - lastTypingAt.current > 1800) {
      markTyping()
      typingActive.current = true
      lastTypingAt.current = now
    }
    window.clearTimeout(idleTimer.current)
    idleTimer.current = window.setTimeout(() => {
      if (!sendHeartbeat.current && typingActive.current) {
        typingActive.current = false
        markOnline()
      }
    }, 1600)
  }

  function onSendStart() {
    window.clearTimeout(idleTimer.current)
    if (sendHeartbeat.current) window.clearInterval(sendHeartbeat.current)
    markTyping()
    typingActive.current = true
    sendHeartbeat.current = window.setInterval(markTyping, 10_000)
  }

  function onStopTyping(force = false) {
    window.clearTimeout(idleTimer.current)
    if (sendHeartbeat.current && force) {
      window.clearInterval(sendHeartbeat.current)
      sendHeartbeat.current = null
    }
    if (!sendHeartbeat.current && typingActive.current) {
      typingActive.current = false
      markOnline()
    }
  }

  function onSend() {
    window.clearTimeout(idleTimer.current)
    window.clearInterval(sendHeartbeat.current)
    sendHeartbeat.current = null
    if (typingActive.current) {
      typingActive.current = false
      markOnline()
    }
  }

  return { onTyping, onSendStart, onStopTyping, onSend }
}
