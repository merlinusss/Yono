module.exports = {
  command: 'setprofit',
  category: 'TOPUP',
  async execute(ctx) {
    const { m, args, text, command, prefix, isCreator, libs } = ctx;
    const { readConfig, writeConfig } = libs.topupHelper;

    if (!isCreator) return;
    if (!text) {
      return m.reply(
        `Contoh: ${prefix + command} 7 5 2\n` +
        `(atau ${prefix + command} topup 7 5 2)\n\n` +
        `Note: 2 = 2% (urutan: role1, role2, role3)`
      );
    }

    const offset = args[0]?.toLowerCase() === 'topup' ? 1 : 0;
    const rawValues = [args[offset], args[offset + 1], args[offset + 2]];
    if (rawValues.some(v => v === undefined || v === '')) {
      return m.reply(`Semua 3 nilai profit harus diisi.\nContoh: ${prefix + command} 7 5 2`);
    }

    const parsed = rawValues.map(v => parseFloat(v));
    if (parsed.some(v => isNaN(v) || v < 0)) {
      return m.reply('❌ Semua nilai profit harus berupa angka valid >= 0.');
    }

    const cfg = readConfig();
    cfg.profit1Topup = parsed[0];
    cfg.profit2Topup = parsed[1];
    cfg.profit3Topup = parsed[2];

    try {
      writeConfig(cfg);
    } catch {
      return m.reply('❌ Gagal menyimpan perubahan.');
    }

    const roles = global.settings?.roles || {};
    return m.reply(
      `Profit topup berhasil diperbarui:\n` +
      `${roles.role1 || 'Bronze'}: ${parsed[0]}%\n` +
      `${roles.role2 || 'Silver'}: ${parsed[1]}%\n` +
      `${roles.role3 || 'Gold'}: ${parsed[2]}%`
    );
  },
};
