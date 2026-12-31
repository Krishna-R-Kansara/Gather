import { useEffect, useRef, useState } from 'react'
import { ID, Permission, Role } from 'appwrite'
import { FiCamera, FiCheck, FiSave, FiTrash2 } from 'react-icons/fi'
import { account, appwriteBucketId, storage } from '../../appwrite.js'
import { ensureOwnProfile, updateOwnProfileAvatar } from '../../services/chat/conversationService.js'
import ProfileAvatar from '../common/ProfileAvatar.jsx'
import './AccountSettings.css'

export default function AccountSettings({ user, onUpdated }) {
  const [name, setName] = useState(user.name || '')
  const [avatarFileId, setAvatarFileId] = useState('')
  const [file, setFile] = useState(null)
  const [savingName, setSavingName] = useState(false)
  const [savingPhoto, setSavingPhoto] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [previewUrl, setPreviewUrl] = useState('')
  const fileInputRef = useRef(null)

  useEffect(() => {
    if (!file) {
      setPreviewUrl('')
      return undefined
    }
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  useEffect(() => {
    let cancelled = false
    ensureOwnProfile(user)
      .then((profile) => { if (!cancelled) setAvatarFileId(profile.avatarFileId || '') })
      .catch((loadError) => { if (!cancelled) setError(loadError.message || 'Could not load your Gather profile.') })
    return () => { cancelled = true }
  }, [user])

  async function saveName(event) {
    event.preventDefault()
    const cleanName = name.trim()
    if (!cleanName || cleanName === user.name) return
    setSavingName(true)
    setError('')
    setNotice('')
    try {
      const updatedUser = await account.updateName(cleanName)
      await ensureOwnProfile(updatedUser)
      onUpdated(updatedUser)
      setNotice('Username updated.')
    } catch (saveError) {
      setError(saveError.message || 'Could not update your username.')
    } finally {
      setSavingName(false)
    }
  }

  async function savePhoto() {
    if (!file) return
    if (!storage || !appwriteBucketId) {
      setError('Configure VITE_APPWRITE_BUCKET_ID in .env to upload a profile picture.')
      return
    }
    setSavingPhoto(true)
    setError('')
    setNotice('')
    let uploaded
    try {
      uploaded = await storage.createFile({
        bucketId: appwriteBucketId,
        fileId: ID.unique(),
        file,
        permissions: [
          Permission.read(Role.any()),
          Permission.update(Role.user(user.$id)),
          Permission.delete(Role.user(user.$id)),
        ],
      })
      await updateOwnProfileAvatar(user, uploaded.$id)
      const oldAvatarFileId = avatarFileId
      setAvatarFileId(uploaded.$id)
      setFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      if (oldAvatarFileId) storage.deleteFile({ bucketId: appwriteBucketId, fileId: oldAvatarFileId }).catch(() => {})
      onUpdated({ ...user, profileAvatarFileId: uploaded.$id })
      setNotice('Profile picture updated.')
    } catch (saveError) {
      if (uploaded) storage.deleteFile({ bucketId: appwriteBucketId, fileId: uploaded.$id }).catch(() => {})
      setError(saveError.message || 'Could not upload your profile picture.')
    } finally {
      setSavingPhoto(false)
    }
  }

  async function removePhoto() {
    if (!avatarFileId) return
    setSavingPhoto(true)
    setError('')
    setNotice('')
    try {
      await updateOwnProfileAvatar(user, '')
      storage?.deleteFile({ bucketId: appwriteBucketId, fileId: avatarFileId }).catch(() => {})
      setAvatarFileId('')
      onUpdated({ ...user, profileAvatarFileId: '' })
      setNotice('Profile picture removed.')
    } catch (saveError) {
      setError(saveError.message || 'Could not remove your profile picture.')
    } finally {
      setSavingPhoto(false)
    }
  }

  function selectPhoto(event) {
    const selected = event.target.files?.[0] || null
    event.target.value = ''
    setError('')
    if (selected && !selected.type.startsWith('image/')) {
      setFile(null)
      setError('Choose an image file for your profile picture.')
      return
    }
    if (selected && selected.size > 5 * 1024 * 1024) {
      setFile(null)
      setError('Profile pictures must be 5 MB or smaller.')
      return
    }
    setFile(selected)
  }

  return (
    <section className="todo-card auth-card account-settings-card" aria-labelledby="account-settings-title">
      <div className="eyebrow"><span /> ACCOUNT</div>
      <h1 id="account-settings-title">Your <span>profile.</span></h1>
      <p>Signed in as {user.email}. Your username and picture appear across Gather.</p>

      <div className="account-profile-photo">
        <ProfileAvatar className="account-avatar" name={name || user.email || 'U'} avatarFileId={avatarFileId} imageUrl={previewUrl} />
        <div className="account-photo-actions">
          <strong>Profile picture</strong>
          <div>
            <input ref={fileInputRef} className="sr-only" type="file" accept="image/*" onChange={selectPhoto} />
            <button className="account-secondary-button" type="button" onClick={() => fileInputRef.current?.click()} disabled={savingPhoto}><FiCamera />{file ? 'Choose another' : 'Choose photo'}</button>
            {file && <button className="account-save-button" type="button" onClick={savePhoto} disabled={savingPhoto}><FiCheck />{savingPhoto ? 'Uploading…' : 'Save photo'}</button>}
            {avatarFileId && !file && <button className="account-remove-button" type="button" onClick={removePhoto} disabled={savingPhoto}><FiTrash2 />Remove</button>}
          </div>
          <small>Image files up to 5 MB</small>
        </div>
      </div>

      <form className="account-name-form" onSubmit={saveName}>
        <label htmlFor="gather-username">Username</label>
        <div><input id="gather-username" autoComplete="name" maxLength={128} value={name} onChange={(event) => setName(event.target.value)} /><button className="account-save-button" type="submit" disabled={savingName || !name.trim() || name.trim() === user.name}><FiSave />{savingName ? 'Saving…' : 'Save username'}</button></div>
      </form>

      {error && <p className="account-settings-error" role="alert">{error}</p>}
      {notice && <p className="account-settings-notice" role="status">{notice}</p>}
    </section>
  )
}
