import { formatDuration } from '../../lib/functions.js';

export default {
  name: 'runtime',
  aliases: ['uptime'],
  category: 'General',
  description: 'Show bot uptime.',
  async execute({ reply }) {
    await reply(`⏱️ Uptime: *${formatDuration(process.uptime())}*`);
  }
};
