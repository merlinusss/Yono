const fs = require('fs');
const { loadTemplate, applyTemplate } = require('../../library/template');
const { isAlreadyResponListGroup } = require('../../library/respon-list');

const DB_GROUP_PATH = './storage/databaseGroup.json';
const ITEM_LINE_RE = /\{(ITEM|KEY)(?:_UPPER|_LOWER)?\}/i;

function renderListBody(rawTemplate, sortedList) {
  const lines = String(rawTemplate || '').split(/\r?\n/);
  const hasInlineItem = lines.some(line => ITEM_LINE_RE.test(line));

  const formatRow = (rowTpl, item, idx) =>
    applyTemplate(rowTpl, {
      '{NO}': idx + 1,
      '{ITEM}': item.key,
      '{ITEM_UPPER}': item.key.toUpperCase(),
      '{ITEM_LOWER}': item.key.toLowerCase(),
      '{KEY}': item.key,
      '{KEY_UPPER}': item.key.toUpperCase(),
      '{KEY_LOWER}': item.key.toLowerCase(),
    });

  if (hasInlineItem) {
    return lines
      .map(line =>
        ITEM_LINE_RE.test(line)
          ? sortedList.map((item, idx) => formatRow(line, item, idx)).join('\n')
          : line
      )
      .join('\n');
  }

  const fallbackRows = sortedList
    .map((item, idx) => formatRow('▸ {NO}. *{ITEM}*', item, idx))
    .join('\n');

  if (/\{SIMBOL\}/i.test(rawTemplate)) {
    return applyTemplate(rawTemplate, { '{SIMBOL}': fallbackRows });
  }

  return `${String(rawTemplate || '').trim()}\n\n${fallbackRows}`;
}

module.exports = {
  command: 'list',
  category: 'store',
  async execute(ctx) {
    const {
      lenwy, m, from, args, text, command, prefix,
      isAdmins, mess, groupName, db_respon_list,
      wib, harinya, hariini2
    } = ctx;

    if (text) return;
    if (db_respon_list.length === 0) return m.reply(`*Belum Ada List Yang Ditambahkan*`);
    if (!isAlreadyResponListGroup(m.chat, db_respon_list)) return m.reply(`*Belum Ada List Yang Terdaftar Di Grup Ini*`);

    const groupID = m.chat;
    const usertag = `@${m.sender.split('@')[0]}`;

    if (!global.datagc[groupID]) {
      global.datagc[groupID] = { text_list: '' };
      await fs.promises.writeFile(DB_GROUP_PATH, JSON.stringify(global.datagc, null, 2));
    }

    const defaultRaw = loadTemplate('list', 'Halo {TAG}\n\n▸ {NO}. *{ITEM}*');
    const rawTemplate = global.datagc[groupID].text_list || defaultRaw;

    try {
      const sortedList = db_respon_list
        .filter(i => i.id === groupID)
        .sort((a, b) => a.key.localeCompare(b.key));
      if (sortedList.length === 0) return m.reply(`*Tidak ada list yang tersedia di grup ini*`);

      const expandedText = renderListBody(rawTemplate, sortedList);
      const finalText = applyTemplate(expandedText, {
        '{GROUPNAME}': groupName,
        '{TAG}': usertag,
        '{JAM}': wib,
        '{NAMAHARI}': harinya,
        '{TANGGAL}': hariini2,
      });

      await lenwy.sendMessage(m.chat, { text: finalText, mentions: [m.sender] }, { quoted: m });

      if (global.db.data.chats[m.chat]?.button !== false) {
        const buttons = sortedList.map(i => ({ title: i.key, id: i.key }));
        await lenwy.sendMessage(from, {
          interactiveMessage: {
            header: `✨ Hai ini List di group ${groupName}`,
            footer: 'silahkan klik tombol di bawah ini lalu pilih *list* yang tersedia',
            nativeFlowMessage: {
              buttons: [
                {
                  name: 'single_select',
                  buttonParamsJson: JSON.stringify({
                    title: '📝 List',
                    sections: [{ title: '✨ Daftar', rows: buttons }],
                  }),
                },
              ],
            },
          },
        }, { quoted: m });
      }
    } catch (err) {
      console.error(err);
      m.reply(`❌ *Terjadi Kesalahan Saat Menampilkan List*`);
    }
  },
};
