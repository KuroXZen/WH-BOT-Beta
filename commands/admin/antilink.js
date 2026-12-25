import { getGroupSettings, updateGroupSettings } from '../../lib/database.js';

export default {
  name: 'antilink',
  category: 'Group Admin',
  description: 'Configure per-group link moderation.',
  groupOnly: true,
  groupAdmin: true,
  async execute({ args, meta, reply }) {
    const [action, value] = args;
    const settings = await getGroupSettings(meta.jid);
    if (action === 'status' || !action) {
      return reply(`🔗 Anti-link: ${settings.antiLink.enabled ? 'ON' : 'OFF'}\nAllowed domains: ${settings.antiLink.allowedDomains.join(', ') || 'none'}`);
    }
    if (['on', 'off'].includes(action)) {
      await updateGroupSettings(meta.jid, (current) => {
        current.antiLink.enabled = action === 'on';
        return current;
      });
      return reply(`✅ Anti-link ${action === 'on' ? 'enabled' : 'disabled'}.`);
    }
    if (['allow', 'remove'].includes(action)) {
      const domain = value?.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
      if (!domain || !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(domain)) {
        return reply(`Usage: ${meta.prefix}antilink ${action} domain.com`);
      }
      await updateGroupSettings(meta.jid, (current) => {
        const domains = new Set(current.antiLink.allowedDomains);
        action === 'allow' ? domains.add(domain) : domains.delete(domain);
        current.antiLink.allowedDomains = [...domains];
        return current;
      });
      return reply(`✅ ${domain} ${action === 'allow' ? 'added to' : 'removed from'} the allowlist.`);
    }
    if (action === 'kickafter') {
      const threshold = Number(value);
      if (!Number.isInteger(threshold) || threshold < 0 || threshold > 10) {
        return reply(`Usage: ${meta.prefix}antilink kickafter <0-10> (0 disables repeat-offender removal).`);
      }
      await updateGroupSettings(meta.jid, (current) => {
        current.antiLink.kickAfter = threshold;
        return current;
      });
      return reply(`✅ Repeat-offender removal threshold set to ${threshold || 'off'}.`);
    }
    await reply(`Usage: ${meta.prefix}antilink on|off|status|allow <domain>|remove <domain>|kickafter <0-10>`);
  }
};
