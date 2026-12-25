import { updateGlobalSettings } from '../../lib/database.js';

export default {
  name: 'setprefix',
  category: 'Owner',
  description: 'Change the command prefix.',
  ownerOnly: true,
  async execute({ args, reply }) {
    const prefix = args[0];
    if (!prefix || prefix.length > 4 || /\s/.test(prefix)) {
      return reply('Choose a prefix from 1 to 4 non-whitespace characters.');
    }
    await updateGlobalSettings((settings) => ({ ...settings, prefix }));
    await reply(`✅ Command prefix changed to: ${prefix}`);
  }
};
