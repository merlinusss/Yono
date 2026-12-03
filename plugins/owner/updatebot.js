const fs = require('fs');
const path = require('path');

const VERSION_FILE = path.join(process.cwd(), 'storage', '.version.json');
const CONFIRM_TTL_MS = 2 * 60 * 1000; // 2 menit di RAM

// Sesi konfirmasi per user (disimpan di RAM, otomatis kedaluwarsa dalam 2 menit)
const pendingUpdates = new Map();

// File/folder milik buyer yang TIDAK BOLEH ditimpa otomatis
const PROTECTED_EXACT = new Set([
  'author.json',
  'banned.json',
  'premium.json',
  '.npmrc',
  '.gitignore',
  'AGENTS.md',
]);

const PROTECTED_PREFIXES = [
  'storage/',
  'Session/',
  'node_modules/',
];

const PERSONAL_LEN_KEYS = [
  'owner', 'developer', 'botNumber', 'ownername', 'developername',
  'botname', 'emoji', 'packname', 'author', 'sessionName',
  'anticall', 'autobackup', 'usePairingCode',
  'licenseKeycash', 'idQris', 'productkeydigi', 'usernamedigi',
];

function getUpdaterConfig() {
  const domain = global.api?.merlinus?.domain || 'merlapi.xyz';
  return {
    baseUrl: `https://${domain}/api/bot/yono`,
    apikey: global.api?.merlinus?.apikey || '',
    branch: 'main',
  };
}

function normalizePath(filePath) {
  return String(filePath || '').replace(/\\/g, '/').replace(/^\/+/, '');
}

function parseForcedTemplates(commits = []) {
  const forced = new Set();
  const re = /\[force-template=([^\]]*)\]/gi;
  for (const c of commits) {
    const msg = c.message || '';
    let match;
    while ((match = re.exec(msg)) !== null) {
      for (const rawName of match[1].split(',')) {
        const cleaned = normalizePath(rawName.trim()).replace(/^templates\//i, '');
        if (!cleaned || cleaned.endsWith('.bak')) continue;
        forced.add(`templates/${cleaned}`.toLowerCase());
      }
    }
  }
  return forced;
}

function isTemplatePath(normPath) {
  return normPath.startsWith('templates/') && !normPath.endsWith('.bak');
}

function isProtectedPath(filePath, forcedTemplates = new Set(), forceAllTemplates = false) {
  const norm = normalizePath(filePath);
  if (PROTECTED_EXACT.has(norm)) return true;
  if (PROTECTED_PREFIXES.some(p => norm.startsWith(p))) return true;
  // templates/* tidak ditimpa jika sudah ada di buyer, kecuali masuk forcedTemplates atau --force-template
  if (isTemplatePath(norm) && !forceAllTemplates && !forcedTemplates.has(norm.toLowerCase())) {
    if (fs.existsSync(path.join(process.cwd(), norm))) return true;
  }
  return false;
}

function readLocalVersion() {
  try {
    if (fs.existsSync(VERSION_FILE)) {
      return JSON.parse(fs.readFileSync(VERSION_FILE, 'utf8'));
    }
  } catch {}
  return { sha: null, updatedAt: null };
}

function saveLocalVersion(sha, branch) {
  const dir = path.dirname(VERSION_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(VERSION_FILE, JSON.stringify({
    sha,
    branch,
    updatedAt: new Date().toISOString(),
  }, null, 2), 'utf8');
}

function mergeLenJs(newLenContent) {
  const lenPath = path.join(process.cwd(), 'len.js');
  if (!fs.existsSync(lenPath)) return newLenContent;
  const oldLen = fs.readFileSync(lenPath, 'utf8');
  let merged = newLenContent;

  for (const key of PERSONAL_LEN_KEYS) {
    const m = oldLen.match(new RegExp(`^global\\.${key}\\s*=\\s*(.+)$`, 'm'));
    if (m) {
      merged = merged.replace(
        new RegExp(`^global\\.${key}\\s*=\\s*(.+)$`, 'm'),
        `global.${key} = ${m[1].trim()}`
      );
    }
  }
  return merged;
}

async function downloadFileFromServer(cfg, ref, filePath) {
  const url = `${cfg.baseUrl}/file?path=${encodeURIComponent(filePath)}&ref=${encodeURIComponent(ref)}&apikey=${encodeURIComponent(cfg.apikey)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Gagal unduh ${filePath} (${res.status})`);
  return Buffer.from(await res.arrayBuffer());
}

async function checkUpdatesFromServer(cfg, localSha) {
  const url = `${cfg.baseUrl}/check?since=${encodeURIComponent(localSha || '')}&branch=${encodeURIComponent(cfg.branch)}&apikey=${encodeURIComponent(cfg.apikey)}`;
  const res = await fetch(url);
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !data.status) {
    throw new Error(data?.message || `Server updater merespons ${res.status}`);
  }
  return {
    latestSha: data.latestSha,
    newCommits: (data.commits || []).map(c => ({ sha: c.sha, message: c.message || '' })),
    changedFiles: data.files || [],
  };
}

function statusBadge(status) {
  if (status === 'added') return 'Baru';
  if (status === 'removed') return 'Hapus';
  if (status === 'renamed') return 'Rename';
  return 'Ubah';
}

function parseSelectedIndices(argStr, maxLen) {
  const nums = argStr
    .split(/[\s,]+/)
    .map(s => parseInt(s.trim(), 10))
    .filter(n => !Number.isNaN(n) && n >= 1 && n <= maxLen);
  return [...new Set(nums)];
}

async function applySingleFile(pending, f, forcedTemplates, manualForceTemplate) {
  const filePath = f.filename;
  const norm = normalizePath(filePath);
  if (isProtectedPath(norm, forcedTemplates, manualForceTemplate)) {
    return { status: 'skipped', label: `${filePath} (diproteksi)` };
  }

  const absPath = path.join(process.cwd(), filePath);
  let backupNote = null;

  if (isTemplatePath(norm) && fs.existsSync(absPath)) {
    fs.copyFileSync(absPath, `${absPath}.bak`);
    backupNote = `${filePath} -> ${filePath}.bak`;
  }

  if (f.status === 'removed') {
    if (fs.existsSync(absPath)) fs.unlinkSync(absPath);
    try {
      delete require.cache[require.resolve(absPath)];
    } catch {}
    return { status: 'applied', label: `[Hapus] ${filePath}`, backupNote };
  }

  const buf = await downloadFileFromServer(pending, pending.latestSha, filePath);
  const dir = path.dirname(absPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  if (filePath === 'len.js') {
    fs.writeFileSync(absPath, mergeLenJs(buf.toString('utf8')), 'utf8');
  } else {
    fs.writeFileSync(absPath, buf);
  }

  // Bersihkan cache module selain index.js agar langsung aktif tanpa mematikan bot
  if (filePath !== 'index.js' && filePath.endsWith('.js')) {
    try {
      const resolved = require.resolve(absPath);
      delete require.cache[resolved];
      if (filePath === 'len.js') require(resolved);
    } catch {}
  }

  return {
    status: 'applied',
    label: `[${statusBadge(f.status)}] ${filePath}`,
    backupNote,
    packageChanged: filePath === 'package.json',
    indexChanged: filePath === 'index.js',
  };
}

async function handleConfirmUpdate({ m, args, command, prefix, reloadPlugins }, react, senderKey) {
  const pending = pendingUpdates.get(senderKey);
  if (!pending || Date.now() > pending.expiresAt) {
    pendingUpdates.delete(senderKey);
    return m.reply(`⚠️ Sesi konfirmasi tidak ada atau sudah lewat 2 menit.\nKetik *${prefix + command}* terlebih dahulu untuk cek update.`);
  }

  const rawArgs = args.slice(1);
  const manualForceTemplate = rawArgs.some(a => a.toLowerCase() === '--force-template');
  const selectionArg = rawArgs.filter(a => a.toLowerCase() !== '--force-template').join(' ').trim();
  const forcedTemplates = new Set(pending.forcedTemplates || []);

  let chosenFiles = [...pending.files];
  let isPartial = false;

  if (selectionArg && selectionArg.toLowerCase() !== 'all') {
    const indices = parseSelectedIndices(selectionArg, pending.files.length);
    if (indices.length === 0) {
      return m.reply(`⚠️ Nomor file tidak valid.\nContoh: *${prefix + command} confirm 1,2* atau *${prefix + command} confirm* untuk semua.`);
    }
    chosenFiles = indices.map(i => pending.files[i - 1]);
    isPartial = chosenFiles.length < pending.files.length;
  }

  if (manualForceTemplate && Array.isArray(pending.skippedTemplateFiles) && pending.skippedTemplateFiles.length > 0) {
    chosenFiles.push(...pending.skippedTemplateFiles);
  }

  pendingUpdates.delete(senderKey);
  await react('⏳');

  const applied = [];
  const skipped = [];
  const backedUp = [];
  let packageChanged = false;
  let indexChanged = false;

  try {
    global.__suppressWatcher = true;
    for (const f of chosenFiles) {
      const res = await applySingleFile(pending, f, forcedTemplates, manualForceTemplate);
      if (res.status === 'skipped') {
        skipped.push(res.label);
        continue;
      }
      applied.push(res.label);
      if (res.backupNote) backedUp.push(res.backupNote);
      if (res.packageChanged) packageChanged = true;
      if (res.indexChanged) indexChanged = true;
    }

    // Bersihkan juga cache lenwy.js agar perubahan library/ atau len.js langsung terbaca
    try {
      delete require.cache[require.resolve(path.join(process.cwd(), 'lenwy.js'))];
    } catch {}
    if (typeof reloadPlugins === 'function') reloadPlugins();

    if (!isPartial) {
      saveLocalVersion(pending.latestSha, pending.branch);
    }

    let report = `Update selesai (${pending.latestSha.slice(0, 7)})${isPartial ? ' [parsial]' : ''}\n`;
    if (applied.length > 0) {
      report += `\nDiterapkan (${applied.length}):\n${applied.map(x => `- ${x}`).join('\n')}\n`;
    }
    if (backedUp.length > 0) {
      report += `\nBackup template lama:\n${backedUp.map(x => `- ${x}`).join('\n')}\n`;
    }
    if (skipped.length > 0) {
      report += `\nDilewati (${skipped.length}):\n${skipped.map(x => `- ${x}`).join('\n')}\n`;
    }
    if (!manualForceTemplate && Array.isArray(pending.skippedTemplateFiles) && pending.skippedTemplateFiles.length > 0) {
      report += `\nTemplate berubah di GitHub (dilewati): ${pending.skippedTemplateFiles.map(f => f.filename).join(', ')}\n`;
    }
    if (packageChanged) {
      report += `\nCatatan: package.json berubah, jalankan npm install jika ada dependensi baru.`;
    }
    if (indexChanged) {
      report += `\nCatatan: index.js diperbarui, silakan restart bot jika ingin memuat ulang koneksi utama.`;
    }

    return await m.reply(report.trim());
  } catch (err) {
    console.error('[updatebot]', err);
    return m.reply(`❌ Gagal menerapkan update:\n${err.message}`);
  } finally {
    setTimeout(() => {
      global.__suppressWatcher = false;
    }, 600);
  }
}

async function handleCheckPreview({ m, command, prefix }, react, senderKey, cfg) {
  await react('🔍');
  try {
    const localVer = readLocalVersion();
    const { latestSha, newCommits, changedFiles } = await checkUpdatesFromServer(cfg, localVer.sha);

    if (localVer.sha && localVer.sha === latestSha) {
      const latestMsg = newCommits[0]?.message?.split('\n')[0] || '-';
      return m.reply(
        `Bot sudah di versi terbaru (${latestSha.slice(0, 7)}).\n` +
        `Commit terakhir: ${latestMsg}`
      );
    }

    const forcedTemplates = parseForcedTemplates(newCommits);
    const mandatoryFiles = [];
    const otherFiles = [];
    const skippedTemplateFiles = [];

    for (const f of changedFiles) {
      const norm = normalizePath(f.filename);
      if (isProtectedPath(norm, forcedTemplates)) {
        if (isTemplatePath(norm)) skippedTemplateFiles.push(f);
        continue;
      }
      if (isTemplatePath(norm) && forcedTemplates.has(norm.toLowerCase())) {
        mandatoryFiles.push({ ...f, _mandatory: true });
      } else {
        otherFiles.push(f);
      }
    }

    const selectableFiles = [...mandatoryFiles, ...otherFiles];

    if (selectableFiles.length === 0) {
      if (skippedTemplateFiles.length === 0) {
        saveLocalVersion(latestSha, cfg.branch);
        return m.reply(`Tidak ada file kode yang perlu diperbarui. Versi disinkronkan ke ${latestSha.slice(0, 7)}.`);
      }

      pendingUpdates.set(senderKey, {
        ...cfg,
        latestSha,
        files: [],
        skippedTemplateFiles,
        forcedTemplates: [...forcedTemplates],
        expiresAt: Date.now() + CONFIRM_TTL_MS,
      });
      saveLocalVersion(latestSha, cfg.branch);
      return m.reply(
        `Tidak ada file kode yang perlu diperbarui. Versi disinkronkan ke ${latestSha.slice(0, 7)}.\n\n` +
        `Template berubah di GitHub tapi dilewati (sudah ada di lokal):\n` +
        `${skippedTemplateFiles.map(f => `- ${f.filename}`).join('\n')}\n\n` +
        `Ketik *${prefix + command} confirm --force-template* dalam 2 menit jika ingin menimpa dan backup ke .bak.`
      );
    }

    pendingUpdates.set(senderKey, {
      ...cfg,
      latestSha,
      files: selectableFiles,
      skippedTemplateFiles,
      forcedTemplates: [...forcedTemplates],
      expiresAt: Date.now() + CONFIRM_TTL_MS,
    });

    const commitList = newCommits
      .map(c => `- ${c.sha.slice(0, 7)} ${(c.message || '').split('\n')[0]}`)
      .join('\n');

    const fileList = selectableFiles
      .map((f, i) => (
        f._mandatory
          ? `${i + 1}. *[WAJIB] ${f.filename}*`
          : `${i + 1}. [${statusBadge(f.status)}] ${f.filename}`
      ))
      .join('\n');

    const hasPkg = selectableFiles.some(f => f.filename === 'package.json');

    let msg = `Update tersedia (${localVer.sha ? localVer.sha.slice(0, 7) : 'baru'} -> ${latestSha.slice(0, 7)})\n\n`;
    msg += `Perubahan terbaru:\n${commitList}\n\n`;
    msg += `File berubah (${selectableFiles.length}):\n${fileList}\n`;
    if (skippedTemplateFiles.length > 0) {
      msg += `\nTemplate berubah di GitHub (dilewati otomatis):\n${skippedTemplateFiles.map(f => `- ${f.filename}`).join('\n')}\n`;
      msg += `Tambah --force-template saat confirm jika ingin menimpa & backup .bak.\n`;
    }
    if (hasPkg) msg += `\nCatatan: package.json ikut berubah.\n`;
    msg += `\nKonfirmasi berlaku 2 menit:\n`;
    msg += `- ${prefix + command} confirm (update semua)\n`;
    msg += `- ${prefix + command} confirm 1,2 (pilih nomor)\n`;
    if (skippedTemplateFiles.length > 0) {
      msg += `- ${prefix + command} confirm --force-template (termasuk timpa template)\n`;
    }
    msg += `- ${prefix + command} cancel (batal)`;

    return m.reply(msg);
  } catch (err) {
    console.error('[updatebot]', err);
    return m.reply(`❌ Gagal mengecek update:\n${err.message}`);
  }
}

module.exports = {
  command: 'updatebot',
  aliases: ['cekupdate'],
  category: 'OWNER',
  async execute(ctx) {
    const { lenwy, m, args, isCreator, mess } = ctx;
    if (!isCreator) return m.reply(mess.owner);

    const react = (emoji) => lenwy.sendMessage(m.chat, { react: { text: emoji, key: m.key } });
    const senderKey = m.sender;
    const sub = (args[0] || '').toLowerCase();

    if (sub === 'cancel') {
      return react(pendingUpdates.delete(senderKey) ? '✅' : '❌');
    }
    if (sub === 'confirm') {
      return handleConfirmUpdate(ctx, react, senderKey);
    }
    return handleCheckPreview(ctx, react, senderKey, getUpdaterConfig());
  },
};
