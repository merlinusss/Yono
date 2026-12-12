module.exports = {
  command: 'order',
  category: 'TOPUP',
  async execute(ctx) {
    const { lenwy, m, args, text, command, prefix, isGcTopup, time2, libs } = ctx;
    const { crypto, cekStatusAkunDigi, cekItemDigi, formatSaldo, cekMl, topupHelper } = libs;
    const {
      readBuyers,
      findBuyerIndex,
      readConfig,
      readPending,
      writePending,
      getRoleName,
      calcRolePrice,
    } = topupHelper;

    if (!isGcTopup) return m.reply('Group ini tidak terdaftar di group Topup.');
    if (!text) {
      return m.reply(
        `Contoh: ${prefix + command} <kode_produk> <nomor_pelanggan> [id_server] [jumlah]\n\n` +
        `> Jika game 2 ID (dipisah spasi):\n> ${prefix + command} ml5 12345678 1234 2\n\n` +
        `> Jika 1 ID:\n> ${prefix + command} tsel10 0812345678 2`
      );
    }

    const users = readBuyers();
    const userIdx = findBuyerIndex(users, m.sender);
    if (userIdx === -1) return m.reply(`Ketik ${prefix}daftar terlebih dahulu.`);
    const dataUser = users[userIdx];

    const pendingTx = readPending().find(tx => tx.id === m.sender && tx.status === 'pending');
    if (pendingTx) {
      if (pendingTx.dari === 'digiflazz') {
        return m.reply(
          `❌ Anda sudah memiliki pemesanan pending.\n` +
          `> Item: ${pendingTx.item}\n` +
          `> Id: ${pendingTx.tujuan}\n` +
          `> Harga Total: ${formatSaldo(pendingTx.harga)}\n\n` +
          (pendingTx.isQris ? `QRIS aktif. Ketik *N* untuk batal.` : `Y = Proses saldo\nN = Batal\nQRIS = Bayar pakai QRIS`)
        );
      }
      return m.reply(
        `❌ Anda masih memiliki transaksi ${pendingTx.dari} pending (${formatSaldo(pendingTx.harga)}).\n` +
        `Ketik *N* untuk membatalkan transaksi sebelumnya.`
      );
    }

    const buyerSkuCode = args[0]?.toLowerCase();
    const id = args[1];
    if (!buyerSkuCode || !id) {
      return m.reply(`Contoh: ${prefix + command} <kode_produk> <nomor_pelanggan> [id_server] [jumlah]`);
    }

    const config = readConfig();
    const maxQty = Number(config.maxQty || 10);
    let serverId = '';
    let qtyRaw = null;

    if (args.length >= 4) {
      serverId = args[2];
      qtyRaw = args[3];
    } else if (args.length === 3) {
      if (/^-?\d{1,3}$/.test(args[2])) {
        qtyRaw = args[2];
      } else {
        serverId = args[2];
      }
    }

    let qty = 1;
    if (qtyRaw !== null) {
      if (!/^\d+$/.test(String(qtyRaw))) {
        return m.reply(`❌ Jumlah beli harus berupa angka bulat positif (1-${maxQty}).`);
      }
      qty = parseInt(qtyRaw, 10);
      if (qty < 1 || qty > maxQty) {
        return m.reply(`❌ Jumlah beli harus antara 1 sampai ${maxQty}.`);
      }
    }

    const customerNo = serverId ? `${id}${serverId}` : id;
    const result = await cekItemDigi(buyerSkuCode);
    if (!result?.data?.[0]) return m.reply(`❌ Produk "${buyerSkuCode}" tidak ditemukan.`);

    const item = result.data[0];
    if (!item.seller_product_status || !item.buyer_product_status) {
      return m.reply(`⛔ Produk *${item.product_name}* (${buyerSkuCode}) sedang gangguan atau kosong.`);
    }

    const basePrice = Number(item.price || 0);
    if (basePrice <= 0) return m.reply('❌ Harga produk tidak valid.');

    const statusData = await cekStatusAkunDigi();
    const serverDeposit = Number(statusData?.data?.deposit || 0);
    if (!statusData?.data || serverDeposit < basePrice * qty) {
      return m.reply('Transaksi dibatalkan. Hubungi Admin.\n\n> Note: Saldo server tidak mencukupi.');
    }

    let userName = '-';
    const isMlbbProduct = /mobile\s*legends/i.test(`${item.brand || ''} ${item.product_name || ''}`);
    if (serverId && isMlbbProduct) {
      try {
        const data = await cekMl(id, serverId);
        userName = data?.nickname || '-';
      } catch {
        userName = '-';
      }
    }

    const adjustedPrice = calcRolePrice(basePrice, dataUser.role, config);
    const totalHarga = adjustedPrice * qty;
    const ownerTag = (global.ownername || 'YN').replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'YN';
    const refIds = Array.from({ length: qty }, () =>
      `${ownerTag}${crypto.randomBytes(4).toString('hex').toUpperCase()}`
    );
    const orderId = refIds[0];

    const teksnya =
      `‼ KONFIRMASI @${m.sender.split('@')[0]}\n` +
      `> Nama Produk: ${item.product_name}\n` +
      `> Kode Produk: ${buyerSkuCode}\n` +
      `> Id: ${customerNo}\n` +
      `> Nickname: ${userName}\n` +
      `> Role: ${getRoleName(dataUser.role)}\n` +
      `> Jumlah Beli: ${qty}x\n` +
      `> Total Harga: ${formatSaldo(totalHarga)}\n` +
      `> Saldo Anda: ${formatSaldo(dataUser.saldo)}\n\n` +
      `Y = Proses saldo\n` +
      `N = Batal\n` +
      `QRIS = Bayar pakai QRIS`;

    const { key } = await lenwy.sendMessage(
      m.chat,
      { text: teksnya, mentions: [m.sender] },
      { quoted: m }
    );

    const transactions = readPending();
    transactions.push({
      id: m.sender,
      orderId,
      ref_ids: refIds,
      qty,
      item: buyerSkuCode,
      tujuan: customerNo,
      nama: item.product_name,
      status: 'pending',
      dari: 'digiflazz',
      isQris: false,
      time: time2,
      modal_satuan: basePrice,
      harga_satuan: adjustedPrice,
      harga: totalHarga,
      username: userName,
      key,
    });
    writePending(transactions);

    setTimeout(async () => {
      const current = readPending();
      const idx = current.findIndex(
        tx =>
          tx.id === m.sender &&
          tx.orderId === orderId &&
          tx.status === 'pending' &&
          !tx.isQris
      );
      if (idx === -1) return;

      current.splice(idx, 1);
      writePending(current);

      try {
        await lenwy.sendMessage(m.chat, { delete: key });
      } catch {}

      await lenwy.sendMessage(
        m.chat,
        { text: '❌ Pemesanan dibatalkan otomatis karena tidak ada konfirmasi dalam 1 menit.' },
        { quoted: m }
      );
    }, 60 * 1000);
  },
};
