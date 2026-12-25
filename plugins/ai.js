import { chatWithKnightBot, KnightBotApiError } from '../lib/knightbot.js';
import { logger } from '../lib/logger.js';

export default {
  name: 'ai',
  aliases: ['chat', 'ask'],
  category: 'AI',
  description: 'Ask the KnightBot AI a question.',
  async execute({ args, body, meta, reply }) {
    const commandText = typeof body === 'string'
      ? body.slice(meta.prefix.length).trimStart()
      : '';
    const commandEnd = commandText.search(/\s/);
    const question = commandEnd >= 0
      ? commandText.slice(commandEnd).trim()
      : args.join(' ').trim();
    if (!question) {
      return reply(`Usage: ${meta.prefix}ai <your question>`);
    }

    let answer;
    try {
      answer = await chatWithKnightBot(question);
    } catch (error) {
      const code = error instanceof KnightBotApiError ? error.code : 'UNEXPECTED';
      logger.warn({ code }, 'KnightBot AI request failed');
      if (code === 'TIMEOUT') return reply('⏳ The AI request timed out. Please try again.');
      if (code === 'NOT_CONFIGURED') return reply('⚠️ The AI API key is not configured.');
      if (code === 'INVALID_RESPONSE') return reply('⚠️ The AI service returned an invalid response.');
      return reply('⚠️ The AI service is unavailable. Please try again later.');
    }

    await reply(answer);
  }
};
