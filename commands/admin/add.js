import { getTargetJids } from '../../lib/permissions.js';

export default {
  name: 'add',
  category: 'Group Admin',
  description: 'Invite a phone number to the group.',
  groupOnly: true,
  groupAdmin: true,
  botAdmin: true,
  async execute({ sock, msg, args, meta, reply }) {
    const targets = getTargetJids(msg, args);
    if (!targets.length) return reply('Usage: .add <country-code-and-phone-number>');
    const results = await sock.groupParticipantsUpdate(meta.jid, targets, 'add');
    if (results.some((entry) => entry.status !== '200')) {
      return reply('⚠️ WhatsApp did not add every selected number. They may need to join through an invite link.');
    }
    await reply('✅ Invitation request sent. WhatsApp may require the person to join through an invite link.');
  }
};
