/**
 * Menangani notifikasi tag user AFK dan kembalinya user dari AFK di grup.
 */
async function handleAfk({ lenwy, m, pushname, clockString }) {
  if (!m.isGroup) return;

  const mentionUser = [
    ...new Set([...(m.mentionedJid || []), ...(m.quoted ? [m.quoted.sender] : [])]),
  ];

  for (const jid of mentionUser) {
    const user = global.db.data.users[jid];
    const afkData = user?.afk?.[m.chat];
    if (!afkData || !afkData.time || afkData.time < 0) continue;

    const ygSedangAfk = (await lenwy.getName(jid)) || jid;
    const pushnameYgNgetag = (await lenwy.getName(m.sender)) || m.sender;

    m.reply(
      `${pushnameYgNgetag}, jangan tag *${ygSedangAfk}*, dia sedang AFK.\nAlasan: ${
        afkData.reason || 'Tidak ada'
      }\nSelama: ${clockString(new Date() - afkData.time)}`
    );
  }

  const senderAfk = global.db.data.users[m.sender]?.afk?.[m.chat];
  if (senderAfk && senderAfk.time > -1) {
    m.reply(
      `*${pushname}* telah kembali dari AFK.\nAlasan: ${
        senderAfk.reason || 'Tidak ada'
      }\nSelama: ${clockString(new Date() - senderAfk.time)}`
    );
    senderAfk.time = -1;
    senderAfk.reason = '';
  }
}

module.exports = { handleAfk };
