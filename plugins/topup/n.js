module.exports = {
  command: 'n',
  category: 'TOPUP',
  async execute(ctx) {
    const { lenwy, m, libs } = ctx;
    const { formatSaldo, topupHelper } = libs;
    const { readPending, writePending } = topupHelper;

    const transactions = readPending();
    const txIndex = transactions.findIndex(tx => tx.id === m.sender && tx.status === 'pending');
    if (txIndex === -1) return m.reply('❌ Tidak ada transaksi pending.');

    const trx = transactions[txIndex];
    transactions.splice(txIndex, 1);
    writePending(transactions);

    if (trx.key) {
      try {
        await lenwy.sendMessage(m.chat, { delete: trx.key });
      } catch {}
    }

    if (trx.dari === 'deposit') {
      return m.reply(`❌ Deposit dibatalkan\n> Nominal: ${formatSaldo(trx.harga)}`);
    }
    if (trx.dari === 'upgrade') {
      return m.reply(`❌ Upgrade dibatalkan\n> Upgrade ke: ${trx.roleName}\n> Harga: ${formatSaldo(trx.harga)}`);
    }
    return m.reply(`❌ Transaksi dibatalkan\n> Item: ${trx.nama}\n> Kode: ${trx.item}\n> Harga: ${formatSaldo(trx.harga)}`);
  },
};
