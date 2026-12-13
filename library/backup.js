const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const moment = require('moment-timezone');
const chalk = require('chalk');

const execFileAsync = promisify(execFile);

const ROOT_DIR = path.resolve(__dirname, '..');
const TRASH_REGEX = /\.(gif|png|mp3|mp4|jpg|jpeg|webp|webm|zip|tar\.gz|rar)$/i;

const DEFAULT_BACKUP_EXCLUDE = [
  'node_modules',
  '.git',
  '.codegraph',
  '.agents',
  'graphify-out',
  'AGENTS.md',
  'zabcdDontRemove.zip',
  'ztrash.txt',
  'zzCasePENTING.txt',
  'zz.js',
  '*.zip',
  '*.tar.gz',
  '*.rar',
  '*.tmp',
  '*.bak',
  '*.log',
];

let isBackingUp = false;

function getExcludeList() {
  return Array.isArray(global.backupExclude) && global.backupExclude.length > 0
    ? global.backupExclude
    : DEFAULT_BACKUP_EXCLUDE;
}

function wildcardToRegex(pattern) {
  const escaped = String(pattern).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`, 'i');
}

function isExcludedName(name, excludeList) {
  return excludeList.some((pattern) => {
    if (pattern.includes('*')) return wildcardToRegex(pattern).test(name);
    return name === pattern;
  });
}

function isProtectedExact(name, excludeList) {
  return excludeList.some((pattern) => !pattern.includes('*') && name === pattern);
}

function cleanTrashFiles(sourceDir = ROOT_DIR, excludeList = getExcludeList()) {
  const deleted = [];
  const entries = fs.readdirSync(sourceDir);
  for (const item of entries) {
    if (isProtectedExact(item, excludeList)) continue;
    if (!TRASH_REGEX.test(item)) continue;
    const itemPath = path.join(sourceDir, item);
    try {
      if (fs.lstatSync(itemPath).isFile()) {
        fs.unlinkSync(itemPath);
        deleted.push(item);
      }
    } catch (err) {
      console.error(`Gagal hapus file sampah ${item}:`, err.message);
    }
  }
  return deleted;
}

function buildZipExcludeArgs(excludeList) {
  const patterns = new Set();
  for (const raw of excludeList) {
    const p = String(raw || '').trim();
    if (!p) continue;
    if (p.includes('*')) {
      patterns.add(p);
      patterns.add(`*/${p}`);
    } else {
      patterns.add(p);
      patterns.add(`${p}/*`);
      patterns.add(`*/${p}/*`);
    }
  }
  return [...patterns];
}

async function createBackupZip({ sourceDir = ROOT_DIR, includeSession = true } = {}) {
  const excludeList = [...getExcludeList()];
  if (!includeSession) {
    const sessionDir = global.sessionName || 'Session';
    if (!excludeList.includes(sessionDir)) excludeList.push(sessionDir);
  }

  const deletedTrash = cleanTrashFiles(sourceDir, excludeList);

  if (global.db && typeof global.db.write === 'function') {
    await global.db.write().catch(() => {});
  }

  const now = moment.tz('Asia/Jakarta');
  const suffix = includeSession ? '' : '_nosession';
  const zipFileName = `Sc${global.ownername || 'Bot'}_${now.format('DD-MMMM')}${suffix}.zip`;
  const zipPath = path.join(sourceDir, zipFileName);

  const targets = fs.readdirSync(sourceDir).filter((item) => {
    if (item === zipFileName) return false;
    return !isExcludedName(item, excludeList);
  });

  if (targets.length === 0) {
    throw new Error('Tidak ada file yang memenuhi syarat untuk di-backup.');
  }

  const excludeArgs = buildZipExcludeArgs(excludeList);
  const args = ['-r', '-q', zipFileName, ...targets];
  if (excludeArgs.length > 0) {
    args.push('-x', ...excludeArgs);
  }

  const clock = now.format('HH:mm:ss');
  console.log(`${chalk.greenBright(`[ ${clock} ]`)} Membuat file backup: ${zipFileName}`);

  await execFileAsync('zip', args, { cwd: sourceDir });

  console.log(`${chalk.greenBright(`[ ${moment.tz('Asia/Jakarta').format('HH:mm:ss')} ]`)} File backup dibuat: ${zipFileName}`);
  return { zipFileName, zipPath, deletedTrash, targetCount: targets.length };
}

function resolveOwnerJid() {
  const raw = Array.isArray(global.owner) ? global.owner[0] : global.owner;
  let digits = String(raw || '').split('@')[0].replace(/[^0-9]/g, '');
  if (digits.startsWith('0')) {
    digits = '62' + digits.slice(1);
  }
  if (!digits) {
    throw new Error('Nomor global.owner belum diatur atau tidak valid.');
  }
  return `${digits}@s.whatsapp.net`;
}

async function runBackup(sock, { includeSession = true, quoted, isAuto = false, onTrashCleaned } = {}) {
  if (isAuto && !global.autobackup) return null;
  if (!sock || !sock.user) {
    if (isAuto) return null;
    throw new Error('Socket WhatsApp belum terhubung.');
  }
  if (isBackingUp) {
    if (isAuto) return null;
    throw new Error('Backup sedang berjalan, tunggu sampai selesai.');
  }

  isBackingUp = true;
  let zipPath = null;
  try {
    const ownerJid = resolveOwnerJid();
    const result = await createBackupZip({ includeSession });
    zipPath = result.zipPath;

    if (typeof onTrashCleaned === 'function' && result.deletedTrash.length > 0) {
      await onTrashCleaned(result.deletedTrash);
    }

    const quotedChat = quoted?.chat || quoted?.key?.remoteJid;
    const sendOptions = quoted && quotedChat === ownerJid ? { quoted } : undefined;
    await sock.sendMessage(
      ownerJid,
      {
        document: { url: zipPath },
        mimetype: 'application/zip',
        fileName: result.zipFileName,
      },
      sendOptions
    );

    return result;
  } finally {
    if (zipPath) {
      await fs.promises.unlink(zipPath).catch((err) => {
        if (err.code !== 'ENOENT') console.error(`Gagal menghapus ${path.basename(zipPath)}:`, err.message);
      });
    }
    isBackingUp = false;
  }
}

module.exports = {
  DEFAULT_BACKUP_EXCLUDE,
  cleanTrashFiles,
  createBackupZip,
  runBackup,
};
