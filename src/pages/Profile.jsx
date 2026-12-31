import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { FiArrowLeft, FiCheck, FiClock, FiMessageCircle, FiUserPlus, FiX } from 'react-icons/fi'
import { getOrCreateConversation, getProfile } from '../services/chat/conversationService.js'
import {
  cancelFriendRequest, getRelationship, respondToFriendRequest, sendFriendRequest,
} from '../services/chat/friendService.js'
import { listPostsByAuthor } from '../services/profileService.js'
import ProfileAvatar from '../components/common/ProfileAvatar.jsx'
import './Profiles.css'

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

export default function Profile({ user }) {
  const { userId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [profile, setProfile] = useState(null)
  const [relationship, setRelationship] = useState({ status: 'none', request: null })
  const [posts, setPosts] = useState([])
  const [loadedUserId, setLoadedUserId] = useState('')
  const loading = loadedUserId !== userId
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const isOwnProfile = user?.$id === userId
  const fallbackName = location.state?.displayName || 'Gather member'

  const refresh = useCallback(async () => {
    const [profileResult, postsResult, relationshipResult] = await Promise.allSettled([
      getProfile(userId),
      listPostsByAuthor(userId),
      isOwnProfile ? Promise.resolve({ status: 'self', request: null }) : getRelationship(userId),
    ])
    const errors = []
    if (profileResult.status === 'fulfilled') setProfile(profileResult.value)
    else errors.push(`Profile: ${profileResult.reason?.message || 'could not load.'}`)
    if (postsResult.status === 'fulfilled') setPosts(postsResult.value)
    else errors.push(`Posts: ${postsResult.reason?.message || 'could not load.'}`)
    if (relationshipResult.status === 'fulfilled') setRelationship(relationshipResult.value)
    else errors.push(`Friend requests: ${relationshipResult.reason?.message || 'could not load.'}`)
    setError(errors.join(' '))
  }, [isOwnProfile, userId])

  useEffect(() => {
    let cancelled = false
    Promise.allSettled([
      getProfile(userId),
      listPostsByAuthor(userId),
      isOwnProfile ? Promise.resolve({ status: 'self', request: null }) : getRelationship(userId),
    ]).then(([profileResult, postsResult, relationshipResult]) => {
      if (cancelled) return
      const errors = []
      if (profileResult.status === 'fulfilled') setProfile(profileResult.value)
      else errors.push(`Profile: ${profileResult.reason?.message || 'could not load.'}`)
      if (postsResult.status === 'fulfilled') setPosts(postsResult.value)
      else errors.push(`Posts: ${postsResult.reason?.message || 'could not load.'}`)
      if (relationshipResult.status === 'fulfilled') setRelationship(relationshipResult.value)
      else errors.push(`Friend requests: ${relationshipResult.reason?.message || 'could not load.'}`)
      setError(errors.join(' '))
    }).finally(() => {
      if (!cancelled) setLoadedUserId(userId)
    })
    return () => { cancelled = true }
  }, [isOwnProfile, user, userId])

  async function runRelationshipAction(action) {
    setBusy(true)
    setError('')
    try {
      await action()
      await refresh()
    } catch (actionError) {
      setError(actionError.message || 'Could not update this friend request.')
    } finally {
      setBusy(false)
    }
  }

  async function openChat() {
    if (!profile) return
    setBusy(true)
    setError('')
    try {
      const conversation = await getOrCreateConversation(user, profile)
      navigate(`/chat?conversationId=${encodeURIComponent(conversation.$id)}`)
    } catch (chatError) {
      setError(chatError.message || 'Could not open this conversation.')
    } finally {
      setBusy(false)
    }
  }

  const displayName = profile?.displayName || fallbackName

  return (
    <section className="profile-page" aria-labelledby="profile-title">
      <Link className="profile-back-link" to="/"><FiArrowLeft aria-hidden="true" /> Back to posts</Link>
      {loading ? <p className="profile-status" role="status">Loading profile…</p> : <>
        <header className="profile-card">
          <ProfileAvatar className="profile-avatar" name={displayName} avatarFileId={profile?.avatarFileId} />
          <div className="profile-card-copy">
            <span className="profile-kicker">GATHER MEMBER</span>
            <h1 id="profile-title">{displayName}</h1>
            {isOwnProfile && <p>This is how other members see your profile.</p>}
          </div>
          <div className="profile-actions">
            {isOwnProfile ? <Link className="profile-action secondary" to="/auth">Edit profile</Link> : <>
              {relationship.status === 'none' && <button className="profile-action primary" type="button" disabled={busy || !profile} onClick={() => runRelationshipAction(() => sendFriendRequest(userId))}><FiUserPlus aria-hidden="true" />{busy ? 'Sending…' : 'Add friend'}</button>}
              {relationship.status === 'outgoing' && <button className="profile-action secondary" type="button" disabled={busy} onClick={() => runRelationshipAction(() => cancelFriendRequest(relationship.request.$id))}><FiClock aria-hidden="true" />{busy ? 'Updating…' : 'Request sent · Cancel'}</button>}
              {relationship.status === 'incoming' && <div className="profile-request-actions">
                <button className="profile-action primary" type="button" disabled={busy} onClick={() => runRelationshipAction(() => respondToFriendRequest(relationship.request.$id, 'accepted'))}><FiCheck aria-hidden="true" />Accept request</button>
                <button className="profile-action secondary" type="button" disabled={busy} onClick={() => runRelationshipAction(() => respondToFriendRequest(relationship.request.$id, 'declined'))}><FiX aria-hidden="true" />Decline</button>
              </div>}
              {relationship.status === 'friends' && <button className="profile-action primary" type="button" disabled={busy} onClick={openChat}><FiMessageCircle aria-hidden="true" />Message</button>}
            </>}
          </div>
        </header>

        {error && <p className="profile-error" role="alert">{error}</p>}
        {!profile && !isOwnProfile && !error && <p className="profile-error" role="status">This member’s profile is not available yet.</p>}
        <section className="profile-posts" aria-labelledby="profile-posts-title">
          <div className="profile-section-heading"><div><span className="profile-kicker">FROM THE COMMUNITY</span><h2 id="profile-posts-title">Posts by {displayName}</h2></div><span>{posts.length}</span></div>
          {posts.length ? posts.map((post) => (
            <article className="profile-post" key={post.$id}>
              <time dateTime={post.$createdAt}>{formatDate(post.$createdAt)}</time>
              <h3>{post.title}</h3>
              <p>{post.body}</p>
              {post.attachmentName && <span className="profile-post-attachment">{post.attachmentName}</span>}
            </article>
          )) : <p className="profile-empty">No public posts yet.</p>}
        </section>
      </>}
    </section>
  )
}
