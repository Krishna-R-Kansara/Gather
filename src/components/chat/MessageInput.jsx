import { useRef, useState } from 'react'
import { FiArrowUp, FiPaperclip, FiX } from 'react-icons/fi'
import TypingIndicator from './TypingIndicator.jsx'

export default function MessageInput({ onSend, sending, onTyping, onSendStart, onStopTyping, onSent, peerTyping, peerName }) {
  const [draft, setDraft] = useState('')
  const inputRef = useRef(null)
  const fileInputRef = useRef(null)
  const [file, setFile] = useState(null)

  async function submit(event) {
    event.preventDefault()
    const body = draft.trim()
    if ((!body && !file) || sending) return
    if (file) onStopTyping(true)
    else onSendStart()
    const sent = await onSend(body, file)
    if (sent) {
      setDraft('')
      setFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      onSent()
      inputRef.current?.focus()
    }
  }

  return (
    <form className="chat-message-input" onSubmit={submit}>
      <TypingIndicator className="chat-typing chat-compose-typing" name={peerName} visible={peerTyping} />
      {file && <div className="chat-selected-file"><FiPaperclip aria-hidden="true" /><span title={file.name}>{file.name}</span><button type="button" onClick={() => { setFile(null); if (fileInputRef.current) fileInputRef.current.value = '' }} aria-label="Remove attachment"><FiX /></button></div>}
      <input ref={fileInputRef} className="chat-file-picker" type="file" onChange={(event) => { const selectedFile = event.target.files?.[0] || null; setFile(selectedFile); if (selectedFile) onStopTyping(true) }} />
      <label className="chat-message-compose">
        <button className="chat-attach-button" type="button" onClick={() => fileInputRef.current?.click()} disabled={sending} aria-label="Attach a file"><FiPaperclip /></button>
        <span className="sr-only">Write a message</span>
        <textarea ref={inputRef} rows={1} maxLength={4000} value={draft} onChange={(event) => { setDraft(event.target.value); if (file) onStopTyping(true); else if (event.target.value.trim()) onTyping(); else onStopTyping() }} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form.requestSubmit() } }} placeholder="Write a message..." />
      </label>
      <div className="chat-compose-footer"><span>{sending && file ? 'Uploading and sending…' : 'Enter to send · Shift + Enter for a new line'}</span><button className="chat-send-button" type="submit" disabled={sending || (!draft.trim() && !file)} aria-label="Send message">{sending ? <span className="chat-send-spinner" /> : <FiArrowUp />}</button></div>
    </form>
  )
}
