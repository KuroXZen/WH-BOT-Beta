import downloadCommand from './download.js';
import { getCommandInput, normalizeWebsiteUrl } from '../../lib/knightbotTools.js';

export default {
  name: 'tiktok',
  aliases: ['tt'],
  category: 'Tools',
  description: 'Download a TikTok video as MP4.',
  cooldownMs: 5_000,
  async execute(context) {
    const { args, body, meta, reply } = context;
    const input = getCommandInput(body, meta.prefix, args);
    if (!input) return reply(`Usage: ${meta.prefix}tiktok <TikTok URL>`);
    const url = normalizeWebsiteUrl(input);
    if (!url) return reply('⚠️ Enter a valid HTTP or HTTPS TikTok URL.');

    const hostname = new URL(url).hostname.toLowerCase();
    if (hostname !== 'tiktok.com' && !hostname.endsWith('.tiktok.com')) {
      return reply('⚠️ Enter a TikTok URL.');
    }

    return downloadCommand.execute(context);
  }
};
