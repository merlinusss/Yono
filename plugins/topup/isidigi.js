const BANK_MAP = {
  bca: 'BCA',
  mandiri: 'MANDIRI',
  bri: 'BRI',
  bni: 'BNI',
  flip: 'Flip',
  shopeepay: 'ShopeePay',
};

module.exports = {
  command: 'isidigi',
  aliases: ['depositdigi', 'depodigi'],
  category: 'TOPUP',
  async execute(ctx) {
    const { m, args, text, command, prefix, isCreator, libs } = ctx;
    const { isiSaldoDigi, formatSaldo } = libs;

    if (!isCreator) return;

    if (!text) {
      return m.reply(
        `Isi saldo akun Digiflazz (khusus Owner)\n\n` +
        `Cara pakai:\n` +
        `${prefix + command} <nominal> <bank> <nama_pemilik_rekening>\n\n` +
        `Bank didukung: BCA, MANDIRI, BRI, BNI, Flip, ShopeePay\n` +
        `Contoh: ${prefix + command} 100000 BCA Budi Santoso`
      );
    }

    if (!global.usernamedigi || !global.productkeydigi) {
      return m.reply('❌ Kredensial Digiflazz (usernamedigi / productkeydigi) belum diisi di len.js.');
    }

    const amount = parseInt(args[0], 10);
    if (!/^\d+$/.test(String(args[0] || '')) || isNaN(amount) || amount < 10000) {
      return m.reply('❌ Nominal deposit harus angka bulat minimal Rp 10.000.');
    }

    const bankRaw = (args[1] || '').toLowerCase();
    const bank = BANK_MAP[bankRaw];
    if (!bank) {
      return m.reply('❌ Bank tidak valid. Pilih: BCA, MANDIRI, BRI, BNI, Flip, atau ShopeePay.');
    }

    const ownerName = args.slice(2).join(' ').trim();
    if (!ownerName) {
      return m.reply(`❌ Masukkan nama pemilik rekening pengirim.\nContoh: ${prefix + command} ${amount} ${bank} Budi Santoso`);
    }

    const res = await isiSaldoDigi(amount, bank, ownerName);
    const data = res?.data;
    if (!data || data.rc !== '00') {
      return m.reply(`❌ Gagal membuat tiket deposit Digiflazz.\nPesan: ${data?.message || 'Tidak ada respons dari server.'}`);
    }

    return m.reply(
      `✅ *TIKET DEPOSIT DIGIFLAZZ*\n\n` +
      `> Bank: ${data.bank} (${data.payment_method || '-'})\n` +
      `> No. Rekening: \`${data.account_no}\`\n` +
      `> Nominal Transfer: *${formatSaldo(data.amount)}*\n` +
      `> Berita / Notes: \`${data.notes || '-'}\`\n\n` +
      `Transfer sesuai nominal persis (termasuk kode unik) dan sertakan berita di atas agar saldo otomatis masuk.`
    );
  },
};
