import { Component, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { FiMessageCircle } from 'react-icons/fi'
import { ChatProvider } from '../context/ChatContext.jsx'
import useChat from '../context/useChat.js'
import useConversations from '../hooks/chat/useConversations.js'
import useMessages from '../hooks/chat/useMessages.js'
import useChatRealtime from '../hooks/chat/useChatRealtime.js'
import useTyping from '../hooks/chat/useTyping.js'
import ChatEmptyState from '../components/chat/ChatEmptyState.jsx'
import ChatSidebar from '../components/chat/ChatSidebar.jsx'
import ChatWindow from '../components/chat/ChatWindow.jsx'
import Loader from '../components/common/Loader.jsx'
import './Chat.css'

export default function Chat({ user, authReady }) {
  if (!authReady) return <div className="chat-route-loading"><Loader label="Connecting to Gather" /></div>
  if (!user) return <Navigate to="/auth" replace state={{ from: { pathname: '/chat' } }} />
  return <ChatErrorBoundary><ChatProvider user={user}><ChatWorkspace /></ChatProvider></ChatErrorBoundary>
}

class ChatErrorBoundary extends Component {
  state = { error: null }

  componentDidCatch(error, info) {
    console.error('Gather chat render error:', error, info.componentStack)
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <section className="chat-fatal-error" role="alert">
        <h1>Chat couldn’t open</h1>
        <p>{this.state.error.message || 'A rendering error stopped this conversation.'}</p>
        <button type="button" onClick={() => window.location.reload()}>Reload chat</button>
      </section>
    )
  }
}

function ChatWorkspace() {
  const { user } = useChat()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const requestedConversationId = searchParams.get('conversationId')
  const { conversations, profiles, onlineUserIds, loading, error, setError, refresh } = useConversations(user)
  const [selectedConversationId, setSelectedConversationId] = useState('')
  const activeId = selectedConversationId || (
    conversations.some((conversation) => conversation.$id === requestedConversationId)
      ? requestedConversationId
      : ''
  )
  const activeConversation = conversations.find((conversation) => conversation.$id === activeId) || null
  const partnerId = activeConversation?.participants.find((id) => id !== user.$id) || ''
  const partnerProfile = profiles[partnerId]
  const { messages, loading: messagesLoading, sending, error: messageError, setError: setMessageError, send, clear: clearChat } = useMessages(activeConversation, user)
  const { peerOnline, peerTyping, markTyping, markOnline } = useChatRealtime(user, activeConversation, partnerId)
  const typing = useTyping({ markTyping, markOnline })
  const displayedError = messageError

  async function chooseProfile(profile) {
    navigate(`/profile/${encodeURIComponent(profile.userId)}`)
  }

  async function clearActiveChat() {
    if (await clearChat()) await refresh()
  }

  return (
    <section className={`chat-workspace${activeConversation ? ' has-active-chat' : ''}`} aria-label="Gather chat">
      <ChatSidebar
        conversations={conversations}
        profiles={profiles}
        onlineUserIds={onlineUserIds}
        activeId={activeId}
        loading={loading}
        error={error}
        onDismissError={() => setError('')}
        onSelectConversation={setSelectedConversationId}
        onSelectUser={chooseProfile}
      />
      <div className="chat-main-panel">
        {activeConversation ? (
          <ChatWindow
            conversation={activeConversation}
            profile={partnerProfile}
            messages={messages}
            loading={messagesLoading}
            sending={sending}
            error={displayedError}
            peerOnline={peerOnline}
            peerTyping={peerTyping}
            onSend={send}
            onClear={clearActiveChat}
            onDismissError={() => setMessageError('')}
            onTyping={typing.onTyping}
            onSendStart={typing.onSendStart}
            onStopTyping={typing.onStopTyping}
            onSent={typing.onSend}
            onBack={() => {
              setSelectedConversationId('')
              if (requestedConversationId) navigate('/chat', { replace: true })
            }}
          />
        ) : <><ChatEmptyState /><div className="chat-main-footnote"><FiMessageCircle aria-hidden="true" /> Your conversations stay private to the people in them.</div></>}
      </div>
    </section>
  )
}

