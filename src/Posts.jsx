import { useCallback, useEffect, useState } from 'react'
import { ID, Permission, Query, Role } from 'appwrite'
import { NavLink } from 'react-router-dom'
import { FiEdit2, FiHeart, FiMessageCircle, FiPaperclip, FiPlus, FiTrash2 } from 'react-icons/fi'
import {
  appwriteBlogConfigured, appwriteBucketId, blogCommentsCollection, blogDatabase,
  blogLikesCollection, blogPostsCollection, databases, storage,
} from './appwrite.js'
import { getProfiles } from './services/chat/conversationService.js'
import ProfileAvatar from './components/common/ProfileAvatar.jsx'

const postPermissions = (userId) => [Permission.read(Role.any()), Permission.update(Role.user(userId)), Permission.delete(Role.user(userId))]
const interactionPermissions = (userId) => [Permission.read(Role.any()), Permission.delete(Role.user(userId))]

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

function isImageAttachment(name = '') {
  return /\.(avif|gif|jpe?g|png|webp|bmp|svg)$/i.test(name)
}

function ProfileName({ userId, name }) {
  if (!userId) return <strong className="blog-profile-name">{name}</strong>
  return <NavLink className="blog-profile-link" to={`/profile/${encodeURIComponent(userId)}`} state={{ displayName: name }}>{name}</NavLink>
}

export default function Posts({ user }) {
  const [posts, setPosts] = useState([])
  const [likes, setLikes] = useState([])
  const [comments, setComments] = useState([])
  const [authorProfiles, setAuthorProfiles] = useState({})
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [file, setFile] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [commentDrafts, setCommentDrafts] = useState({})
  const [busy, setBusy] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [notice, setNotice] = useState('')

  const refresh = useCallback(async () => {
    if (!appwriteBlogConfigured || !databases) return
    const postResult = await databases.listDocuments({ databaseId: blogDatabase, collectionId: blogPostsCollection, queries: [Query.orderDesc('$createdAt'), Query.limit(100)] })
    setPosts(postResult.documents)
    const authorIds = new Set(postResult.documents.map((post) => post.authorId).filter(Boolean))
    if (!user) {
      setLikes([])
      setComments([])
      try {
        const profiles = await getProfiles([...authorIds])
        setAuthorProfiles(Object.fromEntries(profiles.map((profile) => [profile.userId, profile])))
      } catch {
        setAuthorProfiles({})
      }
      return
    }
    const [likeResult, commentResult] = await Promise.all([
      databases.listDocuments({ databaseId: blogDatabase, collectionId: blogLikesCollection, queries: [Query.limit(500)] }),
      databases.listDocuments({ databaseId: blogDatabase, collectionId: blogCommentsCollection, queries: [Query.orderAsc('$createdAt'), Query.limit(500)] }),
    ])
    setLikes(likeResult.documents)
    setComments(commentResult.documents)
    commentResult.documents.forEach((comment) => { if (comment.authorId) authorIds.add(comment.authorId) })
    try {
      const profiles = await getProfiles([...authorIds])
      setAuthorProfiles(Object.fromEntries(profiles.map((profile) => [profile.userId, profile])))
    } catch {
      setAuthorProfiles({})
    }
  }, [user?.$id, user?.name, user?.profileAvatarFileId])

  useEffect(() => {
    refresh().catch((error) => setNotice(error.message || 'Could not load the blog feed. Check the Appwrite collection setup and permissions.'))
  }, [refresh])

  function startEdit(post) {
    setEditingId(post.$id)
    setTitle(post.title)
    setBody(post.body)
    setFile(null)
    setUploadProgress(0)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function resetComposer() {
    setEditingId(null)
    setTitle('')
    setBody('')
    setFile(null)
    setUploadProgress(0)
  }

  async function savePost(event) {
    event.preventDefault()
    if (!user) { setNotice('Sign in to publish a blog post.'); return }
    if (!appwriteBlogConfigured || !databases) { setNotice('Blog database is not configured. Add the Appwrite blog IDs to .env and set up the collections.'); return }
    const cleanTitle = title.trim()
    const cleanBody = body.trim()
    if (!cleanTitle || !cleanBody) return
    setBusy(true)
    setUploadProgress(0)
    setNotice('')
    let uploaded = null
    let saved = false
    try {
      if (file) {
        if (!storage || !appwriteBucketId) throw new Error('Configure the Appwrite storage bucket to attach files.')
        uploaded = await storage.createFile({
          bucketId: appwriteBucketId, fileId: ID.unique(), file,
          permissions: [Permission.read(Role.any()), Permission.delete(Role.user(user.$id))],
          onProgress: ({ progress }) => setUploadProgress(Math.min(100, Math.max(0, progress))),
        })
      }
      if (editingId) {
        const current = posts.find((post) => post.$id === editingId)
        if (!current || current.authorId !== user.$id) throw new Error('Only the author can edit this post.')
        await databases.updateDocument({ databaseId: blogDatabase, collectionId: blogPostsCollection, documentId: editingId, data: {
          title: cleanTitle, body: cleanBody,
          ...(uploaded ? { attachmentId: uploaded.$id, attachmentName: uploaded.name } : {}),
        } })
        saved = true
        if (uploaded && current.attachmentId) storage.deleteFile({ bucketId: appwriteBucketId, fileId: current.attachmentId }).catch(() => {})
      } else {
        await databases.createDocument({
          databaseId: blogDatabase, collectionId: blogPostsCollection, documentId: ID.unique(),
          data: { title: cleanTitle, body: cleanBody, authorId: user.$id, authorName: user.name || user.email, attachmentId: uploaded?.$id || '', attachmentName: uploaded?.name || '' },
          permissions: postPermissions(user.$id),
        })
        saved = true
      }
      resetComposer()
      await refresh()
    } catch (error) {
      if (uploaded && !saved) storage.deleteFile({ bucketId: appwriteBucketId, fileId: uploaded.$id }).catch(() => {})
      setUploadProgress(0)
      setNotice(error.message || 'Could not save your post.')
    } finally { setBusy(false) }
  }

  async function deletePost(post) {
    if (post.authorId !== user?.$id) return
    if (!window.confirm('Delete this blog post?')) return
    try {
      await databases.deleteDocument({ databaseId: blogDatabase, collectionId: blogPostsCollection, documentId: post.$id })
      if (post.attachmentId && storage) storage.deleteFile({ bucketId: appwriteBucketId, fileId: post.attachmentId }).catch(() => {})
      await refresh()
    } catch (error) { setNotice(error.message || 'Could not delete this post.') }
  }

  async function toggleLike(post) {
    if (!user) { setNotice('Sign in to like posts.'); return }
    const ownLike = likes.find((like) => like.postId === post.$id && like.userId === user.$id)
    try {
      if (ownLike) await databases.deleteDocument({ databaseId: blogDatabase, collectionId: blogLikesCollection, documentId: ownLike.$id })
      else await databases.createDocument({
        databaseId: blogDatabase, collectionId: blogLikesCollection, documentId: ID.unique(),
        data: { postId: post.$id, userId: user.$id },
        permissions: interactionPermissions(user.$id),
      })
      await refresh()
    } catch (error) { setNotice(error.message || 'Could not update your like.') }
  }

  async function addComment(event, post) {
    event.preventDefault()
    if (!user) { setNotice('Sign in to comment.'); return }
    const commentBody = (commentDrafts[post.$id] || '').trim()
    if (!commentBody) return
    try {
      await databases.createDocument({
        databaseId: blogDatabase, collectionId: blogCommentsCollection, documentId: ID.unique(),
        data: { postId: post.$id, authorId: user.$id, authorName: user.name || user.email, body: commentBody },
        permissions: [Permission.read(Role.any())],
      })
      setCommentDrafts((current) => ({ ...current, [post.$id]: '' }))
      await refresh()
    } catch (error) { setNotice(error.message || 'Could not add your comment.') }
  }

  return (
    <section className="blog-page" aria-labelledby="blog-title">
      <header className="blog-heading">
        <div className="eyebrow"><span /> THE GATHER COMMUNITY</div>
        <h1 id="blog-title">Stories worth<br /><span>sharing.</span></h1>
        <p>A community feed for ideas, everyday moments, and conversations worth having.</p>
      </header>

      {user ? <form className="blog-composer" onSubmit={savePost}>
        <div className="blog-composer-title"><ProfileAvatar className="blog-avatar" name={user.name || user.email || 'U'} avatarFileId={authorProfiles[user.$id]?.avatarFileId} /><strong>{editingId ? 'Edit your post' : 'Start a conversation'}</strong></div>
        <input className="blog-title-input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Give your post a title" maxLength={160} required aria-label="Post title" />
        <textarea value={body} onChange={(event) => setBody(event.target.value)} placeholder="What would you like to share today?" maxLength={10000} rows={5} required aria-label="Blog post" />
        <div className="blog-composer-actions">
          <label className="blog-file-button" htmlFor="blog-file"><FiPaperclip aria-hidden="true" />{file ? file.name : 'Attach a file'}</label>
          <input className="sr-only" id="blog-file" type="file" disabled={busy} onChange={(event) => { setFile(event.target.files?.[0] || null); setUploadProgress(0); event.target.value = '' }} />
          <span className="blog-char-count">{body.length}/10000</span>
          {editingId && <button className="blog-cancel" type="button" onClick={resetComposer}>Cancel</button>}
          <button className="blog-submit" type="submit" disabled={busy || !title.trim() || !body.trim()}><FiPlus aria-hidden="true" />{busy ? 'Saving…' : editingId ? 'Save changes' : 'Publish'}</button>
        </div>
        {file && busy && <div className="blog-upload-progress" role="status">
          <div className="blog-upload-progress-label"><span>Uploading {file.name}</span><span>{Math.round(uploadProgress)}%</span></div>
          <div className="upload-progress-track" role="progressbar" aria-label={`File upload progress: ${Math.round(uploadProgress)} percent`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(uploadProgress)}>
            <span style={{ width: `${uploadProgress}%` }} />
          </div>
        </div>}
      </form> : <div className="blog-signin-prompt">You can read the community posts below. <NavLink to="/auth">Sign in</NavLink> to write, like, and comment.</div>}

      {notice && <p className="blog-notice" role="alert">{notice}</p>}
      {!appwriteBlogConfigured && <p className="blog-setup-hint">Set up the Appwrite blog collections to enable the shared community feed.</p>}
      <section className="blog-feed" aria-label="Community blog posts">
        {posts.length ? posts.map((post) => {
          const postComments = comments.filter((comment) => comment.postId === post.$id)
          const postLikes = likes.filter((like) => like.postId === post.$id)
          const isOwner = user?.$id === post.authorId
          const isLiked = postLikes.some((like) => like.userId === user?.$id)
          return <article className="blog-post" key={post.$id}>
            <header className="blog-post-header">
              <ProfileAvatar className="blog-avatar" name={authorProfiles[post.authorId]?.displayName || post.authorName || 'U'} avatarFileId={authorProfiles[post.authorId]?.avatarFileId} />
              <div className="blog-post-byline"><ProfileName userId={post.authorId} name={authorProfiles[post.authorId]?.displayName || post.authorName} /><time dateTime={post.$createdAt}>{formatDate(post.$createdAt)}</time></div>
              {isOwner && <div className="blog-owner-actions"><button type="button" onClick={() => startEdit(post)} aria-label="Edit post"><FiEdit2 /></button><button type="button" onClick={() => deletePost(post)} aria-label="Delete post"><FiTrash2 /></button></div>}
            </header>
            <h2>{post.title}</h2>
            <p className="blog-post-body">{post.body}</p>
            {post.attachmentId && storage && appwriteBucketId && (isImageAttachment(post.attachmentName)
              ? <a className="blog-image-link" href={storage.getFileView(appwriteBucketId, post.attachmentId)} target="_blank" rel="noreferrer"><img className="blog-image" src={storage.getFileView(appwriteBucketId, post.attachmentId)} alt={post.attachmentName || 'Image attached to blog post'} loading="lazy" /></a>
              : <a className="blog-attachment" href={storage.getFileView(appwriteBucketId, post.attachmentId)} target="_blank" rel="noreferrer"><FiPaperclip aria-hidden="true" />{post.attachmentName || 'View attachment'}</a>)}
            <div className="blog-post-actions"><button className={isLiked ? 'liked' : ''} type="button" onClick={() => toggleLike(post)} aria-pressed={isLiked}><FiHeart aria-hidden="true" />{postLikes.length} {postLikes.length === 1 ? 'like' : 'likes'}</button><span><FiMessageCircle aria-hidden="true" />{postComments.length} {postComments.length === 1 ? 'comment' : 'comments'}</span></div>
            <div className="blog-comments">{postComments.map((comment) => <div className="blog-comment" key={comment.$id}><ProfileName userId={comment.authorId} name={authorProfiles[comment.authorId]?.displayName || comment.authorName} /><p>{comment.body}</p></div>)}
              <form className="blog-comment-form" onSubmit={(event) => addComment(event, post)}><label className="sr-only" htmlFor={`comment-${post.$id}`}>Write a comment</label><input id={`comment-${post.$id}`} value={commentDrafts[post.$id] || ''} onChange={(event) => setCommentDrafts((current) => ({ ...current, [post.$id]: event.target.value }))} maxLength={2000} placeholder={user ? 'Write a comment…' : 'Sign in to comment'} /><button type="submit" disabled={!commentDrafts[post.$id]?.trim()} aria-label="Post comment"><FiPlus /></button></form>
            </div>
          </article>
        }) : <div className="blog-empty"><FiMessageCircle aria-hidden="true" /><strong>No posts yet</strong><p>Be the first to share a thought with the community.</p></div>}
      </section>
    </section>
  )
}
