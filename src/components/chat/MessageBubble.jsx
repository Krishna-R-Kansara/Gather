import useChat from '../../context/useChat.js'
import { appwriteBucketId, storage } from '../../appwrite.js'
import { FiPaperclip } from 'react-icons/fi'

function formatMessageTime(value) {
  return new Date(value).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

export default function MessageBubble({ message }) {
  const { user } = useChat()
  const ownMessage = message.senderId === user.$id
  return (
    <article className={`chat-message${ownMessage ? ' is-own' : ''}`} aria-label={`${ownMessage ? 'You' : message.senderName}, ${formatMessageTime(message.$createdAt)}`}>
      {!ownMessage && <span className="chat-message-avatar" aria-hidden="true">{(message.senderName || 'G').slice(0, 1).toUpperCase()}</span>}
      <div className="chat-message-content">
        {!ownMessage && <strong>{message.senderName}</strong>}
        {message.body && <p>{message.body}</p>}
        {message.attachmentId && storage && appwriteBucketId && <a className="chat-message-attachment" href={storage.getFileDownload({ bucketId: appwriteBucketId, fileId: message.attachmentId })} target="_blank" rel="noreferrer" download={message.attachmentName || true}><FiPaperclip aria-hidden="true" /><span>{message.attachmentName || 'Download attachment'}</span></a>}
        <time dateTime={message.$createdAt}>{formatMessageTime(message.$createdAt)}</time>
      </div>
    </article>
  )
}
