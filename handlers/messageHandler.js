import config from '../config.js';
import { logger } from '../lib/logger.js';
import { getGroupSettings, updateGroupSettings } from '../lib/database.js';
import { getMessageText, getSenderJid, isGroupJid } from '../lib/serialize.js';
import { isOwner, getGroupParticipants } from '../lib/permissions.js';
import { readRandomImage } from '../lib/functions.js';
import { dispatchCommand } from './commandHandler.js';

const recentGroupEvents = new Map();

export async function handleIncomingMessage(sock, msg) {
  const jid = msg.key?.remoteJid;
  if (!jid || jid === 'status@broadcast' || !msg.message) return;
  if (msg.key.fromMe && !config.processSelfMessages) return;
  if (config.mode === 'private' && !(await isOwner(sock, msg))) return;

  const body = getMessageText(msg.message);
  const group = isGroupJid(jid);
  const sender = getSenderJid(msg);

  if (group && body) {
    const settings = await getGroupSettings(jid);
    if (!msg.key.fromMe && settings.antiLink.enabled && !(await isExempt(sock, jid, sender))) {
      const link = findBlockedLink(body, settings.antiLink.allowedDomains);
      if (link) {
        await removeMessage(sock, jid, msg.key);
        await sock.sendMessage(jid, {
          text: `⚠️ @${sender.split('@')[0]}, links are not allowed in this group.`,
          mentions: [sender]
        });
        const count = await recordOffense(jid, sender);
        if (settings.antiLink.kickAfter > 0 && count >= settings.antiLink.kickAfter) {
          const meta = await sock.groupMetadata(jid);
          const botJid = sock.user?.id?.split(':')[0];
          if (meta.participants.some((participant) =>
            (participant.id === botJid || participant.id.split(':')[0] === botJid?.split('@')[0])
            && (participant.admin === 'admin' || participant.admin === 'superadmin')
          )) {
            await sock.groupParticipantsUpdate(jid, [sender], 'remove');
          }
        }
        return;
      }
    }
  }

  await dispatchCommand(sock, msg, body);
}

export async function handleGroupParticipantsUpdate(sock, update) {
  if (!isGroupJid(update.id) || !['add', 'remove'].includes(update.action)) return;
  const settings = await getGroupSettings(update.id);
  const enabled = update.action === 'add' ? settings.welcome.enabled : settings.goodbye.enabled;
  if (!enabled) return;

  for (const participant of update.participants || []) {
    const eventKey = `${update.id}:${update.action}:${participant}:${update.timestamp || ''}`;
    if (recentGroupEvents.has(eventKey)) continue;
    recentGroupEvents.set(eventKey, Date.now());
    setTimeout(() => recentGroupEvents.delete(eventKey), 60_000).unref();

    try {
      const metadata = await sock.groupMetadata(update.id);
      const template = update.action === 'add'
        ? settings.welcome.message
        : settings.goodbye.message;
      const text = template
        .replaceAll('{user}', `@${participant.split('@')[0]}`)
        .replaceAll('{group}', metadata.subject || 'the group');
      const imagePath = update.action === 'add' ? config.welcomeImage : config.goodbyeImage;
      const image = imagePath ? await readRandomImage(imagePath) : null;
      await sock.sendMessage(update.id, image
        ? { image, caption: text, mentions: [participant] }
        : { text, mentions: [participant] });
    } catch (error) {
      logger.warn({ err: error, group: update.id }, 'Could not send group member event message');
    }
  }
}

async function isExempt(sock, groupJid, sender) {
  if (await isOwner(sock, { key: { participant: sender } })) return true;
  const metadata = await sock.groupMetadata(groupJid);
  return metadata.participants.some((participant) =>
    participant.id === sender && (participant.admin === 'admin' || participant.admin === 'superadmin')
  );
}

function findBlockedLink(text, allowedDomains) {
  const matches = text.matchAll(/(?:https?:\/\/|www\.)[^\s<>()]+|(?<![@\w.-])(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?:\/[^\s<>()]*)?/gi);
  for (const [candidate] of matches) {
    let hostname;
    try {
      hostname = new URL(
        candidate.startsWith('http') ? candidate : `https://${candidate}`
      ).hostname.toLowerCase();
    } catch {
      continue;
    }
    if (hostname === 'chat.whatsapp.com' || hostname.endsWith('.chat.whatsapp.com')) return candidate;
    if (allowedDomains.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`))) continue;
    return candidate;
  }
  return null;
}

async function removeMessage(sock, jid, key) {
  try {
    await sock.sendMessage(jid, { delete: key });
  } catch (error) {
    logger.warn({ err: error, group: jid }, 'Could not remove blocked link message');
  }
}

async function recordOffense(groupJid, sender) {
  const settings = await getGroupSettings(groupJid);
  const next = (settings.antiLink.offenses[sender] || 0) + 1;
  await updateGroupSettings(groupJid, (current) => {
    current.antiLink.offenses[sender] = next;
    return current;
  });
  return next;
}

export { findBlockedLink };
