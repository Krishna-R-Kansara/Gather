import { appwriteChatWriteConfigured, chatWriteFunction } from '../../appwrite.js'
import { functions } from '../../appwrite.js'

export async function runChatWriteFunction(data) {
  if (!appwriteChatWriteConfigured || !functions) {
    throw new Error('Chat needs its Appwrite write function. Deploy functions/chat-write and set VITE_APPWRITE_CHAT_WRITE_FUNCTION_ID in .env.')
  }

  const execution = await functions.createExecution({
    functionId: chatWriteFunction,
    body: JSON.stringify(data),
    async: false,
  })

  if (execution.responseStatusCode < 200 || execution.responseStatusCode >= 300) {
    let message = execution.responseBody || `Chat function execution ${execution.$id || '(unknown ID)'} failed with HTTP ${execution.responseStatusCode || 'unknown status'}. Open Appwrite → Functions → this function → Executions and inspect that run’s errors/logs.`
    try {
      message = JSON.parse(message).message || message
    } catch {
      // Keep the function's plain text error response.
    }
    if (message.includes('Permissions must be one of')) {
      throw new Error('Appwrite is executing chat writes as the signed-in client, so it cannot grant the other participant access. Deploy the latest functions/chat-write/src/main.js source and set APPWRITE_API_KEY as a secret variable on that Appwrite Function, then redeploy it.')
    }
    throw new Error(message)
  }

  let result
  try {
    result = JSON.parse(execution.responseBody || '{}')
  } catch {
    throw new Error('The Appwrite function did not return JSON. Deploy the chat-write source from functions/chat-write, not the Starter template.')
  }
  const expectsRow = ['createConversation', 'createMessage', 'sendFriendRequest', 'respondFriendRequest', 'cancelFriendRequest'].includes(data.action)
  const expectsPayload = ['getProfile', 'getRelationship', 'listFriendRequests'].includes(data.action)
  if (!result || typeof result !== 'object' || (expectsRow && !result.$id) || (expectsPayload && !Object.keys(result).length)) {
    const responsePreview = (execution.responseBody || '(empty response body)').slice(0, 240)
    throw new Error(`Function "${chatWriteFunction}" returned no chat row (HTTP ${execution.responseStatusCode}). Response: ${responsePreview}. Check that the deployed function uses functions/chat-write/src/main.js and that its createConversation/createMessage actions return the created row.`)
  }
  return result
}
