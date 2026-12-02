module.exports = {
  command: 'caratopup',
  category: 'TOPUP',
  async execute(ctx) {
    const { m, text, prefix, isGcTopup } = ctx;

    if (!isGcTopup) return m.reply('Group ini tidak terdaftar di group Topup.');
    if (text) return;

    return m.reply(
      `*Cara Topup*\n\n` +
      `1. Daftar akun: *${prefix}daftar*\n` +
      `2. Cek katalog: *${prefix}get* / *${prefix}get data* / *${prefix}get ml*\n` +
      `3. Cek detail produk: *${prefix}detailproduk <kode>*\n` +
      `4. Isi saldo (opsional): *${prefix}deposit <nominal>*\n` +
      `5. Order:\n` +
      `   • Game 2 ID: *${prefix}order <kode> <id> <server> [jumlah]*\n` +
      `     Contoh: *${prefix}order ml5 12345678 1234 1*\n` +
      `   • 1 ID/Nomor: *${prefix}order <kode> <nomor> [jumlah]*\n` +
      `     Contoh: *${prefix}order tsel10 0812345678*\n` +
      `6. Konfirmasi: balas *y* (pakai saldo), *qris* (bayar QRIS), atau *n* (batal)\n` +
      `7. Cek saldo & histori: *${prefix}saldo*, *${prefix}riwayat*`
    );
  },
};
