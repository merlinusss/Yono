module.exports = {
  command: 'upgrade',
  category: 'TOPUP',
  async execute(ctx) {
    const { lenwy, m, pushname, args, text, command, prefix, isCreator, time2, libs } = ctx;
    const { formatSaldo, topupHelper } = libs;
    const {
      readBuyers,
      writeBuyers,
      findBuyerIndex,
      readConfig,
      readPending,
      writePending,
      startAndPollQris,
      appendHistory,
    } = topupHelper;

    const roles = global.settings?.roles || {};
    if (!text) {
      return m.reply(
        `Ada 2 cara upgrade user:\n\n` +
        `*Creator / Owner (Bebas atur role)*\n` +
        `1. ${prefix + command} (${roles.role1}/${roles.role2}/${roles.role3}) lalu reply ke chat target\n` +
        `2. ${prefix + command} (${roles.role1}/${roles.role2}/${roles.role3}) 62852xxxx\n\n` +
        `*User biasa via QRIS*\n` +
        `1. ${prefix + command} ${roles.role2}\n` +
        `2. ${prefix + command} ${roles.role3}\n\n` +
        `Harga:\n` +
        `- ${roles.role2}: ${formatSaldo(roles.pricesrole2)}\n` +
        `- ${roles.role3}: ${formatSaldo(roles.pricesrole3)}`
      );
    }

    const roleInput = (args[0] || '').toLowerCase();
    const roleOptions = [
      { id: '1', name: roles.role1, price: 0 },
      { id: '2', name: roles.role2, price: Number(roles.pricesrole2 || 0) },
      { id: '3', name: roles.role3, price: Number(roles.pricesrole3 || 0) },
      { id: '4', name: roles.role4, price: 0 },
    ];

    const chosen = roleOptions.find(r => r.name && r.name.toLowerCase() === roleInput);
    if (!chosen) {
      return m.reply(`Role hanya bisa:\n- ${roles.role1}\n- ${roles.role2}\n- ${roles.role3}`);
    }

    const users = readBuyers();
    if (isCreator) {
      let target;
      if (!m.quoted) {
        if (!args[1]) return m.reply(`Masukkan nomor target.\n\nContoh:\n${prefix + command} ${chosen.name} 6285261255548`);
        if (args[1].startsWith('0')) return m.reply('Nomor harus diawali dengan kode negara (62).');
        target = args[1].replace(/[^0-9]/g, '') + '@s.whatsapp.net';
        const cek = await lenwy.onWhatsApp(target.split('@')[0]);
        if (cek.length < 1) return m.reply('Nomor tersebut tidak terdaftar di WhatsApp.');
      } else {
        target = m.quoted.sender;
      }

      const userIdx = findBuyerIndex(users, target);
      if (userIdx === -1) return m.reply(`User tersebut belum terdaftar, silakan ketik ${prefix}daftar terlebih dahulu.`);
      if (String(users[userIdx].role) === chosen.id) {
        return m.reply(`User @${target.split('@')[0]} sudah berada di role ${chosen.name}.`);
      }

      users[userIdx].role = chosen.id;
      writeBuyers(users);

      appendHistory({
        type: 'upgrade',
        status: 'sukses',
        method: 'manual_owner',
        userId: target,
        harga: 0,
        note: `Ubah role ke ${chosen.name}`,
      });

      return lenwy.sendMessage(
        m.chat,
        { text: `✅ Pengguna @${target.split('@')[0]} berhasil diubah ke role ${chosen.name}`, mentions: [target] },
        { quoted: m }
      );
    }

    const userIdx = findBuyerIndex(users, m.sender);
    if (userIdx === -1) return m.reply(`Ketik ${prefix}daftar terlebih dahulu.`);
    if (String(users[userIdx].role || '1') === chosen.id) return m.reply(`Role kamu sudah ${chosen.name}.`);
    if (chosen.id === '1') return m.reply(`❌ ${roles.role1} adalah role dasar.`);
    if (chosen.id === '4') return m.reply(`❌ Kamu tidak bisa upgrade ke role ${chosen.name} karena khusus Owner.`);
    if (chosen.price <= 0) return m.reply('❌ Harga upgrade belum diatur.');

    const pendingTransaction = readPending().find(tx => tx.id === m.sender && tx.status === 'pending');
    if (pendingTransaction) {
      return m.reply(
        `❌ Kamu masih punya transaksi pending.\n` +
        `> Jenis: ${pendingTransaction.dari}\n` +
        `> Harga: ${formatSaldo(pendingTransaction.harga)}\n\n` +
        `Ketik N untuk membatalkan transaksi sebelumnya.`
      );
    }

    const config = readConfig();
    const caption =
      `*UPGRADE ${chosen.name.toUpperCase()}*\n` +
      `> User: @${m.sender.split('@')[0]}\n` +
      `> Upgrade ke: ${chosen.name}\n` +
      `> Harga: ${formatSaldo(chosen.price)}\n` +
      `> Status: Menunggu pembayaran\n\n` +
      `Scan QR di atas untuk melakukan pembayaran.\nKetik N untuk membatalkan.`;

    const qrisRes = await startAndPollQris({
      lenwy,
      m,
      amount: chosen.price,
      packageId: config.qrisPackage,
      expiredMinutes: 5,
      caption,
      pendingEntry: {
        id: m.sender,
        item: `upgrade-${chosen.name.toLowerCase()}`,
        tujuan: m.sender.split('@')[0],
        nama: `UPGRADE ${chosen.name.toUpperCase()}`,
        status: 'pending',
        dari: 'upgrade',
        time: time2,
        harga: chosen.price,
        roleTujuan: chosen.id,
        roleName: chosen.name,
        username: pushname || '-',
      },
    });

    if (qrisRes.status === 'error') return m.reply(`❌ ${qrisRes.message}`);
    if (qrisRes.status === 'cancelled') return;
    if (qrisRes.status === 'expired') {
      return m.reply('❌ Upgrade dibatalkan karena melewati batas waktu pembayaran.');
    }

    const pendingNow = readPending();
    const upgIdx = pendingNow.findIndex(
      tx => tx.id === m.sender && tx.status === 'pending' && tx.dari === 'upgrade' && tx.transactionId === qrisRes.transactionId
    );
    if (upgIdx === -1) return m.reply('❌ Data upgrade tidak ditemukan atau sudah dibatalkan.');

    pendingNow.splice(upgIdx, 1);
    writePending(pendingNow);

    const latestUsers = readBuyers();
    const latestIdx = findBuyerIndex(latestUsers, m.sender);
    if (latestIdx === -1) return m.reply('User tidak ditemukan di database saat update role.');

    latestUsers[latestIdx].role = chosen.id;
    writeBuyers(latestUsers);

    appendHistory({
      type: 'upgrade',
      status: 'sukses',
      method: 'qris',
      userId: m.sender,
      refId: qrisRes.transactionId,
      harga: chosen.price,
      note: `Upgrade ke ${chosen.name}`,
    });

    return lenwy.sendMessage(
      m.chat,
      {
        text: `✅ Upgrade berhasil\n> User: @${m.sender.split('@')[0]}\n> Role baru: ${chosen.name}`,
        mentions: [m.sender],
      },
      { quoted: m }
    );
  },
};
