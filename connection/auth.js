import fs from 'node:fs/promises';
import { useMultiFileAuthState } from '@whiskeysockets/baileys';
import config from '../config.js';

export async function loadAuthState() {
  await fs.mkdir(config.authDir, { recursive: true, mode: 0o700 });
  return useMultiFileAuthState(config.authDir);
}
