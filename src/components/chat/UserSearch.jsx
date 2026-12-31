import { useEffect, useState } from 'react'
import { FiChevronDown, FiChevronUp, FiSearch, FiUserPlus } from 'react-icons/fi'
import { searchProfiles } from '../../services/chat/conversationService.js'
import useChat from '../../context/useChat.js'
import Loader from '../common/Loader.jsx'
import Toast from '../common/Toast.jsx'
import ProfileAvatar from '../common/ProfileAvatar.jsx'

export default function UserSearch({ onSelectUser }) {
  const { user } = useChat()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [collapsed, setCollapsed] = useState(false)

  useEffect(() => {
    const term = query.trim()
    if (term.length < 2) return undefined
    let cancelled = false
    const timer = window.setTimeout(async () => {
      setLoading(true)
      setError('')
      try {
        const profiles = await searchProfiles(term, user.$id)
        if (!cancelled) setResults(profiles)
      } catch (searchError) {
        if (!cancelled) {
          const message = searchError.message || ''
          const isNetworkError = searchError instanceof TypeError || /fetch failed|failed to fetch|networkerror/i.test(message)
          setError(isNetworkError
            ? 'Could not reach Appwrite. In your project, open Apps → Add app → Web and add this site’s hostname, then check the browser connection.'
            : message || 'Could not search members.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [query, user.$id])

  return (
    <div className="chat-user-search">
      <label className="chat-search-field">
        <FiSearch aria-hidden="true" />
        <span className="sr-only">Search Gather members</span>
        <input value={query} onChange={(event) => { const value = event.target.value; setQuery(value); setCollapsed(false); if (value.trim().length < 2) { setResults([]); setError('') } }} placeholder="Find a person..." autoComplete="off" />
      </label>
      {query.trim().length > 0 && query.trim().length < 2 && <p className="chat-search-hint">Type at least two characters.</p>}
      {loading && <Loader label="Searching members" compact />}
      <Toast message={error} />
      {!loading && query.trim().length >= 2 && !error && (
        <div className="chat-search-results" role="region" aria-label="Member search results">
          <div className="chat-search-results-heading">
            <span>{results.length ? `${results.length} ${results.length === 1 ? 'member' : 'members'}` : 'No matches'}</span>
            <button
              type="button"
              className="chat-search-collapse"
              aria-label={collapsed ? 'Expand search results' : 'Collapse search results'}
              aria-expanded={!collapsed}
              onClick={() => setCollapsed((value) => !value)}
            >
              {collapsed ? <FiChevronDown aria-hidden="true" /> : <FiChevronUp aria-hidden="true" />}
            </button>
          </div>
          {!collapsed && (results.length ? results.map((profile) => (
            <button key={profile.$id} className="chat-search-result" type="button" onClick={() => onSelectUser(profile)}>
              <ProfileAvatar className="chat-avatar" name={profile.displayName} avatarFileId={profile.avatarFileId} />
              <strong>{profile.displayName}</strong><FiUserPlus aria-hidden="true" />
            </button>
          )) : <p className="chat-search-hint">No members found. Try another name.</p>)}
        </div>
      )}
    </div>
  )
}
