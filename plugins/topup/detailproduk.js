module.exports = {
  command: 'detailproduk',
  category: 'TOPUP',
  async execute(ctx) {
    const { m, text, isGcTopup, libs } = ctx;
    const { cekItemDigi, formatSaldo, topupHelper } = libs;
    const { readConfig, calcAllRolePrices } = topupHelper;

    if (!isGcTopup) return m.reply('Grup ini belum terdaftar sebagai grup topup.');
    if (!text) return m.reply('Masukkan kode SKU produk yang ingin dicari.');

    const resultdigi = await cekItemDigi(text);
    if (!resultdigi?.data?.length) {
      return m.reply(`❌ Produk "${text}" tidak ditemukan.`);
    }

    const config = readConfig();
    const item = resultdigi.data[0];
    const prices = calcAllRolePrices(item.price, config);
    const roles = global.settings?.roles || {};
    const statusLabel = item.seller_product_status && item.buyer_product_status ? 'Tersedia' : 'Gangguan/Kosong';

    return m.reply(
      `Detail produk topup\n\n` +
      `Nama produk: ${item.product_name}\n` +
      `Kode SKU: ${item.buyer_sku_code}\n` +
      `Kategori: ${item.category}\n` +
      `Brand: ${item.brand}\n` +
      `Stok: ${item.stock}\n` +
      `Harga ${roles.role1 || 'Bronze'}: ${formatSaldo(prices.role1)}\n` +
      `Harga ${roles.role2 || 'Silver'}: ${formatSaldo(prices.role2)}\n` +
      `Harga ${roles.role3 || 'Gold'}: ${formatSaldo(prices.role3)}\n` +
      `Deskripsi: ${item.desc || '-'}\n` +
      `Status: ${statusLabel}`
    );
  },
};
