export default {
  name: 'restart',
  category: 'Owner',
  description: 'Restart the bot process.',
  ownerOnly: true,
  cooldownMs: 30_000,
  async execute({ reply }) {
    await reply('♻️ Restarting. Ensure a process manager such as systemd or PM2 is configured to bring me back online.');
    setTimeout(() => process.exit(0), 750).unref();
  }
};
