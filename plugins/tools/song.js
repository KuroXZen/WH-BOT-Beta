import { KnightBotApiError, requestKnightBot } from '../../lib/knightbot.js';
import {
  extractToolMedia,
  getCommandInput,
  normalizeWebsiteUrl,
  replyWithToolError
} from '../../lib/knightbotTools.js';
import { downloadAudio, ReactionMediaError } from '../../lib/reactionMedia.js';
import { logger } from '../../lib/logger.js';

export default {
  name: 'song',
  category: 'Tools',
  description: 'Download a song as MP3 from a YouTube URL.',
  cooldownMs: 5_000,
  async execute({ args, body, meta, msg, reply, sock }) {
    const input = getCommandInput(body, meta.prefix, args);
    if (!input) return reply(`Usage: ${meta.prefix}song <YouTube URL or song name and artist>`);
    if (input.length > 2_000) return reply('⚠️ Song search must be 2000 characters or fewer.');

    let query = input.trim();
    const isUrl = looksLikeUrl(query);
    if (isUrl) {
      query = normalizeWebsiteUrl(query);
      if (!query) return reply('⚠️ Enter a valid HTTP or HTTPS song URL.');
    }

    let media;
    try {
      const payload = isUrl
        ? await requestKnightBot('/api/download/ytaudio', { format: '128kbps', url: query })
        : await requestKnightBot('/api/ytmp3', { query });
      media = extractToolMedia(payload, 'audio');
      if (!media) throw new KnightBotApiError('INVALID_RESPONSE', 'Downloaded audio was missing.');
      const audio = Buffer.isBuffer(media.value)
        ? media.value
        : await downloadAudio(media.value.url);
      media = { ...media, value: audio };
    } catch (error) {
      if (error instanceof ReactionMediaError) {
        logger.warn({
          code: error.code,
          reason: error.message.slice(0, 500),
          tool: 'Song download'
        }, 'Downloaded song could not be prepared');
        if (error.code === 'AUDIO_TOO_LARGE') {
          return reply('⚠️ The downloaded song is too large to send.');
        }
        if (error.code === 'DOWNLOAD_TIMEOUT') {
          return reply('⏳ Downloading the song timed out. Please try again.');
        }
        return reply('⚠️ The song could not be downloaded for WhatsApp.');
      }
      return replyWithToolError(error, reply, 'Song download');
    }

    await sock.sendMessage(meta.jid, {
      audio: media.value,
      mimetype: media.contentType || 'audio/mpeg',
      ptt: false
    }, { quoted: msg });
  }
};

function looksLikeUrl(input) {
  return /^[a-z][a-z\d+.-]*:\/\//i.test(input)
    || /^(?:www\.)?(?:youtube\.com|youtu\.be)(?:[/:?#]|$)/i.test(input);
}
