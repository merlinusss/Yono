const { fetchMerlapiYoutube, formatYoutubeInfo } = require('./_youtube');

module.exports = {
  command: 'ytmp3',
  category: 'DOWNLOAD',
  async execute(ctx) {
    const { lenwy, m, text, isBan, mess, LenwyLD, libs } = ctx;
    const { sleep } = libs;

    if (isBan) return m.reply(mess.ban);
    if (!text) return m.reply('*Link Youtubenya Mana?*');

    try {
      LenwyLD();
      await sleep(200);
      await m.reply('Process sending audio, mungkin ini membutuhkan 1-3 menit jika durasi audio terlalu panjang!');

      let ytData;
      try {
        ytData = await fetchMerlapiYoutube('youtube', {
          url: text,
          action: 'audio',
        });
      } catch {
        ytData = await fetchMerlapiYoutube('play', { query: text });
      }
      const { res, urlDownload } = ytData;

      const info = formatYoutubeInfo(res);
      if (info) await m.reply(info);

      await lenwy.sendMessage(
        m.chat,
        { audio: { url: urlDownload }, mimetype: 'audio/mp4' },
        { quoted: m }
      );
    } catch (e) {
      m.reply(`Terjadi error: ${e.message || e}`);
    }
  },
};
