import { Account, Client, Databases, Functions, Presences, Realtime, Storage, TablesDB } from 'appwrite'

const endpoint = import.meta.env.VITE_APPWRITE_ENDPOINT
const projectId = import.meta.env.VITE_APPWRITE_PROJECT_ID
const bucketId = import.meta.env.VITE_APPWRITE_BUCKET_ID
const blogDatabaseId = import.meta.env.VITE_APPWRITE_BLOG_DATABASE_ID
const blogPostsCollectionId = import.meta.env.VITE_APPWRITE_BLOG_POSTS_COLLECTION_ID
const blogLikesCollectionId = import.meta.env.VITE_APPWRITE_BLOG_LIKES_COLLECTION_ID
const blogCommentsCollectionId = import.meta.env.VITE_APPWRITE_BLOG_COMMENTS_COLLECTION_ID
const chatDatabaseId = import.meta.env.VITE_APPWRITE_CHAT_DATABASE_ID
const chatProfilesTableId = import.meta.env.VITE_APPWRITE_CHAT_PROFILES_TABLE_ID
const chatConversationsTableId = import.meta.env.VITE_APPWRITE_CHAT_CONVERSATIONS_TABLE_ID
const chatMessagesTableId = import.meta.env.VITE_APPWRITE_CHAT_MESSAGES_TABLE_ID
const chatFriendRequestsTableId = import.meta.env.VITE_APPWRITE_CHAT_FRIEND_REQUESTS_TABLE_ID
const chatWriteFunctionId = import.meta.env.VITE_APPWRITE_CHAT_WRITE_FUNCTION_ID

export const appwriteAuthConfigured = Boolean(endpoint && projectId)
export const appwriteConfigured = Boolean(appwriteAuthConfigured && bucketId)
export const appwriteBucketId = bucketId
export const appwriteBlogConfigured = Boolean(blogDatabaseId && blogPostsCollectionId && blogLikesCollectionId && blogCommentsCollectionId)
export const blogDatabase = blogDatabaseId
export const blogPostsCollection = blogPostsCollectionId
export const blogLikesCollection = blogLikesCollectionId
export const blogCommentsCollection = blogCommentsCollectionId
export const appwriteChatConfigured = Boolean(chatDatabaseId && chatProfilesTableId && chatConversationsTableId && chatMessagesTableId && chatFriendRequestsTableId && chatWriteFunctionId)
export const appwriteChatWriteConfigured = Boolean(chatWriteFunctionId)
export const chatWriteFunction = chatWriteFunctionId
export const chatDatabase = chatDatabaseId
export const chatProfilesTable = chatProfilesTableId
export const chatConversationsTable = chatConversationsTableId
export const chatMessagesTable = chatMessagesTableId
export const chatFriendRequestsTable = chatFriendRequestsTableId

let storage = null
let account = null
let databases = null
let tablesDB = null
let functions = null
let presences = null
let client = null
let realtime = null
let pingPromise = null

if (appwriteAuthConfigured) {
  client = new Client().setEndpoint(endpoint).setProject(projectId)
  account = new Account(client)
  databases = new Databases(client)
  tablesDB = new TablesDB(client)
  functions = new Functions(client)
  presences = new Presences(client)
  realtime = new Realtime(client)
  if (bucketId) storage = new Storage(client)
}

export function pingAppwrite() {
  if (!client) return Promise.resolve(false)
  if (!pingPromise) {
    pingPromise = client.ping()
      .then(() => {
        console.info('Appwrite connection successful.')
        return true
      })
      .catch((error) => {
        console.error('Appwrite connection failed.', error)
        return false
      })
  }
  return pingPromise
}

export { account, client, databases, functions, presences, realtime, storage, tablesDB }
