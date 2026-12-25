import { KnightBotApiError, requestKnightBot } from '../../lib/knightbot.js';
import {
  extractToolMedia,
  getCommandInput,
  replyWithToolError
} from '../../lib/knightbotTools.js';

export default {
  name: 'tts',
  category: 'Tools',
  description: 'Convert text to speech.',
  cooldownMs: 5_000,
  async execute({ args, body, meta, msg, reply, sock }) {
    const input = getCommandInput(body, meta.prefix, args);
    const { language, text } = parseTtsInput(input);
    if (!text) return reply(`Usage: ${meta.prefix}tts [language] <text>`);
    if (text.length > 2_000) return reply('⚠️ TTS text must be 2000 characters or fewer.');

    let media;
    try {
      const payload = await requestKnightBot('/api/tts', { lang: language, text });
      media = extractToolMedia(payload, 'audio');
      if (!media) throw new KnightBotApiError('INVALID_RESPONSE', 'Generated audio was missing.');
    } catch (error) {
      return replyWithToolError(error, reply, 'TTS');
    }

    await sock.sendMessage(meta.jid, {
      audio: media.value,
      mimetype: media.contentType || 'audio/mpeg',
      ptt: false
    }, { quoted: msg });
  }
};

function parseTtsInput(input) {
  const match = input.match(/^([a-z]{2,3}(?:-[a-z]{2,4})?)\s+([\s\S]+)$/i);
  if (!match) return { language: 'en', text: input.trim() };
  return { language: match[1], text: match[2].trim() };
}
