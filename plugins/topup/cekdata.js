module.exports = {
  command: 'cekdata',
  category: 'TOPUP',
  async execute(ctx) {
    const { lenwy, m, budy, args, text, command, prefix, isCreator, libs } = ctx;
    const { formatSaldo, topupHelper } = libs;
    const { readBuyers, findBuyerIndex, getRoleName } = topupHelper;

    if (!isCreator) return;

    let user;
    if (!m.quoted && !budy.includes('@')) {
      if (!args[0]) {
        return m.reply(
          `Hanya bisa:\n` +
          `1. ${prefix + command} @User\n` +
          `2. ${prefix + command} 6285261255548\n` +
          `3. ${prefix + command} sambil reply chat yang mau dicek`
        );
      }
      if (args[0].startsWith('0')) {
        return m.reply(`Nomor harus diawali kode negara (62)\n\n> Contoh: ${prefix + command} 6285261255548`);
      }
      user = args[0].replace(/[^0-9]/g, '') + '@s.whatsapp.net';
      const cek = await lenwy.onWhatsApp(user.split('@')[0]);
      if (cek.length < 1) {
        return m.reply(`Nomor tersebut tidak terdaftar di WhatsApp\n\n> Contoh: ${prefix + command} 6285261255548`);
      }
    } else if (!m.quoted && budy.includes('@')) {
      const targetNum = (text.split('@')[1] || '').replace(/[^0-9]/g, '');
      if (!targetNum) return m.reply(`Tag tidak valid.\n> Contoh: ${prefix + command} @6285261255548`);
      user = `${targetNum}@s.whatsapp.net`;
      const cek = await lenwy.onWhatsApp(targetNum);
      if (cek.length < 1) return m.reply('Nomor tersebut tidak terdaftar di WhatsApp.');
    } else {
      user = m.quoted.sender;
    }

    const users = readBuyers();
    const idx = findBuyerIndex(users, user);
    if (idx === -1) return m.reply('User belum terdaftar.');

    const dataUser = users[idx];
    return m.reply(
      `[ Data User ]\n\n` +
      `> Id: ${user}\n` +
      `> Role: ${getRoleName(dataUser.role)} (${dataUser.role})\n` +
      `> Saldo: ${formatSaldo(dataUser.saldo)}`
    );
  },
};
