import ChatHeader from './ChatHeader.jsx'
import MessageInput from './MessageInput.jsx'
import MessageList from './MessageList.jsx'
import Toast from '../common/Toast.jsx'

export default function ChatWindow({ conversation, profile, messages, loading, sending, error, peerOnline, peerTyping, onSend, onClear, onDismissError, onTyping, onSendStart, onStopTyping, onSent, onBack }) {
  if (!conversation) return null
  return (
    <section className="chat-window" aria-label={`Chat with ${profile?.displayName || 'Gather member'}`}>
      <ChatHeader profile={profile} online={peerOnline} onBack={onBack} onClear={onClear} />
      <MessageList messages={messages} loading={loading} />
      <Toast message={error} onDismiss={onDismissError} />
      <MessageInput
        key={conversation.$id}
        onSend={onSend}
        sending={sending}
        onTyping={onTyping}
        onSendStart={onSendStart}
        onStopTyping={onStopTyping}
        onSent={onSent}
        peerTyping={peerTyping}
        peerName={profile?.displayName || 'They'}
      />
    </section>
  )
}
