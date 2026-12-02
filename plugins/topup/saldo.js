module.exports = {
  command: 'saldo',
  category: 'TOPUP',
  async execute(ctx) {
    const { m, pushname, text, prefix, isGcTopup, libs } = ctx;
    const { formatSaldo, topupHelper } = libs;
    const { readBuyers, findBuyerIndex, getRoleName } = topupHelper;

    if (!isGcTopup) return m.reply('Group ini tidak terdaftar di group Topup.');
    if (text) return;

    const users = readBuyers();
    const idx = findBuyerIndex(users, m.sender);
    if (idx === -1) return m.reply(`Ketik ${prefix}daftar terlebih dahulu.`);

    const dataUser = users[idx];
    return m.reply(
      `[ Data Anda ]\n\n` +
      `> Nama: ${pushname}\n` +
      `> Role: ${getRoleName(dataUser.role)}\n` +
      `> Saldo: ${formatSaldo(dataUser.saldo)}`
    );
  },
};
