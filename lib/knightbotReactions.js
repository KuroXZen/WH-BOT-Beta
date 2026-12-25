import {
  getKnightBotReaction,
  KnightBotApiError,
  KNIGHTBOT_REACTION_TYPES
} from './knightbot.js';
import { logger } from './logger.js';
import { optimizeReactionGif, ReactionMediaError } from './reactionMedia.js';

const reactionTypes = new Set(KNIGHTBOT_REACTION_TYPES);

export async function loadKnightBotReaction(type, retriesRemaining = 1) {
  try {
    const payload = await getKnightBotReaction(type);
    const gif = getGifSource(payload);
    if (!gif) {
      throw new KnightBotApiError('INVALID_RESPONSE', 'Reaction API did not return a GIF.');
    }
    return {
      video: await optimizeReactionGif(gif),
      anime: getAnime(payload)
    };
  } catch (error) {
    if (retriesRemaining > 0 && isTransientError(error)) {
      return loadKnightBotReaction(type, retriesRemaining - 1);
    }
    throw error;
  }
}

export function createKnightBotReactionCommand(type) {
  if (!reactionTypes.has(type)) throw new Error(`Unsupported reaction command: ${type}`);

  return {
    name: type,
    category: 'Reactions',
    description: `Send a ${type} reaction GIF.`,
    cooldownMs: 2_000,
    async execute({ sock, msg, meta, reply }) {
      let video;
      let anime;
      try {
        ({ video, anime } = await loadKnightBotReaction(type));
      } catch (error) {
        const code = error instanceof KnightBotApiError || error instanceof ReactionMediaError
          ? error.code
          : 'UNEXPECTED';
        logger.warn({ code, reaction: type }, 'KnightBot reaction request failed');
        if (code === 'TIMEOUT' || code === 'DOWNLOAD_TIMEOUT' || code === 'PROCESSING_TIMEOUT') {
          return reply('⏳ The reaction timed out while loading. Please try again.');
        }
        if (code === 'NOT_CONFIGURED') return reply('⚠️ The API key is not configured.');
        if (code === 'GIF_TOO_LARGE' || code === 'VIDEO_TOO_LARGE' || code === 'MEDIA_TOO_LARGE') {
          return reply('⚠️ This reaction GIF is too large to send.');
        }
        if (code === 'INVALID_URL' || code === 'UNSUPPORTED_MEDIA' || code === 'INVALID_RESPONSE') {
          return reply('⚠️ The reaction API returned an invalid or unsupported GIF.');
        }
        if (code === 'FFMPEG_UNAVAILABLE') {
          return reply('⚠️ GIF optimization is unavailable. Please reinstall the bot dependencies.');
        }
        return reply('⚠️ The reaction GIF could not be loaded. Please try again later.');
      }

      const caption = `✨ *${type.toUpperCase()}*${anime ? `\n🎬 Anime: ${anime}` : ''}`;
      await sock.sendMessage(meta.jid, {
        video,
        mimetype: 'video/mp4',
        gifPlayback: true,
        caption
      }, { quoted: msg });
    }
  };
}

function isTransientError(error) {
  if (error instanceof KnightBotApiError) {
    return error.code === 'NETWORK'
      || error.code === 'TIMEOUT'
      || error.status === 429
      || error.status >= 500;
  }
  if (error instanceof ReactionMediaError) {
    return error.code === 'DOWNLOAD_TIMEOUT'
      || (error.code === 'DOWNLOAD_FAILED' && (!error.status || error.status === 429 || error.status >= 500));
  }
  return false;
}

function getGifSource(payload) {
  if (payload?.kind === 'media'
    && payload.mediaType === 'image'
    && Buffer.isBuffer(payload.data)) {
    return payload.data;
  }

  const result = payload?.result;
  if (typeof result === 'string') return result;
  const url = getUrl(result?.url)
    || getUrl(result?.image)
    || getUrl(payload?.url)
    || getUrl(payload?.image);
  return url || null;
}

function getUrl(value) {
  if (typeof value === 'string') return value;
  if (value && typeof value.url === 'string') return value.url;
  return '';
}

function getAnime(payload) {
  const anime = payload?.result?.anime ?? payload?.anime;
  return typeof anime === 'string' ? anime.trim().slice(0, 120) : '';
}
