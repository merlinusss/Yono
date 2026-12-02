module.exports = {
  command: 'daftar',
  category: 'TOPUP',
  async execute(ctx) {
    const { m, text, isGcTopup, libs } = ctx;
    const { readBuyers, writeBuyers, findBuyerIndex } = libs.topupHelper;

    if (!isGcTopup) return m.reply('Group ini tidak terdaftar di group Topup.');
    if (text) return;

    const users = readBuyers();
    if (findBuyerIndex(users, m.sender) !== -1) {
      return m.reply('Anda sudah terdaftar.');
    }

    users.push({
      id: m.sender,
      role: '1',
      saldo: 0,
    });
    writeBuyers(users);
    return m.reply(`Berhasil mendaftar dengan ID:\n${m.sender}`);
  },
};
