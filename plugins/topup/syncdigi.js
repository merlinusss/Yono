const { syncLayananDigi } = require('../../project/digiflazz');

module.exports = {
  command: 'syncdigi',
  aliases: ['refreshdigi', 'updatedigi'],
  category: 'TOPUP',
  async execute(ctx) {
    const { m, isCreator, mess } = ctx;
    if (!isCreator) return m.reply(mess.owner);

    const res = await syncLayananDigi();
    if (!res.ok) {
      return m.reply(`❌ Gagal sync Digiflazz.\nPesan: ${res.message}`);
    }

    return m.reply(`✅ Daftar produk Digiflazz berhasil diperbarui (${res.count} produk).`);
  },
};
