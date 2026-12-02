module.exports = {
  command: 'listmember',
  category: 'TOPUP',
  async execute(ctx) {
    const { lenwy, m, isCreator, libs } = ctx;
    const { formatSaldo, topupHelper } = libs;
    const { readBuyers, getRoleName } = topupHelper;

    if (!isCreator) return m.reply('❌ Anda tidak memiliki akses untuk perintah ini.');

    const userList = readBuyers();
    const filteredUsers = userList.filter(
      user => typeof user.id === 'string' && user.id.endsWith('@s.whatsapp.net')
    );
    if (filteredUsers.length === 0) return m.reply('⚠️ Tidak ada data member yang sesuai.');

    let result = `*📋 Data Semua Member (${filteredUsers.length})*\n\n`;
    for (const user of filteredUsers) {
      const waId = user.id;
      const namaOrng = await lenwy.getName(waId);
      result +=
        `• ${waId.replace('@s.whatsapp.net', '')} | ${namaOrng}\n` +
        `Role: ${getRoleName(user.role)}\n` +
        `Saldo: ${formatSaldo(user.saldo)}\n\n`;
    }
    return m.reply(result.trim());
  },
};
