import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCommands } from '../lib/functions.js';
import jokeCommand from '../plugins/fun/joke.js';
import memeCommand from '../plugins/fun/meme.js';
import menuCommand from '../commands/general/menu.js';

const fakeMessage = {
  key: { remoteJid: '15551112222@s.whatsapp.net' }
};

test('joke command formats the API joke text', async () => {
  const originalFetch = globalThis.fetch;
  const replies = [];

  globalThis.fetch = async (input) => {
    const url = new URL(input);
    assert.equal(url.pathname, '/api/fun/joke');
    return new Response(JSON.stringify({
      success: true,
      result: {
        type: 'joke',
        setup: 'What do you call a bear with no teeth?',
        punchline: 'A gummy bear!',
        text: 'What do you call a bear with no teeth?\n\nA gummy bear!'
      }
    }), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    });
  };

  try {
    await jokeCommand.execute({
      sock: { sendMessage: async () => assert.fail('Expected a text response') },
      msg: fakeMessage,
      meta: { jid: fakeMessage.key.remoteJid },
      reply: async (text) => replies.push(text)
    });
    assert.equal(replies[0], 'What do you call a bear with no teeth?\n\nA gummy bear!');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('meme command sends JSON media URLs and direct image responses', async () => {
  const originalFetch = globalThis.fetch;
  const sent = [];
  try {
    globalThis.fetch = async () => new Response(JSON.stringify({
      success: true,
      result: {
        type: 'meme',
        url: 'https://images.example/meme.png',
        text: 'A funny meme'
      }
    }), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    });
    await memeCommand.execute({
      sock: { sendMessage: async (...args) => sent.push(args) },
      msg: fakeMessage,
      meta: { jid: fakeMessage.key.remoteJid },
      reply: async () => assert.fail('Expected media response')
    });
    assert.equal(sent[0][1].image.url, 'https://images.example/meme.png');
    assert.equal(sent[0][1].caption, 'A funny meme');

    const imageBytes = Buffer.from([1, 2, 3]);
    globalThis.fetch = async () => new Response(imageBytes, {
      status: 200,
      headers: { 'content-type': 'image/png' }
    });
    await memeCommand.execute({
      sock: { sendMessage: async (...args) => sent.push(args) },
      msg: fakeMessage,
      meta: { jid: fakeMessage.key.remoteJid },
      reply: async () => assert.fail('Expected media response')
    });
    assert.deepEqual(sent[1][1].image, imageBytes);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fun endpoints load as separate menu commands', async () => {
  const commands = await loadCommands();
  const names = ['joke', 'meme', 'roast', 'insult', 'compliment', 'flirt'];
  for (const name of names) {
    assert.equal(commands.get(name)?.name, name);
  }

  const menuCommands = [...new Set(commands.values())].filter((command) => !command.hidden);
  assert.deepEqual(
    menuCommands.filter((command) => command.category === 'Fun').map((command) => command.name).sort(),
    names.sort()
  );

  const sent = [];
  const jid = '15551112222@s.whatsapp.net';
  await menuCommand.execute({
    sock: { sendMessage: async (...args) => sent.push(args) },
    msg: { key: { remoteJid: jid } },
    meta: {
      jid,
      sender: jid,
      prefix: '.',
      commands: menuCommands
    }
  });
  const menuText = sent
    .map(([, payload]) => payload?.caption || payload?.text || '')
    .join('\n');
  for (const name of names) assert.match(menuText, new RegExp(`\\.${name}(?:\\s|$)`));
});
