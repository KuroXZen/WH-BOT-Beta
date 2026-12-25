import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, stat, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import ffmpegPath from 'ffmpeg-static';
import config from '../config.js';

const MAX_GIF_BYTES = 25 * 1024 * 1024;
const MAX_DOWNLOAD_BYTES = 25 * 1024 * 1024;
const MAX_AUDIO_BYTES = 16 * 1024 * 1024;
const MAX_PINTEREST_MEDIA_BYTES = 25 * 1024 * 1024;
const MAX_VIDEO_BYTES = 14 * 1024 * 1024;
const GIF_SIGNATURES = [Buffer.from('GIF87a'), Buffer.from('GIF89a')];
const PROFILES = [
  { dimension: 480, fps: 15, crf: 28 },
  { dimension: 360, fps: 12, crf: 32 },
  { dimension: 320, fps: 10, crf: 35 }
];
const DOWNLOAD_PROFILES = [
  { dimension: 720, fps: 30, crf: 24 },
  { dimension: 480, fps: 24, crf: 28 },
  { dimension: 360, fps: 20, crf: 32 }
];

export class ReactionMediaError extends Error {
  constructor(code, message, status) {
    super(message);
    this.name = 'ReactionMediaError';
    this.code = code;
    this.status = status;
  }
}

export async function optimizeReactionGif(source) {
  const gif = Buffer.isBuffer(source) ? source : await downloadGif(source);
  validateGif(gif);
  if (!ffmpegPath) {
    throw new ReactionMediaError('FFMPEG_UNAVAILABLE', 'Bundled FFmpeg is unavailable.');
  }

  const temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), 'kurox-reaction-'));
  const inputPath = path.join(temporaryDirectory, 'reaction.gif');

  try {
    await writeFile(inputPath, gif, { flag: 'wx' });
    for (const [index, profile] of PROFILES.entries()) {
      const outputPath = path.join(temporaryDirectory, `reaction-${index}.mp4`);
      await runFfmpeg(inputPath, outputPath, profile);
      const outputSize = (await stat(outputPath)).size;
      if (outputSize <= MAX_VIDEO_BYTES) return await readFile(outputPath);
      await unlink(outputPath);
    }

    throw new ReactionMediaError('VIDEO_TOO_LARGE', 'Optimized reaction exceeds the WhatsApp size limit.');
  } catch (error) {
    if (error instanceof ReactionMediaError) throw error;
    throw new ReactionMediaError('PROCESSING_FAILED', 'Could not optimize the reaction GIF.');
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
}

export async function optimizeDownloadedVideo(source) {
  if (!Buffer.isBuffer(source) || source.length > MAX_GIF_BYTES) {
    throw new ReactionMediaError('VIDEO_TOO_LARGE', 'Downloaded video exceeds the size limit.');
  }
  if (!ffmpegPath) {
    throw new ReactionMediaError('FFMPEG_UNAVAILABLE', 'Bundled FFmpeg is unavailable.');
  }

  const temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), 'kurox-download-'));
  const inputPath = path.join(temporaryDirectory, 'download.mp4');

  try {
    await writeFile(inputPath, source, { flag: 'wx' });
    for (const [index, profile] of DOWNLOAD_PROFILES.entries()) {
      const outputPath = path.join(temporaryDirectory, `download-${index}.mp4`);
      await runFfmpeg(inputPath, outputPath, profile, true);
      const outputSize = (await stat(outputPath)).size;
      if (outputSize <= MAX_VIDEO_BYTES) return await readFile(outputPath);
      await unlink(outputPath);
    }

    throw new ReactionMediaError('VIDEO_TOO_LARGE', 'Optimized video exceeds the WhatsApp size limit.');
  } catch (error) {
    if (error instanceof ReactionMediaError) throw error;
    throw new ReactionMediaError('PROCESSING_FAILED', 'Could not prepare the downloaded video.');
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
}

export async function downloadVideo(sourceUrl) {
  return downloadRemoteMedia(sourceUrl, 'video', MAX_DOWNLOAD_BYTES, 'VIDEO_TOO_LARGE');
}

export async function downloadAudio(sourceUrl) {
  return downloadRemoteMedia(sourceUrl, 'audio', MAX_AUDIO_BYTES, 'AUDIO_TOO_LARGE');
}

export async function downloadPinterestMedia(sourceUrl) {
  let url;
  try {
    url = new URL(sourceUrl);
  } catch {
    throw new ReactionMediaError('INVALID_URL', 'Pinterest media URL is invalid.');
  }
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new ReactionMediaError('INVALID_URL', 'Pinterest media URL must use HTTPS.');
  }
  if (url.origin === new URL(config.api.baseUrl).origin && config.api.apiKey) {
    url.searchParams.set('apikey', config.api.apiKey);
  }

  let response;
  try {
    response = await fetch(url, {
      headers: { accept: 'image/*, video/*, application/octet-stream' },
      signal: AbortSignal.timeout(config.api.mediaTimeoutMs)
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new ReactionMediaError('DOWNLOAD_TIMEOUT', 'Pinterest media download timed out.');
    }
    throw new ReactionMediaError('DOWNLOAD_FAILED', 'Could not download Pinterest media.');
  }
  if (!response.ok) {
    throw new ReactionMediaError(
      'DOWNLOAD_FAILED',
      `Pinterest media returned HTTP ${response.status}.`,
      response.status
    );
  }

  let finalUrl;
  try {
    finalUrl = new URL(response.url || url.href);
  } catch {
    throw new ReactionMediaError('INVALID_URL', 'Pinterest media redirect URL is invalid.');
  }
  if (finalUrl.protocol !== 'https:' || finalUrl.username || finalUrl.password) {
    throw new ReactionMediaError('INVALID_URL', 'Pinterest media redirect must use HTTPS.');
  }

  const contentType = response.headers.get('content-type')
    ?.split(';', 1)[0]
    .trim()
    .toLowerCase() || '';
  if (contentType
    && !contentType.startsWith('image/')
    && !contentType.startsWith('video/')
    && contentType !== 'application/octet-stream') {
    throw new ReactionMediaError('UNSUPPORTED_MEDIA', 'Pinterest URL did not return image or video data.');
  }

  const contentLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_PINTEREST_MEDIA_BYTES) {
    throw new ReactionMediaError('MEDIA_TOO_LARGE', 'Pinterest media exceeds the size limit.');
  }
  const data = await readLimitedBody(
    response,
    MAX_PINTEREST_MEDIA_BYTES,
    'MEDIA_TOO_LARGE',
    'Pinterest media exceeds the size limit.'
  );
  const mediaType = detectPinterestMediaType(contentType, url, data);
  const normalizedContentType = normalizePinterestContentType(contentType, url, data, mediaType);
  if (!mediaType || !normalizedContentType) {
    throw new ReactionMediaError('UNSUPPORTED_MEDIA', 'Pinterest media format is unsupported.');
  }
  return { data, mediaType, contentType: normalizedContentType };
}

async function downloadRemoteMedia(sourceUrl, mediaType, maxBytes, sizeErrorCode) {
  const mediaName = mediaType === 'audio' ? 'Audio' : 'Video';
  let url;
  try {
    url = new URL(sourceUrl);
  } catch {
    throw new ReactionMediaError('INVALID_URL', `Downloaded ${mediaType} URL is invalid.`);
  }
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new ReactionMediaError('INVALID_URL', `Downloaded ${mediaType} URL must use HTTPS.`);
  }

  if (url.origin === new URL(config.api.baseUrl).origin && config.api.apiKey) {
    url.searchParams.set('apikey', config.api.apiKey);
  }

  let response;
  try {
    response = await fetch(url, {
      headers: { accept: `${mediaType}/*, application/octet-stream` },
      signal: AbortSignal.timeout(config.api.mediaTimeoutMs)
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new ReactionMediaError('DOWNLOAD_TIMEOUT', `${mediaName} download timed out.`);
    }
    throw new ReactionMediaError('DOWNLOAD_FAILED', `Could not download the ${mediaType}.`);
  }
  if (!response.ok) {
    throw new ReactionMediaError(
      'DOWNLOAD_FAILED',
      `${mediaName} download returned HTTP ${response.status}.`,
      response.status
    );
  }

  let finalUrl;
  try {
    finalUrl = new URL(response.url || url.href);
  } catch {
    throw new ReactionMediaError('INVALID_URL', `${mediaName} redirect URL is invalid.`);
  }
  if (finalUrl.protocol !== 'https:' || finalUrl.username || finalUrl.password) {
    throw new ReactionMediaError('INVALID_URL', `${mediaName} redirect must use HTTPS.`);
  }

  const contentType = response.headers.get('content-type')
    ?.split(';', 1)[0]
    .trim()
    .toLowerCase();
  if (contentType && !contentType.startsWith(`${mediaType}/`) && contentType !== 'application/octet-stream') {
    throw new ReactionMediaError('UNSUPPORTED_MEDIA', `${mediaName} URL did not return ${mediaType} data.`);
  }

  const contentLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new ReactionMediaError(sizeErrorCode, `Downloaded ${mediaType} exceeds the size limit.`);
  }
  const data = await readLimitedBody(
    response,
    maxBytes,
    sizeErrorCode,
    `Downloaded ${mediaType} exceeds the size limit.`
  );
  if (!data.length) {
    throw new ReactionMediaError('UNSUPPORTED_MEDIA', `${mediaName} download was empty.`);
  }
  return data;
}

function detectPinterestMediaType(contentType, url, data) {
  if (contentType.startsWith('image/')) return 'image';
  if (contentType.startsWith('video/')) return 'video';

  const extension = path.extname(url.pathname).toLowerCase();
  if (['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(extension)) return 'image';
  if (['.mp4', '.m4v', '.mov', '.webm', '.mkv'].includes(extension)) return 'video';
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
    || data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    || ['GIF87a', 'GIF89a'].includes(data.subarray(0, 6).toString())
    || (data.subarray(0, 4).toString() === 'RIFF' && data.subarray(8, 12).toString() === 'WEBP')) {
    return 'image';
  }
  if (data.subarray(4, 8).toString() === 'ftyp'
    || data.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) {
    return 'video';
  }
  return '';
}

function normalizePinterestContentType(contentType, url, data, mediaType) {
  if (mediaType === 'image') {
    if (['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(contentType)) return contentType;
    const extension = path.extname(url.pathname).toLowerCase();
    if (extension === '.jpg' || extension === '.jpeg') return 'image/jpeg';
    if (extension === '.webp' || (data.subarray(8, 12).toString() === 'WEBP')) return 'image/webp';
    if (extension === '.gif' || ['GIF87a', 'GIF89a'].includes(data.subarray(0, 6).toString())) return 'image/gif';
    if (extension === '.png' || data.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return 'image/png';
    return '';
  }
  if (mediaType === 'video') {
    if (contentType.startsWith('video/')) return contentType;
    const extension = path.extname(url.pathname).toLowerCase();
    if (extension === '.webm' || data.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) {
      return 'video/webm';
    }
    if (extension === '.mov') return 'video/quicktime';
    return 'video/mp4';
  }
  return '';
}

async function downloadGif(sourceUrl) {
  let url;
  try {
    url = new URL(sourceUrl);
  } catch {
    throw new ReactionMediaError('INVALID_URL', 'Reaction GIF URL is invalid.');
  }
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new ReactionMediaError('INVALID_URL', 'Reaction GIF URL must use HTTPS.');
  }

  let response;
  try {
    response = await fetch(url, {
      headers: { accept: 'image/gif, application/octet-stream' },
      signal: AbortSignal.timeout(config.api.mediaTimeoutMs)
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new ReactionMediaError('DOWNLOAD_TIMEOUT', 'Reaction GIF download timed out.');
    }
    throw new ReactionMediaError('DOWNLOAD_FAILED', 'Could not download reaction GIF.');
  }
  if (!response.ok) {
    throw new ReactionMediaError(
      'DOWNLOAD_FAILED',
      `Reaction GIF returned HTTP ${response.status}.`,
      response.status
    );
  }

  let finalUrl;
  try {
    finalUrl = new URL(response.url || url.href);
  } catch {
    throw new ReactionMediaError('INVALID_URL', 'Reaction GIF redirect URL is invalid.');
  }
  if (finalUrl.protocol !== 'https:' || finalUrl.username || finalUrl.password) {
    throw new ReactionMediaError('INVALID_URL', 'Reaction GIF redirect must use HTTPS.');
  }

  const contentLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_GIF_BYTES) {
    throw new ReactionMediaError('GIF_TOO_LARGE', 'Reaction GIF exceeds the download size limit.');
  }
  return readLimitedBody(response, MAX_GIF_BYTES, 'GIF_TOO_LARGE', 'Reaction GIF exceeds the download size limit.');
}

async function readLimitedBody(response, maxBytes, errorCode, errorMessage) {
  const reader = response.body?.getReader();
  if (!reader) {
    const body = Buffer.from(await response.arrayBuffer());
    if (body.length > maxBytes) {
      throw new ReactionMediaError(errorCode, errorMessage);
    }
    return body;
  }

  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new ReactionMediaError(errorCode, errorMessage);
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, size);
}

function validateGif(gif) {
  if (!Buffer.isBuffer(gif) || gif.length > MAX_GIF_BYTES) {
    throw new ReactionMediaError('GIF_TOO_LARGE', 'Reaction GIF exceeds the download size limit.');
  }
  if (!GIF_SIGNATURES.some((signature) => gif.subarray(0, signature.length).equals(signature))) {
    throw new ReactionMediaError('UNSUPPORTED_MEDIA', 'Reaction response is not a supported GIF.');
  }
}

function runFfmpeg(inputPath, outputPath, profile, includeAudio = false) {
  const scale = `scale=w='min(${profile.dimension},iw)':h='min(${profile.dimension},ih)':force_original_aspect_ratio=decrease:flags=lanczos`;
  const filter = `${scale},pad=ceil(iw/2)*2:ceil(ih/2)*2,fps=${profile.fps},format=yuv420p`;
  const args = [
    '-hide_banner',
    '-loglevel', 'error',
    '-y',
    '-i', inputPath,
    '-vf', filter,
    ...(includeAudio ? ['-c:a', 'aac', '-b:a', '128k'] : ['-an']),
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-crf', String(profile.crf),
    '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    '-fs', String(MAX_VIDEO_BYTES + 1),
    outputPath
  ];

  return new Promise((resolve, reject) => {
    const ffmpeg = spawn(ffmpegPath, args, {
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'pipe']
    });
    let stderr = '';
    let settled = false;
    const timeout = setTimeout(() => {
      ffmpeg.kill();
      finish(new ReactionMediaError('PROCESSING_TIMEOUT', 'GIF optimization timed out.'));
    }, config.api.mediaTimeoutMs);

    const finish = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (error) reject(error);
      else resolve();
    };

    ffmpeg.stderr.on('data', (chunk) => {
      if (stderr.length < 4_000) stderr += chunk.toString().slice(0, 4_000 - stderr.length);
    });
    ffmpeg.once('error', () => {
      finish(new ReactionMediaError('FFMPEG_UNAVAILABLE', 'Could not start bundled FFmpeg.'));
    });
    ffmpeg.once('close', (code) => {
      if (code === 0) finish();
      else finish(new ReactionMediaError('PROCESSING_FAILED', `FFmpeg conversion failed (${code}): ${stderr}`));
    });
  });
}
