import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion
} from '@whiskeysockets/baileys';
import qrcode from 'qrcode-terminal';
import config from '../config.js';
import { logger } from '../lib/logger.js';
import { loadAuthState } from './auth.js';
import { registerConnectionEvents } from './events.js';

const MAX_RETRIES = 12;
let activeSocket;
let openingSocket = false;
let retryCount = 0;
let retryTimer;
let stopping = false;

export function getSocket() {
  return activeSocket;
}

export async function startConnection() {
  stopping = false;
  await openSocket();
}

export function stopConnection() {
  stopping = true;
  clearTimeout(retryTimer);
  activeSocket?.end(undefined);
  activeSocket = undefined;
}

async function openSocket() {
  if (stopping || activeSocket || openingSocket) return;
  openingSocket = true;
  try {
    const { state, saveCreds } = await loadAuthState();
    const { version } = await fetchLatestBaileysVersion();
    let pairingRequested = false;

    const sock = makeWASocket({
      version,
      auth: state,
      logger,
      printQRInTerminal: false,
      markOnlineOnConnect: false,
      syncFullHistory: false,
      browser: ['WA Bot', 'Chrome', '1.0.0']
    });
    activeSocket = sock;
    let closed = false;

    sock.ev.on('creds.update', () => {
      saveCreds().catch((error) => logger.error({ err: error }, 'Could not save authentication credentials'));
    });
    registerConnectionEvents(sock, {
      onClose: (update) => {
        if (closed) return;
        closed = true;
        if (activeSocket === sock) handleClose(update);
      },
      onOpen: () => {
        if (closed) return;
        retryCount = 0;
        logger.info('WhatsApp connection established');
      },
      onQR: async (qr) => {
        if (config.authMode === 'pairing' && config.pairingNumber && !state.creds.registered && !pairingRequested) {
          pairingRequested = true;
          try {
            const code = await sock.requestPairingCode(config.pairingNumber);
            logger.info({ code }, 'Enter this pairing code in WhatsApp Linked Devices');
          } catch (error) {
            logger.error({ err: error }, 'Could not request a pairing code; falling back to QR authentication');
            qrcode.generate(qr, { small: true });
          }
          return;
        }

        logger.info('Scan this QR code from WhatsApp > Linked Devices');
        qrcode.generate(qr, { small: true });
      }
    });
  } catch (error) {
    activeSocket = undefined;
    throw error;
  } finally {
    openingSocket = false;
  }
}

function handleClose({ lastDisconnect }) {
  const statusCode = lastDisconnect?.error?.output?.statusCode;
  activeSocket = undefined;

  if (stopping || statusCode === DisconnectReason.loggedOut) {
    if (statusCode === DisconnectReason.loggedOut) {
      logger.error('WhatsApp logged out. Remove the local session only if you intend to pair again.');
    }
    return;
  }

  if (statusCode === DisconnectReason.restartRequired) {
    logger.info('WhatsApp requested a socket restart');
  } else if (statusCode === DisconnectReason.connectionReplaced) {
    logger.error('Connection was replaced by another WhatsApp Web session; not reconnecting.');
    stopping = true;
    return;
  } else {
    logger.warn({ statusCode }, 'WhatsApp connection closed');
  }

  if (retryCount >= MAX_RETRIES) {
    logger.error({ retryCount }, 'Reconnect limit reached; restart the process after checking connectivity');
    return;
  }

  const delay = Math.min(1_000 * (2 ** retryCount), 60_000);
  retryCount += 1;
  logger.info({ retry: retryCount, delay }, 'Scheduling reconnect');
  retryTimer = setTimeout(() => {
    openSocket().catch((error) => {
      logger.error({ err: error }, 'Reconnect attempt failed');
      handleClose({ lastDisconnect: { error } });
    });
  }, delay);
}
