import config from '../../config.js';
import { formatDuration, readRandomImage } from '../../lib/functions.js';

export default {
  name: 'alive',
  category: 'General',
  description: 'Show bot status.',
  async execute({ sock, msg, reply }) {
    const uptime = formatDuration(process.uptime());
    const image = await readRandomImage(config.aliveImage);
    if (image) {
      await sock.sendMessage(msg.key.remoteJid, {
        image, caption: `✅ ${config.botName} is online.\n⏱️ Uptime: ${uptime}`
      }, { quoted: msg });
    } else {
      await reply(`✅ *${config.botName} is online!*\n⏱️ Uptime: ${uptime}`);
    }
  }
};
