import config from '../../config.js';

export default {
  name: 'owner',
  category: 'General',
  description: 'Send the configured bot owner contact.',
  async execute({ sock, msg, reply }) {
    const linkedId = sock.user?.id;
    const linkedNumber = linkedId?.endsWith('@s.whatsapp.net')
      ? linkedId.split('@')[0].split(':')[0].replace(/\D/g, '')
      : '';
    const ownerNumber = config.ownerNumber || linkedNumber;
    if (!ownerNumber) return reply('ℹ️ Set OWNER_NUMBER in .env to configure the owner contact.');
    const ownerName = config.ownerName
      .replace(/\\/g, '\\\\')
      .replace(/\r\n|\r|\n/g, '\\n')
      .replace(/([,;])/g, '\\$1');
    const vcard = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${ownerName}`,
      `TEL;type=CELL;type=VOICE;waid=${ownerNumber}:+${ownerNumber}`,
      'END:VCARD'
    ].join('\r\n');

    await sock.sendMessage(msg.key.remoteJid, {
      contacts: {
        displayName: config.ownerName,
        contacts: [{ vcard }]
      }
    }, { quoted: msg });
  }
};
