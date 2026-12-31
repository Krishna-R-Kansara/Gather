import { FiX } from 'react-icons/fi'

export default function Toast({ message, onDismiss, tone = 'error' }) {
  if (!message) return null
  return (
    <div className={`chat-toast is-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <span>{message}</span>
      {onDismiss && <button type="button" onClick={onDismiss} aria-label="Dismiss message"><FiX /></button>}
    </div>
  )
}
