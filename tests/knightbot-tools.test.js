import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCommands } from '../lib/functions.js';
import qrCommand from '../plugins/tools/qr.js';
import sswebCommand from '../plugins/tools/ssweb.js';
import ttsCommand from '../plugins/tools/tts.js';
import downloadCommand from '../plugins/tools/download.js';
import songCommand from '../plugins/tools/song.js';
import pinterestCommand from '../plugins/tools/pinterest.js';
import tiktokCommand from '../plugins/tools/tiktok.js';
import { optimizeReactionGif } from '../lib/reactionMedia.js';

const jid = '15551112222@s.whatsapp.net';
const msg = { key: { remoteJid: jid } };

test('ssweb validates and sends the website screenshot image', async () => {
  const originalFetch = globalThis.fetch;
  const sent = [];
  const website = 'example.com/path?a=one&b=two';
  globalThis.fetch = async (input) => {
    const url = new URL(input);
    assert.equal(url.pathname, '/api/ssweb');
    assert.equal(url.searchParams.get('url'), `https://${website}`);
    return new Response(JSON.stringify({
      success: true,
      result: { image: 'https://cdn.example/screenshot.png' }
    }), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    });
  };

  try {
    await sswebCommand.execute({
      args: [],
      body: `.ssweb ${website}`,
      meta: { jid, prefix: '.' },
      msg,
      reply: async (text) => assert.fail(text),
      sock: { sendMessage: async (...args) => sent.push(args) }
    });
    assert.equal(sent[0][1].image.url, 'https://cdn.example/screenshot.png');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('QR command sends generated image and preserves complete input', async () => {
  const originalFetch = globalThis.fetch;
  const sent = [];
  const text = 'text with spaces & symbols https://example.com/a?b=c';
  globalThis.fetch = async (input) => {
    const url = new URL(input);
    assert.equal(url.pathname, '/api/qr');
    assert.equal(url.searchParams.get('text'), text);
    return new Response(JSON.stringify({
      success: true,
      result: { url: 'https://cdn.example/qr.png' }
    }), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    });
  };

  try {
    await qrCommand.execute({
      args: [],
      body: `.qr ${text}`,
      meta: { jid, prefix: '.' },
      msg,
      reply: async (value) => assert.fail(value),
      sock: { sendMessage: async (...args) => sent.push(args) }
    });
    assert.equal(sent[0][1].image.url, 'https://cdn.example/qr.png');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('TTS defaults to English and supports a language prefix', async () => {
  const originalFetch = globalThis.fetch;
  const sent = [];
  const requests = [];
  globalThis.fetch = async (input) => {
    const url = new URL(input);
    requests.push({
      language: url.searchParams.get('lang'),
      text: url.searchParams.get('text')
    });
    return new Response(JSON.stringify({
      success: true,
      result: { audioUrl: 'https://cdn.example/speech.mp3', mimeType: 'audio/mpeg' }
    }), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    });
  };

  try {
    for (const body of ['.tts Hello  there', '.tts ja こんにちは']) {
      await ttsCommand.execute({
        args: [],
        body,
        meta: { jid, prefix: '.' },
        msg,
        reply: async (text) => assert.fail(text),
        sock: { sendMessage: async (...args) => sent.push(args) }
      });
    }

    assert.deepEqual(requests, [
      { language: 'en', text: 'Hello  there' },
      { language: 'ja', text: 'こんにちは' }
    ]);
    assert.equal(sent[0][1].audio.url, 'https://cdn.example/speech.mp3');
    assert.equal(sent[0][1].mimetype, 'audio/mpeg');
    assert.equal(sent[0][1].ptt, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('download command requests MP4 and sends the returned video', async () => {
  const originalFetch = globalThis.fetch;
  const sent = [];
  const sourceUrl = 'https://youtu.be/example?id=one&quality=best';
  const gifBytes = Buffer.from(
    'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
    'base64'
  );
  const videoBytes = await optimizeReactionGif(gifBytes);
  globalThis.fetch = async (input) => {
    const requestUrl = new URL(input);
    assert.equal(requestUrl.pathname, '/api/download');
    assert.equal(requestUrl.searchParams.get('type'), 'mp4');
    assert.equal(requestUrl.searchParams.get('url'), sourceUrl);
    return new Response(videoBytes, {
      status: 200,
      headers: { 'content-type': 'application/octet-stream' }
    });
  };

  try {
    await downloadCommand.execute({
      args: [],
      body: `.download ${sourceUrl}`,
      meta: { jid, prefix: '.' },
      msg,
      reply: async (text) => assert.fail(text),
      sock: { sendMessage: async (...args) => sent.push(args) }
    });
    assert.equal(sent[0][1].video.subarray(4, 8).toString(), 'ftyp');
    assert.notDeepEqual(sent[0][1].video, videoBytes);
    assert.equal(sent[0][1].mimetype, 'video/mp4');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('download command fetches API video URLs before sending them to WhatsApp', async () => {
  const originalFetch = globalThis.fetch;
  const sent = [];
  const sourceUrl = 'https://youtu.be/example';
  const videoUrl = 'https://cdn.example/video.mp4';
  const gifBytes = Buffer.from(
    'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
    'base64'
  );
  const videoBytes = await optimizeReactionGif(gifBytes);
  globalThis.fetch = async (input) => {
    const requestUrl = new URL(input);
    if (requestUrl.hostname === 'knightbotapi.stream') {
      assert.equal(requestUrl.pathname, '/api/download');
      return new Response(JSON.stringify({
        success: true,
        result: { videoUrl }
      }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    }
    assert.equal(requestUrl.href, videoUrl);
    assert.equal(requestUrl.searchParams.has('apikey'), false);
    return new Response(videoBytes, {
      status: 200,
      headers: { 'content-type': 'video/mp4' }
    });
  };

  try {
    await downloadCommand.execute({
      args: [],
      body: `.download ${sourceUrl}`,
      meta: { jid, prefix: '.' },
      msg,
      reply: async (text) => assert.fail(text),
      sock: { sendMessage: async (...args) => sent.push(args) }
    });
    assert.ok(Buffer.isBuffer(sent[0][1].video));
    assert.equal(sent[0][1].video.subarray(4, 8).toString(), 'ftyp');
    assert.notDeepEqual(sent[0][1].video, videoBytes);
    assert.equal(sent[0][1].mimetype, 'video/mp4');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('download command uses the TikTok endpoint and resolves its temporary download path', async () => {
  const originalFetch = globalThis.fetch;
  const sent = [];
  const sourceUrl = 'https://www.tiktok.com/@sample/video/123';
  const gifBytes = Buffer.from(
    'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
    'base64'
  );
  const videoBytes = await optimizeReactionGif(gifBytes);
  globalThis.fetch = async (input) => {
    const requestUrl = new URL(input);
    if (requestUrl.pathname === '/api/download/tiktok') {
      assert.equal(requestUrl.searchParams.get('url'), sourceUrl);
      assert.ok(requestUrl.searchParams.has('apikey'));
      return new Response(JSON.stringify({
        success: true,
        result: { download: '/files/tiktok-video.mp4' }
      }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    }
    assert.equal(requestUrl.origin, 'https://knightbotapi.stream');
    assert.equal(requestUrl.pathname, '/files/tiktok-video.mp4');
    assert.ok(requestUrl.searchParams.has('apikey'));
    return new Response(videoBytes, {
      status: 200,
      headers: { 'content-type': 'video/mp4' }
    });
  };

  try {
    await downloadCommand.execute({
      args: [],
      body: `.download ${sourceUrl}`,
      meta: { jid, prefix: '.' },
      msg,
      reply: async (text) => assert.fail(text),
      sock: { sendMessage: async (...args) => sent.push(args) }
    });
    assert.ok(Buffer.isBuffer(sent[0][1].video));
    assert.equal(sent[0][1].mimetype, 'video/mp4');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('TikTok command alias downloads only TikTok URLs', async () => {
  const originalFetch = globalThis.fetch;
  const sent = [];
  const sourceUrl = 'https://vm.tiktok.com/example/';
  const gifBytes = Buffer.from(
    'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
    'base64'
  );
  const videoBytes = await optimizeReactionGif(gifBytes);
  globalThis.fetch = async (input) => {
    const requestUrl = new URL(input);
    assert.equal(requestUrl.pathname, '/api/download/tiktok');
    assert.equal(requestUrl.searchParams.get('url'), sourceUrl);
    return new Response(videoBytes, {
      status: 200,
      headers: { 'content-type': 'application/octet-stream' }
    });
  };

  try {
    await tiktokCommand.execute({
      args: [],
      body: `.tt ${sourceUrl}`,
      meta: { jid, prefix: '.' },
      msg,
      reply: async (text) => assert.fail(text),
      sock: { sendMessage: async (...args) => sent.push(args) }
    });
    assert.equal(sent[0][1].mimetype, 'video/mp4');

    const replies = [];
    await tiktokCommand.execute({
      args: [],
      body: '.tiktok https://example.com/video',
      meta: { jid, prefix: '.' },
      msg,
      reply: async (text) => replies.push(text),
      sock: { sendMessage: async () => assert.fail('Non-TikTok URLs must not be downloaded') }
    });
    assert.match(replies[0], /Enter a TikTok URL/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('download command explains when the API rate limit has been reached', async () => {
  const originalFetch = globalThis.fetch;
  const replies = [];
  globalThis.fetch = async () => new Response('Rate limit reached', { status: 429 });

  try {
    await downloadCommand.execute({
      args: [],
      body: '.download https://example.com/video',
      meta: { jid, prefix: '.' },
      msg,
      reply: async (text) => replies.push(text),
      sock: { sendMessage: async () => assert.fail('Rejected API request must not send media') }
    });
    assert.match(replies[0], /rate limit reached/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('song command requests a 128kbps MP3 and sends the API hosted audio file', async () => {
  const originalFetch = globalThis.fetch;
  const sent = [];
  const queries = [
    'https://www.youtube.com/watch?v=example',
    'Artist Name - Song Title'
  ];
  const requestedQueries = [];
  const audioBytes = Buffer.from('ID3 song audio bytes');
  globalThis.fetch = async (input) => {
    const requestUrl = new URL(input);
    if (requestUrl.pathname === '/api/download/ytaudio') {
      assert.equal(requestUrl.searchParams.get('format'), '128kbps');
      requestedQueries.push(requestUrl.searchParams.get('url'));
      assert.ok(requestUrl.searchParams.has('apikey'));
      return new Response(JSON.stringify({
        success: true,
        result: { download: '/files/song.mp3' }
      }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    }
    if (requestUrl.pathname === '/api/ytmp3') {
      requestedQueries.push(requestUrl.searchParams.get('query'));
      assert.ok(requestUrl.searchParams.has('apikey'));
      return new Response(JSON.stringify({
        success: true,
        result: { download: '/files/song.mp3' }
      }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    }
    assert.equal(requestUrl.origin, 'https://knightbotapi.stream');
    assert.equal(requestUrl.pathname, '/files/song.mp3');
    assert.ok(requestUrl.searchParams.has('apikey'));
    return new Response(audioBytes, {
      status: 200,
      headers: { 'content-type': 'audio/mpeg' }
    });
  };

  try {
    for (const query of queries) {
      await songCommand.execute({
        args: [],
        body: `.song ${query}`,
        meta: { jid, prefix: '.' },
        msg,
        reply: async (text) => assert.fail(text),
        sock: { sendMessage: async (...args) => sent.push(args) }
      });
    }
    assert.deepEqual(requestedQueries, queries);
    assert.equal(sent.length, 2);
    for (const [, payload] of sent) {
      assert.deepEqual(payload.audio, audioBytes);
      assert.equal(payload.mimetype, 'audio/mpeg');
      assert.equal(payload.ptt, false);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Pinterest command fetches and sends image and video pins', async () => {
  const originalFetch = globalThis.fetch;
  const sent = [];
  const gifBytes = Buffer.from(
    'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
    'base64'
  );
  const videoBytes = await optimizeReactionGif(gifBytes);
  const pins = new Map([
    ['https://www.pinterest.com/pin/image-pin/', {
      result: {
        type: 'image',
        thumbnail: 'https://i.pinimg.com/originals/pin.jpg',
        download: 'https://i.pinimg.com/originals/pin.jpg'
      },
      data: Buffer.from([0xff, 0xd8, 0xff, 0x00]),
      contentType: 'image/jpeg'
    }],
    ['https://pin.it/video-pin', {
      result: {
        type: 'video',
        thumbnail: 'https://i.pinimg.com/originals/pin-thumbnail.jpg',
        download: 'https://v1.pinimg.com/videos/pin.mp4'
      },
      data: videoBytes,
      contentType: 'video/mp4'
    }]
  ]);

  globalThis.fetch = async (input) => {
    const requestUrl = new URL(input);
    if (requestUrl.pathname === '/api/download/pinterest') {
      const pin = pins.get(requestUrl.searchParams.get('url'));
      assert.ok(pin);
      assert.ok(requestUrl.searchParams.has('apikey'));
      return new Response(JSON.stringify({
        success: true,
        result: pin.result
      }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    }
    const pin = [...pins.values()].find(({ result }) => requestUrl.href === result.download);
    assert.ok(pin);
    assert.equal(requestUrl.searchParams.has('apikey'), false);
    return new Response(pin.data, {
      status: 200,
      headers: { 'content-type': pin.contentType }
    });
  };

  try {
    for (const url of pins.keys()) {
      await pinterestCommand.execute({
        args: [],
        body: `.pinterest ${url}`,
        meta: { jid, prefix: '.' },
        msg,
        reply: async (text) => assert.fail(text),
        sock: { sendMessage: async (...args) => sent.push(args) }
      });
    }
    assert.equal(sent.length, 2);
    assert.deepEqual(sent[0][1].image, Buffer.from([0xff, 0xd8, 0xff, 0x00]));
    assert.equal(sent[0][1].mimetype, 'image/jpeg');
    assert.equal(sent[1][1].video.subarray(4, 8).toString(), 'ftyp');
    assert.equal(sent[1][1].mimetype, 'video/mp4');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('new tool commands register and invalid screenshot URLs are rejected', async () => {
  const commands = await loadCommands();
  for (const name of ['ssweb', 'tts', 'qr', 'download', 'song', 'pinterest', 'tiktok']) {
    assert.equal(commands.get(name)?.name, name);
  }
  assert.equal(commands.get('pin'), commands.get('pinterest'));
  assert.equal(commands.get('tt'), commands.get('tiktok'));
  assert.equal(commands.has('statusup'), false);

  const replies = [];
  await sswebCommand.execute({
    args: [],
    body: '.ssweb javascript:alert(1)',
    meta: { jid, prefix: '.' },
    msg,
    reply: async (text) => replies.push(text),
    sock: { sendMessage: async () => assert.fail('Invalid website URL must not be sent') }
  });
  assert.match(replies[0], /valid HTTP or HTTPS/);

  await downloadCommand.execute({
    args: [],
    body: '.download javascript:alert(1)',
    meta: { jid, prefix: '.' },
    msg,
    reply: async (text) => replies.push(text),
    sock: { sendMessage: async () => assert.fail('Invalid video URL must not be sent') }
  });
  assert.match(replies[1], /valid HTTP or HTTPS/);
});
