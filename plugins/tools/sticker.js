const fs = require('fs');
const { isAnimatedWebp, audioToOggOpus } = require('../../library/exif');

const MAX_AUDIO_SECONDS = 15;

function getMsgMime(msg) {
  return (msg?.msg || msg)?.mimetype || '';
}

function isVisualMsg(msg) {
  const mime = getMsgMime(msg);
  return /image|video|webp/.test(mime) || /imageMessage|videoMessage|stickerMessage/.test(msg?.mtype || '');
}

function isVideoMsg(msg) {
  const mime = getMsgMime(msg);
  return /video/.test(mime) || msg?.mtype === 'videoMessage';
}

function isAudioMsg(msg) {
  const mime = getMsgMime(msg);
  return /audio/.test(mime) || msg?.mtype === 'audioMessage';
}

function isAudioSourceMsg(msg) {
  return isAudioMsg(msg) || isVideoMsg(msg);
}

function pickSources(m) {
  const q = m.quoted;
  if (isVisualMsg(m) && q && isAudioSourceMsg(q)) return { visual: m, audio: q };
  if (isAudioMsg(m) && q && isVisualMsg(q)) return { visual: q, audio: m };
  if (q && isVisualMsg(q)) return { visual: q, audio: isVideoMsg(q) ? q : null };
  if (isVisualMsg(m)) return { visual: m, audio: isVideoMsg(m) ? m : null };
  return null;
}

async function downloadMsg(lenwy, msg) {
  if (typeof msg?.download === 'function') return await msg.download();
  return await lenwy.downloadMediaMessage(msg?.msg || msg);
}

module.exports = {
  command: 'sticker',
  aliases: ['s'],
  category: 'TOOLS',
  async execute(ctx) {
    const { lenwy, m, from, command, prefix, isBan, args, libs } = ctx;
    const { writeExifImg, writeExifVid } = libs;

    if (isBan) return m.reply(global.mess.ban);
    const sources = pickSources(m);
    if (!sources) {
      return m.reply(
        `Balas atau kirim gambar/video/sticker dengan caption *${prefix + command}*\n` +
        `*(Video bersuara / balas audio+visual otomatis jadi Sound Sticker, maks ${MAX_AUDIO_SECONDS} detik)*`
      );
    }

    let outPath;
    try {
      const visualBuffer = await downloadMsg(lenwy, sources.visual);
      if (!visualBuffer || !visualBuffer.length) {
        return m.reply('Gagal mengunduh media. Coba kirim ulang atau balas media lain.');
      }

      const audioSourceBuffer = sources.audio
        ? (sources.audio === sources.visual ? visualBuffer : await downloadMsg(lenwy, sources.audio))
        : null;

      const requested = Number.parseFloat(args?.[0]);
      const maxSec = requested > 0 ? Math.min(requested, MAX_AUDIO_SECONDS) : MAX_AUDIO_SECONDS;

      const visualMime = getMsgMime(sources.visual);
      const isVideo = /video/.test(visualMime) || sources.visual.mtype === 'videoMessage';
      const metadata = { packname: global.packname || '-', author: global.author || '-' };

      const [stickerOut, ogg] = await Promise.all([
        isVideo ? writeExifVid(visualBuffer, metadata, maxSec) : writeExifImg(visualBuffer, metadata),
        audioSourceBuffer ? audioToOggOpus(audioSourceBuffer, maxSec) : Promise.resolve(null),
      ]);
      outPath = stickerOut;

      if (!outPath) {
        return m.reply('Gagal membuat sticker.');
      }

      if (ogg && ogg.buffer?.length) {
        const stickerBuffer = fs.readFileSync(outPath);
        await lenwy.sendMessage(
          from,
          {
            sticker: stickerBuffer,
            audio: ogg.buffer,
            seconds: ogg.seconds,
            waveform: ogg.waveform,
            isAnimated: isAnimatedWebp(stickerBuffer),
          },
          { quoted: m }
        );
      } else {
        await lenwy.sendMessage(from, { sticker: { url: outPath } }, { quoted: m });
      }
    } catch (err) {
      console.error('[STICKER ERROR]', err);
      return m.reply('Gagal mengonversi media ke sticker. Pastikan gambar/video tidak rusak.');
    } finally {
      if (outPath) {
        try {
          if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
        } catch (_) {}
      }
    }
  },
};
