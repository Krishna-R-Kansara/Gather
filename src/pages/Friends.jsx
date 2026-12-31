import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FiCheck, FiChevronDown, FiMessageCircle, FiUsers, FiX } from 'react-icons/fi'
import { getOrCreateConversation, getProfiles } from '../services/chat/conversationService.js'
import {
  cancelFriendRequest, listFriendRequests, respondToFriendRequest,
} from '../services/chat/friendService.js'
import ProfileAvatar from '../components/common/ProfileAvatar.jsx'
import './Profiles.css'

function profileLink(userId, profiles, children) {
  return <Link className="friend-profile-link" to={`/profile/${encodeURIComponent(userId)}`}>{children || profiles[userId]?.displayName || 'Gather member'}</Link>
}

async function loadFriendData(userId) {
  const requests = await listFriendRequests()
  const ids = [...new Set([
    ...requests.incoming.map((request) => request.requesterId),
    ...requests.outgoing.map((request) => request.recipientId),
    ...requests.friends.map((request) => request.requesterId === userId ? request.recipientId : request.requesterId),
  ])]
  const profileRows = await getProfiles(ids)
  return { requests, profiles: Object.fromEntries(profileRows.map((profile) => [profile.userId, profile])) }
}

function RequestList({ title, count, requests, children, emptyMessage }) {
  return (
    <details className="friends-dropdown">
      <summary>
        <span>{title}</span>
        <span className="friends-dropdown-count">{count}</span>
        <FiChevronDown className="friends-dropdown-chevron" aria-hidden="true" />
      </summary>
      <div className="friends-dropdown-list">
        {requests.length ? children : <p className="friends-dropdown-empty">{emptyMessage}</p>}
      </div>
    </details>
  )
}

export default function Friends({ user }) {
  const navigate = useNavigate()
  const [requests, setRequests] = useState({ incoming: [], outgoing: [], friends: [] })
  const [profiles, setProfiles] = useState({})
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    try {
      const nextData = await loadFriendData(user.$id)
      setRequests(nextData.requests)
      setProfiles(nextData.profiles)
      setError('')
    } catch (loadError) {
      setError(loadError.message || 'Could not load your friends and requests.')
    } finally {
      setLoading(false)
    }
  }, [user.$id])

  useEffect(() => {
    let cancelled = false
    loadFriendData(user.$id).then((nextData) => {
      if (cancelled) return
      setRequests(nextData.requests)
      setProfiles(nextData.profiles)
      setError('')
    }).catch((loadError) => {
      if (!cancelled) setError(loadError.message || 'Could not load your friends and requests.')
    }).finally(() => {
      if (!cancelled) setLoading(false)
    })
    return () => { cancelled = true }
  }, [user.$id])

  async function updateRequest(request, action) {
    setBusyId(request.$id)
    setError('')
    try {
      await action()
      await refresh()
    } catch (actionError) {
      setError(actionError.message || 'Could not update this friend request.')
    } finally {
      setBusyId('')
    }
  }

  async function openChat(friendId, profile, requestId) {
    if (!profile) return
    setBusyId(requestId)
    setError('')
    try {
      const conversation = await getOrCreateConversation(user, profile)
      navigate(`/chat?conversationId=${encodeURIComponent(conversation.$id)}`)
    } catch (chatError) {
      setError(chatError.message || 'Could not open this conversation.')
    } finally {
      setBusyId('')
    }
  }

  return (
    <section className="friends-page" aria-labelledby="friends-title">
      <header className="friends-heading">
        <span className="profile-kicker">YOUR GATHER CIRCLE</span>
        <h1 id="friends-title">Friends & requests</h1>
        <p>Connect first. Chat becomes available after a friend request is accepted.</p>
      </header>
      {error && <p className="profile-error" role="alert">{error}</p>}
      {loading ? <p className="profile-status" role="status">Loading your connections…</p> : <>
        <div className="friends-request-grid">
          <RequestList title="Incoming requests" count={requests.incoming.length} requests={requests.incoming} emptyMessage="No incoming requests.">
            {requests.incoming.map((request) => {
              const profile = profiles[request.requesterId]
              return (
                <article className="friend-row" key={request.$id}>
                  <Link className="friend-avatar-link" to={`/profile/${encodeURIComponent(request.requesterId)}`} aria-label={`View ${profile?.displayName || 'Gather member'}'s profile`}>
                    <ProfileAvatar className="friend-avatar" name={profile?.displayName} avatarFileId={profile?.avatarFileId} />
                  </Link>
                  <div className="friend-row-copy">{profileLink(request.requesterId, profiles)}</div>
                  <div className="friend-row-actions">
                    <button className="friend-icon-action accept" type="button" disabled={busyId === request.$id} onClick={() => updateRequest(request, () => respondToFriendRequest(request.$id, 'accepted'))} aria-label={`Accept request from ${profile?.displayName || 'Gather member'}`} title="Accept"><FiCheck aria-hidden="true" /></button>
                    <button className="friend-icon-action reject" type="button" disabled={busyId === request.$id} onClick={() => updateRequest(request, () => respondToFriendRequest(request.$id, 'declined'))} aria-label={`Reject request from ${profile?.displayName || 'Gather member'}`} title="Reject"><FiX aria-hidden="true" /></button>
                  </div>
                </article>
              )
            })}
          </RequestList>

          <RequestList title="Pending requests" count={requests.outgoing.length} requests={requests.outgoing} emptyMessage="No pending requests.">
            {requests.outgoing.map((request) => {
              const profile = profiles[request.recipientId]
              return (
                <article className="friend-row" key={request.$id}>
                  <Link className="friend-avatar-link" to={`/profile/${encodeURIComponent(request.recipientId)}`} aria-label={`View ${profile?.displayName || 'Gather member'}'s profile`}>
                    <ProfileAvatar className="friend-avatar" name={profile?.displayName} avatarFileId={profile?.avatarFileId} />
                  </Link>
                  <div className="friend-row-copy">{profileLink(request.recipientId, profiles)}</div>
                  <div className="friend-row-actions">
                    <button className="friend-icon-action reject" type="button" disabled={busyId === request.$id} onClick={() => updateRequest(request, () => cancelFriendRequest(request.$id))} aria-label={`Cancel request to ${profile?.displayName || 'Gather member'}`} title="Cancel request"><FiX aria-hidden="true" /></button>
                  </div>
                </article>
              )
            })}
          </RequestList>
        </div>

        <section className="friends-section" aria-labelledby="friends-list-title">
          <div className="profile-section-heading"><div><span className="profile-kicker"><FiUsers aria-hidden="true" /> YOUR CONNECTIONS</span><h2 id="friends-list-title">Friends</h2></div><span>{requests.friends.length}</span></div>
          {requests.friends.length ? requests.friends.map((request) => {
            const friendId = request.requesterId === user.$id ? request.recipientId : request.requesterId
            const profile = profiles[friendId]
            return <article className="friend-row" key={request.$id}>
              <ProfileAvatar className="friend-avatar" name={profile?.displayName} avatarFileId={profile?.avatarFileId} />
              <div className="friend-row-copy">{profileLink(friendId, profiles)}<small>Friend</small></div>
              <button className="profile-action primary" type="button" disabled={busyId === request.$id || !profile} onClick={() => openChat(friendId, profile, request.$id)}><FiMessageCircle aria-hidden="true" />{busyId === request.$id ? 'Opening…' : 'Chat'}</button>
            </article>
          }) : <p className="profile-empty">Accepted connections will appear here.</p>}
        </section>
      </>}
    </section>
  )
}
