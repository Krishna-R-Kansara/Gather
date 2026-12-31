import { useEffect, useRef } from 'react'
import { FiMessageCircle } from 'react-icons/fi'
import Loader from '../common/Loader.jsx'
import MessageBubble from './MessageBubble.jsx'

export default function MessageList({ messages, loading }) {
  const listRef = useRef(null)
  useEffect(() => {
    const list = listRef.current
    if (list) list.scrollTop = list.scrollHeight
  }, [messages.length])

  if (loading && !messages.length) return <div className="chat-message-list is-loading"><Loader label="Opening conversation" /></div>
  return (
    <div ref={listRef} className="chat-message-list" aria-label="Messages" aria-live="polite">
      {!messages.length && <div className="chat-first-message"><span><FiMessageCircle aria-hidden="true" /></span><strong>Make the first move</strong><p>Every good conversation starts somewhere.</p></div>}
      {messages.map((message) => <MessageBubble key={message.$id} message={message} />)}
    </div>
  )
}
