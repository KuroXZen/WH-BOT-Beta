export default {
  name: 'tagall',
  category: 'Group Admin',
  description: 'Mention all group members.',
  groupOnly: true,
  groupAdmin: true,
  async execute({ sock, msg, args, meta }) {
    const mentions = meta.participants.map((participant) => participant.id);
    const lines = meta.participants.map((participant) => `┃ @${participant.id.split('@')[0]}`);
    await sock.sendMessage(meta.jid, {
      text: `📣 *${args.join(' ') || 'Attention everyone!'}*\n${lines.join('\n')}`,
      mentions
    }, { quoted: msg });
  }
};
