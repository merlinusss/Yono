const { fetchMerlapiYoutube, formatYoutubeInfo } = require('./_youtube');

module.exports = {
  command: 'ytmp4',
  category: 'DOWNLOAD',
  async execute(ctx) {
    const { lenwy, m, text, isBan, mess, LenwyLD } = ctx;

    if (isBan) return m.reply(mess.ban);
    if (!text) return m.reply('*Link Youtubenya Mana?*');

    try {
      LenwyLD();
      await m.reply('Process sending video, mungkin membutuhkan 1-3 menit jika durasi video terlalu panjang!');

      const { res, urlDownload } = await fetchMerlapiYoutube('youtube', {
        url: text,
        action: 'video',
      });

      await lenwy.sendMessage(
        m.chat,
        {
          video: { url: urlDownload },
          caption: formatYoutubeInfo(res) || `*${res.title || 'YouTube Video'}*`,
        },
        { quoted: m }
      );
    } catch (e) {
      m.reply(`Terjadi error: ${e.message || e}`);
    }
  },
};
