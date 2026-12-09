const fs = require('fs');
const path = require('path');
const moment = require('moment-timezone');
const { sleep } = require('./myfunc');
const { loadTemplate, applyTemplate } = require('./template');

const ROOT_DIR = path.resolve(__dirname, '..');

function readJsonSafe(relPath, fallback) {
  try {
    const raw = fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function getTimeInfo() {
  const now = moment.tz('Asia/Jakarta');
  return {
    harinya: now.format('dddd'),
    wib: now.format('HH : mm : ss'),
    hariini2: now.format('DD MMMM YYYY'),
  };
}

async function handleGroupParticipantsUpdate(lenwy, { id, participants, action }) {
  try {
    global.groupMetaCache?.delete(id);

    const databasegc = readJsonSafe('storage/databaseGroup.json', {}) || {};
    let ripperList = readJsonSafe('storage/dataRipper.json', []);
    if (!Array.isArray(ripperList)) ripperList = [];

    const metadata = await lenwy.groupMetadata(id).catch(() => ({}));
    const groupName = metadata?.subject || '-';
    const botNumber = lenwy.decodeJid(lenwy.user?.id);
    const isBotAdmins = metadata?.participants?.some(p => p.id === botNumber && p.admin);

    const chatDb = global.db.data?.chats?.[id] || {};
    const { wlcm: isWelcomeEnabled, left: isLeftEnabled } = chatDb;
    const { wib, harinya, hariini2 } = getTimeInfo();

    const defaultWel = loadTemplate('welcome', 'Halo {TAG}, selamat datang di grup *{GROUPNAME}*');
    const defaultLeft = loadTemplate('left', 'Sampai jumpa, {TAG} telah meninggalkan grup.');
    const welTpl = databasegc[id]?.text_welcome || defaultWel;
    const leftTpl = databasegc[id]?.text_left || defaultLeft;

    for (const user of participants) {
      const usertag = `@${user.split('@')[0]}`;
      const tag = [user];
      const replacers = {
        '{GROUPNAME}': groupName,
        '{TAG}': usertag,
        '{JAM}': wib,
        '{NAMAHARI}': harinya,
        '{TANGGAL}': hariini2,
      };

      const settextwel = applyTemplate(welTpl, replacers);
      const settextleft = applyTemplate(leftTpl, replacers);

      if (action === 'add') {
        if (isWelcomeEnabled) {
          await lenwy.sendMessage(id, { text: settextwel, contextInfo: { mentionedJid: tag } });
        }

        if (ripperList.includes(user.replace(/\D/g, ''))) {
          if (!isBotAdmins) continue;
          await sleep(500);
          console.log(`Ripper ${user} otomatis dikeluarkan dari ${groupName}`);
          await lenwy.sendTextWithMentions(
            id,
            `Halo ${usertag}, ${global.botname} mengeluarkan kamu karena nomor ini tercatat di daftar ripper.`
          );
          await lenwy.groupParticipantsUpdate(id, tag, 'remove');
        }
      }

      if (action === 'remove' && isLeftEnabled) {
        await lenwy.sendMessage(id, { text: settextleft, contextInfo: { mentionedJid: tag } });
      }
    }
  } catch (err) {
    console.error(err);
  }
}

module.exports = { handleGroupParticipantsUpdate };
