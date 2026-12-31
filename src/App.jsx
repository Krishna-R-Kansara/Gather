import { useEffect, useMemo, useState } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { ID } from 'appwrite'
import { FiArrowRight, FiCheck, FiCloud, FiLogOut, FiMessageCircle, FiMoon, FiPaperclip, FiPlus, FiShield, FiSun, FiTrash2, FiUser, FiX } from 'react-icons/fi'
import { account, appwriteBucketId, appwriteConfigured, storage } from './appwrite.js'
import Posts from './Posts.jsx'
import Chat from './pages/Chat.jsx'
import Friends from './pages/Friends.jsx'
import Profile from './pages/Profile.jsx'
import AccountSettings from './components/account/AccountSettings.jsx'
import { ensureOwnProfile } from './services/chat/conversationService.js'
import './App.css'

const STORAGE_KEY = 'donezo-tasks'
const filters = ['All', 'Active', 'Completed']
const priorities = ['Low', 'Medium', 'High']

function syncPublicProfile(user, onError) {
  return ensureOwnProfile(user)
    .then(() => onError(null))
    .catch((error) => onError({ userId: user.$id, message: error.message || 'Could not set up your public profile.' }))
}

function getUploadErrorMessage(error) {
  if (error?.code === 401) {return 'Your Appwrite session is no longer valid. Sign out, sign in again, and retry the upload.'
  }
  if (error?.code === 403) {
    return 'Appwrite denied this upload. In Storage → your bucket → Security, grant authenticated Users the Create permission.'
  }
  if (error?.code === 404) {
    return 'Appwrite could not find this storage bucket. Check VITE_APPWRITE_BUCKET_ID in .env and restart the dev server.'
  }
  if (error?.code === 413) {
    return 'This file is larger than the maximum file size configured for the Appwrite bucket.'
  }
  return `${error?.message || 'The file could not be uploaded.'}${error?.code ? ` (Appwrite status ${error.code})` : ''}`
}

function readTasks(storageKey) {
  try {
    const savedTasks = localStorage.getItem(storageKey)
    return savedTasks ? JSON.parse(savedTasks).map((task) => ({ ...task, priority: priorities.includes(task.priority) ? task.priority : 'Medium' })) : []
  } catch {
    return []
  }
}

function TodoPage({ user }) {
  const storageKey = `${STORAGE_KEY}-${user.$id}`
  const [tasks, setTasks] = useState(() => readTasks(storageKey))
  const [taskText, setTaskText] = useState('')
  const [taskPriority, setTaskPriority] = useState('Medium')
  const [attachment, setAttachment] = useState(null)
  const [activeFilter, setActiveFilter] = useState('All')
  const [isUploading, setIsUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(tasks))
  }, [storageKey, tasks])

  const visibleTasks = useMemo(() => {
    if (activeFilter === 'Active') return tasks.filter((task) => !task.completed)
    if (activeFilter === 'Completed') return tasks.filter((task) => task.completed)
    return tasks
  }, [activeFilter, tasks])

  const remainingCount = tasks.filter((task) => !task.completed).length

  async function addTask(event) {
    event.preventDefault()
    const title = taskText.trim()
    if (!title) return

    if (attachment && !user) {
      setErrorMessage('Sign in or create an account before uploading a file.')
      return
    }

    if (attachment && !appwriteConfigured) {
      setErrorMessage('Add your Appwrite endpoint, project ID, and bucket ID to the .env file to upload attachments.')
      return
    }

    setIsUploading(true)
    setUploadProgress(0)
    setErrorMessage('')
    let uploadedAttachment
    try {
      if (attachment) {
        const uploadedFile = await storage.createFile({
          bucketId: appwriteBucketId,
          fileId: ID.unique(),
          file: attachment,
          onProgress: ({ progress }) => setUploadProgress(Math.min(100, Math.max(0, progress))),
        })
        uploadedAttachment = {
          id: uploadedFile.$id,
          name: uploadedFile.name,
          size: uploadedFile.sizeOriginal,
          mimeType: uploadedFile.mimeType,
        }
      }
    } catch (error) {
      setErrorMessage(getUploadErrorMessage(error))
      setIsUploading(false)
      return
    }

    setTasks((currentTasks) => [
      { id: crypto.randomUUID(), title, completed: false, priority: taskPriority, attachment: uploadedAttachment },
      ...currentTasks,
    ])
    setTaskText('')
    setTaskPriority('Medium')
    setAttachment(null)
    setUploadProgress(0)
    setIsUploading(false)
  }

  function toggleTask(taskId) {
    setTasks((currentTasks) =>
      currentTasks.map((task) =>
        task.id === taskId ? { ...task, completed: !task.completed } : task,
      ),
    )
  }

  function updateTaskPriority(taskId, priority) {
    setTasks((currentTasks) => currentTasks.map((task) => task.id === taskId ? { ...task, priority } : task))
  }

  function deleteTask(taskId) {
    const task = tasks.find((currentTask) => currentTask.id === taskId)
    setTasks((currentTasks) => currentTasks.filter((task) => task.id !== taskId))
    if (task?.attachment?.id && storage) {
      storage.deleteFile({ bucketId: appwriteBucketId, fileId: task.attachment.id }).catch(() => {
        setErrorMessage('Task deleted, but its Appwrite attachment could not be removed.')
      })
    }
  }

  function clearCompleted() {
    const completedTasks = tasks.filter((task) => task.completed)
    setTasks((currentTasks) => currentTasks.filter((task) => !task.completed))
    completedTasks.forEach((task) => {
      if (task.attachment?.id && storage) {
        storage.deleteFile({ bucketId: appwriteBucketId, fileId: task.attachment.id }).catch(() => {
          setErrorMessage('Completed tasks were cleared, but an Appwrite attachment could not be removed.')
        })
      }
    })
  }

  return (
    <section className="todo-card" aria-labelledby="page-title">
      <div className="intro">
        <div className="eyebrow"><span /> YOUR DAILY SPACE</div>
        <h1 id="page-title">Make room for<br /><span>what matters.</span></h1>
        <p>A clear list makes a calmer mind. Start with one thing.</p>
      </div>

      <form className="add-form" onSubmit={addTask}>
        <label className="sr-only" htmlFor="new-task">Add a task</label>
        <input
          id="new-task"
          value={taskText}
          onChange={(event) => setTaskText(event.target.value)}
          placeholder="What needs doing?"
          maxLength={120}
        />
        <label className="sr-only" htmlFor="new-task-priority">Task priority</label>
        <select id="new-task-priority" className="priority-select" value={taskPriority} onChange={(event) => setTaskPriority(event.target.value)}>
          {priorities.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
        </select>
        <label className={`attach-button ${attachment ? 'has-attachment' : ''}`} htmlFor="task-attachment" title="Attach a file">
          <FiPaperclip aria-hidden="true" />
          <span>{attachment ? 'File ready' : 'Attach file'}</span>
        </label>
        <input
          className="sr-only"
          id="task-attachment"
          type="file"
          onChange={(event) => {
            setAttachment(event.target.files?.[0] ?? null)
            setUploadProgress(0)
            setErrorMessage('')
            event.target.value = ''
          }}
        />
        <button className="add-button" type="submit" aria-label="Add task" disabled={!taskText.trim() || isUploading}>
          <FiPlus aria-hidden="true" />
          <span>{isUploading ? 'Uploading…' : 'Add task'}</span>
        </button>
      </form>

      {attachment && (
        <div className="attachment-preview">
          <FiPaperclip aria-hidden="true" />
          <span>{attachment.name}</span>
          <span className="upload-progress-label" aria-live="polite">
            {isUploading ? `${Math.round(uploadProgress)}%` : 'Ready'}
          </span>
          {!isUploading && <button type="button" aria-label="Remove attachment" onClick={() => { setAttachment(null); setUploadProgress(0) }}><FiX aria-hidden="true" /></button>}
          <div
            className="upload-progress-track"
            role="progressbar"
            aria-label={`File upload progress: ${Math.round(uploadProgress)} percent`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(uploadProgress)}
          >
            <span style={{ width: `${uploadProgress}%` }} />
          </div>
        </div>
      )}
      {errorMessage && <p className="form-error" role="alert">{errorMessage}</p>}

      <div className="list-heading">
        <div>
          <h2>Your tasks</h2>
          <p>{remainingCount === 0 ? 'All clear. Enjoy the breathing room.' : `${remainingCount} ${remainingCount === 1 ? 'thing' : 'things'} left to do`}</p>
        </div>
        <div className="filters" role="group" aria-label="Filter tasks">
          {filters.map((filter) => (
            <button
              className={`filter-button ${activeFilter === filter ? 'selected' : ''}`}
              key={filter}
              type="button"
              aria-pressed={activeFilter === filter}
              onClick={() => setActiveFilter(filter)}
            >
              {filter}
            </button>
          ))}
        </div>
      </div>

      {visibleTasks.length > 0 ? (
        <ul className="task-list">
          {visibleTasks.map((task) => (
            <li className={`task-row ${task.completed ? 'is-complete' : ''}`} key={task.id}>
              <button
                className="task-check"
                type="button"
                aria-label={`${task.completed ? 'Mark' : 'Complete'} “${task.title}”`}
                aria-pressed={task.completed}
                onClick={() => toggleTask(task.id)}
              >
                {task.completed && <FiCheck aria-hidden="true" />}
              </button>
              <span className="task-title">{task.title}</span>
              <label className="sr-only" htmlFor={`priority-${task.id}`}>Priority for {task.title}</label>
              <select
                id={`priority-${task.id}`}
                className={`task-priority priority-${task.priority.toLowerCase()}`}
                value={task.priority}
                onChange={(event) => updateTaskPriority(task.id, event.target.value)}
                aria-label={`Priority for ${task.title}`}
              >
                {priorities.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
              </select>
              {task.attachment && (
                <a
                  className="task-attachment"
                  href={storage && appwriteBucketId ? storage.getFileView(appwriteBucketId, task.attachment.id) : undefined}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Open attachment ${task.attachment.name}`}
                  title={task.attachment.name}
                >
                  <FiPaperclip aria-hidden="true" />
                  <span>{task.attachment.name}</span>
                </a>
              )}
              <button
                className="delete-button"
                type="button"
                aria-label={`Delete “${task.title}”`}
                onClick={() => deleteTask(task.id)}>
                <FiTrash2 aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty-state">
          <span className="empty-icon"><FiCheck aria-hidden="true" /></span>
          <strong>{tasks.length === 0 ? 'A fresh start.' : `No ${activeFilter.toLowerCase()} tasks.`}</strong>
          <p>{tasks.length === 0 ? 'Add a task above and make today count.' : 'Try another filter or add a new task.'}</p>
        </div>
      )}

      <footer className="list-footer">
        <span>{tasks.length} {tasks.length === 1 ? 'task' : 'tasks'} total</span>
        <button type="button" className="clear-button" onClick={clearCompleted} disabled={!tasks.some((task) => task.completed)}>
          Clear completed
        </button>
      </footer>
    </section>
  )
}

function LandingPage({ user }) {
  const startPath = user ? '/tasks' : '/signup'

  return (
    <section className="landing-page" aria-labelledby="landing-title">
      <div className="landing-copy">
        <div className="eyebrow"><span /> A CLEARER DAY STARTS HERE</div>
        <h1 id="landing-title">Your day,<br />with a little <span>more done.</span></h1>
        <p className="landing-description">A simple, thoughtful place for the things you want to get done. Make a list, take it one step at a time, and keep your focus on what matters.</p>
        <div className="landing-actions">
          <NavLink className="landing-cta" to={startPath}>
            {user ? 'Open my tasks' : 'Create your free account'} <FiArrowRight aria-hidden="true" />
          </NavLink>
          {!user && <NavLink className="landing-signin" to="/auth">Already have an account? Sign in</NavLink>}
        </div>
        <div className="landing-benefits" aria-label="App features">
          <div><span><FiCheck aria-hidden="true" /></span><p><strong>Keep it simple</strong><br />A focused list, without the noise.</p></div>
          <div><span><FiCloud aria-hidden="true" /></span><p><strong>Your files, attached</strong><br />Add helpful files to any task.</p></div>
          <div><span><FiShield aria-hidden="true" /></span><p><strong>Your own space</strong><br />Sign in to see your personal list.</p></div>
        </div>
      </div>

      <div className="landing-preview" aria-label="Preview of the Donezo task list">
        <div className="preview-window">
          <div className="preview-topline"><span className="preview-logo"><FiCheck aria-hidden="true" /></span><span>today’s focus</span><span className="preview-dots">•••</span></div>
          <p className="preview-date">A LITTLE AT A TIME</p>
          <h2>Make today count.</h2>
          <p className="preview-subtitle">Three small steps are still progress.</p>
          <div className="preview-progress"><span /></div>
          <div className="preview-task done"><span className="preview-check"><FiCheck aria-hidden="true" /></span><span>Plan the week ahead</span></div>
          <div className="preview-task"><span className="preview-check" /><span>Send the project update</span></div>
          <div className="preview-task"><span className="preview-check" /><span>Take a proper lunch break</span></div>
          <div className="preview-add"><FiPlus aria-hidden="true" /> Add one more thing</div>
        </div>
        <div className="preview-note"><span><FiCheck aria-hidden="true" /></span> Progress, at your pace.</div>
      </div>
    </section>
  )
}

function AboutPage() {
  return (
    <section className="todo-card info-card" aria-labelledby="about-title">
      <div className="eyebrow"><span /> ABOUT GATHER</div>
      <h1 id="about-title">A place to<br /><span>share openly.</span></h1>
      <p>Gather is a community space for everyday stories, ideas, and conversations. Posts are at the heart of the experience, with a simple task list available when you need it.</p>
      <ul className="about-points">
        <li><span><FiCheck aria-hidden="true" /></span>Share posts and attachments with the community.</li>
        <li><span><FiCheck aria-hidden="true" /></span>Like and comment on posts from other members.</li>
        <li><span><FiCheck aria-hidden="true" /></span>Message community members in real time.</li>
        <li><span><FiCheck aria-hidden="true" /></span>Keep a personal task list alongside the feed.</li>
      </ul>
      <NavLink className="back-link" to="/">Back to your tasks <span aria-hidden="true">→</span></NavLink>
    </section>
  )
}

function NotFoundPage() {
  return (
    <section className="todo-card info-card not-found" aria-labelledby="not-found-title">
      <div className="eyebrow"><span /> PAGE NOT FOUND</div>
      <h1 id="not-found-title">This page took<br /><span>a wrong turn.</span></h1>
      <p>The page you’re looking for isn’t here.</p>
      <NavLink className="back-link" to="/">Return to your tasks <span aria-hidden="true">→</span></NavLink>
    </section>
  )
}

function AuthPage({ user, onAuthenticated, onProfileSyncError }) {
  const navigate = useNavigate()
  const location = useLocation()
  const mode = location.pathname === '/signup' ? 'signup' : 'signin'
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    if (!account) {
      setErrorMessage('Add your Appwrite endpoint and project ID to .env, then restart the dev server.')
      return
    }

    setIsSubmitting(true)
    setErrorMessage('')
    try {
      if (mode === 'signup') {
        await account.create({ userId: ID.unique(), email, password, name: name.trim() })
      }
      await account.createEmailPasswordSession({ email, password })
      const signedInUser = await account.get()
      onAuthenticated(signedInUser)
      syncPublicProfile(signedInUser, onProfileSyncError)
      navigate(location.state?.from?.pathname || '/tasks', { replace: true })
    } catch (error) {
      setErrorMessage(error.message || 'Authentication failed. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (user) return <AccountSettings user={user} onUpdated={(updatedUser) => {
    onAuthenticated(updatedUser)
    syncPublicProfile(updatedUser, onProfileSyncError)
  }} />

  return (
    <section className="todo-card auth-card" aria-labelledby="auth-title">
      <div className="eyebrow"><span /> YOUR GATHER ACCOUNT</div>
      <h1 id="auth-title">{mode === 'signin' ? <>Welcome <span>back.</span></> : <>A fresh <span>start.</span></>}</h1>
      <p>{mode === 'signin' ? 'Sign in to start conversations and manage your personal task list.' : 'Create an account to join the Gather community and start conversations.'}</p>

      <form className="auth-form" onSubmit={handleSubmit}>
        {mode === 'signup' && (
          <label>
            Name
            <input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} maxLength={128} required />
          </label>
        )}
        <label>
          Email
          <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </label>
        <label>
          Password
          <input type="password" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} required />
        </label>
        {errorMessage && <p className="form-error" role="alert">{errorMessage}</p>}
        <button className="auth-submit" type="submit" disabled={isSubmitting}>
          <FiUser aria-hidden="true" />
          {isSubmitting ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
        </button>
      </form>

      <p className="auth-switch">
        {mode === 'signin' ? 'New to Gather?' : 'Already have an account?'}{' '}
        <button type="button" onClick={() => { setErrorMessage(''); navigate(mode === 'signin' ? '/signup' : '/auth') }}>
          {mode === 'signin' ? 'Create an account' : 'Sign in'}
        </button>
      </p>
    </section>
  )
}

function RequireAuth({ user, authReady, children }) {
  const location = useLocation()

  if (!authReady) {
    return <div className="todo-card auth-loading" role="status">Checking your session…</div>
  }

  if (!user) {
    return <Navigate to="/auth" replace state={{ from: location }} />
  }

  return children
}

function App() {
  const location = useLocation()
  const [user, setUser] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  const [profileSyncError, setProfileSyncError] = useState(null)
  const [isDark, setIsDark] = useState(() => {
    const savedTheme = localStorage.getItem('donezo-theme')
    return savedTheme ? savedTheme === 'dark' : true
  })

  useEffect(() => {
    const theme = isDark ? 'dark' : 'light'
    document.documentElement.dataset.theme = theme
    localStorage.setItem('donezo-theme', theme)
  }, [isDark])

  useEffect(() => {
    if (!account) {
      setAuthReady(true)
      return
    }
    account.get().then((signedInUser) => {
      setUser(signedInUser)
      syncPublicProfile(signedInUser, setProfileSyncError)
    }).catch(() => setUser(null)).finally(() => setAuthReady(true))
  }, [])

  async function signOut() {
    try {
      await account?.deleteSession({ sessionId: 'current' })
      setUser(null)
    } catch {
      // Keep the current account visible if Appwrite could not end the session.
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <NavLink className="brand" to="/" aria-label="Gather home">
          <span className="brand-mark"><FiMessageCircle aria-hidden="true" /></span>
          Gather<span className="brand-period">.</span>
        </NavLink>
        <nav className="main-nav" aria-label="Main navigation">
          <NavLink to="/tasks">Tasks</NavLink>
          <NavLink to="/">Posts</NavLink>
          {user && <NavLink to="/friends">Friends</NavLink>}
          <NavLink to="/about">About</NavLink>
          <NavLink
            className="account-nav-link"
            to="/auth"
            aria-label={user ? 'Account' : 'Sign in'}
            title={user ? 'Account' : 'Sign in'}
          >
            <FiUser aria-hidden="true" />
          </NavLink>
          {!user && <NavLink className="nav-signup" to="/signup">Sign up</NavLink>}
          {user && (
            <button className="signout-button" type="button" onClick={signOut} aria-label="Sign out" title={`Sign out ${user.email}`}>
              <FiLogOut aria-hidden="true" />
            </button>
          )}
          <button
            className="theme-toggle"
            type="button"
            aria-label={`Switch to ${isDark ? 'light' : 'dark'} mode`}
            title={`Switch to ${isDark ? 'light' : 'dark'} mode`}
            onClick={() => setIsDark((currentTheme) => !currentTheme)}
          >
            {isDark ? <FiSun aria-hidden="true" /> : <FiMoon aria-hidden="true" />}
          </button>
        </nav>
      </header>

      <Routes>
        <Route path="/" element={<Posts user={user} />} />
        <Route path="/tasks" element={<RequireAuth user={user} authReady={authReady}><TodoPage user={user} /></RequireAuth>} />
        <Route path="/blogs" element={<Navigate to="/" replace />} />
        <Route path="/chat" element={<RequireAuth user={user} authReady={authReady}><Chat user={user} authReady={authReady} /></RequireAuth>} />
        <Route path="/friends" element={<RequireAuth user={user} authReady={authReady}><Friends user={user} /></RequireAuth>} />
        <Route path="/profile/:userId" element={<RequireAuth user={user} authReady={authReady}><Profile user={user} /></RequireAuth>} />
        <Route path="/about" element={<RequireAuth user={user} authReady={authReady}><AboutPage /></RequireAuth>} />
        <Route path="/auth" element={authReady ? <AuthPage user={user} onAuthenticated={setUser} onProfileSyncError={setProfileSyncError} /> : <div className="todo-card auth-loading" role="status">Checking your session…</div>} />
        <Route path="/signup" element={authReady ? <AuthPage user={user} onAuthenticated={setUser} onProfileSyncError={setProfileSyncError} /> : <div className="todo-card auth-loading" role="status">Checking your session…</div>} />
        <Route path="*" element={<RequireAuth user={user} authReady={authReady}><NotFoundPage /></RequireAuth>} />
      </Routes>

      {profileSyncError && user && profileSyncError.userId === user.$id && <p className="profile-error" role="alert">Your profile could not be synced for member search and friend requests: {profileSyncError.message}</p>}
      {location.pathname !== '/chat' && (
        <NavLink className="chat-fab" to="/chat" aria-label="Open chat" title="Chat">
          <FiMessageCircle aria-hidden="true" />
          <span>Chat</span>
        </NavLink>
      )}
      <p className="page-footnote">A little space for what’s on your mind.</p>
    </main>
  )
}

export default App
