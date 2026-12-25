import { KnightBotApiError, requestKnightBot } from '../../lib/knightbot.js';
import {
  extractToolMedia,
  getCommandInput,
  replyWithToolError
} from '../../lib/knightbotTools.js';

export default {
  name: 'qr',
  category: 'Tools',
  description: 'Generate a QR code from text or a URL.',
  cooldownMs: 3_000,
  async execute({ args, body, meta, msg, reply, sock }) {
    const text = getCommandInput(body, meta.prefix, args);
    if (!text) return reply(`Usage: ${meta.prefix}qr <text or URL>`);
    if (text.length > 2_000) return reply('⚠️ QR input must be 2000 characters or fewer.');

    let media;
    try {
      const payload = await requestKnightBot('/api/qr', { text });
      media = extractToolMedia(payload, 'image');
      if (!media) throw new KnightBotApiError('INVALID_RESPONSE', 'QR image was missing.');
    } catch (error) {
      return replyWithToolError(error, reply, 'QR generation');
    }

    await sock.sendMessage(meta.jid, {
      image: media.value,
      caption: '🔳 QR code'
    }, { quoted: msg });
  }
};
