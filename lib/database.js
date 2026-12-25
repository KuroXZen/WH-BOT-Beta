import fs from 'node:fs/promises';
import path from 'node:path';
import config from '../config.js';

let writeQueue = Promise.resolve();

const defaultGroup = () => ({
  antiLink: { enabled: false, allowedDomains: [], offenses: {}, kickAfter: 0 },
  welcome: { enabled: false, message: '👋 Welcome {user} to {group}!' },
  goodbye: { enabled: false, message: '👋 {user} has left {group}.' },
  updatedAt: new Date().toISOString()
});

async function readDatabase() {
  try {
    const raw = await fs.readFile(config.settingsFile, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      global: { prefix: config.prefix, ...(parsed.global || {}) },
      groups: parsed.groups && typeof parsed.groups === 'object' ? parsed.groups : {}
    };
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error(`Cannot read settings database: ${error.message}`, { cause: error });
    return { global: { prefix: config.prefix }, groups: {} };
  }
}

async function writeDatabase(mutator) {
  const operation = writeQueue.then(async () => {
    const data = await readDatabase();
    const result = await mutator(data);
    await fs.mkdir(path.dirname(config.settingsFile), { recursive: true });
    const temporary = `${config.settingsFile}.tmp`;
    await fs.writeFile(temporary, `${JSON.stringify(data, null, 2)}\n`, { mode: 0o600 });
    await fs.rename(temporary, config.settingsFile);
    return result;
  });
  writeQueue = operation.catch(() => {});
  return operation;
}

export async function getGlobalSettings() {
  return (await readDatabase()).global;
}

export async function updateGlobalSettings(updater) {
  return writeDatabase((data) => {
    data.global = updater(data.global);
    return data.global;
  });
}

export async function getGroupSettings(groupJid) {
  const data = await readDatabase();
  const stored = data.groups[groupJid] || {};
  return {
    ...defaultGroup(),
    ...stored,
    antiLink: { ...defaultGroup().antiLink, ...(stored.antiLink || {}) },
    welcome: { ...defaultGroup().welcome, ...(stored.welcome || {}) },
    goodbye: { ...defaultGroup().goodbye, ...(stored.goodbye || {}) }
  };
}

export async function updateGroupSettings(groupJid, updater) {
  return writeDatabase((data) => {
    const current = {
      ...defaultGroup(),
      ...(data.groups[groupJid] || {}),
      antiLink: {
        ...defaultGroup().antiLink,
        ...(data.groups[groupJid]?.antiLink || {})
      },
      welcome: {
        ...defaultGroup().welcome,
        ...(data.groups[groupJid]?.welcome || {})
      },
      goodbye: {
        ...defaultGroup().goodbye,
        ...(data.groups[groupJid]?.goodbye || {})
      }
    };
    const next = updater(current);
    next.updatedAt = new Date().toISOString();
    data.groups[groupJid] = next;
    return next;
  });
}
