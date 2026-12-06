module.exports = {
  command: 'caratopup',
  category: 'TOPUP',
  async execute(ctx) {
    const { m, text, prefix, isGcTopup } = ctx;

    if (!isGcTopup) return m.reply('Group ini tidak terdaftar di group Topup.');
    if (text) return;

    return m.reply(
      `   °┄─────── 𓊔 ───────┄° \n` +
      `*Cara Topup :*\n` +
      `${prefix}daftar\n` +
      `${prefix}get [kategori/brand]\n` +
      `${prefix}order <kode> <id> [server] [jumlah]\n` +
      `Contoh: ${prefix}order ML5 12345678 1234\n` +
      `Konfirmasi: balas *y* (saldo), *qris*, atau *n* (batal)`
    );
  },
};
