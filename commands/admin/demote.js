import { getTargetJids } from '../../lib/permissions.js';

export default {
  name: 'demote',
  category: 'Group Admin',
  description: 'Demote an admin.',
  groupOnly: true,
  groupAdmin: true,
  botAdmin: true,
  async execute({ sock, msg, args, meta, reply }) {
    const targets = getTargetJids(msg, args);
    if (!targets.length) return reply('Mention or reply to an admin to demote.');
    const group = await sock.groupMetadata(meta.jid);
    if (targets.some((jid) => jid === group.owner
      || !group.participants.some((participant) => participant.id === jid && participant.admin))) {
      return reply('⛔ Each target must be a current admin, and the group owner cannot be demoted.');
    }
    const results = await sock.groupParticipantsUpdate(meta.jid, targets, 'demote');
    if (results.some((entry) => entry.status !== '200')) return reply('⚠️ WhatsApp could not demote every target.');
    await reply('✅ Demotion request sent.');
  }
};
