import { useContext } from 'react'
import { ChatDataContext } from './chatContext.js'

export default function useChat() {
  const context = useContext(ChatDataContext)
  if (!context) throw new Error('Chat components must be rendered inside ChatProvider.')
  return context
}
