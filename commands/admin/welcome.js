import { updateGroupSettings } from '../../lib/database.js';

export default {
  name: 'welcome',
  category: 'Group Admin',
  description: 'Configure new-member welcome messages.',
  groupOnly: true,
  groupAdmin: true,
  async execute({ args, meta, reply }) {
    const [action, ...text] = args;
    if (['on', 'off'].includes(action)) {
      await updateGroupSettings(meta.jid, (settings) => {
        settings.welcome.enabled = action === 'on';
        return settings;
      });
      return reply(`✅ Welcome messages ${action === 'on' ? 'enabled' : 'disabled'}.`);
    }
    if (action === 'set' && text.length) {
      await updateGroupSettings(meta.jid, (settings) => {
        settings.welcome.message = text.join(' ').slice(0, 500);
        return settings;
      });
      return reply('✅ Welcome message saved. Use {user} and {group} as placeholders.');
    }
    await reply(`Usage: ${meta.prefix}welcome on|off|set <message>`);
  }
};
