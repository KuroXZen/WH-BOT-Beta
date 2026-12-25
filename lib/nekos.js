import config from '../config.js';
import { logger } from './logger.js';

const API_BASE_URL = 'https://nekos.life/api/v2/img/';
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const IMAGE_TYPES = new Set([
  'waifu',
  'neko',
  'fox_girl',
  'kitsune',
  'holo',
  'wallpaper',
  'kemonomimi'
]);
const MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

export class NekosApiError extends Error {
  constructor(code, message, status) {
    super(message);
    this.name = 'NekosApiError';
    this.code = code;
    this.status = status;
  }
}

export async function getNekosImage(type) {
  if (!IMAGE_TYPES.has(type)) {
    throw new NekosApiError('UNSUPPORTED_TYPE', 'Unsupported image category.');
  }

  if (type === 'kitsune' || type === 'kemonomimi') {
    const image = await getNekosBestImage('kitsune');
    return type === 'kemonomimi' ? { ...image, fallbackType: 'kitsune' } : image;
  }

  if (type === 'holo') {
    try {
      return await getNekosLifeImage(type);
    } catch (error) {
      if (!canUseImageFallback(error)) throw error;
      logger.warn({ code: error.code, type, fallback: 'waifu' }, 'Nekos image fallback selected');
      return { ...await getNekosLifeImage('waifu'), fallbackType: 'waifu' };
    }
  }

  return getNekosLifeImage(type);
}

async function getNekosLifeImage(type) {
  const endpoint = new URL(encodeURIComponent(type), API_BASE_URL);
  const response = await fetchWithTimeout(endpoint, config.api.timeoutMs, 'application/json');
  if (!response.ok) {
    throw new NekosApiError('HTTP', `Nekos API returned HTTP ${response.status}.`, response.status);
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new NekosApiError('INVALID_RESPONSE', 'Nekos API did not return valid JSON.');
  }

  return downloadImage(payload?.url, 'nekos.life');
}

async function getNekosBestImage(type) {
  const endpoint = new URL(encodeURIComponent(type), 'https://nekos.best/api/v2/');
  const response = await fetchWithTimeout(endpoint, config.api.timeoutMs, 'application/json');
  if (!response.ok) {
    throw new NekosApiError('HTTP', `Nekos image API returned HTTP ${response.status}.`, response.status);
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new NekosApiError('INVALID_RESPONSE', 'Nekos image API did not return valid JSON.');
  }

  return downloadImage(payload?.results?.[0]?.url, 'nekos.best');
}

async function downloadImage(value, allowedHost) {
  const imageUrl = validateImageUrl(value, allowedHost);
  if (!imageUrl) {
    throw new NekosApiError('INVALID_RESPONSE', 'Nekos API returned an invalid image URL.');
  }
  const imageResponse = await fetchWithTimeout(
    imageUrl,
    config.api.mediaTimeoutMs,
    'image/*'
  );
  if (!imageResponse.ok) {
    throw new NekosApiError('HTTP', `Nekos image returned HTTP ${imageResponse.status}.`, imageResponse.status);
  }

  const contentType = imageResponse.headers.get('content-type')
    ?.split(';', 1)[0]
    .trim()
    .toLowerCase();
  if (!MIME_TYPES.has(contentType)) {
    throw new NekosApiError('INVALID_RESPONSE', 'Nekos returned an unsupported image format.');
  }

  const contentLength = Number(imageResponse.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_BYTES) {
    throw new NekosApiError('MEDIA_TOO_LARGE', 'Nekos image exceeds the size limit.');
  }

  return {
    data: await readBoundedBody(imageResponse),
    contentType
  };
}

function canUseImageFallback(error) {
  return error instanceof NekosApiError
    && (error.code === 'NETWORK'
      || error.code === 'TIMEOUT'
      || (error.code === 'HTTP' && error.status >= 500));
}

export function createNekosImageCommand(name, type, aliases = []) {
  return {
    name,
    aliases,
    category: 'Anime',
    description: `Send a random ${name} anime image.`,
    cooldownMs: 3_000,
    async execute({ sock, msg, meta, reply }) {
      await sendNekosImage({ type, name, sock, msg, meta, reply });
    }
  };
}

export async function sendNekosImage({ type, name, sock, msg, meta, reply }) {
  let image;
  try {
    image = await getNekosImage(type);
  } catch (error) {
    const code = error instanceof NekosApiError ? error.code : 'UNEXPECTED';
    logger.warn({ code, type }, 'Nekos image request failed');
    if (code === 'TIMEOUT') return reply('⏳ Image request timed out. Please try again.');
    if (code === 'MEDIA_TOO_LARGE') return reply('⚠️ The image is too large to send.');
    if (code === 'INVALID_RESPONSE') return reply('⚠️ The image service returned an invalid response.');
    return reply('⚠️ Could not get an image right now. Please try again later.');
  }

  const category = name.replaceAll('_', ' ');
  const caption = image.fallbackType
    ? `🌸 Random ${category} image (${image.fallbackType} fallback)`
    : `🌸 Random ${category} image`;
  if (image.contentType === 'image/gif') {
    await sock.sendMessage(meta.jid, {
      video: image.data,
      mimetype: image.contentType,
      gifPlayback: true,
      caption
    }, { quoted: msg });
  } else {
    await sock.sendMessage(meta.jid, {
      image: image.data,
      mimetype: image.contentType,
      caption
    }, { quoted: msg });
  }
}

async function fetchWithTimeout(url, timeoutMs, accept) {
  try {
    return await fetch(url, {
      method: 'GET',
      headers: { accept },
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs)
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new NekosApiError('TIMEOUT', 'Nekos request timed out.');
    }
    throw new NekosApiError('NETWORK', 'Could not reach Nekos.');
  }
}

function validateImageUrl(value, allowedHost = 'nekos.life') {
  if (typeof value !== 'string' || value.length > 2_000) return null;
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  const hostname = url.hostname.toLowerCase();
  if (url.protocol !== 'https:'
    || url.username
    || url.password
    || (hostname !== allowedHost && !hostname.endsWith(`.${allowedHost}`))) {
    return null;
  }
  return url;
}

async function readBoundedBody(response) {
  if (!response.body) {
    throw new NekosApiError('INVALID_RESPONSE', 'Nekos returned an empty image.');
  }

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_IMAGE_BYTES) {
        await reader.cancel();
        throw new NekosApiError('MEDIA_TOO_LARGE', 'Nekos image exceeds the size limit.');
      }
      chunks.push(Buffer.from(value));
    }
  } catch (error) {
    if (error instanceof NekosApiError) throw error;
    throw new NekosApiError('NETWORK', 'Could not download the Nekos image.');
  }

  if (!total) throw new NekosApiError('INVALID_RESPONSE', 'Nekos returned an empty image.');
  return Buffer.concat(chunks, total);
}
