export default {
  name: 'mute',
  category: 'Group Admin',
  description: 'Restrict group messaging to admins.',
  groupOnly: true,
  groupAdmin: true,
  botAdmin: true,
  async execute({ sock, meta, reply }) {
    await sock.groupSettingUpdate(meta.jid, 'announcement');
    await reply('🔇 Group messaging is now restricted to admins.');
  }
};
