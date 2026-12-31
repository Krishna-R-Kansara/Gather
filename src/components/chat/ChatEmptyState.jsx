import { FiMessageCircle, FiStar } from 'react-icons/fi'

export default function ChatEmptyState() {
  return (
    <section className="chat-empty-state" aria-labelledby="chat-empty-title">
      <div className="chat-empty-art" aria-hidden="true"><span className="chat-empty-orbit orbit-one" /><span className="chat-empty-orbit orbit-two" /><span className="chat-empty-bubble bubble-one"><FiMessageCircle /></span><span className="chat-empty-bubble bubble-two"><FiStar /></span><span className="chat-empty-core"><FiMessageCircle /></span></div>
      <span className="chat-empty-kicker">A LITTLE MORE PERSONAL</span>
      <h2 id="chat-empty-title">Good conversations<br /><em>start right here.</em></h2>
      <p>Pick up an accepted friendship, or find a member and send a friend request to start connecting.</p>
    </section>
  )
}
