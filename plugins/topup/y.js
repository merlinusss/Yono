const MAX_ORDER_CHECKS = 40;
const ORDER_CHECK_INTERVAL_MS = 7000;

async function processSingleItem({
  lenwy,
  m,
  txData,
  refId,
  orderIndex,
  method,
  orderDigi,
  cekOrderanDigi,
  formatSaldo,
  sleep,
  topupHelper,
}) {
  const { addBuyerSaldo, appendHistory } = topupHelper;

  const refundItem = (reasonText) => {
    const res = addBuyerSaldo(m.sender, txData.harga_satuan);
    appendHistory({
      type: 'order',
      status: 'gagal',
      method,
      userId: m.sender,
      refId,
      sku: txData.item,
      productName: txData.nama,
      target: txData.tujuan,
      harga: txData.harga_satuan,
      modal: txData.modal_satuan || 0,
      profit: 0,
      note: reasonText,
    });
    if (res.ok) {
      const label = method === 'qris' ? 'Dana QRIS masuk ke saldo' : 'Saldo di-refund';
      return `${reasonText}\n✅ ${label} sebesar ${formatSaldo(txData.harga_satuan)} untuk transaksi ke-${orderIndex + 1}.`;
    }
    return `${reasonText}\n⚠️ Refund saldo gagal, hubungi Admin.`;
  };

  const orderResult = await orderDigi(txData.item, txData.tujuan, refId);
  if (!orderResult?.data?.ref_id) {
    const msg = refundItem(`❌ Gagal membuat pesanan ke-${orderIndex + 1} ke server.`);
    await m.reply(msg);
    return;
  }

  for (let attempt = 1; attempt <= MAX_ORDER_CHECKS; attempt++) {
    await sleep(ORDER_CHECK_INTERVAL_MS);

    const orderStatus = await cekOrderanDigi(refId, txData.item, txData.tujuan);
    const statusStr = orderStatus?.data?.status;
    const sn = orderStatus?.data?.sn || '-';

    if (statusStr === 'Sukses') {
      appendHistory({
        type: 'order',
        status: 'sukses',
        method,
        userId: m.sender,
        refId,
        sku: txData.item,
        productName: txData.nama,
        target: txData.tujuan,
        sn,
        harga: txData.harga_satuan,
        modal: txData.modal_satuan || 0,
        profit: txData.harga_satuan - Number(txData.modal_satuan || 0),
      });

      const msg =
        `✅ Transaksi ke-${orderIndex + 1} Sukses @${m.sender.split('@')[0]}\n` +
        `> Invoice: ${refId}\n` +
        `> Item: ${txData.nama}\n` +
        `> Kode: ${txData.item}\n` +
        `> Tujuan: ${txData.tujuan}\n` +
        `> Harga: ${formatSaldo(txData.harga_satuan)}\n` +
        `> SN: ${sn}`;
      await lenwy.sendMessage(m.chat, { text: msg, mentions: [m.sender] }, { quoted: m });
      return;
    }

    if (!statusStr || statusStr === 'Pending') {
      if (attempt >= MAX_ORDER_CHECKS) {
        appendHistory({
          type: 'order',
          status: 'pending_manual',
          method,
          userId: m.sender,
          refId,
          sku: txData.item,
          productName: txData.nama,
          target: txData.tujuan,
          harga: txData.harga_satuan,
          modal: txData.modal_satuan || 0,
          profit: 0,
          note: 'Timeout cek status Digiflazz (masih Pending)',
        });
        await m.reply(
          `⏳ Transaksi ke-${orderIndex + 1} (${refId}) masih berstatus Pending di server setelah 4.5 menit.\n` +
          `Silakan cek berkala atau hubungi Admin dengan kode invoice *${refId}*.`
        );
        return;
      }
      continue;
    }

    const errInfo = orderStatus?.data?.message || 'Tidak ada informasi.';
    const msg = refundItem(
      `❌ Pesanan ke-${orderIndex + 1} gagal.\n> Status: ${statusStr}\n> Pesan: ${errInfo}`
    );
    await m.reply(msg);
    return;
  }
}

module.exports = {
  command: 'y',
  aliases: ['qris'],
  category: 'TOPUP',
  async execute(ctx) {
    const { lenwy, m, command, libs } = ctx;
    const { sleep, orderDigi, cekOrderanDigi, formatSaldo, topupHelper } = libs;
    const {
      readBuyers,
      findBuyerIndex,
      addBuyerSaldo,
      readConfig,
      readPending,
      writePending,
      startAndPollQris,
    } = topupHelper;

    const transactions = readPending();
    const txIndex = transactions.findIndex(
      t => t.id === m.sender && t.status === 'pending' && t.dari === 'digiflazz'
    );
    if (txIndex === -1) return;

    const transaction = transactions[txIndex];
    const isQrisMethod = command === 'qris';

    if (transaction.isQris) {
      if (!isQrisMethod) {
        return m.reply('⚠️ Pembayaran QRIS sedang aktif untuk pesanan ini. Ketik *N* jika ingin membatalkan.');
      }
      return;
    }

    if (!isQrisMethod) {
      const users = readBuyers();
      const userIdx = findBuyerIndex(users, m.sender);
      if (userIdx === -1) return m.reply('User tidak ditemukan di database.');

      const deduct = addBuyerSaldo(m.sender, -transaction.harga);
      if (!deduct.ok) {
        return m.reply(
          `❌ Saldo tidak cukup.\n` +
          `> Saldo Anda: ${formatSaldo(deduct.saldo)}\n` +
          `> Harga Total: ${formatSaldo(transaction.harga)}`
        );
      }
    } else {
      transactions[txIndex].isQris = true;
      writePending(transactions);

      const config = readConfig();
      const caption =
        `‼ KONFIRMASI QRIS @${m.sender.split('@')[0]}\n` +
        `> Nama Produk: ${transaction.nama}\n` +
        `> Kode Produk: ${transaction.item}\n` +
        `> Id: ${transaction.tujuan}\n` +
        `> Nickname: ${transaction.username}\n` +
        `> Jumlah Beli: ${transaction.qty}x\n` +
        `> Total Harga: ${formatSaldo(transaction.harga)}\n\n` +
        `Ketik N untuk batal`;

      const qrisRes = await startAndPollQris({
        lenwy,
        m,
        amount: transaction.harga,
        packageId: config.qrisPackage,
        expiredMinutes: 5,
        caption,
        pendingEntry: {},
        updateExistingIndex: txIndex,
      });

      if (qrisRes.status === 'error') {
        const latest = readPending();
        const curIdx = latest.findIndex(
          t => t.id === m.sender && t.orderId === transaction.orderId && t.status === 'pending'
        );
        if (curIdx !== -1) {
          latest[curIdx].isQris = false;
          writePending(latest);
        }
        return m.reply(`❌ ${qrisRes.message}`);
      }
      if (qrisRes.status === 'cancelled') return;
      if (qrisRes.status === 'expired') {
        return m.reply('❌ Pemesanan telah melewati batas waktu pembayaran QRIS.');
      }
      await m.reply('Pembayaran QRIS terdeteksi.');
    }

    const activeList = readPending();
    const activeIdx = activeList.findIndex(
      t =>
        t.id === m.sender &&
        t.dari === 'digiflazz' &&
        (transaction.orderId ? t.orderId === transaction.orderId : true)
    );
    if (activeIdx === -1) return;

    activeList[activeIdx].status = 'Processing';
    writePending(activeList);

    const txData = activeList[activeIdx];
    const method = isQrisMethod ? 'qris' : 'saldo';
    await m.reply(`Memproses pesanan anda ke server sebanyak ${txData.qty}x...`);

    const tasks = [];
    for (let i = 0; i < txData.qty; i++) {
      if (i > 0) await sleep(2000);
      tasks.push(
        processSingleItem({
          lenwy,
          m,
          txData,
          refId: txData.ref_ids[i],
          orderIndex: i,
          method,
          orderDigi,
          cekOrderanDigi,
          formatSaldo,
          sleep,
          topupHelper,
        })
      );
    }

    await Promise.allSettled(tasks);

    const remaining = readPending();
    const doneIdx = remaining.findIndex(
      t =>
        t.id === m.sender &&
        t.dari === 'digiflazz' &&
        (txData.orderId ? t.orderId === txData.orderId : t.status === 'Processing')
    );
    if (doneIdx !== -1) {
      remaining.splice(doneIdx, 1);
      writePending(remaining);
    }
  },
};
