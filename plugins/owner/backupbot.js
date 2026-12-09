const { runBackup } = require('../../library/backup');

module.exports = {
  command: 'backupbot',
  aliases: ['botbackup'],
  category: 'OWNER',
  async execute({ lenwy, m, text, isAdmins, isCreator }) {
    if (!isAdmins && !isCreator) return m.reply('Khusus admin dan owner.');

    const arg = String(text || '').trim().toLowerCase();
    const includeSession = !['nosession', 'no-session', 'lite'].includes(arg);

    try {
      const result = await runBackup(lenwy, {
        includeSession,
        quoted: m,
        onTrashCleaned: async (deleted) => {
          const list = deleted.map((f, i) => `${i + 1}. ${f}`).join('\n');
          await m.reply(`Terdeteksi dan dihapus ${deleted.length} file sampah:\n\n${list}`);
        },
      });

      const modeLabel = includeSession ? 'full' : 'tanpa session';
      await m.reply(`Backup (${modeLabel}, ${result.targetCount} item) berhasil dikirim ke owner.`);
    } catch (err) {
      console.error('Gagal backup:', err);
      await m.reply(`Gagal membuat backup: ${err.message || err}`);
    }
  },
};
