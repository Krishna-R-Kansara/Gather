import { FiArrowLeft, FiTrash2 } from 'react-icons/fi'
import ProfileAvatar from '../common/ProfileAvatar.jsx'

export default function ChatHeader({ profile, online, onBack, onClear }) {
  const displayName = profile?.displayName || 'Gather member'
  return (
    <header className="chat-window-header">
      <div className="chat-header-person">
        <button className="chat-back-button" type="button" onClick={onBack} aria-label="Back to conversations"><FiArrowLeft /></button>
        <ProfileAvatar className="chat-avatar is-large" name={displayName} avatarFileId={profile?.avatarFileId} online={online} showOnline />
        <div><h2>{displayName}</h2><p><i className={online ? 'is-online' : ''} />{online ? 'Active now' : 'Gather member'}</p></div>
      </div>
      <div className="chat-header-actions">
        <span className="chat-header-note">A private conversation</span>
        <button className="chat-clear-button" type="button" onClick={onClear} aria-label="Clear chat for you" title="Clear chat for you"><FiTrash2 /><span>Clear chat</span></button>
      </div>
    </header>
  )
}
