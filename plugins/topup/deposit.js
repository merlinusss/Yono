module.exports = {
  command: 'deposit',
  category: 'TOPUP',
  async execute(ctx) {
    const { lenwy, m, pushname, args, text, command, prefix, isCreator, time2, libs } = ctx;
    const { formatSaldo, topupHelper } = libs;
    const {
      readBuyers,
      findBuyerIndex,
      addBuyerSaldo,
      readConfig,
      readPending,
      writePending,
      startAndPollQris,
      appendHistory,
    } = topupHelper;

    const config = readConfig();
    const minDeposit = Number(config.minDeposit || 5000);

    if (!text) {
      return m.reply(
        `Ada 2 cara deposit\n\n` +
        `*Owner*\n` +
        `> 1. Menggunakan Nomor\nContoh: ${prefix + command} +10000 6285261255548\n\n` +
        `> 2. Menggunakan Reply\nContoh: Reply pesan user lalu ketik ${prefix + command} +10000\n\n` +
        `*User deposit via QRIS* (min ${formatSaldo(minDeposit)})\n` +
        `Contoh: ${prefix + command} 10000`
      );
    }

    if (isCreator) {
      const nominalRaw = args[0];
      if (!nominalRaw) {
        return m.reply(
          `Contoh:\n${prefix + command} +10000 6285261255548\n` +
          `atau reply chat user lalu ketik\n${prefix + command} +10000`
        );
      }

      let user;
      if (!m.quoted) {
        if (!args[1]) return m.reply(`Masukkan nomor target.\n\nContoh: ${prefix + command} +10000 6285261255548`);
        if (args[1].startsWith('0')) return m.reply(`Nomor harus diawali dengan kode negara (62)\n\n> Contoh: ${prefix + command} +10000 6285261255548`);
        user = args[1].replace(/[^0-9]/g, '') + '@s.whatsapp.net';
        const cek = await lenwy.onWhatsApp(user.split('@')[0]);
        if (cek.length < 1) return m.reply(`Nomor tersebut tidak terdaftar di WhatsApp\n\n> Contoh: ${prefix + command} +10000 6285261255548`);
      } else {
        user = m.quoted.sender;
      }

      if (!nominalRaw.startsWith('+') && !nominalRaw.startsWith('-')) {
        return m.reply('Jumlah harus diawali dengan + untuk menambah atau - untuk mengurangi.');
      }

      const nominal = parseFloat(nominalRaw);
      if (isNaN(nominal) || nominal === 0) return m.reply('Jumlah harus berupa angka valid selain 0.');

      const result = addBuyerSaldo(user, nominal);
      if (!result.user) return m.reply(`User tersebut belum terdaftar, silakan ketik ${prefix}daftar terlebih dahulu.`);
      if (result.insufficient) return m.reply('Saldo user tidak cukup untuk dikurangi.');

      appendHistory({
        type: 'deposit',
        status: 'sukses',
        method: 'manual_owner',
        userId: user,
        harga: nominal,
        note: nominal > 0 ? 'Tambah saldo manual' : 'Kurangi saldo manual',
      });

      const sukses =
        `Saldo @${user.split('@')[0]} berhasil ${nominal > 0 ? 'ditambah' : 'dikurangi'} ${formatSaldo(Math.abs(nominal))}.\n` +
        `Saldo sekarang: ${formatSaldo(result.saldo)}`;
      return lenwy.sendMessage(m.chat, { text: sukses, mentions: [user] }, { quoted: m });
    }

    const nominal = parseFloat(args[0]);
    if (isNaN(nominal) || nominal <= 0) {
      return m.reply(`Masukkan nominal deposit yang valid.\n\nContoh: ${prefix + command} 10000`);
    }
    if (nominal < minDeposit) {
      return m.reply(`❌ Minimal deposit adalah ${formatSaldo(minDeposit)}.`);
    }

    const users = readBuyers();
    if (findBuyerIndex(users, m.sender) === -1) return m.reply(`Ketik ${prefix}daftar terlebih dahulu.`);

    const pendingTransaction = readPending().find(tx => tx.id === m.sender && tx.status === 'pending');
    if (pendingTransaction) {
      if (pendingTransaction.dari === 'deposit') {
        return m.reply(
          `❌ Anda masih memiliki deposit pending.\n` +
          `> Nominal: ${formatSaldo(pendingTransaction.harga)}\n\n` +
          `Ketik N untuk membatalkan.`
        );
      }
      return m.reply(
        `❌ Anda masih memiliki transaksi pending.\n` +
        `> Item: ${pendingTransaction.item}\n` +
        `> Tujuan: ${pendingTransaction.tujuan}\n` +
        `> Harga: ${formatSaldo(pendingTransaction.harga)}\n\n` +
        `Ketik N untuk membatalkan transaksi sebelumnya.`
      );
    }

    const caption =
      `*DEPOSIT QRIS*\n` +
      `> User: @${m.sender.split('@')[0]}\n` +
      `> Nominal: ${formatSaldo(nominal)}\n` +
      `> Status: Menunggu pembayaran\n\n` +
      `Scan QR di atas untuk melakukan pembayaran.\nKetik N untuk membatalkan.`;

    const qrisRes = await startAndPollQris({
      lenwy,
      m,
      amount: nominal,
      packageId: config.qrisPackage,
      expiredMinutes: 7,
      caption,
      pendingEntry: {
        id: m.sender,
        item: 'deposit',
        tujuan: m.sender.split('@')[0],
        nama: 'DEPOSIT QRIS',
        status: 'pending',
        dari: 'deposit',
        time: time2,
        harga: nominal,
        username: pushname || '-',
      },
    });

    if (qrisRes.status === 'error') return m.reply(`❌ ${qrisRes.message}`);
    if (qrisRes.status === 'cancelled') return;
    if (qrisRes.status === 'expired') {
      return m.reply('❌ Deposit dibatalkan karena melewati batas waktu pembayaran.');
    }

    const pendingNow = readPending();
    const depIdx = pendingNow.findIndex(
      tx => tx.id === m.sender && tx.status === 'pending' && tx.dari === 'deposit' && tx.transactionId === qrisRes.transactionId
    );
    if (depIdx === -1) return m.reply('❌ Data deposit tidak ditemukan atau sudah dibatalkan.');

    pendingNow.splice(depIdx, 1);
    writePending(pendingNow);

    const credit = addBuyerSaldo(m.sender, nominal);
    if (!credit.ok) return m.reply('User tidak ditemukan di database saat update saldo.');

    appendHistory({
      type: 'deposit',
      status: 'sukses',
      method: 'qris',
      userId: m.sender,
      refId: qrisRes.transactionId,
      harga: nominal,
    });

    return lenwy.sendMessage(
      m.chat,
      {
        text:
          `✅ Deposit berhasil\n` +
          `> User: @${m.sender.split('@')[0]}\n` +
          `> Nominal: ${formatSaldo(nominal)}\n` +
          `> Saldo sekarang: ${formatSaldo(credit.saldo)}`,
        mentions: [m.sender],
      },
      { quoted: m }
    );
  },
};
