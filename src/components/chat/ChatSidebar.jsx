import { FiMessageSquare } from 'react-icons/fi'
import ConversationItem from './ConversationItem.jsx'
import UserSearch from './UserSearch.jsx'
import Loader from '../common/Loader.jsx'
import Toast from '../common/Toast.jsx'
import useChat from '../../context/useChat.js'
import ProfileAvatar from '../common/ProfileAvatar.jsx'

export default function ChatSidebar({ conversations, profiles, onlineUserIds, activeId, loading, error, onDismissError, onSelectConversation, onSelectUser }) {
  const { user } = useChat()
  return (
    <aside className="chat-sidebar" aria-label="Conversations">
      <div className="chat-sidebar-heading">
        <div><span className="chat-sidebar-kicker">GATHER MESSAGES</span><h1>Inbox</h1></div>
        <span className="chat-inbox-count" aria-label={`${conversations.length} conversations`}>{conversations.length}</span>
      </div>
      <UserSearch onSelectUser={onSelectUser} />
      <Toast message={error} onDismiss={onDismissError} />
      <div className="chat-conversation-heading"><span>Messages</span><span>{conversations.length}</span></div>
      <div className="chat-conversation-list">
        {loading ? <Loader label="Loading conversations" /> : conversations.length ? conversations.map((conversation) => {
          const partnerId = conversation.participants.find((id) => id !== user.$id)
          return <ConversationItem key={conversation.$id} conversation={conversation} profile={profiles[partnerId]} online={onlineUserIds?.has(partnerId)} selected={activeId === conversation.$id} onClick={() => onSelectConversation(conversation.$id)} />
        }) : <div className="chat-no-conversations"><span><FiMessageSquare aria-hidden="true" /></span><strong>No conversations yet</strong><p>Find a member and send a friend request. You can chat after they accept.</p></div>}
      </div>
      <div className="chat-sidebar-footer"><ProfileAvatar className="chat-avatar" name={user.name || user.email || 'U'} avatarFileId={profiles[user.$id]?.avatarFileId} /><span><strong>{user.name || user.email}</strong><small>Signed in to Gather</small></span><span className="chat-you-tag">YOU</span></div>
    </aside>
  )
}
