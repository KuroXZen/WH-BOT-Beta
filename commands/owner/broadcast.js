import config from '../../config.js';
import { getMessageText } from '../../lib/serialize.js';

export default {
  name: 'broadcast',
  category: 'Owner',
  description: 'Send a message to explicitly configured groups.',
  ownerOnly: true,
  cooldownMs: 60_000,
  async execute({ sock, msg, args, reply }) {
    if (!config.broadcastGroups.length) {
      return reply('ℹ️ Set BROADCAST_GROUPS to the group JIDs that have explicitly agreed to receive broadcasts.');
    }
    const text = args.join(' ').trim() || getMessageText(msg.message?.extendedTextMessage?.contextInfo?.quotedMessage || {});
    if (!text || text.length > 4_000) return reply('Usage: .broadcast <message> (maximum 4000 characters).');
    let sent = 0;
    for (const groupJid of config.broadcastGroups.slice(0, 20)) {
      await sock.sendMessage(groupJid, { text: `📢 *${config.botName}*\n\n${text}` });
      sent += 1;
      await new Promise((resolve) => setTimeout(resolve, 750));
    }
    await reply(`✅ Broadcast sent to ${sent} configured group(s).`);
  }
};
