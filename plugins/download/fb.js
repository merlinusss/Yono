module.exports = {
  command: 'fb',
  aliases: ['facebook', 'fbdl'],
  category: 'DOWNLOAD',
  async execute(ctx) {
    const { lenwy, m, text, mess, LenwyLD, libs } = ctx;
    const { isUrl } = libs;

    if (!text) return m.reply('*Link Facebooknya Mana?*');
    if (!isUrl(text)) return m.reply(mess.link);

    const domain = global.api?.merlinus?.domain || 'merlapi.xyz';
    const apikey = global.api?.merlinus?.apikey;
    if (!apikey) {
      return m.reply('Konfigurasi API merlinus belum lengkap.');
    }

    LenwyLD();

    try {
      const qs = new URLSearchParams({ url: text, apikey }).toString();
      const res = await fetch(`https://${domain}/api/downloader/facebook?${qs}`);
      const response = await res.json().catch(() => null);

      if (!res.ok || !response?.status || !response?.result) {
        return m.reply(response?.message || 'Gagal mengambil data dari API.');
      }

      const data = response.result;
      const media = data.media || {};
      const fallbackUrl = Array.isArray(data.qualities)
        ? data.qualities.find((q) => q?.url && !q.url.includes('play.google.com'))?.url
        : null;
      const videoUrl = media.hd || media.sd || fallbackUrl;

      if (!videoUrl) {
        return m.reply('Video tidak ditemukan di response API.');
      }

      const rawTitle = String(data.title || '').split('\n')[0].trim();
      const caption = rawTitle ? `*Title:* ${rawTitle}` : undefined;

      await lenwy.sendMessage(m.chat, {
        video: { url: videoUrl },
        ...(caption ? { caption } : {}),
      }, { quoted: m });

      if (media.audio) {
        await lenwy.sendMessage(m.chat, {
          audio: { url: media.audio },
          mimetype: 'audio/mpeg',
          fileName: 'Facebook_Audio.mp3',
        }, { quoted: m });
      }
    } catch (error) {
      console.error('Error Facebook DL:', error);
      m.reply('Terjadi kesalahan saat memproses permintaan.');
    }
  },
};
