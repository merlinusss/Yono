module.exports = {
  command: 'owner',
  category: 'INFO',
  async execute({ lenwy, m, text }) {
    if (text) return;
    const ownerNumber = String(global.owner || '').replace(/[^0-9]/g, '');
    if (!ownerNumber) return;
    await lenwy.sendContact(m.chat, [ownerNumber], m.quoted ? m.quoted.fakeObj : m);
  },
};
