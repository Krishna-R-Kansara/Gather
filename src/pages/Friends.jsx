import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FiCheck, FiClock, FiUserPlus, FiUsers, FiX } from 'react-icons/fi'
import { getProfiles } from '../services/chat/conversationService.js'
import {
  cancelFriendRequest, listFriendRequests, respondToFriendRequest,
} from '../services/chat/friendService.js'
import ProfileAvatar from '../components/common/ProfileAvatar.jsx'
import './Profiles.css'

function profileLink(userId, profiles, children) {
  return <Link className="friend-profile-link" to={`/profile/${encodeURIComponent(userId)}`}>{children || profiles[userId]?.displayName || 'Gather member'}</Link>
}

async function loadFriendData(userId) {
  const requests = await listFriendRequests(userId)
  const ids = [...new Set([
    ...requests.incoming.map((request) => request.requesterId),
    ...requests.outgoing.map((request) => request.recipientId),
    ...requests.friends.map((request) => request.requesterId === userId ? request.recipientId : request.requesterId),
  ])]
  const profileRows = await getProfiles(ids)
  return { requests, profiles: Object.fromEntries(profileRows.map((profile) => [profile.userId, profile])) }
}

export default function Friends({ user }) {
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

  return (
    <section className="friends-page" aria-labelledby="friends-title">
      <header className="friends-heading">
        <span className="profile-kicker">YOUR GATHER CIRCLE</span>
        <h1 id="friends-title">Friends & requests</h1>
        <p>Connect first. Chat becomes available after a friend request is accepted.</p>
      </header>
      {error && <p className="profile-error" role="alert">{error}</p>}
      {loading ? <p className="profile-status" role="status">Loading your connections…</p> : <>
        <section className="friends-section" aria-labelledby="incoming-title">
          <div className="profile-section-heading"><div><span className="profile-kicker">WAITING FOR YOU</span><h2 id="incoming-title">Incoming requests</h2></div><span>{requests.incoming.length}</span></div>
          {requests.incoming.length ? requests.incoming.map((request) => {
            const profile = profiles[request.requesterId]
            return <article className="friend-row" key={request.$id}>
              <ProfileAvatar className="friend-avatar" name={profile?.displayName} avatarFileId={profile?.avatarFileId} />
              <div className="friend-row-copy">{profileLink(request.requesterId, profiles)}<small>Wants to connect with you</small></div>
              <button className="profile-action primary" type="button" disabled={busyId === request.$id} onClick={() => updateRequest(request, () => respondToFriendRequest(request.$id, 'accepted'))}><FiCheck aria-hidden="true" />Accept</button>
              <button className="profile-action secondary compact" type="button" disabled={busyId === request.$id} onClick={() => updateRequest(request, () => respondToFriendRequest(request.$id, 'declined'))} aria-label={`Decline request from ${profile?.displayName || 'Gather member'}`}><FiX aria-hidden="true" /></button>
            </article>
          }) : <p className="profile-empty">No incoming requests.</p>}
        </section>

        <section className="friends-section" aria-labelledby="outgoing-title">
          <div className="profile-section-heading"><div><span className="profile-kicker">SENT BY YOU</span><h2 id="outgoing-title">Pending requests</h2></div><span>{requests.outgoing.length}</span></div>
          {requests.outgoing.length ? requests.outgoing.map((request) => {
            const profile = profiles[request.recipientId]
            return <article className="friend-row" key={request.$id}>
              <ProfileAvatar className="friend-avatar" name={profile?.displayName} avatarFileId={profile?.avatarFileId} />
              <div className="friend-row-copy">{profileLink(request.recipientId, profiles)}<small><FiClock aria-hidden="true" /> Waiting for a response</small></div>
              <button className="profile-action secondary" type="button" disabled={busyId === request.$id} onClick={() => updateRequest(request, () => cancelFriendRequest(request.$id))}><FiX aria-hidden="true" />Cancel</button>
            </article>
          }) : <p className="profile-empty">No pending requests.</p>}
        </section>

        <section className="friends-section" aria-labelledby="friends-list-title">
          <div className="profile-section-heading"><div><span className="profile-kicker"><FiUsers aria-hidden="true" /> YOUR CONNECTIONS</span><h2 id="friends-list-title">Friends</h2></div><span>{requests.friends.length}</span></div>
          {requests.friends.length ? requests.friends.map((request) => {
            const friendId = request.requesterId === user.$id ? request.recipientId : request.requesterId
            const profile = profiles[friendId]
            return <article className="friend-row" key={request.$id}>
              <ProfileAvatar className="friend-avatar" name={profile?.displayName} avatarFileId={profile?.avatarFileId} />
              <div className="friend-row-copy">{profileLink(friendId, profiles)}<small>Friend</small></div>
              <Link className="profile-action primary" to={`/profile/${encodeURIComponent(friendId)}`}><FiUserPlus aria-hidden="true" />View profile</Link>
            </article>
          }) : <p className="profile-empty">Accepted connections will appear here.</p>}
        </section>
      </>}
    </section>
  )
}
