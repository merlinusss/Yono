const fs = require('fs');
const { loadTemplate, saveTemplate } = require('../../library/template');

const DB_GROUP_PATH = './storage/databaseGroup.json';

const TARGETS = {
  list: {
    label: 'List produk',
    dbKey: 'text_list',
    templateFile: 'list',
    fallback: 'Halo {TAG}\n\n▸ {NO}. *{ITEM}*',
    validate: (val) =>
      /\{(ITEM|KEY)(?:_UPPER|_LOWER)?\}/i.test(val)
        ? null
        : '❌ Teks list wajib memuat baris {ITEM} (atau {ITEM_UPPER} / {ITEM_LOWER}) agar daftar produk muncul.',
    placeholders: [
      ['{ITEM}', 'Nama produk (baris yang memuat ini otomatis diulang untuk tiap produk)'],
      ['{ITEM_UPPER}', 'Nama produk HURUF BESAR SEMUA'],
      ['{ITEM_LOWER}', 'Nama produk huruf kecil semua'],
      ['{NO}', 'Nomor urut produk (1, 2, 3, ...)'],
      ['{GROUPNAME}', 'Nama grup'],
      ['{TAG}', 'Tag pengirim'],
      ['{JAM}', 'Jam sekarang (WIB)'],
      ['{NAMAHARI}', 'Nama hari'],
      ['{TANGGAL}', 'Tanggal lengkap'],
    ],
    example: 'Daftar Produk *{GROUPNAME}*\nHalo {TAG} ({JAM} WIB)\n\n▸ {NO}. *{ITEM}*\n\nKetik nama produk untuk melihat detail.',
  },
  proses: {
    label: 'Pesan proses',
    dbKey: 'text_proses',
    templateFile: 'proses',
    fallback: 'Pesanan {TAGREPLY} sedang diproses.\nPesanan: {PESANAN}',
    placeholders: [
      ['{GROUPNAME}', 'Nama grup'],
      ['{TAGDIRI}', 'Tag admin/pengirim'],
      ['{TAGREPLY}', 'Tag customer yang direply'],
      ['{PESANAN}', 'Catatan pesanan'],
      ['{HARI}', 'Nama hari'],
      ['{TANGGAL}', 'Tanggal (angka)'],
      ['{BULAN}', 'Bulan (angka)'],
      ['{NAMABULAN}', 'Nama bulan'],
      ['{TAHUN}', 'Tahun'],
      ['{JAM}', 'Jam'],
      ['{MENIT}', 'Menit'],
      ['{DETIK}', 'Detik'],
    ],
    example: 'Halo {TAGREPLY}, pesanan sedang diproses.\nPesanan: {PESANAN}\n{HARI}, {TANGGAL} {NAMABULAN} {TAHUN} ({JAM}:{MENIT} WIB)',
  },
  done: {
    label: 'Pesan done',
    dbKey: 'text_done',
    templateFile: 'done',
    fallback: 'Pesanan {TAGREPLY} selesai!\nPesanan: {PESANAN}',
    placeholders: [
      ['{GROUPNAME}', 'Nama grup'],
      ['{TAGDIRI}', 'Tag admin/pengirim'],
      ['{TAGREPLY}', 'Tag customer yang direply'],
      ['{PESANAN}', 'Catatan pesanan'],
      ['{HARI}', 'Nama hari'],
      ['{TANGGAL}', 'Tanggal (angka)'],
      ['{BULAN}', 'Bulan (angka)'],
      ['{NAMABULAN}', 'Nama bulan'],
      ['{TAHUN}', 'Tahun'],
      ['{JAM}', 'Jam'],
      ['{MENIT}', 'Menit'],
      ['{DETIK}', 'Detik'],
    ],
    example: 'Pesanan {TAGREPLY} selesai.\nPesanan: {PESANAN}\n{HARI}, {TANGGAL} {NAMABULAN} {TAHUN} ({JAM}:{MENIT} WIB)',
  },
  close: {
    label: 'Pesan tutup grup',
    dbKey: 'text_close',
    templateFile: 'close',
    fallback: 'Grup berhasil ditutup.',
    placeholders: [
      ['{GROUPNAME}', 'Nama grup'],
      ['{TAG}', 'Tag admin yang menutup'],
      ['{JAM}', 'Jam sekarang (WIB)'],
      ['{NAMAHARI}', 'Nama hari'],
      ['{TANGGAL}', 'Tanggal lengkap'],
    ],
    example: 'Grup {GROUPNAME} ditutup oleh {TAG}\n{NAMAHARI}, {TANGGAL} ({JAM} WIB)',
  },
  open: {
    label: 'Pesan buka grup',
    dbKey: 'text_open',
    templateFile: 'open',
    fallback: 'Grup berhasil dibuka.',
    placeholders: [
      ['{GROUPNAME}', 'Nama grup'],
      ['{TAG}', 'Tag admin yang membuka'],
      ['{JAM}', 'Jam sekarang (WIB)'],
      ['{NAMAHARI}', 'Nama hari'],
      ['{TANGGAL}', 'Tanggal lengkap'],
    ],
    example: 'Grup {GROUPNAME} dibuka oleh {TAG}\n{NAMAHARI}, {TANGGAL} ({JAM} WIB)',
  },
  welcome: {
    label: 'Pesan welcome',
    dbKey: 'text_welcome',
    templateFile: 'welcome',
    fallback: 'Halo {TAG}, selamat datang di grup *{GROUPNAME}*',
    placeholders: [
      ['{GROUPNAME}', 'Nama grup'],
      ['{TAG}', 'Tag anggota baru'],
      ['{JAM}', 'Jam sekarang (WIB)'],
      ['{NAMAHARI}', 'Nama hari'],
      ['{TANGGAL}', 'Tanggal lengkap'],
    ],
    example: 'Halo {TAG}, selamat datang di {GROUPNAME}\n{NAMAHARI}, {TANGGAL} ({JAM} WIB)',
  },
  left: {
    label: 'Pesan left',
    dbKey: 'text_left',
    templateFile: 'left',
    fallback: 'Sampai jumpa, {TAG} telah meninggalkan grup.',
    placeholders: [
      ['{GROUPNAME}', 'Nama grup'],
      ['{TAG}', 'Tag anggota yang keluar'],
      ['{JAM}', 'Jam sekarang (WIB)'],
      ['{NAMAHARI}', 'Nama hari'],
      ['{TANGGAL}', 'Tanggal lengkap'],
    ],
    example: 'Sampai jumpa {TAG} dari grup {GROUPNAME}\n{NAMAHARI}, {TANGGAL} ({JAM} WIB)',
  },
  menu: {
    label: 'Header menu (owner)',
    dbKey: null,
    templateFile: 'menu',
    fallback: '{MENU}',
    placeholders: [
      ['{RUNTIME}', 'Lama bot aktif'],
      ['{CREATOR}', 'Nama creator'],
      ['{NAME}', 'Nama pengirim'],
      ['{NUMBER}', 'Nomor pengirim'],
      ['{STATUS}', 'Status user (Creator/Premium/User)'],
      ['{MENU}', 'Daftar isi menu (wajib ada)'],
      ['@HEADER / @ITEM / @FOOTER', 'Opsional di baris atas sebelum --- (pakai {CATEGORY}, {CMD}, {CMD_UPPER}, {CMD_LOWER}, {NO})'],
    ],
    example: '@HEADER = *{CATEGORY_UPPER}*\n@ITEM = {NO}. {CMD}\n@FOOTER = ──────────\n---\nHalo {NAME} ({STATUS})\nRuntime: {RUNTIME}\n\n{MENU}',
  },
};

function saveGroupDb() {
  fs.writeFileSync(DB_GROUP_PATH, JSON.stringify(global.datagc, null, 2));
}

function buildFeatureHelp(prefix, command, key, cfg, currentGroupText, isCreator) {
  const activeMode = currentGroupText ? 'custom grup' : 'bawaan (templates/)';
  const phLines = cfg.placeholders.length > 0
    ? cfg.placeholders.map(([k, d]) => `- ${k} : ${d}`).join('\n')
    : '- (tidak ada placeholder)';

  let msg = `Pengaturan teks: ${cfg.label} (${key})\n`;
  msg += `Status: ${activeMode}\n\n`;
  msg += `Cara pakai:\n`;
  if (cfg.dbKey) {
    msg += `- ${prefix + command} ${key} <teks baru> : ubah khusus grup ini\n`;
    msg += `- ${prefix + command} ${key} reset : kembali ke bawaan\n`;
  }
  if (cfg.templateFile && isCreator) {
    msg += `- ${prefix + command} default ${key} <teks baru> : ubah bawaan semua grup\n`;
  }
  msg += `\nPlaceholder:\n${phLines}\n\n`;
  msg += `Contoh:\n${prefix + command} ${cfg.dbKey ? key : 'default ' + key}\n${cfg.example}`;
  return msg;
}

module.exports = {
  command: 'settext',
  aliases: ['edittext', 'settemplate'],
  category: 'GROUP',
  async execute(ctx) {
    const { lenwy, m, text, command, prefix, isAdmins, isCreator, mess } = ctx;
    if (!isAdmins && !isCreator) return m.reply(mess.admin);

    const react = (emoji) => lenwy.sendMessage(m.chat, { react: { text: emoji, key: m.key } });
    const raw = (text || '').trim();
    if (!raw) {
      const listKeys = Object.entries(TARGETS)
        .map(([k, v]) => `- ${k} : ${v.label}`)
        .join('\n');
      return m.reply(
        `Pengaturan template teks\n\n` +
        `Daftar fitur:\n${listKeys}\n\n` +
        `Cara pakai:\n` +
        `- ${prefix + command} <fitur> : lihat placeholder dan contoh\n` +
        `- ${prefix + command} <fitur> <teks baru> : ubah khusus grup ini\n` +
        `- ${prefix + command} <fitur> reset : reset ke bawaan\n` +
        (isCreator ? `- ${prefix + command} default <fitur> <teks baru> : ubah bawaan permanen\n` : '') +
        `\nContoh: ${prefix + command} list`
      );
    }

    const firstMatch = raw.match(/^(\S+)(?:\s+([\s\S]*))?$/);
    const firstWord = (firstMatch?.[1] || '').toLowerCase();
    const restAfterFirst = (firstMatch?.[2] || '').trim();

    if (firstWord === 'default') {
      if (!isCreator) return m.reply(mess.owner);
      const defMatch = restAfterFirst.match(/^(\S+)(?:\s+([\s\S]*))?$/);
      const targetKey = (defMatch?.[1] || '').toLowerCase();
      const newBody = (defMatch?.[2] || '').trim();
      const cfg = TARGETS[targetKey];

      if (!cfg || !cfg.templateFile) {
        const valid = Object.entries(TARGETS).filter(([, v]) => v.templateFile).map(([k]) => k).join(', ');
        return m.reply(`❌ Fitur bawaan tidak valid. Pilih: ${valid}`);
      }

      if (!newBody) {
        const currentTpl = loadTemplate(cfg.templateFile, cfg.fallback);
        return m.reply(
          buildFeatureHelp(prefix, command, targetKey, cfg, '', true) +
          `\n\nIsi templates/${cfg.templateFile}.txt saat ini:\n${currentTpl}`
        );
      }

      const errMsg = cfg.validate?.(newBody);
      if (errMsg) return m.reply(errMsg);

      saveTemplate(cfg.templateFile, newBody);
      return react('👍');
    }

    const targetKey = firstWord;
    const cfg = TARGETS[targetKey];
    if (!cfg) {
      return m.reply(`❌ Fitur ${targetKey} tidak dikenal. Ketik ${prefix + command} untuk melihat daftar fitur.`);
    }

    if (!cfg.dbKey) {
      return m.reply(`Fitur ${targetKey} hanya bisa diubah global oleh owner lewat:\n${prefix + command} default ${targetKey} <teks baru>`);
    }

    if (!m.isGroup) return m.reply(mess.group);
    if (!global.datagc[m.chat]) global.datagc[m.chat] = {};

    const currentGroupText = global.datagc[m.chat][cfg.dbKey] || '';

    if (!restAfterFirst) {
      return m.reply(buildFeatureHelp(prefix, command, targetKey, cfg, currentGroupText, isCreator));
    }

    if (restAfterFirst.toLowerCase() === 'reset') {
      global.datagc[m.chat][cfg.dbKey] = '';
      saveGroupDb();
      return react('👍');
    }

    const errMsg = cfg.validate?.(restAfterFirst);
    if (errMsg) return m.reply(errMsg);

    global.datagc[m.chat][cfg.dbKey] = restAfterFirst;
    saveGroupDb();
    return react('👍');
  },
};
