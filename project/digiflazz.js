const fetch = require('node-fetch');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const BASE_URL = 'https://api.digiflazz.com/v1';
const PRODUCTS_FILE = path.join(__dirname, 'database', 'daftarProdukDigiflazz.json');
const SYNC_INTERVAL_MS = 30 * 60 * 1000;
const CHECK_TICK_MS = 60 * 1000;

let syncTimer = null;

function makeSign(suffix) {
  return crypto
    .createHash('md5')
    .update(`${global.usernamedigi}${global.productkeydigi}${suffix}`)
    .digest('hex');
}

async function postDigiflazz(endpoint, payload, { requireData = false, logLabel = endpoint } = {}) {
  try {
    const response = await fetch(`${BASE_URL}/${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (requireData && (!data || !data.data)) {
      console.error(`[Digiflazz] ${logLabel} kosong/error:`, JSON.stringify(data));
      return null;
    }
    return data || null;
  } catch (error) {
    console.error(`[Digiflazz] ${logLabel} gagal:`, error.message);
    return null;
  }
}

async function cekStatusAkunDigi() {
  return postDigiflazz(
    'cek-saldo',
    {
      cmd: 'deposit',
      username: global.usernamedigi,
      sign: makeSign('depo'),
    },
    { logLabel: 'cek-saldo' }
  );
}

async function cekLayananDigiflazz() {
  return postDigiflazz(
    'price-list',
    {
      cmd: 'prepaid',
      username: global.usernamedigi,
      sign: makeSign('pricelist'),
    },
    { requireData: true, logLabel: 'price-list' }
  );
}

async function syncLayananDigi() {
  if (!global.usernamedigi || !global.productkeydigi) {
    return { ok: false, message: 'Kredensial Digiflazz (usernamedigi / productkeydigi) belum diisi di len.js.' };
  }

  try {
    const result = await cekLayananDigiflazz();
    if (result && Array.isArray(result.data)) {
      fs.writeFileSync(PRODUCTS_FILE, JSON.stringify(result, null, 2), 'utf-8');
      return { ok: true, count: result.data.length };
    }

    if (!fs.existsSync(PRODUCTS_FILE)) {
      fs.writeFileSync(PRODUCTS_FILE, JSON.stringify({ data: [] }), 'utf-8');
    } else {
      const timeNow = new Date();
      fs.utimesSync(PRODUCTS_FILE, timeNow, timeNow);
    }
    return { ok: false, message: 'Fetch Digiflazz gagal atau terkena limit.' };
  } catch (err) {
    console.error('[Digiflazz] Gagal menyinkronkan data:', err.message);
    return { ok: false, message: err.message };
  }
}

async function simpanKeFileJSON() {
  if (!global.usernamedigi || !global.productkeydigi) return;

  try {
    if (!fs.existsSync(PRODUCTS_FILE) || Date.now() - fs.statSync(PRODUCTS_FILE).mtimeMs > SYNC_INTERVAL_MS) {
      const res = await syncLayananDigi();
      if (!res.ok) {
        console.log('[Digiflazz] Fetch gagal/limit. Menunda fetch berikutnya selama 30 menit.');
      }
    }
  } catch (err) {
    console.error('[Digiflazz] Gagal mengecek pembaruan data:', err.message);
  }
}

function startDigiflazzSync() {
  if (syncTimer) return syncTimer;
  syncTimer = setInterval(simpanKeFileJSON, CHECK_TICK_MS);
  return syncTimer;
}

function stopDigiflazzSync() {
  if (!syncTimer) return;
  clearInterval(syncTimer);
  syncTimer = null;
}

async function cekLayananDigiPrabayar() {
  try {
    if (!fs.existsSync(PRODUCTS_FILE)) return { data: [] };
    return JSON.parse(fs.readFileSync(PRODUCTS_FILE, 'utf-8'));
  } catch {
    return { data: [] };
  }
}

async function isiSaldoDigi(amount, bank, ownerName) {
  return postDigiflazz(
    'deposit',
    {
      username: global.usernamedigi,
      amount: Number(amount),
      bank: String(bank || '').trim(),
      owner_name: String(ownerName || '').trim(),
      sign: makeSign('deposit'),
    },
    { logLabel: 'deposit' }
  );
}

async function requestTransaction(buyerSkuCode, customerNo, refId) {
  return postDigiflazz(
    'transaction',
    {
      username: global.usernamedigi,
      buyer_sku_code: buyerSkuCode,
      customer_no: customerNo,
      ref_id: refId,
      sign: makeSign(refId),
    },
    { requireData: true, logLabel: 'transaction' }
  );
}

async function orderDigi(buyerSkuCode, customerNo, refId) {
  return requestTransaction(buyerSkuCode, customerNo, refId);
}

async function cekOrderanDigi(refId, buyerSkuCode, customerNo) {
  return requestTransaction(buyerSkuCode, customerNo, refId);
}

async function cekItemDigi(buyerSkuCode) {
  try {
    if (!fs.existsSync(PRODUCTS_FILE)) {
      return { status: false, message: 'Daftar produk belum tersedia' };
    }

    const jsonData = JSON.parse(fs.readFileSync(PRODUCTS_FILE, 'utf-8'));
    const list = Array.isArray(jsonData?.data) ? jsonData.data : [];
    const query = String(buyerSkuCode || '').trim().toLowerCase();
    const produk = list.find(p => p.buyer_sku_code.toLowerCase() === query);

    if (produk) {
      return { status: true, data: [produk] };
    }
    return {
      status: false,
      message: `Produk dengan buyer_sku_code '${buyerSkuCode}' tidak ditemukan`,
    };
  } catch (error) {
    console.error('[Digiflazz] Terjadi kesalahan saat membaca data:', error.message);
    return { status: false, message: error.message };
  }
}

module.exports = {
  cekStatusAkunDigi,
  cekLayananDigiPrabayar,
  syncLayananDigi,
  startDigiflazzSync,
  stopDigiflazzSync,
  isiSaldoDigi,
  orderDigi,
  cekItemDigi,
  cekOrderanDigi,
};
