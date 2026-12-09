const fs = require('fs');
const os = require('os');
const path = require('path');
const FileType = require('file-type');
const PhoneNumber = require('awesome-phonenumber');
const {
  generateForwardMessageContent,
  generateWAMessageFromContent,
  downloadContentFromMessage,
  jidDecode,
} = require('baileys');

const { imageToWebp, videoToWebp, writeExifImg, writeExifVid, writeExif } = require('./exif');
const { smsg, getBuffer, getSizeMedia } = require('./myfunc');

const MAX_SENT_MSG_CACHE = 500;
const sentMessageCache = new Map();

function cacheSentMessage(id, message) {
  if (!id || !message) return;
  if (sentMessageCache.has(id)) sentMessageCache.delete(id);
  sentMessageCache.set(id, message);
  if (sentMessageCache.size > MAX_SENT_MSG_CACHE) {
    const oldestKey = sentMessageCache.keys().next().value;
    sentMessageCache.delete(oldestKey);
  }
}

async function getCachedMessage(key) {
  const id = key?.id;
  if (!id) return undefined;
  return sentMessageCache.get(id);
}

const MSG_RETRY_TTL_MS = 60 * 60 * 1000;
const MAX_RETRY_CACHE = 1000;
const retryCacheStore = new Map();

const msgRetryCounterCache = {
  get(key) {
    const entry = retryCacheStore.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.exp) {
      retryCacheStore.delete(key);
      return undefined;
    }
    return entry.val;
  },
  set(key, val) {
    if (retryCacheStore.has(key)) retryCacheStore.delete(key);
    retryCacheStore.set(key, { val, exp: Date.now() + MSG_RETRY_TTL_MS });
    if (retryCacheStore.size > MAX_RETRY_CACHE) {
      const oldestKey = retryCacheStore.keys().next().value;
      retryCacheStore.delete(oldestKey);
    }
  },
  del(key) {
    retryCacheStore.delete(key);
  },
  flushAll() {
    retryCacheStore.clear();
  },
};

async function resolveBuffer(input) {
  if (Buffer.isBuffer(input)) return input;
  if (/^data:.*?\/.*?;base64,/i.test(input)) return Buffer.from(input.split`,`[1], 'base64');
  if (/^https?:\/\//.test(input)) return await getBuffer(input);
  if (typeof input === 'string' && fs.existsSync(input)) return fs.readFileSync(input);
  return Buffer.alloc(0);
}

function attachSocketHelpers(lenwy, store) {
  const originalSendMessage = lenwy.sendMessage.bind(lenwy);
  lenwy.sendMessage = async (...args) => {
    const sent = await originalSendMessage(...args);
    if (sent?.key?.id && sent?.message) {
      cacheSentMessage(sent.key.id, sent.message);
    }
    return sent;
  };

  const originalRelayMessage = lenwy.relayMessage.bind(lenwy);
  lenwy.relayMessage = async (jid, message, additionalAttributes = {}) => {
    if (additionalAttributes?.messageId && message) {
      cacheSentMessage(additionalAttributes.messageId, message);
    }
    const msgId = await originalRelayMessage(jid, message, additionalAttributes);
    if (msgId && message) {
      cacheSentMessage(msgId, message);
    }
    return msgId;
  };

  lenwy.decodeJid = (jid) => {
    if (!jid) return jid;
    if (/:\d+@/gi.test(jid)) {
      const decode = jidDecode(jid) || {};
      return (decode.user && decode.server && decode.user + '@' + decode.server) || jid;
    }
    return jid;
  };

  lenwy.getName = (jid, withoutContact = false) => {
    const id = lenwy.decodeJid(jid);
    withoutContact = lenwy.withoutContact || withoutContact;
    let v;
    if (id.endsWith('@g.us')) {
      return new Promise(async (resolve) => {
        v = store.contacts[id] || {};
        if (!(v.name || v.subject)) v = (await lenwy.groupMetadata(id).catch(() => ({}))) || {};
        resolve(
          v.name ||
            v.subject ||
            PhoneNumber('+' + id.replace('@s.whatsapp.net', '')).getNumber('international')
        );
      });
    }
    v =
      id === '0@s.whatsapp.net'
        ? { id, name: 'WhatsApp' }
        : id === lenwy.decodeJid(lenwy.user?.id)
          ? lenwy.user
          : store.contacts[id] || {};
    return (
      (withoutContact ? '' : v.name) ||
      v.subject ||
      v.verifiedName ||
      PhoneNumber('+' + jid.replace('@s.whatsapp.net', '')).getNumber('international')
    );
  };

  lenwy.sendContact = async (jid, kon, quoted = '', opts = {}) => {
    if (!Array.isArray(kon) || kon.length === 0) return;
    const contacts = [];
    for (const item of kon) {
      const num = String(item).split('@')[0].replace(/[^0-9]/g, '');
      if (!num) continue;
      const contactName = await lenwy.getName(num + '@s.whatsapp.net');
      contacts.push({
        displayName: contactName,
        vcard: `BEGIN:VCARD\nVERSION:3.0\nN:${contactName}\nFN:${contactName}\nitem1.TEL;waid=${num}:${num}\nitem1.X-ABLabel:Owner - ${global.ownername}\nitem2.URL:Owner Bot ${global.botname}\nitem2.X-ABLabel:Bot\nEND:VCARD`,
      });
    }
    if (contacts.length === 0) return;
    await lenwy.sendMessage(
      jid,
      { contacts: { displayName: `${contacts.length} Kontak`, contacts }, ...opts },
      { quoted }
    );
  };

  lenwy.downloadMediaMessage = async (message) => {
    const mime = (message.msg || message).mimetype || '';
    const messageType = message.mtype ? message.mtype.replace(/Message/gi, '') : mime.split('/')[0];
    const stream = await downloadContentFromMessage(message, messageType);
    let buffer = Buffer.from([]);
    for await (const chunk of stream) {
      buffer = Buffer.concat([buffer, chunk]);
    }
    return buffer;
  };

  lenwy.downloadAndSaveMediaMessage = async (message, filename, attachExtension = true) => {
    const quoted = message.msg ? message.msg : message;
    const mime = (message.msg || message).mimetype || '';
    const messageType = message.mtype ? message.mtype.replace(/Message/gi, '') : mime.split('/')[0];
    const stream = await downloadContentFromMessage(quoted, messageType);
    let buffer = Buffer.from([]);
    for await (const chunk of stream) {
      buffer = Buffer.concat([buffer, chunk]);
    }
    const type = (await FileType.fromBuffer(buffer)) || { ext: 'bin' };
    const trueFileName = attachExtension ? `${filename}.${type.ext}` : filename;
    fs.writeFileSync(trueFileName, buffer);
    return trueFileName;
  };

  lenwy.sendImage = async (jid, imgPath, caption = '', quoted = '', options) => {
    const buffer = await resolveBuffer(imgPath);
    return await lenwy.sendMessage(jid, { image: buffer, caption, ...options }, { quoted });
  };

  lenwy.sendText = (jid, text, quoted = '', options) =>
    lenwy.sendMessage(jid, { text, ...options }, { quoted });

  lenwy.sendTextWithMentions = async (jid, text, quoted, options = {}) =>
    lenwy.sendMessage(
      jid,
      {
        text,
        contextInfo: {
          mentionedJid: [...text.matchAll(/@(\d{0,16})/g)].map(v => v[1] + '@s.whatsapp.net'),
        },
        ...options,
      },
      { quoted }
    );

  lenwy.sendImageAsSticker = async (jid, imgPath, quoted, options = {}) => {
    const buff = await resolveBuffer(imgPath);
    const buffer =
      options && (options.packname || options.author)
        ? await writeExifImg(buff, options)
        : await imageToWebp(buff);
    await lenwy.sendMessage(jid, { sticker: { url: buffer }, ...options }, { quoted });
    return buffer;
  };

  lenwy.sendVideoAsSticker = async (jid, vidPath, quoted, options = {}) => {
    const buff = await resolveBuffer(vidPath);
    const buffer =
      options && (options.packname || options.author)
        ? await writeExifVid(buff, options)
        : await videoToWebp(buff);
    await lenwy.sendMessage(jid, { sticker: { url: buffer }, ...options }, { quoted });
    return buffer;
  };

  lenwy.sendFile = async (jid, PATH, fileName, quoted = {}, options = {}) => {
    const types = await lenwy.getFile(PATH, true);
    const { filename, mime, data } = types;
    let type = '';
    let mimetype = mime;
    let pathFile = filename;
    if (options.asDocument) type = 'document';
    if (options.asSticker || /webp/.test(mime)) {
      const media = { mimetype: mime, data };
      pathFile = await writeExif(media, {
        packname: global.packname,
        author: global.packname2,
        categories: options.categories ? options.categories : [],
      });
      await fs.promises.unlink(filename).catch(() => {});
      type = 'sticker';
      mimetype = 'image/webp';
    } else if (/image/.test(mime)) type = 'image';
    else if (/video/.test(mime)) type = 'video';
    else if (/audio/.test(mime)) type = 'audio';
    else type = 'document';
    await lenwy.sendMessage(
      jid,
      { [type]: { url: pathFile }, mimetype, fileName, ...options },
      { quoted, ...options }
    );
    return fs.promises.unlink(pathFile).catch(() => {});
  };

  lenwy.parseMention = async (text) => {
    return [...text.matchAll(/@([0-9]{5,16}|0)/g)].map(v => v[1] + '@s.whatsapp.net');
  };

  lenwy.copyNForward = async (jid, message, forceForward = false, options = {}) => {
    if (options.readViewOnce) {
      message.message =
        message.message &&
        message.message.ephemeralMessage &&
        message.message.ephemeralMessage.message
          ? message.message.ephemeralMessage.message
          : message.message || undefined;
      const vtype = Object.keys(message.message.viewOnceMessage.message)[0];
      delete (message.message && message.message.ignore
        ? message.message.ignore
        : message.message || undefined);
      delete message.message.viewOnceMessage.message[vtype].viewOnce;
      message.message = { ...message.message.viewOnceMessage.message };
    }
    const mtype = Object.keys(message.message)[0];
    const content = await generateForwardMessageContent(message, forceForward);
    const ctype = Object.keys(content)[0];
    let context = {};
    if (mtype !== 'conversation') context = message.message[mtype].contextInfo;
    content[ctype].contextInfo = {
      ...context,
      ...content[ctype].contextInfo,
    };
    const waMessage = await generateWAMessageFromContent(
      jid,
      content,
      options
        ? {
            ...content[ctype],
            ...options,
            ...(options.contextInfo
              ? {
                  contextInfo: {
                    ...content[ctype].contextInfo,
                    ...options.contextInfo,
                  },
                }
              : {}),
          }
        : {}
    );
    await lenwy.relayMessage(jid, waMessage.message, { messageId: waMessage.key.id });
    return waMessage;
  };

  lenwy.getFile = async (PATH, save) => {
    let res;
    let filename;
    const data = Buffer.isBuffer(PATH)
      ? PATH
      : /^data:.*?\/.*?;base64,/i.test(PATH)
        ? Buffer.from(PATH.split`,`[1], 'base64')
        : /^https?:\/\//.test(PATH)
          ? await (res = await getBuffer(PATH))
          : fs.existsSync(PATH)
            ? ((filename = PATH), fs.readFileSync(PATH))
            : typeof PATH === 'string'
              ? PATH
              : Buffer.alloc(0);
    const type = (await FileType.fromBuffer(data)) || {
      mime: 'application/octet-stream',
      ext: 'bin',
    };
    filename = path.join(os.tmpdir(), `${Date.now()}.${type.ext}`);
    if (data && save) await fs.promises.writeFile(filename, data);
    return {
      res,
      filename,
      size: await getSizeMedia(data),
      ...type,
      data,
    };
  };

  lenwy.serializeM = (m) => smsg(lenwy, m, store);
}

module.exports = {
  getCachedMessage,
  msgRetryCounterCache,
  attachSocketHelpers,
};
