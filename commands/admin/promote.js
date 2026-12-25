import { getTargetJids } from '../../lib/permissions.js';

export default {
  name: 'promote',
  category: 'Group Admin',
  description: 'Promote a member to admin.',
  groupOnly: true,
  groupAdmin: true,
  botAdmin: true,
  async execute({ sock, msg, args, meta, reply }) {
    const targets = getTargetJids(msg, args);
    if (!targets.length) return reply('Mention or reply to a member to promote.');
    const group = await sock.groupMetadata(meta.jid);
    if (targets.some((jid) => !group.participants.some((participant) => participant.id === jid && !participant.admin))) {
      return reply('⛔ Each target must be a current, non-admin group member.');
    }
    const results = await sock.groupParticipantsUpdate(meta.jid, targets, 'promote');
    if (results.some((entry) => entry.status !== '200')) return reply('⚠️ WhatsApp could not promote every target.');
    await reply('✅ Promotion request sent.');
  }
};
