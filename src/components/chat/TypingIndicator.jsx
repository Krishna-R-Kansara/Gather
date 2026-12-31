export default function TypingIndicator({ name, visible, className = 'chat-typing' }) {
  if (!visible) return null
  return (
    <div className={className} role="status" aria-live="polite">
      <span className="chat-typing-dots" aria-hidden="true"><i /><i /><i /></span>
      <span>{name} is typing</span>
    </div>
  )
}
