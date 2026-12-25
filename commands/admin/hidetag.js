export default {
  name: 'hidetag',
  category: 'Group Admin',
  description: 'Mention all members without listing them.',
  groupOnly: true,
  groupAdmin: true,
  async execute({ sock, msg, args, meta }) {
    await sock.sendMessage(meta.jid, {
      text: args.join(' ') || '📣 Attention everyone!',
      mentions: meta.participants.map((participant) => participant.id)
    }, { quoted: msg });
  }
};
