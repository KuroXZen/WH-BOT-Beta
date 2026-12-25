import { handleMessage } from '../handlers/handler.js';
import { handleGroupParticipantsUpdate } from '../handlers/messageHandler.js';
import { logger } from '../lib/logger.js';

export function registerConnectionEvents(sock, callbacks) {
  sock.ev.on('connection.update', (update) => {
    if (update.qr) callbacks.onQR(update.qr);
    if (update.connection === 'open') callbacks.onOpen();
    if (update.connection === 'close') callbacks.onClose(update);
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const msg of messages) {
      try {
        await handleMessage(sock, msg);
      } catch (error) {
        logger.error({ err: error }, 'Incoming message could not be processed');
      }
    }
  });

  sock.ev.on('group-participants.update', (update) => {
    handleGroupParticipantsUpdate(sock, update).catch((error) => {
      logger.error({ err: error, group: update.id }, 'Group participant update could not be processed');
    });
  });
}
