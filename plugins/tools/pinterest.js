import { KnightBotApiError, requestKnightBot } from '../../lib/knightbot.js';
import {
  extractToolMedia,
  getCommandInput,
  normalizeWebsiteUrl,
  replyWithToolError
} from '../../lib/knightbotTools.js';
import {
  downloadPinterestMedia,
  optimizeDownloadedVideo,
  optimizeReactionGif,
  ReactionMediaError
} from '../../lib/reactionMedia.js';
import { logger } from '../../lib/logger.js';

export default {
  name: 'pinterest',
  aliases: ['pin'],
  category: 'Tools',
  description: 'Download an image or video from a Pinterest URL.',
  cooldownMs: 5_000,
  async execute({ args, body, meta, msg, reply, sock }) {
    const input = getCommandInput(body, meta.prefix, args);
    if (!input) return reply(`Usage: ${meta.prefix}pinterest <Pinterest URL>`);
    const url = normalizeWebsiteUrl(input);
    if (!url) return reply('⚠️ Enter a valid HTTP or HTTPS Pinterest URL.');

    const hostname = new URL(url).hostname.toLowerCase();
    if (hostname !== 'pinterest.com' && !hostname.endsWith('.pinterest.com') && hostname !== 'pin.it') {
      return reply('⚠️ Enter a Pinterest or pin.it URL.');
    }

    let media;
    try {
      const payload = await requestKnightBot('/api/download/pinterest', { url });
      media = extractToolMedia(payload, 'video') || extractToolMedia(payload, 'image');
      if (!media) throw new KnightBotApiError('INVALID_RESPONSE', 'Pinterest media was missing.');
      const downloaded = Buffer.isBuffer(media.value)
        ? { data: media.value, mediaType: payload.mediaType, contentType: media.contentType }
        : await downloadPinterestMedia(media.value.url);
      if (!downloaded.mediaType) {
        throw new ReactionMediaError('UNSUPPORTED_MEDIA', 'Pinterest media type was not recognized.');
      }
      if (downloaded.mediaType === 'video') {
        media = {
          ...media,
          value: await optimizeDownloadedVideo(downloaded.data),
          mediaType: 'video',
          contentType: 'video/mp4'
        };
      } else if (downloaded.contentType === 'image/gif') {
        media = {
          ...media,
          value: await optimizeReactionGif(downloaded.data),
          mediaType: 'gif',
          contentType: 'video/mp4'
        };
      } else {
        media = { ...media, ...downloaded, value: downloaded.data };
      }
    } catch (error) {
      if (error instanceof ReactionMediaError) {
        logger.warn({
          code: error.code,
          reason: error.message.slice(0, 500),
          tool: 'Pinterest download'
        }, 'Pinterest media could not be prepared');
        if (['MEDIA_TOO_LARGE', 'VIDEO_TOO_LARGE'].includes(error.code)) {
          return reply('⚠️ Pinterest media is too large to send.');
        }
        if (error.code === 'DOWNLOAD_TIMEOUT' || error.code === 'PROCESSING_TIMEOUT') {
          return reply('⏳ Pinterest media processing timed out. Please try again.');
        }
        return reply('⚠️ Pinterest media could not be prepared for WhatsApp.');
      }
      return replyWithToolError(error, reply, 'Pinterest download');
    }

    const message = media.mediaType === 'video' || media.mediaType === 'gif'
      ? {
          video: media.value,
          mimetype: media.contentType,
          gifPlayback: media.mediaType === 'gif',
          caption: '📌 Pinterest download'
        }
      : {
          image: media.value,
          mimetype: media.contentType,
          caption: '📌 Pinterest download'
        };
    await sock.sendMessage(meta.jid, message, { quoted: msg });
  }
};
