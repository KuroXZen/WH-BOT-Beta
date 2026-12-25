export default {
  name: 'unmute',
  category: 'Group Admin',
  description: 'Allow all members to send group messages.',
  groupOnly: true,
  groupAdmin: true,
  botAdmin: true,
  async execute({ sock, meta, reply }) {
    await sock.groupSettingUpdate(meta.jid, 'not_announcement');
    await reply('🔊 Group messaging is now open to all members.');
  }
};
