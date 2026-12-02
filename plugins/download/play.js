const { fetchMerlapiYoutube, formatYoutubeInfo } = require('./_youtube');

module.exports = {
  command: 'play',
  category: 'DOWNLOAD',
  async execute(ctx) {
    const { lenwy, m, text, isBan, mess, LenwyLD } = ctx;

    if (isBan) return m.reply(mess.ban);
    if (!text) return m.reply('*Mau Dengerin Lagu Apa?*');

    LenwyLD();
    try {
      const { res, urlDownload } = await fetchMerlapiYoutube('play', { query: text });
      const info = formatYoutubeInfo(res);
      if (info) await m.reply(info);

      await lenwy.sendMessage(
        m.chat,
        { audio: { url: urlDownload }, mimetype: 'audio/mp4' },
        { quoted: m }
      );
    } catch (e) {
      m.reply(`Gagal memutar lagu: ${e.message || e}`);
    }
  },
};
