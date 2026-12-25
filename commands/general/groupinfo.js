export default {
  name: 'groupinfo',
  category: 'General',
  description: 'Show current group details.',
  groupOnly: true,
  async execute({ sock, meta, reply }) {
    const group = await sock.groupMetadata(meta.jid);
    const admins = group.participants.filter((participant) => participant.admin).length;
    await reply(`👥 *${group.subject}*\n🆔 ${group.id}\n👤 Members: ${group.participants.length}\n🛡️ Admins: ${admins}`);
  }
};
