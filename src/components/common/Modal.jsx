import { useEffect, useRef } from 'react'
import { FiX } from 'react-icons/fi'

export default function Modal({ title, children, onClose }) {
  const dialogRef = useRef(null)
  useEffect(() => {
    dialogRef.current?.focus()
    function onKeyDown(event) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div className="chat-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="chat-modal" role="dialog" aria-modal="true" aria-labelledby="chat-modal-title" tabIndex={-1} ref={dialogRef}>
        <header><h2 id="chat-modal-title">{title}</h2><button type="button" onClick={onClose} aria-label="Close dialog"><FiX /></button></header>
        {children}
      </section>
    </div>
  )
}
