import config from '../../config.js';

export default {
  name: 'info',
  category: 'General',
  description: 'Show bot information.',
  async execute({ reply }) {
    await reply(`🤖 *${config.botName}*\nA modular WhatsApp bot powered by Baileys.\nMode: ${config.mode}`);
  }
};
