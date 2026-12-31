import { FiMessageCircle } from 'react-icons/fi'
import ProfileAvatar from '../common/ProfileAvatar.jsx'

function formatConversationTime(value) {
  if (!value) return ''
  const date = new Date(value)
  const today = new Date()
  if (date.toDateString() === today.toDateString()) return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

export default function ConversationItem({ conversation, profile, selected, online, onClick }) {
  const name = profile?.displayName || 'Gather member'
  return (
    <button className={`conversation-item${selected ? ' is-selected' : ''}`} type="button" onClick={onClick} aria-current={selected ? 'page' : undefined}>
      <ProfileAvatar className="chat-avatar" name={name} avatarFileId={profile?.avatarFileId} online={online} showOnline />
      <span className="conversation-item-copy">
        <span className="conversation-item-top"><strong>{name}</strong><time>{formatConversationTime(conversation.lastMessageAt || conversation.$updatedAt)}</time></span>
        <span className="conversation-item-preview">{conversation.lastMessage || <><FiMessageCircle aria-hidden="true" /> Say hello</>}</span>
      </span>
    </button>
  )
}
