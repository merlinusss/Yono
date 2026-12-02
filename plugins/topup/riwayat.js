const moment = require('moment-timezone');

function summarizeOrders(entries) {
  let suksesCount = 0;
  let gagalCount = 0;
  let omzet = 0;
  let modal = 0;
  let profit = 0;
  let depositQris = 0;

  for (const e of entries) {
    if (e.type === 'order') {
      if (e.status === 'sukses') {
        suksesCount++;
        omzet += Number(e.harga || 0);
        modal += Number(e.modal || 0);
        profit += Number(e.profit ?? (Number(e.harga || 0) - Number(e.modal || 0)));
      } else if (e.status === 'gagal') {
        gagalCount++;
      }
    } else if (e.type === 'deposit' && e.status === 'sukses' && e.method === 'qris') {
      depositQris += Number(e.harga || 0);
    }
  }

  return { suksesCount, gagalCount, omzet, modal, profit, depositQris };
}

module.exports = {
  command: 'riwayat',
  aliases: ['history', 'rekaptopup'],
  category: 'TOPUP',
  async execute(ctx) {
    const { m, args, command, prefix, isCreator, isGcTopup, libs } = ctx;
    const { formatSaldo, topupHelper } = libs;
    const { readHistory } = topupHelper;

    if (!isGcTopup && !isCreator) return m.reply('Group ini tidak terdaftar di group Topup.');

    const history = readHistory();
    const sub = (args[0] || '').toLowerCase();
    const wantsRekap = isCreator && (sub === 'rekap' || sub === 'all' || command === 'rekaptopup');

    if (wantsRekap) {
      const now = moment.tz('Asia/Jakarta');
      const todayStr = now.format('YYYY-MM-DD');
      const monthPrefix = now.format('YYYY-MM');

      const todayStats = summarizeOrders(history.filter(e => e.date === todayStr));
      const monthStats = summarizeOrders(history.filter(e => String(e.date || '').startsWith(monthPrefix)));

      const recent = history.slice(-10).reverse().map(e => {
        const userTag = String(e.userId || '').split('@')[0];
        const label = e.type === 'order' ? `${e.sku} (${e.target})` : e.type.toUpperCase();
        return `• [${e.time}] ${userTag} | ${label} | ${e.status} | ${formatSaldo(e.harga || 0)}`;
      });

      return m.reply(
        `*REKAP TOPUP*\n\n` +
        `*Hari ini (${todayStr}):*\n` +
        `- Order sukses: ${todayStats.suksesCount} (gagal: ${todayStats.gagalCount})\n` +
        `- Omzet: ${formatSaldo(todayStats.omzet)}\n` +
        `- Modal: ${formatSaldo(todayStats.modal)}\n` +
        `- Profit: ${formatSaldo(todayStats.profit)}\n` +
        `- Deposit QRIS: ${formatSaldo(todayStats.depositQris)}\n\n` +
        `*Bulan ini (${monthPrefix}):*\n` +
        `- Order sukses: ${monthStats.suksesCount} (gagal: ${monthStats.gagalCount})\n` +
        `- Omzet: ${formatSaldo(monthStats.omzet)}\n` +
        `- Profit: ${formatSaldo(monthStats.profit)}\n` +
        `- Deposit QRIS: ${formatSaldo(monthStats.depositQris)}\n\n` +
        `*10 Transaksi Terakhir:*\n` +
        (recent.length > 0 ? recent.join('\n') : '- Belum ada transaksi')
      );
    }

    const mine = history.filter(e => e.userId === m.sender).slice(-10).reverse();
    if (mine.length === 0) {
      return m.reply(
        'Belum ada riwayat transaksi topup Anda.' +
        (isCreator ? `\n\nOwner: ketik *${prefix}riwayat rekap* untuk rekap omzet.` : '')
      );
    }

    const lines = mine.map(e => {
      if (e.type === 'order') {
        const snPart = e.sn && e.sn !== '-' ? ` | SN: ${e.sn}` : '';
        return `• [${e.time}] *${e.sku}* -> ${e.target}\n  Status: ${e.status} (${e.method}) | ${formatSaldo(e.harga || 0)}${snPart}`;
      }
      return `• [${e.time}] *${e.type.toUpperCase()}* (${e.method})\n  Status: ${e.status} | ${formatSaldo(e.harga || 0)}`;
    });

    return m.reply(
      `*RIWAYAT TRANSAKSI ANDA (10 Terakhir)*\n\n` +
      lines.join('\n\n') +
      (isCreator ? `\n\nOwner: ketik *${prefix}riwayat rekap* untuk rekap omzet.` : '')
    );
  },
};
