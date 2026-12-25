import config from '../config.js';

export const KNIGHTBOT_REACTION_TYPES = Object.freeze([
  'hug', 'slap', 'kiss', 'pat', 'cuddle', 'poke', 'dance', 'cry', 'bite',
  'blush', 'bonk', 'wave', 'wink', 'smile', 'smug', 'tickle', 'highfive',
  'handhold', 'yeet', 'punch', 'feed', 'happy', 'bored', 'angry', 'confused',
  'facepalm', 'shrug', 'sleep', 'laugh'
]);
const supportedReactionTypes = new Set(KNIGHTBOT_REACTION_TYPES);
const MAX_API_MEDIA_BYTES = 25 * 1024 * 1024;

export class KnightBotApiError extends Error {
  constructor(code, message, status) {
    super(message);
    this.name = 'KnightBotApiError';
    this.code = code;
    this.status = status;
  }
}

export async function requestKnightBot(endpointPath, query = {}) {
  if (!config.api.apiKey) {
    throw new KnightBotApiError('NOT_CONFIGURED', 'API_KEY is not configured.');
  }

  let endpoint;
  try {
    const baseUrl = new URL(config.api.baseUrl);
    if (baseUrl.protocol !== 'https:' || !endpointPath.startsWith('/api/')) {
      throw new Error('Unsupported KnightBot API URL.');
    }
    endpoint = new URL(endpointPath, baseUrl);
    if (endpoint.origin !== baseUrl.origin) throw new Error('Endpoint origin mismatch.');
  } catch {
    throw new KnightBotApiError('CONFIGURATION', 'KnightBot API configuration is invalid.');
  }

  for (const [key, value] of Object.entries(query)) {
    endpoint.searchParams.set(key, String(value));
  }
  endpoint.searchParams.set('apikey', config.api.apiKey);

  let response;
  try {
    response = await fetch(endpoint, {
      method: 'GET',
      headers: { accept: 'application/json, image/*, video/*, audio/*, text/plain' },
      signal: AbortSignal.timeout(config.api.timeoutMs)
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new KnightBotApiError('TIMEOUT', 'KnightBot API request timed out.');
    }
    throw new KnightBotApiError('NETWORK', 'Could not reach the KnightBot API.');
  }

  if (!response.ok) {
    throw new KnightBotApiError('HTTP', `KnightBot API returned HTTP ${response.status}.`, response.status);
  }

  const contentType = response.headers.get('content-type')
    ?.split(';', 1)[0]
    .trim()
    .toLowerCase() || '';
  const mediaType = contentType.split('/')[0];
  const isMp4Download = contentType === 'application/octet-stream'
    && ((endpoint.pathname === '/api/download' && endpoint.searchParams.get('type') === 'mp4')
      || endpoint.pathname === '/api/download/tiktok');
  const isMp3Download = endpoint.pathname === '/api/download/ytaudio'
    && contentType === 'application/octet-stream';
  if (['image', 'video', 'audio'].includes(mediaType) || isMp4Download || isMp3Download) {
    const contentLength = Number(response.headers.get('content-length'));
    if (Number.isFinite(contentLength) && contentLength > MAX_API_MEDIA_BYTES) {
      throw new KnightBotApiError('MEDIA_TOO_LARGE', 'KnightBot API media exceeds the size limit.');
    }
    const data = Buffer.from(await response.arrayBuffer());
    if (data.length > MAX_API_MEDIA_BYTES) {
      throw new KnightBotApiError('MEDIA_TOO_LARGE', 'KnightBot API media exceeds the size limit.');
    }
    return {
      kind: 'media',
      mediaType: isMp4Download ? 'video' : isMp3Download ? 'audio' : mediaType,
      contentType: isMp4Download ? 'video/mp4' : isMp3Download ? 'audio/mpeg' : contentType,
      data
    };
  }
  if (contentType === 'text/plain') {
    const text = await response.text();
    if (!text.trim()) {
      throw new KnightBotApiError('INVALID_RESPONSE', 'KnightBot API returned an empty response.');
    }
    return { result: text.trim() };
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new KnightBotApiError('INVALID_RESPONSE', 'KnightBot API did not return valid JSON.');
  }
  if (payload?.success === false || (typeof payload?.status === 'number' && payload.status >= 400)) {
    throw new KnightBotApiError('API', 'KnightBot API reported a request failure.', payload.status);
  }
  return payload;
}

export async function chatWithKnightBot(question) {
  if (typeof question !== 'string' || !question.trim()) {
    throw new KnightBotApiError('EMPTY_QUESTION', 'Question cannot be empty.');
  }

  const payload = await requestKnightBot('/api/ai/chat', { q: question.trim() });
  if (typeof payload?.result !== 'string' || !payload.result.trim()) {
    throw new KnightBotApiError('INVALID_RESPONSE', 'KnightBot API response did not contain a result.');
  }

  return payload.result.trim();
}

export async function getKnightBotFunResponse(type) {
  const supportedTypes = new Set(['joke', 'meme', 'roast', 'insult', 'compliment', 'flirt']);
  if (!supportedTypes.has(type)) {
    throw new KnightBotApiError('CONFIGURATION', 'Unsupported KnightBot fun endpoint.');
  }

  return requestKnightBot(`/api/fun/${type}`);
}

export async function getKnightBotReaction(type) {
  if (!supportedReactionTypes.has(type)) {
    throw new KnightBotApiError('CONFIGURATION', 'Unsupported KnightBot reaction.');
  }

  try {
    return await requestKnightBot(`/api/gif/${type}`);
  } catch (error) {
    if (!(error instanceof KnightBotApiError) || ![404, 405].includes(error.status)) {
      throw error;
    }
    return requestKnightBot('/api/gif', { type });
  }
}
