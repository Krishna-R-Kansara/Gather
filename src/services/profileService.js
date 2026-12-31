import { Query } from 'appwrite'
import { blogDatabase, blogPostsCollection, databases } from '../appwrite.js'

export async function listPostsByAuthor(userId) {
  if (!databases || !blogDatabase || !blogPostsCollection) return []
  const result = await databases.listDocuments({
    databaseId: blogDatabase,
    collectionId: blogPostsCollection,
    queries: [
      Query.equal('authorId', userId),
      Query.orderDesc('$createdAt'),
      Query.limit(100),
    ],
  })
  return result.documents
}
