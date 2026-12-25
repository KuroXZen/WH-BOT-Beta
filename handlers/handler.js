import { handleIncomingMessage } from './messageHandler.js';

export async function handleMessage(sock, msg) {
  await handleIncomingMessage(sock, msg);
}
