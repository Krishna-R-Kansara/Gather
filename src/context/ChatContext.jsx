import { ChatDataContext } from './chatContext.js'

export function ChatProvider({ user, children }) {
  return <ChatDataContext.Provider value={{ user }}>{children}</ChatDataContext.Provider>
}
