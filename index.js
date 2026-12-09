require('./len');
const {
  default: makeWASocket,
  makeCacheableSignalKeyStore,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} = require('baileys');
const fs = require('fs');
const pino = require('pino');
const chalk = require('chalk');
const https = require('https');
const os = require('os');
const { Boom } = require('@hapi/boom');
const qrcode = require('qrcode-terminal');

const { smsg, sleep } = require('./library/myfunc');
const { initDatabase } = require('./library/database');
const {
  getCachedMessage,
  msgRetryCounterCache,
  attachSocketHelpers,
} = require('./library/socketHelpers');
const { handleGroupParticipantsUpdate } = require('./library/groupEvents');
const { startSchedulers } = require('./library/scheduler');
const { startHotReload } = require('./library/watcher');
const { clearStalePending } = require('./project/topupHelper');
const { startDigiflazzSync } = require('./project/digiflazz');

const store = { contacts: {} };

initDatabase();
clearStalePending();

const border = chalk.cyan('======================================================');
let hasPrintedBanner = false;

function printStartupBanner(version, isLatest) {
  const totalRAM = Math.round(os.totalmem() / 1024 / 1024);
  const freeRAM = Math.round(os.freemem() / 1024 / 1024);
  const usedRAM = totalRAM - freeRAM;
  const waStatus = isLatest ? chalk.greenBright('(Latest)') : chalk.yellowBright('(Fallback)');
  console.log(border);
  console.log(`  ${chalk.magenta('❯')} ${chalk.white.bold('Developer')}  : ${chalk.greenBright(global.ownername)}`);
  console.log(`  ${chalk.magenta('❯')} ${chalk.white.bold('Status')}     : ${chalk.greenBright.bold('Online & Ready')}`);
  console.log(`  ${chalk.magenta('❯')} ${chalk.white.bold('WA Web')}     : ${chalk.cyanBright(`v${version.join('.')}`)} ${waStatus}`);
  console.log(`  ${chalk.magenta('❯')} ${chalk.white.bold('System')}     : ${chalk.yellowBright(`${os.platform()} ${os.arch()}`)}`);
  console.log(`  ${chalk.magenta('❯')} ${chalk.white.bold('Memory')}     : ${chalk.yellowBright(`${usedRAM} MB / ${totalRAM} MB`)}`);
  console.log(border);
  console.log(chalk.gray.italic('  "Good luck, have fun coding!"\n'));
}

const originalConsoleLog = console.log;
const originalConsoleInfo = console.info;
const IGNORED_SIGNAL_LOGS = [
  'Removing old closed session',
  'Closing session',
  'Opening session',
  'Closing stale open session',
  'Closing open session',
  'Session already closed',
  'Decrypted message with closed session',
];

function isIgnoredSignalLog(args) {
  return typeof args[0] === 'string' && IGNORED_SIGNAL_LOGS.some(p => args[0].includes(p));
}

console.log = function (...args) {
  if (isIgnoredSignalLog(args)) return;
  originalConsoleLog.apply(console, args);
};
console.info = function (...args) {
  if (isIgnoredSignalLog(args)) return;
  originalConsoleInfo.apply(console, args);
};

const httpsAgent = new https.Agent({
  keepAlive: true,
  maxSockets: 50,
});

if (!global.__fetchWrapped) {
  global.__fetchWrapped = true;
  const originalFetch = global.fetch;
  global.fetch = async function (url, options = {}, retry = 5) {
    try {
      options.agent = httpsAgent;
      return await originalFetch(url, options);
    } catch (err) {
      const code = err?.cause?.code || err?.code;
      if (retry > 0 && ['EAI_AGAIN', 'ENOTFOUND', 'ECONNRESET', 'ETIMEDOUT'].includes(code)) {
        await sleep(2000);
        return global.fetch(url, options, retry - 1);
      }
      throw err;
    }
  };
}

if (!global.__processHandlersAttached) {
  global.__processHandlersAttached = true;
  process.on('unhandledRejection', (reason) => {
    const msg = reason?.message || String(reason);
    const code = reason?.data || reason?.output?.statusCode;
    if (msg === 'bad-request' || code === 400) {
      console.warn('[WARN] Baileys unhandledRejection (400 bad-request) diabaikan agar bot tidak crash.');
      return;
    }
    console.error('[ERROR] Unhandled Rejection:', reason);
  });
}

async function handleMlbbAutoDetect(m, client) {
  const msgText = (m.text || m.body || '').trim();
  const match = msgText.match(/^(\d{6,12})\s*\((\d{3,5})\)$/);
  if (!match) return;
  const [, userId, zoneId] = match;
  const url = `https://deoberon-api.vercel.app/stalk/mlbb?apikey=merl&userId=${userId}&zoneId=${zoneId}`;
  try {
    const response = await fetch(url);
    if (!response.ok) return;
    const data = await response.json();
    if (!data?.status || !data.country_flag) return;
    if (m.key?.id) {
      await client.sendMessage(m.chat, {
        react: { text: data.country_flag, key: m.key },
      });
    }
  } catch (err) {
    console.error('Error MLBB AutoDetect:', err?.message || err);
  }
}

let activeSocket = null;

function cleanupSocket(sock) {
  if (!sock) return;
  try {
    sock.ev.removeAllListeners();
  } catch {}
  try {
    sock.ws?.close();
  } catch {}
}

async function connectToWhatsApp() {
  if (activeSocket) {
    cleanupSocket(activeSocket);
    activeSocket = null;
  }

  const { state, saveCreds } = await useMultiFileAuthState(global.sessionName);
  const { version, isLatest } = await fetchLatestBaileysVersion({ timeout: 5000 }).catch(() => ({
    version: [2, 3000, 1056643362],
    isLatest: false,
  }));

  if (!hasPrintedBanner) {
    hasPrintedBanner = true;
    printStartupBanner(version, isLatest);
  }

  let phoneNumber = global.botNumber;
  if (global.usePairingCode && !state.creds.registered) {
    console.log(`  ${chalk.magenta('❯')} ${chalk.white.bold('Nomor Bot Anda')} : ${chalk.greenBright.bold(phoneNumber)}`);
    phoneNumber = phoneNumber.replace(/[^0-9]/g, '');
  }

  const lenwy = makeWASocket({
    version,
    logger: pino({ level: 'silent' }),
    syncFullHistory: false,
    connectTimeoutMs: 60000,
    keepAliveIntervalMs: 10000,
    msgRetryCounterCache,
    getMessage: getCachedMessage,
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, pino({ level: 'silent' })),
    },
  });
  activeSocket = lenwy;

  attachSocketHelpers(lenwy, store);

  if (global.usePairingCode && !lenwy.authState.creds.registered && phoneNumber) {
    setTimeout(async () => {
      try {
        let code = await lenwy.requestPairingCode(phoneNumber);
        code = code?.match(/.{1,4}/g)?.join('-') || code;
        console.log(` ${chalk.white.bold('Pairing Code')}   : ${chalk.greenBright.bold(code)}`);
      } catch (err) {
        console.error('Gagal mendapatkan pairing code:', err);
      }
    }, 500);
  }

  lenwy.ev.on('messages.upsert', async (chatUpdate) => {
    try {
      const mek = chatUpdate.messages?.[0];
      if (!mek || !mek.message) return;

      mek.message =
        Object.keys(mek.message)[0] === 'ephemeralMessage'
          ? mek.message.ephemeralMessage.message
          : mek.message;

      const remoteJid = mek.key?.remoteJid || '';
      if (remoteJid === 'status@broadcast') return;
      if (mek.key?.id?.startsWith('BAE5') && mek.key.id.length === 16) return;

      if (!remoteJid.endsWith('@g.us') && !mek.key?.fromMe) {
        const rawText = mek.message.extendedTextMessage?.text || mek.message.conversation || '';
        if (rawText.toLowerCase().includes('sayangg.. ada yang error nih! di bagian')) {
          await lenwy.updateBlockStatus(remoteJid, 'block').catch(() => {});
          return;
        }
      }

      const m = smsg(lenwy, mek, store);
      handleMlbbAutoDetect(m, lenwy).catch(() => {});
      require('./lenwy')(lenwy, m, chatUpdate, store);
    } catch (err) {
      console.log(err);
    }
  });

  lenwy.ev.on('call', async (celled) => {
    if (!global.anticall) return;
    for (const kopel of celled) {
      if (!kopel.isGroup && kopel.status === 'offer') {
        await lenwy.updateBlockStatus(kopel.from, 'block').catch(() => {});
      }
    }
  });

  lenwy.ev.on('groups.update', (updates) => {
    for (const u of updates) {
      if (u?.id) global.groupMetaCache?.delete(u.id);
    }
  });

  lenwy.ev.on('group-participants.update', (update) => {
    handleGroupParticipantsUpdate(lenwy, update);
  });

  lenwy.ev.on('contacts.update', (update) => {
    for (const contact of update) {
      const id = lenwy.decodeJid(contact.id);
      if (store && store.contacts) store.contacts[id] = { id, name: contact.notify };
    }
  });

  lenwy.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;
    if (qr && !global.usePairingCode) {
      console.log(` ${chalk.white.bold('Silahkan scan QR ini')}`);
      qrcode.generate(qr, { small: true });
    }

    if (connection === 'close') {
      const reason = new Boom(lastDisconnect?.error)?.output?.statusCode;

      if (reason === DisconnectReason.badSession) {
        console.log('Sesi bermasalah (Bad Session), mencoba menghubungkan ulang...');
        await sleep(3000);
        connectToWhatsApp();
      } else if (reason === DisconnectReason.connectionClosed) {
        console.log('Koneksi ditutup, menghubungkan kembali...');
        await sleep(3000);
        connectToWhatsApp();
      } else if (reason === DisconnectReason.connectionLost) {
        console.log('Koneksi ke server hilang, menghubungkan kembali...');
        await sleep(3000);
        connectToWhatsApp();
      } else if (reason === DisconnectReason.connectionReplaced) {
        console.log('Koneksi tertimpa sesi lain, hentikan proses agar tidak tabrakan.');
        process.exit();
      } else if (reason === DisconnectReason.loggedOut) {
        console.log('Perangkat dikeluarkan (Logged Out). Menghapus folder session...');
        fs.rmSync(`./${global.sessionName}`, { recursive: true, force: true });
        process.exit();
      } else if (reason === DisconnectReason.restartRequired) {
        console.log('Sistem meminta restart koneksi...');
        await sleep(2000);
        connectToWhatsApp();
      } else if (reason === DisconnectReason.timedOut) {
        console.log('Koneksi timeout, menghubungkan kembali...');
        await sleep(3000);
        connectToWhatsApp();
      } else if (reason === 405) {
        console.log('Koneksi ditolak (405). Menunggu 5 detik sebelum menghubungkan kembali...');
        await sleep(5000);
        connectToWhatsApp();
      } else {
        console.log(`Koneksi terputus (${reason} | ${connection}), menghubungkan kembali...`);
        await sleep(3000);
        connectToWhatsApp();
      }
    } else if (connection === 'open') {
      console.log(chalk.greenBright('╭──────────────────────────────────────────────────╮'));
      console.log(
        chalk.greenBright('│') +
          chalk.white.bold('       BOT BERHASIL TERHUBUNG KE WHATSAPP!        ') +
          chalk.greenBright('│')
      );
      console.log(chalk.greenBright('╰──────────────────────────────────────────────────╯'));
    }
  });

  lenwy.ev.on('creds.update', saveCreds);
  return lenwy;
}

startSchedulers(() => activeSocket);
startHotReload();
startDigiflazzSync();
connectToWhatsApp();
