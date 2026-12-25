import { getTargetJids } from '../../lib/permissions.js';

export default {
  name: 'kick',
  category: 'Group Admin',
  description: 'Remove a member by mention or reply.',
  groupOnly: true,
  groupAdmin: true,
  botAdmin: true,
  async execute({ sock, msg, args, meta, reply }) {
    const targets = getTargetJids(msg, args);
    if (!targets.length) return reply('Usage: mention or reply to a member.');
    const group = await sock.groupMetadata(meta.jid);
    const protectedJids = new Set([group.owner, sock.user?.id?.split(':')[0] + '@s.whatsapp.net']);
    const protectedTarget = targets.find((jid) => {
      const entry = group.participants.find((participant) => participant.id === jid);
      return !entry || protectedJids.has(jid) || Boolean(entry.admin);
    });
    if (protectedTarget) return reply('⛔ A target is not a regular member, the group owner, or a protected admin. No one was removed.');
    const result = await sock.groupParticipantsUpdate(meta.jid, targets, 'remove');
    await reply(result.some((entry) => entry.status !== '200')
      ? '⚠️ WhatsApp did not remove every selected member.'
      : '✅ Member removal requested.');
  }
};
