const fs = require('fs');
const path = require('path');
const axios = require('axios');
const moment = require('moment-timezone');
const { sleep } = require('../library/myfunc');
const { generateQris, checkQrisStatus } = require('./paymentGateway');

const DB_DIR = path.join(__dirname, 'database');
const BUYERS_PATH = path.join(DB_DIR, 'dataBuyerDigi.json');
const CONFIG_PATH = path.join(DB_DIR, 'config.json');
const PENDING_PATH = path.join(DB_DIR, 'processTopup.json');
const HISTORY_PATH = path.join(DB_DIR, 'historyTopup.json');

const DEFAULT_CONFIG = {
  profit1Topup: 5,
  profit2Topup: 3,
  profit3Topup: 1,
  minDeposit: 5000,
  maxQty: 10,
  qrisPackage: 'id.dana',
};

const MAX_HISTORY_ENTRIES = 2000;

function readJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8').trim();
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch (err) {
    console.error(`[topupHelper] Gagal baca ${path.basename(filePath)}:`, err.message);
    return fallback;
  }
}

function writeJson(filePath, data) {
  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function readBuyers() {
  const data = readJson(BUYERS_PATH, []);
  return Array.isArray(data) ? data : [];
}

function writeBuyers(users) {
  writeJson(BUYERS_PATH, users);
}

function findBuyerIndex(users, jid) {
  return users.findIndex(item => (Array.isArray(item.id) ? item.id.includes(jid) : item.id === jid));
}

function addBuyerSaldo(jid, delta) {
  const users = readBuyers();
  const idx = findBuyerIndex(users, jid);
  if (idx === -1) return { ok: false, saldo: 0, user: null };

  const current = Number(users[idx].saldo || 0);
  const next = current + Number(delta || 0);
  if (next < 0) return { ok: false, saldo: current, user: users[idx], insufficient: true };

  users[idx].saldo = next;
  writeBuyers(users);
  return { ok: true, saldo: next, user: users[idx] };
}

function readConfig() {
  const stored = readJson(CONFIG_PATH, {});
  return { ...DEFAULT_CONFIG, ...(stored && typeof stored === 'object' ? stored : {}) };
}

function writeConfig(cfg) {
  writeJson(CONFIG_PATH, cfg);
}

function readPending() {
  const data = readJson(PENDING_PATH, []);
  return Array.isArray(data) ? data : [];
}

function writePending(list) {
  writeJson(PENDING_PATH, list);
}

function clearStalePending() {
  const list = readPending();
  const active = list.filter(tx => tx && tx.status !== 'pending');
  const removed = list.length - active.length;
  if (removed > 0) writePending(active);
  return removed;
}

function readHistory() {
  const data = readJson(HISTORY_PATH, []);
  return Array.isArray(data) ? data : [];
}

function appendHistory(entry) {
  const list = readHistory();
  const now = moment.tz('Asia/Jakarta');
  list.push({
    timestamp: now.valueOf(),
    date: now.format('YYYY-MM-DD'),
    time: now.format('DD/MM/YYYY HH:mm:ss'),
    ...entry,
  });
  if (list.length > MAX_HISTORY_ENTRIES) {
    list.splice(0, list.length - MAX_HISTORY_ENTRIES);
  }
  writeJson(HISTORY_PATH, list);
}

function getRoleName(roleId) {
  const roles = global.settings?.roles || {};
  const map = {
    '1': roles.role1 || 'Bronze',
    '2': roles.role2 || 'Silver',
    '3': roles.role3 || 'Gold',
    '4': roles.role4 || 'Owner',
  };
  return map[String(roleId || '1')] || roles.role1 || 'Bronze';
}

function getProfitPercent(roleId, config) {
  const key = String(roleId || '1');
  if (key === '1') return Number(config.profit1Topup ?? 0);
  if (key === '2') return Number(config.profit2Topup ?? 0);
  if (key === '3') return Number(config.profit3Topup ?? 0);
  return 0;
}

function calcRolePrice(basePrice, roleId, config) {
  const base = Number(basePrice || 0);
  const pct = getProfitPercent(roleId, config);
  return Math.round(base * (1 + pct / 100));
}

function calcAllRolePrices(basePrice, config) {
  return {
    basePrice: Number(basePrice || 0),
    role1: calcRolePrice(basePrice, '1', config),
    role2: calcRolePrice(basePrice, '2', config),
    role3: calcRolePrice(basePrice, '3', config),
  };
}

async function fetchQrisImageBuffer(qrString) {
  const qrUrl = `https://larabert-qrgen.hf.space/v1/create-qr-code?size=500x500&style=1&color=1A1A2E&data=${encodeURIComponent(qrString)}`;
  const res = await axios.get(qrUrl, { responseType: 'arraybuffer', timeout: 15000 });
  return Buffer.from(res.data, 'binary');
}

/**
 * Buat QRIS, kirim gambar ke chat, simpan status pending ke processTopup.json,
 * lalu polling sampai lunas, dibatalkan user (n), atau kedaluwarsa.
 */
async function startAndPollQris({
  lenwy,
  m,
  amount,
  packageId,
  expiredMinutes = 5,
  caption,
  pendingEntry,
  updateExistingIndex = -1,
  pollIntervalMs = 15000,
}) {
  const qris = await generateQris(amount, packageId, expiredMinutes);
  if (qris?.status !== 200 || !qris?.data?.qr_string) {
    return { status: 'error', message: qris?.message || 'Gagal membuat QRIS' };
  }

  let qrBuffer;
  try {
    qrBuffer = await fetchQrisImageBuffer(qris.data.qr_string);
  } catch (err) {
    return { status: 'error', message: `Gagal membuat gambar QR: ${err.message}` };
  }

  const transactionId = qris.data.transactionId;
  const { key } = await lenwy.sendMessage(
    m.chat,
    { image: qrBuffer, caption, mentions: [m.sender] },
    { quoted: m }
  );

  const list = readPending();
  if (updateExistingIndex >= 0 && list[updateExistingIndex]) {
    Object.assign(list[updateExistingIndex], pendingEntry, {
      isQris: true,
      qrisTransactionId: transactionId,
      key,
    });
  } else {
    list.push({
      ...pendingEntry,
      isQris: true,
      transactionId,
      key,
    });
  }
  writePending(list);

  const maxAttempts = Math.max(1, Math.ceil((expiredMinutes * 60 * 1000) / pollIntervalMs));
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    await sleep(pollIntervalMs);

    const latest = readPending();
    const idx = latest.findIndex(
      tx =>
        tx.id === m.sender &&
        tx.status === 'pending' &&
        (tx.transactionId === transactionId || tx.qrisTransactionId === transactionId)
    );

    if (idx === -1) {
      return { status: 'cancelled', transactionId, key };
    }

    try {
      const res = await checkQrisStatus(transactionId);
      if (res?.status === 200 && res?.data?.status === 'paid') {
        try {
          await lenwy.sendMessage(m.chat, { delete: key });
        } catch {}
        return { status: 'paid', transactionId, key };
      }
    } catch (err) {
      console.error('[topupHelper] Error cek QRIS:', err.message);
    }

    if (attempt >= maxAttempts) {
      const latestAfter = readPending();
      const expIdx = latestAfter.findIndex(
        tx =>
          tx.id === m.sender &&
          tx.status === 'pending' &&
          (tx.transactionId === transactionId || tx.qrisTransactionId === transactionId)
      );
      if (expIdx !== -1) {
        latestAfter.splice(expIdx, 1);
        writePending(latestAfter);
      }
      try {
        await lenwy.sendMessage(m.chat, { delete: key });
      } catch {}
      return { status: 'expired', transactionId, key };
    }
  }

  return { status: 'expired', transactionId, key };
}

module.exports = {
  BUYERS_PATH,
  CONFIG_PATH,
  PENDING_PATH,
  HISTORY_PATH,
  DEFAULT_CONFIG,
  readBuyers,
  writeBuyers,
  findBuyerIndex,
  addBuyerSaldo,
  readConfig,
  writeConfig,
  readPending,
  writePending,
  clearStalePending,
  readHistory,
  appendHistory,
  getRoleName,
  getProfitPercent,
  calcRolePrice,
  calcAllRolePrices,
  startAndPollQris,
};
