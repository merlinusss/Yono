module.exports = {
  command: 'profit',
  category: 'TOPUP',
  async execute(ctx) {
    const { m, text, prefix, isCreator, libs } = ctx;
    const { formatSaldo, topupHelper } = libs;
    const { readConfig } = topupHelper;

    if (!isCreator) return;
    if (text) return;

    const cfg = readConfig();
    const roles = global.settings?.roles || {};
    return m.reply(
      `[ Pengaturan Topup ]\n` +
      `> Profit Topup:\n` +
      `${roles.role1 || 'Bronze'}: ${cfg.profit1Topup}%\n` +
      `${roles.role2 || 'Silver'}: ${cfg.profit2Topup}%\n` +
      `${roles.role3 || 'Gold'}: ${cfg.profit3Topup}%\n\n` +
      `> Batas Transaksi:\n` +
      `Min Deposit QRIS: ${formatSaldo(cfg.minDeposit)}\n` +
      `Max Qty Order: ${cfg.maxQty}\n\n` +
      `Edit profit: ${prefix}setprofit <p1> <p2> <p3>`
    );
  },
};
