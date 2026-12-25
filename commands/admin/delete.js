export default {
  name: 'delete',
  category: 'Group Admin',
  description: 'Delete this bot-authored message or a quoted bot message.',
  groupOnly: true,
  groupAdmin: true,
  botAdmin: true,
  async execute({ sock, msg, meta, reply }) {
    const context = msg.message?.extendedTextMessage?.contextInfo;
    if (context?.stanzaId && context.participant?.split(':')[0] === sock.user?.id?.split(':')[0]) {
      await sock.sendMessage(meta.jid, {
        delete: {
          remoteJid: meta.jid,
          id: context.stanzaId,
          participant: context.participant
        }
      });
      return;
    }
    await sock.sendMessage(meta.jid, { delete: msg.key });
    await reply('🗑️ Deleted the command message.');
  }
};
