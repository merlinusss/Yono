const { parseMlId, getMlProfile, getMlTopupInfo } = require('../../library/mlRegi');

module.exports = {
  command: 'mlstalk',
  category: 'TOOLS',
  async execute(ctx) {
    const { m, q, command, prefix } = ctx;

    if (!q) {
      return m.reply(`Format: ${prefix + command} <id>(<zone>)\nContoh: ${prefix + command} 696964467(8770)`);
    }

    const parsed = parseMlId(q);
    if (!parsed) {
      return m.reply(`ID atau Zone tidak valid.\nContoh: ${prefix + command} 696964467(8770)`);
    }

    const { userId, zoneId } = parsed;
    const [profileRes, topupRes] = await Promise.allSettled([
      getMlProfile(userId, zoneId),
      getMlTopupInfo(userId, zoneId),
    ]);

    const profile = profileRes.status === 'fulfilled' ? profileRes.value : null;
    const topup = topupRes.status === 'fulfilled' ? topupRes.value : null;

    if (!profile && !topup) {
      const reason =
        profileRes.status === 'rejected'
          ? profileRes.reason?.message
          : 'Data akun tidak ditemukan';
      console.error('Gagal fetch mlstalk:', reason);
      return m.reply(`Gagal mengambil data MLBB (${reason || 'server error'}).`);
    }

    const nickname = profile?.nickname || '-';
    const region = profile?.country || '-';
    const flag = profile?.flag || '-';

    let topupText = '-';
    if (topup) {
      const dmEntries = Object.entries(topup.dmGanda || {});
      const bundleEntries = Object.entries(topup.bundles || {});
      if (dmEntries.length || bundleEntries.length) {
        const lines = [];
        for (const [pkg, status] of dmEntries) {
          lines.push(`- ${pkg} DM: ${status}`);
        }
        if (bundleEntries.length) {
          lines.push('', '*Bundles:*');
          for (const [pkg, status] of bundleEntries) {
            lines.push(`- ${pkg}: ${status}`);
          }
        }
        topupText = lines.join('\n');
      }
    }

    return m.reply(
      `*MLBB Stalk*\n` +
        `Username: ${nickname}\n` +
        `ID: ${userId}\n` +
        `ID Zone: ${zoneId}\n` +
        `Region: ${region} ${flag}\n\n` +
        `*First Recharge:*\n${topupText}`
    );
  },
};
