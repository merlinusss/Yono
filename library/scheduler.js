const fs = require('fs');
const path = require('path');
const cron = require('node-cron');
const roles = require('./roles');
const { sleep } = require('./myfunc');
const { runBackup } = require('./backup');

const ROOT_DIR = path.resolve(__dirname, '..');
const PATH_SEWA = path.join(ROOT_DIR, 'storage', 'sewa.json');
const PATH_RIPPER = path.join(ROOT_DIR, 'storage', 'dataRipper.json');

let schedulersStarted = false;
let isCheckingSewa = false;

function readJsonSafe(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function isNotInGroupError(err) {
  const msg = String(err || '').toLowerCase();
  return (
    msg.includes('item-not-found') ||
    msg.includes('not-authorized') ||
    msg.includes('not-a-participant') ||
    msg.includes('404') ||
    msg.includes('403') ||
    msg.includes('gone')
  );
}

async function expiredCheck(lenwy) {
  if (isCheckingSewa || !lenwy || !lenwy.user) return;
  isCheckingSewa = true;
  try {
    let sewa = readJsonSafe(PATH_SEWA, []);
    if (!Array.isArray(sewa)) sewa = [];
    const authorrr = roles.getAllOwners();
    let dataChanged = false;

    for (let i = sewa.length - 1; i >= 0; i--) {
      const item = sewa[i];
      if (!item || item.isAlifetime || !item.expired) continue;
      const msLeft = item.expired - Date.now();

      try {
        if (msLeft <= 0) {
          console.log(`Sewa expired: ${item.groupId}`);
          let metadata = null;
          try {
            metadata = await lenwy.groupMetadata(item.groupId);
          } catch (err) {
            if (isNotInGroupError(err)) {
              sewa.splice(i, 1);
              dataChanged = true;
            }
            continue;
          }

          const subject = metadata?.subject || item.groupId;
          const invite = await lenwy.groupInviteCode(item.groupId).catch(() => '-');
          const linkgc = invite !== '-' ? `https://chat.whatsapp.com/${invite}` : '-';

          await lenwy
            .sendMessage(item.groupId, {
              text: `Masa sewa di grup ini sudah habis, bot akan keluar otomatis.\nJika ingin memperpanjang sewa, hubungi https://wa.me/${global.owner}`,
            })
            .catch(() => {});
          if (authorrr.length > 0) {
            await lenwy.sendContact(item.groupId, authorrr).catch(() => {});
          }
          await lenwy
            .sendMessage(`${global.owner}@s.whatsapp.net`, {
              text: `Masa sewa di grup *${subject}* sudah habis.\n\n> ID grup : ${item.groupId}\n> Nama grup : ${subject}\n> Link grup : ${linkgc}`,
            })
            .catch(() => {});

          await sleep(2000);

          let leftGroup = false;
          try {
            await lenwy.groupLeave(item.groupId);
            leftGroup = true;
          } catch (leaveErr) {
            if (isNotInGroupError(leaveErr)) {
              leftGroup = true;
            } else {
              console.error(
                `Gagal keluar dari ${item.groupId}, akan dicoba lagi menit berikutnya:`,
                leaveErr?.message || leaveErr
              );
            }
          }

          if (leftGroup) {
            sewa.splice(i, 1);
            dataChanged = true;
          }
          continue;
        }

        if (msLeft > 0 && msLeft <= 86400000 && !item.reminded1d) {
          const h = Math.floor(msLeft / 3600000);
          const m = Math.floor((msLeft % 3600000) / 60000);
          const s = Math.floor((msLeft % 60000) / 1000);
          await lenwy
            .sendMessage(item.groupId, {
              text: `Sisa masa sewa di grup ini tinggal *${h} jam ${m} menit ${s} detik*. Hubungi admin atau owner jika ingin memperpanjang sewa.`,
            })
            .catch(() => {});
          if (authorrr.length > 0) {
            await lenwy.sendContact(item.groupId, authorrr).catch(() => {});
          }
          item.reminded1d = true;
          dataChanged = true;
        }
      } catch (err) {
        if (isNotInGroupError(err)) {
          sewa.splice(i, 1);
          dataChanged = true;
        } else {
          console.error(`Error expiredCheck (${item.groupId}):`, err?.message || err);
        }
      }
    }

    if (dataChanged) {
      fs.writeFileSync(PATH_SEWA, JSON.stringify(sewa, null, 2), 'utf8');
    }
  } catch (error) {
    console.error('Terjadi kesalahan utama di expiredCheck:', error.message);
  } finally {
    isCheckingSewa = false;
  }
}

async function checkRipperInGroups(sock) {
  if (!sock || !sock.user) return;
  let ripperList = [];
  if (fs.existsSync(PATH_RIPPER)) {
    ripperList = readJsonSafe(PATH_RIPPER, []);
    if (!Array.isArray(ripperList)) ripperList = [];
  }
  if (ripperList.length === 0) return;

  try {
    const botNumber = sock.decodeJid(sock.user.id);
    const groupList = await sock.groupFetchAllParticipating();

    for (const groupId in groupList) {
      try {
        const metadata = groupList[groupId];
        if (!metadata) continue;
        const participants = metadata.participants || [];
        const isBotAdmin = participants.some(p => p.id === botNumber && p.admin !== null);
        if (!isBotAdmin) continue;

        const ripperMembers = participants
          .filter(member => ripperList.includes(member.id.replace(/[^0-9]/g, '')))
          .map(member => member.id);

        if (ripperMembers.length > 0) {
          const mentionsText = ripperMembers.map(id => `@${id.split('@')[0]}`).join(', ');
          await sock.sendTextWithMentions(
            groupId,
            `${mentionsText} terdeteksi di daftar ripper dan dikeluarkan dari grup.`
          );
          await sock.groupParticipantsUpdate(groupId, ripperMembers, 'remove');
          console.log(`Ripper ${ripperMembers.join(', ')} dikeluarkan dari ${metadata.subject}`);
        }
      } catch (err) {
        console.error(`Gagal memproses grup ${groupId}:`, err);
      }
    }
  } catch (error) {
    console.error('Terjadi kesalahan saat mengecek daftar grup ripper:', error);
  }
}

function startSchedulers(getSocket) {
  global.expiredCheck = expiredCheck;
  if (schedulersStarted) return;
  schedulersStarted = true;

  cron.schedule('59 23 * * *', () => {
    runBackup(getSocket(), { isAuto: true }).catch((err) => {
      console.error('Gagal menjalankan auto-backup:', err?.message || err);
    });
  });

  cron.schedule('*/10 * * * *', () => {
    checkRipperInGroups(getSocket());
  });

  cron.schedule('* * * * *', () => {
    expiredCheck(getSocket());
  });
}

module.exports = { expiredCheck, startSchedulers };
