const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '../..');
const BLOCKED_DIRS = new Set([
  'node_modules',
  '.git',
  'session',
  '.codegraph',
  '.agents',
  'graphify-out',
]);
const BLOCKED_FILES = new Set(['creds.json']);
const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024;
const SELECTION_TTL_MS = 60 * 1000;

const MIME_MAP = {
  '.js': 'application/javascript',
  '.cjs': 'application/javascript',
  '.mjs': 'application/javascript',
  '.json': 'application/json',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.html': 'text/html',
  '.css': 'text/css',
  '.zip': 'application/zip',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
};

const pendingSelections = new Map();

function isBlockedName(name) {
  const lower = name.toLowerCase();
  return BLOCKED_DIRS.has(lower) || BLOCKED_FILES.has(lower) || /^\.env(\..+)?$/i.test(name);
}

function isPathSafe(absPath) {
  const rel = path.relative(ROOT_DIR, absPath);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return false;
  const parts = rel.split(path.sep);
  return !parts.some((part) => isBlockedName(part));
}

function findFilesByName(targetName) {
  const exactMatches = [];
  const ciMatches = [];
  const targetLower = targetName.toLowerCase();

  function walk(dir) {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (isBlockedName(entry.name)) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        if (entry.name === targetName) exactMatches.push(fullPath);
        else if (entry.name.toLowerCase() === targetLower) ciMatches.push(fullPath);
      }
    }
  }

  walk(ROOT_DIR);
  return exactMatches.length > 0 ? exactMatches : ciMatches;
}

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_MAP[ext] || 'application/octet-stream';
}

async function sendSelectedFile({ lenwy, m, from, absPath }) {
  if (!fs.existsSync(absPath)) {
    return m.reply('File tidak ditemukan.');
  }
  const stat = fs.statSync(absPath);
  if (!stat.isFile()) {
    return m.reply('Target bukan file.');
  }
  if (stat.size > MAX_FILE_SIZE_BYTES) {
    return m.reply(`Ukuran file melebihi batas 50MB (${(stat.size / (1024 * 1024)).toFixed(2)} MB).`);
  }

  const relPath = path.relative(ROOT_DIR, absPath).split(path.sep).join('/');
  await lenwy.sendMessage(
    from,
    {
      document: { url: absPath },
      mimetype: getMimeType(absPath),
      fileName: path.basename(absPath),
      caption: `File: ${relPath}`,
    },
    { quoted: m }
  );
}

module.exports = {
  command: 'getfile',
  aliases: ['ambilfile'],
  category: 'OWNER',
  async execute({ lenwy, m, from, sender, text, isCreator, prefix, command }) {
    if (!isCreator) return m.reply('Khusus owner.');

    const query = (text || '').trim();
    if (!query) {
      return m.reply(`Contoh penggunaan:\n${prefix}${command} sewa.js\n${prefix}${command} plugins/owner/sewa.js`);
    }

    if (/^\d+$/.test(query)) {
      const pending = pendingSelections.get(sender);
      if (pending) {
        if (pending.expiresAt > Date.now()) {
          const idx = parseInt(query, 10) - 1;
          if (idx >= 0 && idx < pending.files.length) {
            const chosen = pending.files[idx];
            pendingSelections.delete(sender);
            if (!isPathSafe(chosen)) return m.reply('Akses ke file tersebut diblokir.');
            return sendSelectedFile({ lenwy, m, from, absPath: chosen });
          }
          return m.reply(`Nomor tidak valid. Pilih 1 sampai ${pending.files.length}.`);
        }
        pendingSelections.delete(sender);
      }
    }

    if (query.includes('/') || query.includes('\\')) {
      const absPath = path.resolve(ROOT_DIR, query);
      if (!isPathSafe(absPath)) {
        return m.reply('Akses ditolak: folder/file sensitif atau di luar root bot.');
      }
      return sendSelectedFile({ lenwy, m, from, absPath });
    }

    if (isBlockedName(query)) {
      return m.reply('Akses ke file/folder sensitif diblokir.');
    }

    const matches = findFilesByName(query);
    if (matches.length === 0) {
      return m.reply(`File "${query}" tidak ditemukan.`);
    }

    if (matches.length === 1) {
      return sendSelectedFile({ lenwy, m, from, absPath: matches[0] });
    }

    matches.sort();
    for (const [key, entry] of pendingSelections.entries()) {
      if (entry.expiresAt <= Date.now()) pendingSelections.delete(key);
    }
    pendingSelections.set(sender, {
      files: matches,
      expiresAt: Date.now() + SELECTION_TTL_MS,
    });

    const lines = matches.map((p, i) => {
      const rel = path.relative(ROOT_DIR, p).split(path.sep).join('/');
      return `${i + 1}. ${rel}`;
    });

    return m.reply(
      `Ditemukan ${matches.length} file dengan nama "${query}":\n` +
        `${lines.join('\n')}\n\n` +
        `Pilih dengan:\n${prefix}${command} <nomor>\natau\n${prefix}${command} <path>`
    );
  },
};
