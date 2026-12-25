export default {
  name: 'eval',
  category: 'Owner',
  description: 'Disabled: arbitrary code execution is intentionally unavailable.',
  ownerOnly: true,
  hidden: true,
  async execute({ reply }) {
    await reply('⛔ Eval is disabled and is not implemented for security reasons.');
  }
};
