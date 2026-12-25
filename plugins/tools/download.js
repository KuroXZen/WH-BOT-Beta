import { KnightBotApiError, requestKnightBot } from '../../lib/knightbot.js';
import {
  extractToolMedia,
  getCommandInput,
  normalizeWebsiteUrl,
  replyWithToolError
} from '../../lib/knightbotTools.js';
import { downloadVideo, optimizeDownloadedVideo, ReactionMediaError } from '../../lib/reactionMedia.js';
import { logger } from '../../lib/logger.js';

const MAX_VIDEO_BYTES = 14 * 1024 * 1024;

export default {
  name: 'download',
  category: 'Tools',
  description: 'Download a video as MP4 from a URL.',
  cooldownMs: 5_000,
  async execute({ args, body, meta, msg, reply, sock }) {
    const input = getCommandInput(body, meta.prefix, args);
    if (!input) return reply(`Usage: ${meta.prefix}download <video URL>`);
    const url = normalizeWebsiteUrl(input);
    if (!url) return reply('⚠️ Enter a valid HTTP or HTTPS video URL.');

    let media;
    try {
      const hostname = new URL(url).hostname.toLowerCase();
      const isTikTokUrl = hostname === 'tiktok.com' || hostname.endsWith('.tiktok.com');
      const payload = isTikTokUrl
        ? await requestKnightBot('/api/download/tiktok', { url })
        : await requestKnightBot('/api/download', { type: 'mp4', url });
      media = extractToolMedia(payload, 'video');
      if (!media) throw new KnightBotApiError('INVALID_RESPONSE', 'Downloaded video was missing.');
      const source = Buffer.isBuffer(media.value)
        ? media.value
        : await downloadVideo(media.value.url);
      media = { ...media, value: await optimizeDownloadedVideo(source) };
    } catch (error) {
      if (error instanceof ReactionMediaError) {
        logger.warn({
          code: error.code,
          reason: error.message.slice(0, 500),
          tool: 'Video download'
        }, 'Downloaded video processing failed');
        if (error.code === 'VIDEO_TOO_LARGE') {
          return reply('⚠️ The downloaded video is too large to send.');
        }
        if (error.code === 'PROCESSING_TIMEOUT') {
          return reply('⏳ Preparing the video timed out. Please try again.');
        }
        if (error.code === 'FFMPEG_UNAVAILABLE') {
          return reply('⚠️ Video optimization is unavailable. Please reinstall the bot dependencies.');
        }
        return reply('⚠️ The downloaded video could not be prepared for WhatsApp.');
      }
      return replyWithToolError(error, reply, 'Video download');
    }

    await sock.sendMessage(meta.jid, {
      video: media.value,
      mimetype: media.contentType || 'video/mp4',
      caption: '📥 Downloaded video'
    }, { quoted: msg });
  }
};
