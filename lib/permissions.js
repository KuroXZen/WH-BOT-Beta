import config from '../config.js';
import { getSenderJid } from './serialize.js';

export async function isOwner(sock, msg) {
  if (msg.key?.fromMe) return true;

  const sender = normalizeJid(getSenderJid(msg));
  if (!sender) return false;

  const linkedAccountJids = [sock.user?.id, sock.user?.lid]
    .map(normalizeJid)
    .filter(Boolean);
  if (linkedAccountJids.includes(sender)) return true;

  const [senderUser, senderServer] = sender.split('@');
  if (config.ownerNumber
    && ['s.whatsapp.net', 'c.us'].includes(senderServer)
    && senderUser === config.ownerNumber) {
    return true;
  }

  if (config.ownerNumber && ['lid', 'hosted.lid'].includes(senderServer)) {
    const getPNForLID = sock.signalRepository?.lidMapping?.getPNForLID;
    if (typeof getPNForLID === 'function') {
      const phoneJid = normalizeJid(await getPNForLID.call(sock.signalRepository.lidMapping, sender));
      const [phoneUser, phoneServer] = phoneJid?.split('@') || [];
      return ['s.whatsapp.net', 'c.us'].includes(phoneServer)
        && phoneUser === config.ownerNumber;
    }
  }

  return false;
}

function normalizeJid(jid) {
  if (typeof jid !== 'string') return null;
  const separator = jid.lastIndexOf('@');
  if (separator <= 0 || separator === jid.length - 1) return null;
  const user = jid.slice(0, separator).split(':')[0];
  const server = jid.slice(separator + 1);
  return user && server ? `${user}@${server}` : null;
}

export async function getGroupParticipants(sock, groupJid) {
  const metadata = await sock.groupMetadata(groupJid);
  return metadata.participants;
}

export async function isAdmin(sock, groupJid, participantJid) {
  const participants = await getGroupParticipants(sock, groupJid);
  return Boolean(participants.find((participant) => participant.id === participantJid)?.admin);
}

export function getTargetJids(msg, args) {
  const mentions = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
  if (mentions.length) return [...new Set(mentions)];

  const quoted = msg.message?.extendedTextMessage?.contextInfo?.participant;
  if (quoted) return [quoted];
  const phone = args?.[0]?.replace(/\D/g, '');
  return phone && phone.length >= 7 && phone.length <= 15
    ? [`${phone}@s.whatsapp.net`]
    : [];
}
