const FORMAT_MSG =
  '*Format:* cwr <total match> <winrate saat ini> <target winrate>\n' +
  'Contoh: cwr 1200 67% 89%';

module.exports = {
  command: 'cwr',
  category: 'TOOLS',
  async execute(ctx) {
    const { m, text } = ctx;

    if (!text) return m.reply(FORMAT_MSG);

    const parts = text.trim().split(/\s+/);
    if (parts.length !== 3) return m.reply(FORMAT_MSG);

    const tMatch = parseFloat(parts[0]);
    const tWr = parseFloat(parts[1].replace('%', ''));
    const wrReq = parseFloat(parts[2].replace('%', ''));

    if (!Number.isFinite(tMatch) || !Number.isFinite(tWr) || !Number.isFinite(wrReq)) {
      return m.reply('Pastikan semua input berupa angka.');
    }
    if (tMatch <= 0) {
      return m.reply('Total pertandingan harus lebih dari 0.');
    }
    if (tWr < 0 || tWr > 100 || wrReq <= 0 || wrReq >= 100) {
      return m.reply('Winrate saat ini harus 0-100% dan target winrate harus di bawah 100%.');
    }
    if (wrReq <= tWr) {
      return m.reply(`Target winrate (${wrReq}%) harus lebih besar dari winrate saat ini (${tWr}%).`);
    }

    const tLose = (tMatch * (100 - tWr)) / 100;
    const totalMatchNeeded = tLose * (100 / (100 - wrReq));
    const neededWins = Math.ceil(totalMatchNeeded - tMatch);

    const replyText =
      '*Winrate Calculator Mobile Legends*\n\n' +
      `Total Pertandingan: ${tMatch}\n` +
      `Winrate Saat Ini: ${tWr}%\n` +
      `Target Winrate: ${wrReq}%\n\n` +
      `Butuh *${neededWins}* pertandingan tanpa kalah untuk mencapai *${wrReq}%* winrate.`;

    return m.reply(replyText);
  },
};
