import { appwriteBucketId, storage } from '../../appwrite.js'

export default function ProfileAvatar({ name = 'Gather member', avatarFileId, imageUrl = '', className, online = false, showOnline = false }) {
  const avatarUrl = imageUrl || (avatarFileId && storage && appwriteBucketId
    ? storage.getFileView(appwriteBucketId, avatarFileId)
    : '')

  return (
    <span className={className} aria-hidden="true">
      {avatarUrl ? <img src={avatarUrl} alt="" /> : (name.trim().slice(0, 1) || 'G').toUpperCase()}
      {showOnline && online && <i className="is-online" />}
    </span>
  )
}
