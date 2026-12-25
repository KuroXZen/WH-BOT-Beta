import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const digitsOnly = (value) => String(value ?? '').replace(/\D/g, '');

const configuredPrefix = process.env.BOT_PREFIX?.trim() || '.';
if (configuredPrefix.length > 4 || /\s/.test(configuredPrefix)) {
  throw new Error('BOT_PREFIX must be 1-4 non-whitespace characters.');
}

const apiTimeoutMs = Number(process.env.API_TIMEOUT_MS || 15_000);
if (!Number.isSafeInteger(apiTimeoutMs) || apiTimeoutMs < 1) {
  throw new Error('API_TIMEOUT_MS must be a positive integer.');
}

const apiMediaTimeoutMs = Number(process.env.API_MEDIA_TIMEOUT_MS || 30_000);
if (!Number.isSafeInteger(apiMediaTimeoutMs) || apiMediaTimeoutMs < 1) {
  throw new Error('API_MEDIA_TIMEOUT_MS must be a positive integer.');
}

export default Object.freeze({
  rootDir,
  botName: process.env.BOT_NAME?.trim() || 'KuroX Bot',
  ownerName: process.env.OWNER_NAME?.trim() || 'KuroX Zen',
  ownerNumber: digitsOnly(process.env.OWNER_NUMBER),
  prefix: configuredPrefix,
  mode: process.env.BOT_MODE === 'private' ? 'private' : 'public',
  processSelfMessages: process.env.PROCESS_SELF_MESSAGES !== 'false',
  logLevel: process.env.LOG_LEVEL || 'info',
  authMode: process.env.AUTH_MODE === 'pairing' ? 'pairing' : 'qr',
  pairingNumber: digitsOnly(process.env.PAIRING_NUMBER),
  authDir: path.join(rootDir, 'session'),
  settingsFile: path.join(rootDir, 'database', 'settings.json'),
  menuImage: path.join(rootDir, 'media', 'menu.jpg'),
  aliveImage: path.join(rootDir, 'media', 'alive.jpg'),
  welcomeImage: path.join(rootDir, 'media', 'welcome.jpg'),
  goodbyeImage: path.join(rootDir, 'media', 'goodbye.jpg'),
  api: Object.freeze({
    baseUrl: process.env.API_BASE_URL?.trim() || 'https://knightbotapi.stream',
    apiKey: process.env.API_KEY?.trim() || '',
    timeoutMs: apiTimeoutMs,
    mediaTimeoutMs: apiMediaTimeoutMs
  }),
  broadcastGroups: (process.env.BROADCAST_GROUPS || '')
    .split(',')
    .map((jid) => jid.trim())
    .filter((jid) => jid.endsWith('@g.us'))
});
