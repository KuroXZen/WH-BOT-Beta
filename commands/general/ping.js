import { logger } from '../../lib/logger.js';
import { loadKnightBotReaction } from '../../lib/knightbotReactions.js';
import { KnightBotApiError } from '../../lib/knightbot.js';
import { ReactionMediaError } from '../../lib/reactionMedia.js';

export default {
  name: 'ping',
  category: 'General',
  description: 'Check the bot response time and send a wave animation.',
  async execute({ sock, msg, reply }) {
    const started = Date.now();
    await sock.sendMessage(msg.key.remoteJid, { text: '🏓 Pong!' }, { quoted: msg });
    await reply(`⚡ Response: ${Date.now() - started} ms`);

    let video;
    try {
      ({ video } = await loadKnightBotReaction('wave'));
    } catch (error) {
      const code = error instanceof KnightBotApiError || error instanceof ReactionMediaError
        ? error.code
        : 'UNEXPECTED';
      logger.warn({ code, reaction: 'wave' }, 'Ping animation request failed');
      await reply('⚠️ The ping animation is unavailable right now.');
      return;
    }

    await sock.sendMessage(msg.key.remoteJid, {
      video,
      mimetype: 'video/mp4',
      gifPlayback: true,
      caption: '👋'
    }, { quoted: msg });
  }
};
