module.exports = {
  command: 'tt',
  aliases: ['tiktok'],
  category: 'DOWNLOAD',
  async execute(ctx) {
    const { lenwy, m, text, mess, LenwyLD, libs } = ctx;
    const { isUrl } = libs;

    if (!text) return m.reply('*Link Tiktoknya Mana?*');
    if (!isUrl(text)) return m.reply(mess.link);

    const domain = global.api?.merlinus?.domain || 'merlapi.xyz';
    const apikey = global.api?.merlinus?.apikey;
    if (!apikey) {
      return m.reply('Konfigurasi API merlinus belum lengkap.');
    }

    LenwyLD();

    try {
      const qs = new URLSearchParams({ url: text, apikey }).toString();
      const res = await fetch(`https://${domain}/api/downloader/tiktok?${qs}`);
      const response = await res.json().catch(() => null);

      if (!res.ok || !response?.status || !response?.result) {
        return m.reply(response?.message || 'Gagal mengambil data dari API.');
      }

      const data = response.result;
      const media = data.media || {};
      const authorName = data.author?.nickname || data.author?.username || '-';
      const views = Number(data.stats?.views || 0).toLocaleString();
      const likes = Number(data.stats?.likes || 0).toLocaleString();
      const shares = Number(data.stats?.shares || 0).toLocaleString();

      const capt =
        `*Title:* ${data.title || 'No Title'}\n` +
        `*Author:* ${authorName}\n` +
        `*Views:* ${views} | *Likes:* ${likes}\n` +
        `*Shares:* ${shares}`;

      if (data.type === 'image' || (Array.isArray(media.images) && media.images.length > 0)) {
        const images = (media.images || []).filter(Boolean);
        if (images.length === 0) {
          return m.reply('Gambar tidak ditemukan di response API.');
        }
        for (const imgUrl of images) {
          await lenwy.sendMessage(m.chat, { image: { url: imgUrl } }, { quoted: m });
        }
        await m.reply(capt);
      } else {
        const videoUrl = media.no_watermark || media.hd || media.watermark;
        if (!videoUrl) {
          return m.reply('Tipe konten tidak dikenali atau media tidak ditemukan.');
        }
        await lenwy.sendMessage(m.chat, {
          video: { url: videoUrl },
          caption: capt,
        }, { quoted: m });
      }

      const audioUrl = media.audio || data.music?.url;
      if (audioUrl) {
        await lenwy.sendMessage(m.chat, {
          audio: { url: audioUrl },
          mimetype: 'audio/mpeg',
          fileName: 'Tiktok_Audio.mp3',
        }, { quoted: m });
      }
    } catch (error) {
      console.error('Error TikTok DL:', error);
      m.reply('Terjadi kesalahan saat memproses permintaan.');
    }
  },
};
