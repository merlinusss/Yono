const fetchFn = typeof global.fetch === 'function' ? global.fetch.bind(global) : require('node-fetch');

const DEFAULT_TIMEOUT_MS = 8000;
const STRICT_AUTO_DETECT_REGEX = /^(\d{6,12})\s*\((\d{3,5})\)$/;
const FLEXIBLE_ML_ID_REGEX = /^(\d{6,12})\s*(?:\((\d{3,5})\)|[\s|](\d{3,5}))$/;

async function fetchJson(url, options = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchFn(url, { ...options, signal: controller.signal });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function getMerlinusConfig() {
  const cfg = global.api?.merlinus;
  if (!cfg?.domain || !cfg?.apikey) return null;
  return {
    baseUrl: `https://${cfg.domain}/api/gameStalk`,
    apikey: cfg.apikey,
  };
}

function parseMlId(input) {
  if (typeof input !== 'string') return null;
  const match = input.trim().match(FLEXIBLE_ML_ID_REGEX);
  if (!match) return null;
  return {
    userId: match[1],
    zoneId: match[2] || match[3],
  };
}

async function getMlProfile(userId, zoneId) {
  const cfg = getMerlinusConfig();
  if (!cfg) throw new Error('Konfigurasi API merlinus belum diatur');

  const query = new URLSearchParams({
    id: String(userId),
    zone: String(zoneId),
    apikey: cfg.apikey,
  });
  const data = await fetchJson(`${cfg.baseUrl}/mlbb-region?${query.toString()}`);
  const result = data?.result;
  if (!result || (!result.nickname && !result.country && !result.flag)) {
    return null;
  }

  return {
    nickname: result.nickname || null,
    country: result.country || null,
    flag: result.flag || null,
  };
}

async function getMlTopupInfo(userId, zoneId) {
  const cfg = getMerlinusConfig();
  if (!cfg) throw new Error('Konfigurasi API merlinus belum diatur');

  const query = new URLSearchParams({
    id: String(userId),
    zone: String(zoneId),
    apikey: cfg.apikey,
  });
  const data = await fetchJson(`${cfg.baseUrl}/mlbb-infodm?${query.toString()}`);
  const result = data?.result;
  if (!result) return null;

  return {
    dmGanda: result.dm_ganda || {},
    bundles: result.bundles || {},
  };
}

async function cekMl(userId, zoneId) {
  const profile = await getMlProfile(userId, zoneId);
  if (!profile) return null;
  return {
    ...profile,
    message: profile.nickname ? `In-Game Nickname: ${profile.nickname}` : '',
  };
}

async function handleMlbbAutoDetect(m, client) {
  const msgText = (m.text || m.body || '').trim();
  const match = msgText.match(STRICT_AUTO_DETECT_REGEX);
  if (!match || !m.key?.id) return;

  const [, userId, zoneId] = match;
  try {
    const profile = await getMlProfile(userId, zoneId);
    if (!profile?.flag) return;
    await client.sendMessage(m.chat, {
      react: { text: profile.flag, key: m.key },
    });
  } catch (err) {
    console.error('Error MLBB AutoDetect:', err?.message || err);
  }
}

module.exports = {
  parseMlId,
  getMlProfile,
  getMlTopupInfo,
  cekMl,
  handleMlbbAutoDetect,
};
