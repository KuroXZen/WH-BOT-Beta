import { getKnightBotFunResponse, KnightBotApiError } from './knightbot.js';
import { logger } from './logger.js';

const descriptions = {
  joke: 'Get a joke.',
  meme: 'Get a meme.',
  roast: 'Get a roast.',
  insult: 'Get a playful insult.',
  compliment: 'Get a compliment.',
  flirt: 'Get a flirt line.'
};

export function createKnightBotFunCommand(type) {
  return {
    name: type,
    category: 'Fun',
    description: descriptions[type],
    async execute({ sock, msg, meta, reply }) {
      let payload;
      try {
        payload = await getKnightBotFunResponse(type);
      } catch (error) {
        const code = error instanceof KnightBotApiError ? error.code : 'UNEXPECTED';
        logger.warn({ code, command: type }, 'KnightBot fun API request failed');
        if (code === 'TIMEOUT') return reply('⏳ The request timed out. Please try again.');
        if (code === 'NOT_CONFIGURED') return reply('⚠️ The API key is not configured.');
        if (code === 'INVALID_RESPONSE') return reply('⚠️ The fun API returned an invalid response.');
        return reply('⚠️ The fun API is unavailable. Please try again later.');
      }

      const text = getResponseText(payload);
      const media = getResponseMedia(payload, type);
      if (!media && !text) {
        return reply('⚠️ The fun API returned an invalid response.');
      }
      if (!media) return reply(text);

      const message = { [media.type]: media.value };
      if (media.type === 'image' || media.type === 'video') {
        message.caption = text || (type === 'meme' ? '😄 Here is a meme.' : '');
      } else if (media.type === 'audio') {
        message.mimetype = media.contentType || 'audio/mpeg';
      }
      await sock.sendMessage(meta.jid, message, { quoted: msg });
      if (media.type === 'audio' && text) await reply(text);
    }
  };
}

function getResponseText(payload) {
  const result = payload?.result;
  if (typeof result === 'string') {
    return isHttpsUrl(result) ? '' : result.trim();
  }

  const objects = [result, payload].filter((value) => value && typeof value === 'object');
  for (const value of objects) {
    if (typeof value.text === 'string' && value.text.trim()) return value.text.trim();
    if (typeof value.setup === 'string' && typeof value.punchline === 'string') {
      return `${value.setup.trim()}\n\n${value.punchline.trim()}`;
    }
    for (const field of ['message', 'joke', 'quote', 'caption', 'description']) {
      if (typeof value[field] === 'string' && value[field].trim()) return value[field].trim();
    }
  }
  return '';
}

function getResponseMedia(payload, commandType) {
  if (payload?.kind === 'media'
    && ['image', 'video', 'audio'].includes(payload.mediaType)
    && Buffer.isBuffer(payload.data)) {
    return {
      type: payload.mediaType,
      value: payload.data,
      contentType: payload.contentType
    };
  }

  const result = payload?.result;
  if (typeof result === 'string' && commandType === 'meme' && isHttpsUrl(result)) {
    return { type: 'image', value: { url: result } };
  }

  const sources = [result, payload].filter((value) => value && typeof value === 'object');
  const fields = [
    { names: ['image', 'imageUrl', 'image_url'], type: 'image' },
    { names: ['video', 'videoUrl', 'video_url'], type: 'video' },
    { names: ['audio', 'audioUrl', 'audio_url'], type: 'audio' }
  ];

  for (const source of sources) {
    for (const field of fields) {
      for (const name of field.names) {
        const url = getHttpsUrl(source[name]);
        if (url) return { type: field.type, value: { url } };
      }
    }

    const mediaType = getDeclaredMediaType(source);
    for (const name of ['media', 'mediaUrl', 'media_url', 'url']) {
      const url = getHttpsUrl(source[name]);
      if (url && (mediaType || commandType === 'meme')) {
        return { type: mediaType || 'image', value: { url } };
      }
    }
  }

  return null;
}

function getDeclaredMediaType(value) {
  const declaredType = String(value.mediaType || value.mimeType || value.type || '').toLowerCase();
  if (declaredType.startsWith('image/')) return 'image';
  if (declaredType.startsWith('video/')) return 'video';
  if (declaredType.startsWith('audio/')) return 'audio';
  return ['image', 'video', 'audio'].includes(declaredType) ? declaredType : '';
}

function getHttpsUrl(value) {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

function isHttpsUrl(value) {
  return Boolean(getHttpsUrl(value));
}
