/**
 * Helper bersama untuk endpoint YouTube merlapi (play, ytmp3, ytmp4).
 */
async function fetchMerlapiYoutube(endpoint, params) {
  const domain = global.api?.merlinus?.domain;
  const apikey = global.api?.merlinus?.apikey;
  if (!domain || !apikey) {
    throw new Error('Konfigurasi API merlinus belum lengkap.');
  }

  const qs = new URLSearchParams({ ...params, apikey }).toString();
  const response = await fetch(`https://${domain}/api/downloader/${endpoint}?${qs}`);
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const detail = data?.message ? ` - ${String(data.message).split('\n')[0]}` : '';
    throw new Error(`HTTP ${response.status} dari API${detail}`);
  }

  const res = data?.result || data;
  const urlDownload = extractDownloadUrl(res);

  if (!urlDownload) {
    throw new Error(data?.message || 'Link download tidak ditemukan di response API.');
  }

  return { res, urlDownload };
}

function extractDownloadUrl(res) {
  if (!res || typeof res !== 'object') return null;
  if (res.urlDownload) return res.urlDownload;
  if (res.dlink) return res.dlink;

  if (Array.isArray(res.downloads) && res.downloads.length > 0) {
    const picked =
      res.downloads.find((v) => v.hasVideo && v.hasAudio) ||
      res.downloads.find((v) => v.dlink || v.url) ||
      res.downloads[0];
    return picked?.dlink || picked?.url || null;
  }

  return null;
}

function formatYoutubeInfo(res) {
  const lines = [];
  if (res.title) lines.push(`*${res.title}*`);
  if (res.author?.name) lines.push(`Channel: ${res.author.name}`);
  if (res.duration) lines.push(`Durasi: ${res.duration}`);
  if (res.urlYoutube) lines.push(`Link: ${res.urlYoutube}`);
  return lines.join('\n');
}

module.exports = {
  fetchMerlapiYoutube,
  formatYoutubeInfo,
};
