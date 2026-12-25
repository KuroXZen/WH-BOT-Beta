import { updateGroupSettings } from '../../lib/database.js';

export default {
  name: 'goodbye',
  category: 'Group Admin',
  description: 'Configure departing-member messages.',
  groupOnly: true,
  groupAdmin: true,
  async execute({ args, meta, reply }) {
    const [action, ...text] = args;
    if (['on', 'off'].includes(action)) {
      await updateGroupSettings(meta.jid, (settings) => {
        settings.goodbye.enabled = action === 'on';
        return settings;
      });
      return reply(`✅ Goodbye messages ${action === 'on' ? 'enabled' : 'disabled'}.`);
    }
    if (action === 'set' && text.length) {
      await updateGroupSettings(meta.jid, (settings) => {
        settings.goodbye.message = text.join(' ').slice(0, 500);
        return settings;
      });
      return reply('✅ Goodbye message saved. Use {user} and {group} as placeholders.');
    }
    await reply(`Usage: ${meta.prefix}goodbye on|off|set <message>`);
  }
};
