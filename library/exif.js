const fs = require('fs')
const os = require('os');
const { tmpdir } = os;
const crypto = require('crypto');
const ff = require('fluent-ffmpeg')
const ffmpegPath = require('@ffmpeg-installer/ffmpeg').path;
const webp = require("node-webpmux")
const path = require("path")
const { execSync, execFile } = require('child_process');
const { promisify } = require('util');
const execFileAsync = promisify(execFile);
ff.setFfmpegPath(ffmpegPath);


function tmpPath(ext) {
  return path.join(tmpdir(), `${crypto.randomBytes(6).toString('hex')}${ext}`);
}

function safeUnlink(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (_) {}
}

async function runFfmpegBuffer(media, inExt, outExt, configureFn) {
  if (!Buffer.isBuffer(media) || media.length === 0) {
    throw new Error('Buffer media kosong atau tidak valid');
  }
  const tmpIn = tmpPath(inExt);
  const tmpOut = tmpPath(outExt);
  fs.writeFileSync(tmpIn, media);
  try {
    await new Promise((resolve, reject) => {
      const cmd = ff(tmpIn);
      configureFn(cmd);
      cmd.on('end', () => resolve(true)).on('error', reject).save(tmpOut);
    });
    return fs.readFileSync(tmpOut);
  } finally {
    safeUnlink(tmpIn);
    safeUnlink(tmpOut);
  }
}

function webpToMp4(webpBuffer) {
  return runFfmpegBuffer(webpBuffer, '.webp', '.mp4', (cmd) => {
    cmd.outputOptions([
      '-movflags', 'faststart',
      '-pix_fmt', 'yuv420p',
      '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
    ]).toFormat('mp4');
  });
}

function gifToWebp(media) {
  return runFfmpegBuffer(media, '.gif', '.webp', (cmd) => {
    cmd.outputOptions([
      '-vcodec', 'libwebp',
      '-vf', 'fps=15,scale=320:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse',
    ]).toFormat('webp');
  });
}

function webpToImage(webpData) {
  return runFfmpegBuffer(webpData, '.webp', '.jpg', (cmd) => {
    cmd.addOutputOptions(['-vcodec', 'mjpeg', '-q:v', '2', '-vf', 'fps=15']).toFormat('image2');
  });
}



function isAnimatedWebp(buf) {
    if (!Buffer.isBuffer(buf) || buf.length < 16) return false;
    if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return false;
    // Animated WebP contains an 'ANIM' chunk inside the RIFF container
    return buf.includes(Buffer.from('ANIM'));
}

async function imageToWebp(media) {
  if (!Buffer.isBuffer(media) || media.length === 0) {
    throw new Error('Buffer media gambar kosong atau tidak valid');
  }
  // Bundled ffmpeg (2018) fails to decode animated WebP (ANIM/ANMF); return as-is
  if (isAnimatedWebp(media)) return media;
  return runFfmpegBuffer(media, '.jpg', '.webp', (cmd) => {
    cmd.addOutputOptions([
      '-vcodec', 'libwebp',
      '-vf', "scale='min(320,iw)':min'(320,ih)':force_original_aspect_ratio=decrease,fps=15, pad=320:320:-1:-1:color=white@0.0, split [a][b]; [a] palettegen=reserve_transparent=on:transparency_color=ffffff [p]; [b][p] paletteuse",
    ]).toFormat('webp');
  });
}

function videoToWebp(media, maxSeconds = 5) {
  const isGif = Buffer.isBuffer(media) && media.toString('hex', 0, 4) === '47494638';
  return runFfmpegBuffer(media, isGif ? '.gif' : '.mp4', '.webp', (cmd) => {
    cmd.addOutputOptions([
      '-vcodec', 'libwebp',
      '-vf', "scale='min(320,iw)':min'(320,ih)':force_original_aspect_ratio=decrease,fps=15," +
             'pad=320:320:-1:-1:color=white@0.0,split [a][b];[a] palettegen=reserve_transparent=on:transparency_color=ffffff [p];' +
             '[b][p] paletteuse',
      '-loop', '0',
      '-ss', '00:00:00',
      '-t', String(maxSeconds),
      '-preset', 'default',
      '-an', '-vsync', '0',
    ]).toFormat('webp');
  });
}

async function attachWebpExif(wMedia, metadata = {}) {
  const tmpFileIn = tmpPath('.webp');
  fs.writeFileSync(tmpFileIn, wMedia);
  if (!metadata.packname && !metadata.author) {
    return tmpFileIn;
  }

  const tmpFileOut = tmpPath('.webp');
  try {
    const img = new webp.Image();
    const json = {
      'sticker-pack-id': 'https://github.com/DikaArdnt/Hisoka-Morou',
      'sticker-pack-name': metadata.packname,
      'sticker-pack-publisher': metadata.author,
      emojis: metadata.categories ? metadata.categories : [''],
    };
    const exifAttr = Buffer.from([0x49, 0x49, 0x2A, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00]);
    const jsonBuff = Buffer.from(JSON.stringify(json), 'utf-8');
    const exif = Buffer.concat([exifAttr, jsonBuff]);
    exif.writeUIntLE(jsonBuff.length, 14, 4);
    await img.load(tmpFileIn);
    img.exif = exif;
    await img.save(tmpFileOut);
    return tmpFileOut;
  } catch (err) {
    safeUnlink(tmpFileOut);
    throw err;
  } finally {
    safeUnlink(tmpFileIn);
  }
}

async function writeExifImg(media, metadata) {
  return attachWebpExif(await imageToWebp(media), metadata);
}

async function writeExifVid(media, metadata, maxSeconds = 5) {
  return attachWebpExif(await videoToWebp(media, maxSeconds), metadata);
}

async function writeExif(media, metadata) {
  const wMedia = /webp/.test(media.mimetype)
    ? media.data
    : /image/.test(media.mimetype)
      ? await imageToWebp(media.data)
      : /video/.test(media.mimetype)
        ? await videoToWebp(media.data)
        : '';
  return attachWebpExif(wMedia, metadata);
}

function waveformFromPcm(pcm, bars = 64) {
    const samples = Math.floor(pcm.length / 2);
    if (samples < bars) return Buffer.alloc(bars, 10);
    const block = Math.floor(samples / bars);
    const raw = [];
    for (let i = 0; i < bars; i++) {
        let sum = 0;
        for (let j = 0; j < block; j++) sum += Math.abs(pcm.readInt16LE((i * block + j) * 2));
        raw.push(sum / block);
    }
    const max = Math.max(...raw);
    const scale = max > 0 ? 100 / max : 1;
    return Buffer.from(raw.map((v) => Math.min(100, Math.floor(v * scale))));
}

async function audioToOggOpus(media, maxSeconds = 10) {
    if (!Buffer.isBuffer(media) || media.length === 0) return null;
    const base = path.join(tmpdir(), `saudio-${crypto.randomBytes(6).toString('hex')}`);
    const input = `${base}.bin`;
    const output = `${base}.ogg`;
    fs.writeFileSync(input, media);
    try {
        try {
            // Keep -vbr/-frame_duration/-avoid_negative_ts so mobile clients play the audio sticker
            await execFileAsync(ffmpegPath, [
                '-y', '-v', 'error',
                '-err_detect', 'ignore_err',
                '-fflags', '+discardcorrupt',
                '-i', input,
                '-vn',
                '-t', String(maxSeconds),
                '-ar', '16000',
                '-ac', '1',
                '-c:a', 'libopus',
                '-b:a', '32k',
                '-vbr', 'on',
                '-compression_level', '10',
                '-frame_duration', '20',
                '-application', 'voip',
                '-avoid_negative_ts', 'make_zero',
                '-map_metadata', '-1',
                '-f', 'ogg',
                output,
            ]);
        } catch (err) {
            const stderr = String(err.stderr || err.message || '');
            if (/does not contain any stream|matches no streams|Output file #0 does not contain/i.test(stderr)) {
                return null;
            }
            throw err;
        }
        const oggBuffer = fs.readFileSync(output);
        const pcm = await execFileAsync(
            ffmpegPath,
            ['-v', 'error', '-i', output, '-ac', '1', '-ar', '8000', '-f', 's16le', 'pipe:1'],
            { encoding: 'buffer', maxBuffer: 5 * 1024 * 1024 }
        ).then((r) => r.stdout).catch(() => Buffer.alloc(0));
        const rawSeconds = pcm.length > 0 ? Math.ceil(pcm.length / 16000) : 5;
        return {
            buffer: oggBuffer,
            seconds: Math.max(1, Math.min(rawSeconds, Math.ceil(maxSeconds))),
            waveform: waveformFromPcm(pcm),
        };
    } finally {
        safeUnlink(input);
        safeUnlink(output);
    }
}

module.exports = { gifToWebp, imageToWebp, webpToMp4, webpToImage, videoToWebp, writeExifImg, writeExifVid, writeExif, isAnimatedWebp, audioToOggOpus }
