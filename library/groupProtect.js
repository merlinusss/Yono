const { sleep } = require('./myfunc');

const TOXIC_REGEX = /(ewe|bangsad|mmk|koncol|puki|kojtol|kintil|momok|nigga|ajg|ewean|yatim|anjing|kontol|memek|bangsat|babi|goblok|goblog|kntl|pepek|ppk|ngentod|ngentd|ngntd|kentod|kntd|bgst|anjg|anj|fuck|hitam|ireng|jawir|gay|asw|ktl|ngentot|ngewe|bokep|bkp)/i;

/**
 * Menjalankan proteksi grup (antilink, antitoxic, antisw).
 * Mengembalikan true jika pesan ditindak (pelanggaran ditemukan).
 */
async function handleGroupProtect({ lenwy, m, rawBody, bodyLower, budy, isCreator, isAdmins }) {
  if (!m.isGroup || m.key.fromMe || isCreator || isAdmins) return false;

  const chat = global.db.data.chats[m.chat] || {};
  const isThisGcLink = chat.linkgc ? new RegExp(chat.linkgc, 'i').test(rawBody) : false;

  const punish = async (replyMsg, shouldKick = false) => {
    if (replyMsg) m.reply(replyMsg);
    lenwy.sendMessage(m.chat, { delete: m.key });
    if (shouldKick) {
      await sleep(1500);
      await lenwy.groupParticipantsUpdate(m.chat, [m.sender], 'remove');
    }
    return true;
  };

  if (chat.antilinktt && (bodyLower.includes('vt.tiktok.com') || bodyLower.includes('tiktok.com'))) {
    return punish('Anti link TikTok sedang aktif, pesan kamu dihapus.');
  }
  if (chat.antilinkyt && (bodyLower.includes('youtube.com') || bodyLower.includes('youtu.be'))) {
    return punish('Anti link YouTube sedang aktif, pesan kamu dihapus.');
  }
  if (chat.antiwame && bodyLower.includes('wa.me')) {
    return punish('Anti wa.me sedang aktif, pesan kamu dihapus.');
  }
  if (!isThisGcLink && bodyLower.includes('chat.whatsapp.com')) {
    if (chat.antilinkgc1) return punish('Anti link grup sedang aktif, pesan kamu dihapus.', false);
    if (chat.antilinkgc2) {
      return punish('Anti link grup sedang aktif, pesan kamu dihapus dan kamu dikeluarkan.', true);
    }
  }
  if (!isThisGcLink && bodyLower.includes('http')) {
    if (chat.antilink1) return punish('Anti link sedang aktif, pesan kamu dihapus.', false);
    if (chat.antilink2) {
      return punish('Anti link sedang aktif, pesan kamu dihapus dan kamu dikeluarkan.', true);
    }
  }
  if (TOXIC_REGEX.test(m.text || budy || rawBody)) {
    if (chat.antitoxic1) return punish(null, false);
    if (chat.antitoxic2) return punish(null, true);
  }
  if (m.mtype === 'groupStatusMentionMessage') {
    if (chat.antisw1) return punish('Anti status mention sedang aktif, pesan kamu dihapus.', false);
    if (chat.antisw2) {
      return punish('Anti status mention sedang aktif, pesan kamu dihapus dan kamu dikeluarkan.', true);
    }
  }

  return false;
}

module.exports = { handleGroupProtect };
