import { KnightBotApiError, requestKnightBot } from '../../lib/knightbot.js';
import {
  extractToolMedia,
  getCommandInput,
  normalizeWebsiteUrl,
  replyWithToolError
} from '../../lib/knightbotTools.js';

export default {
  name: 'ssweb',
  category: 'Tools',
  description: 'Take a screenshot of a website.',
  cooldownMs: 5_000,
  async execute({ args, body, meta, msg, reply, sock }) {
    const input = getCommandInput(body, meta.prefix, args);
    if (!input) return reply(`Usage: ${meta.prefix}ssweb <website URL>`);
    const url = normalizeWebsiteUrl(input);
    if (!url) return reply('⚠️ Enter a valid HTTP or HTTPS website URL.');

    let media;
    try {
      const payload = await requestKnightBot('/api/ssweb', { url });
      media = extractToolMedia(payload, 'image');
      if (!media) throw new KnightBotApiError('INVALID_RESPONSE', 'Screenshot image was missing.');
    } catch (error) {
      return replyWithToolError(error, reply, 'Website screenshot');
    }

    await sock.sendMessage(meta.jid, {
      image: media.value,
      caption: '🌐 Website screenshot'
    }, { quoted: msg });
  }
};
