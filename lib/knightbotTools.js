import { KnightBotApiError } from './knightbot.js';
import { logger } from './logger.js';
import config from '../config.js';

const DATA_URI_PATTERN = /^data:(image\/(?:png|jpeg|jpg|webp)|audio\/(?:mpeg|mp3|ogg|wav|aac)|video\/mp4);base64,([a-z0-9+/]+=*)$/i;
const MAX_INLINE_MEDIA_BYTES = 20 * 1024 * 1024;

export function getCommandInput(body, prefix, args = []) {
  if (typeof body !== 'string') return args.join(' ').trim();
  const commandText = body.slice(prefix.length).trimStart();
  const separator = commandText.search(/\s/);
  return separator < 0 ? '' : commandText.slice(separator).trim();
}

export function normalizeWebsiteUrl(input) {
  if (typeof input !== 'string' || !input.trim() || input.length > 2_000) return null;
  const value = input.trim();
  const candidate = /^[a-z][a-z\d+.-]*:\/\//i.test(value) ? value : `https://${value}`;
  let url;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  if (!['http:', 'https:'].includes(url.protocol)
    || !url.hostname
    || url.username
    || url.password) {
    return null;
  }
  return url.href;
}

export function extractToolMedia(payload, expectedType) {
  if (payload?.kind === 'media') {
    if (payload.mediaType !== expectedType || !Buffer.isBuffer(payload.data)) return null;
    return {
      value: payload.data,
      contentType: payload.contentType || defaultMimeType(expectedType)
    };
  }

  const result = payload?.result;
  const sources = [result, result?.data, payload?.data, payload];
  const fields = expectedType === 'image'
    ? ['image', 'imageUrl', 'image_url', 'screenshot', 'qr', 'download', 'url']
    : expectedType === 'audio'
      ? ['audio', 'audioUrl', 'audio_url', 'download', 'url']
      : ['video', 'videoUrl', 'video_url', 'download', 'url'];

  for (const source of sources) {
    if (typeof source === 'string') {
      const media = parseMediaValue(source, expectedType);
      if (media) return media;
      continue;
    }
    if (!source || typeof source !== 'object') continue;

    const contentType = source.contentType || source.mimeType || source.mimetype;
    for (const field of fields) {
      const media = parseMediaValue(source[field], expectedType, contentType);
      if (media) return media;
    }
  }
  return null;
}

export async function replyWithToolError(error, reply, toolName) {
  const code = error instanceof KnightBotApiError ? error.code : 'UNEXPECTED';
  const status = error instanceof KnightBotApiError ? error.status : undefined;
  logger.warn({ code, status, tool: toolName }, 'KnightBot tool request failed');
  if (code === 'TIMEOUT') return reply('⏳ The request timed out. Please try again.');
  if (code === 'NOT_CONFIGURED') return reply('⚠️ The API key is not configured.');
  if (code === 'HTTP' && status === 429) {
    return reply(`⚠️ ${toolName} API rate limit reached. Check your API-key usage and retry after the quota resets.`);
  }
  if (code === 'HTTP') {
    return reply(`⚠️ ${toolName} API returned HTTP ${status || 'an error'}. Please try again later.`);
  }
  if (code === 'MEDIA_TOO_LARGE' && toolName === 'Video download') {
    return reply('⚠️ The downloaded video is too large to send.');
  }
  if (code === 'MEDIA_TOO_LARGE') return reply('⚠️ The generated media is too large to send.');
  if (code === 'INVALID_RESPONSE') return reply('⚠️ The API returned an invalid response.');
  if (code === 'API' && toolName === 'TTS') {
    return reply('⚠️ Audio generation failed. Check the language code and try again.');
  }
  return reply(`⚠️ ${toolName} failed. Please try again later.`);
}

function parseMediaValue(value, expectedType, declaredContentType) {
  if (value && typeof value === 'object' && typeof value.url === 'string') {
    value = value.url;
  }
  if (typeof value !== 'string' || !value.trim()) return null;

  const dataUri = DATA_URI_PATTERN.exec(value.trim());
  if (dataUri) {
    const contentType = dataUri[1].toLowerCase().replace('image/jpg', 'image/jpeg')
      .replace('audio/mp3', 'audio/mpeg');
    if (!contentType.startsWith(`${expectedType}/`)) return null;
    const data = Buffer.from(dataUri[2], 'base64');
    if (!data.length || data.length > MAX_INLINE_MEDIA_BYTES) {
      throw new KnightBotApiError('MEDIA_TOO_LARGE', 'Inline API media exceeds the size limit.');
    }
    return { value: data, contentType };
  }

  let url;
  try {
    url = new URL(value);
  } catch {
    if (!value.startsWith('/') || value.startsWith('//')) return null;
    try {
      url = new URL(value, config.api.baseUrl);
    } catch {
      return null;
    }
  }
  if (url.protocol !== 'https:' || url.username || url.password) return null;
  return {
    value: { url: url.href },
    contentType: normalizeMimeType(declaredContentType, url, expectedType)
  };
}

function normalizeMimeType(value, url, expectedType) {
  if (typeof value === 'string' && value.toLowerCase().startsWith(`${expectedType}/`)) {
    return value;
  }
  const extension = url.pathname.split('.').pop()?.toLowerCase();
  if (expectedType === 'image') {
    if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg';
    if (extension === 'webp') return 'image/webp';
    return 'image/png';
  }
  if (expectedType === 'video') return 'video/mp4';
  if (extension === 'ogg' || extension === 'oga') return 'audio/ogg';
  if (extension === 'wav') return 'audio/wav';
  if (extension === 'aac') return 'audio/aac';
  return 'audio/mpeg';
}

function defaultMimeType(type) {
  if (type === 'audio') return 'audio/mpeg';
  if (type === 'video') return 'video/mp4';
  return 'image/png';
}
