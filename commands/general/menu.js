import config from '../../config.js';
import { formatDuration, getCommandGroups, readRandomImage } from '../../lib/functions.js';

const categoryOrder = ['General', 'AI', 'Fun', 'Anime', 'Reactions', 'Tools', 'Group Admin', 'Owner'];
const categoryLabels = Object.freeze({
  General: '🧭 GENERAL COMMAND',
  AI: '🤖 AI COMMAND',
  Fun: '😂 FUN COMMAND',
  Anime: '🌸 ANIME IMAGE COMMAND',
  Reactions: '❤️ REACTIONS COMMAND',
  Tools: '🛠️ TOOLS COMMAND',
  'Group Admin': '👮 ADMIN COMMAND',
  Owner: '👑 OWNER COMMAND'
});

export default {
  name: 'menu',
  aliases: ['help'],
  category: 'General',
  description: 'Show available bot commands.',
  async execute({ sock, msg, meta }) {
    const mention = `@${meta.sender.split('@')[0]}`;
    const groups = getCommandGroups(meta.commands);
    const orderedCategories = [
      ...categoryOrder.filter((category) => groups.has(category)),
      ...[...groups.keys()].filter((category) => !categoryOrder.includes(category)).sort()
    ];
    const sections = orderedCategories.map((category) => {
      const label = categoryLabels[category] || `📁 ${category.toUpperCase()} COMMAND`;
      const commands = groups.get(category);
      const lines = commands.flatMap((command) =>
        [command.name, ...(command.aliases || [])]
          .map((name) => `┃ ➜ ${meta.prefix}${name}`)
      );
      return `┏━━━━━━━━━━━━━━━━━\n┃ ${label}\n┗━━━━━━━━━━━━━━━━━\n${lines.join('\n')}`;
    }).join('\n\n');
    const heading = `╭━━━〔 🤖 ${config.botName.toUpperCase()} 〕━━━╮\n┃ 👋 Welcome, ${mention}\n┃ ⏱️ Uptime: ${formatDuration(process.uptime())}\n┃ ⚙️ Prefix: ${meta.prefix}\n╰━━━━━━━━━━━━━━━━━━╯`;
    const caption = `${heading}\n\n${sections}`;
    const image = await readRandomImage(config.menuImage);
    if (image) {
      if (caption.length > 1_024) {
        await sock.sendMessage(meta.jid, { image, caption: heading, mentions: [meta.sender] }, { quoted: msg });
        await sock.sendMessage(meta.jid, { text: sections }, { quoted: msg });
      } else {
        await sock.sendMessage(meta.jid, { image, caption, mentions: [meta.sender] }, { quoted: msg });
      }
    } else {
      await sock.sendMessage(meta.jid, { text: caption, mentions: [meta.sender] }, { quoted: msg });
    }
  }
};
