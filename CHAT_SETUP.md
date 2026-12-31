# Gather chat setup

Chat uses the existing TablesDB database. Add this value to `.env` alongside the table IDs:

```env
VITE_APPWRITE_CHAT_WRITE_FUNCTION_ID=6b34f071001a43628b67
VITE_APPWRITE_CHAT_FRIEND_REQUESTS_TABLE_ID=chat_friend_requests
```

Restart Vite after changing `.env`.

## Browser platform

In Appwrite, open **Apps → Add app → Web** from the project sidebar and register the site hostname. During local development, add `localhost` (and `127.0.0.1` if you use that address). Add the production hostname too after deployment. Without the matching platform origin, browser requests such as member search can fail with a network error.

## Tables and columns

Create these tables inside the existing database. Add the listed columns and indexes:

| Table ID | Column | Type | Required | Array | Index |
| --- | --- | --- | :---: | :---: | --- |
| `chat_profiles` | `userId` | Varchar (36) | Yes | No | Key |
| `chat_profiles` | `displayName` | Varchar (128) | Yes | No | Fulltext |
| `chat_profiles` | `avatarFileId` | Varchar (36) | No | No | — |
| `chat_conversations` | `participants` | Varchar (36) | Yes | Yes | â€” |
| `chat_conversations` | `lastMessage` | Varchar (500) | Yes | No | — |
| `chat_conversations` | `lastMessageAt` | Datetime | Yes | No | — |
| `chat_messages` | `conversationId` | Varchar (36) | Yes | No | Key |
| `chat_messages` | `senderId` | Varchar (36) | Yes | No | — |
| `chat_messages` | `senderName` | Varchar (128) | Yes | No | — |
| `chat_messages` | `body` | Varchar (4000) | Yes | No | — |
| `chat_messages` | `attachmentId` | Varchar (36) | No | No | — |
| `chat_messages` | `attachmentName` | Varchar (255) | No | No | — |

On `chat_profiles`, allow **Any** to Read rows and keep Row Security on. Profiles contain public display names and profile picture IDs. The chat-write function creates and updates a user's own profile row, so client-side Users Create/Update permissions are not needed. The display-name Fulltext index is required for member search.

## Table permissions

Enable **Row Security** for `chat_conversations` and `chat_messages`. Do not grant table-level Read, Update, or Delete to **Users** on those tables, because table-level access can expose every row. The chat write function assigns row permissions to the participants.

Keep `chat_profiles` row permissions set to public Read and owner-only Update/Delete. The chat-write function restores these permissions when the owner next opens chat. Its `displayName` column needs a **Fulltext** index for member search.

Profile pictures use the existing Storage bucket. Enable **File Security** and keep signed-in **Users** able to create files. Profile images are readable by anyone so they also display beside public posts; only the owner can replace or delete their image.

## Chat file uploads

Chat uploads use the bucket already configured by `VITE_APPWRITE_BUCKET_ID`. In **Storage → that bucket → Settings**, enable **File Security** so each file can have participant-only permissions. Keep the bucket's Create permission available to signed-in **Users**. The browser uploads a file privately, then the chat function verifies that the sender owns it, grants Read access to the conversation participants, and saves its ID and name on the message row.

The `chat_messages.attachmentId` and `attachmentName` columns are optional. Text-only messages continue to work without them, but create both columns before sending attachments.

## Deploy the write function

The browser client cannot grant another account’s user ID permission. The server-side function in `functions/chat-write` creates conversations and messages, and synchronizes each user's own profile row with public Read and owner-only Update/Delete permissions.

1. In Appwrite, open the existing function whose ID is in `VITE_APPWRITE_CHAT_WRITE_FUNCTION_ID`.
2. Click **Create deployment** → **Manual**.
3. Upload `functions/chat-write/chat-write-deployment.tar.gz` from this project.
4. Set the entrypoint to `src/main.js`, enable **Activate deployment after build**, and create the deployment. The archive includes `package.json` and `src/main.js` at its root.
5. Set the function runtime to **Node.js 24** and the build command to `npm install`. This function's `node-appwrite` 20 dependency uses an Undici dispatcher that is incompatible with Node.js 26's built-in Fetch handler, producing `TypeError: fetch failed` with cause `invalid onError method`. Redeploy after changing the runtime.
6. Set **Execute access** to **Users**.
7. Add these function variables:
   - `CHAT_DATABASE_ID`: `6b338fdc00297061eaab`.
   - `CHAT_PROFILES_TABLE_ID`: `6b34e63e0012599ba222`.
   - `CHAT_CONVERSATIONS_TABLE_ID`: `6b34e69800053548bcac`.
   - `CHAT_MESSAGES_TABLE_ID`: `6b34e6e90004101062b6`.
   - `CHAT_FRIEND_REQUESTS_TABLE_ID`: the ID of the `chat_friend_requests` table created below.
   - `CHAT_BUCKET_ID`: use the value of `VITE_APPWRITE_BUCKET_ID` from `.env`.
8. Redeploy if you changed function variables, then restart Vite. The function ID already set in this project’s `.env` is `6b34f071001a43628b67`.

Under **Settings → Scopes**, grant `rows.read`, `rows.write`, `files.read`, and `files.write`. Appwrite automatically supplies the function’s short-lived API key at runtime; the function uses that key, so you do not need to create or paste a separate API key variable.

The browser still reads conversations and messages with the current user’s session. Row Security and the row permissions created by the function restrict those reads to participants.

## Friend requests and profiles

Create a `chat_friend_requests` table in the same TablesDB database. Add these required Varchar columns:

| Column | Length | Required | Index |
| --- | ---: | :---: | --- |
| `requesterId` | 36 | Yes | Key |
| `recipientId` | 36 | Yes | Key |
| `status` | 16 | Yes | Key |

Add composite Key indexes for `(requesterId, recipientId)`, `(recipientId, status)`, and `(requesterId, status)`. Enable **Row Security** and do not grant table-level access. The chat-write function grants each request Read access to its sender and recipient; only the server function may update it. Requests use `pending`, `accepted`, `declined`, and `cancelled` statuses. Set `VITE_APPWRITE_CHAT_FRIEND_REQUESTS_TABLE_ID` in the Vercel environment and local `.env` to the table ID.

Also set the Appwrite function variable `CHAT_FRIEND_REQUESTS_TABLE_ID` to the same table ID. Redeploy the function from the updated `functions/chat-write/chat-write-deployment.tar.gz`. Profile lookups and friend-request reads go through the function using its `rows.read` scope, so the friend-request table does not need broad client read permissions. The function checks an accepted request before creating a conversation and before every message write. Existing conversations are hidden until both people are friends.

Signed-in members can view profiles, send/cancel requests, accept/decline incoming requests, and start a conversation with an accepted friend. Profile pages list public posts by that author. Add a Key index on `authorId` in the blog posts collection so profile post queries can be filtered efficiently.
