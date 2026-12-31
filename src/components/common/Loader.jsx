export default function Loader({ label = 'Loading', compact = false }) {
  return (
    <div className={`chat-loader${compact ? ' is-compact' : ''}`} role="status">
      <span className="chat-loader-dots" aria-hidden="true"><i /><i /><i /></span>
      <span>{label}</span>
    </div>
  )
}
