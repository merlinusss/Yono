module.exports = {
  command: 'gctopup',
  aliases: ['addgctopup', 'delgctopup'],
  category: 'TOPUP',
  async execute(ctx) {
    const { m, args, command, prefix, isCreator, gcTopupPath, libs } = ctx;
    const { fs } = libs;

    if (!isCreator) return;

    const action =
      command === 'addgctopup' ? 'add' :
      command === 'delgctopup' ? 'del' :
      (args[0] || '').toLowerCase();

    let gcList = [];
    try {
      const data = fs.readFileSync(gcTopupPath, 'utf-8');
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed)) gcList = parsed;
    } catch {
      gcList = [];
    }

    if (action === 'add') {
      if (!m.isGroup) return m.reply('Perintah ini hanya bisa digunakan di dalam grup.');
      if (gcList.includes(m.chat)) {
        return m.reply(`Grup "${m.chat}" sudah terdaftar di gcTopup.`);
      }
      gcList.push(m.chat);
      fs.writeFileSync(gcTopupPath, JSON.stringify(gcList, null, 2));
      return m.reply(`✅ Grup "${m.chat}" ditambahkan ke daftar gcTopup.`);
    }

    if (action === 'del' || action === 'hapus' || action === 'remove') {
      if (!m.isGroup) return m.reply('Perintah ini hanya bisa digunakan di dalam grup.');
      const idx = gcList.indexOf(m.chat);
      if (idx === -1) {
        return m.reply(`Grup "${m.chat}" tidak terdaftar di gcTopup.`);
      }
      gcList.splice(idx, 1);
      fs.writeFileSync(gcTopupPath, JSON.stringify(gcList, null, 2));
      return m.reply(`✅ Grup "${m.chat}" dihapus dari daftar gcTopup.`);
    }

    if (action === 'list') {
      if (gcList.length === 0) return m.reply('Belum ada grup topup yang terdaftar.');
      return m.reply(`*Daftar Grup Topup (${gcList.length}):*\n` + gcList.map((id, i) => `${i + 1}. ${id}`).join('\n'));
    }

    return m.reply(
      `Pengaturan Grup Topup\n\n` +
      `Cara pakai:\n` +
      `- ${prefix}gctopup add : daftarkan grup ini\n` +
      `- ${prefix}gctopup del : hapus grup ini\n` +
      `- ${prefix}gctopup list : lihat daftar grup`
    );
  },
};
