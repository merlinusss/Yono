/**
 * Menangani jawaban kuis dan game tebak-tebakan di chat.
 * Mengembalikan true jika pesan merupakan percobaan jawaban kuis.
 */
async function handleQuizAnswer({
  m,
  rawBody,
  bodyLower,
  isCmd,
  prefix,
  botNumber,
  games,
}) {
  if (m.key.fromMe || isCmd || !rawBody) return false;

  const {
    kuismath,
    tebakgambar,
    tebakkata,
    caklontong,
    caklontong_desk,
    tebakkalimat,
    tebaklirik,
    tebakangka,
  } = games;

  const senderKey = (m.sender || '').split('@')[0];
  const quizList = [
    {
      data: kuismath,
      key: kuismath[m.chat] !== undefined ? m.chat : senderKey,
      title: 'Kuis Matematika',
      replay: 'math',
      isNumberGame: true,
    },
    { data: tebakgambar, key: m.chat, title: 'Tebak Gambar', replay: 'tebak gambar' },
    { data: tebakkata, key: m.chat, title: 'Tebak Kata', replay: 'tebak kata' },
    {
      data: caklontong,
      key: m.chat,
      title: 'Tebak Lontong',
      replay: 'tebak lontong',
      extraDelete: () => delete caklontong_desk[m.chat],
    },
    { data: tebakkalimat, key: m.chat, title: 'Tebak Kalimat', replay: 'tebak kalimat' },
    { data: tebaklirik, key: m.chat, title: 'Tebak Lirik', replay: 'tebak lirik' },
    { data: tebakangka, key: m.chat, title: 'Tebak Angka', replay: 'tebak angka', isNumberGame: true },
  ];

  const isQuotingBot = Boolean(
    m.quoted && botNumber.includes((m.quoted.sender || '').replace(/[^0-9]/g, ''))
  );

  for (const { data, key, title, replay, extraDelete, isNumberGame } of quizList) {
    if (!key || data[key] === undefined) continue;

    if (isNumberGame) {
      if (!/^-?\d+$/.test(rawBody.trim())) continue;
      const userTebak = parseInt(rawBody.trim(), 10);
      const jawabanBenar = parseInt(data[key], 10);

      if (userTebak === jawabanBenar) {
        await m.reply(`*${title}*\nJawaban benar! Ketik *${prefix + replay}* jika ingin bermain lagi.`);
        delete data[key];
      } else if (title === 'Tebak Angka') {
        const clue = userTebak > jawabanBenar ? 'Angka terlalu besar' : 'Angka terlalu kecil';
        await m.reply(`❌ Salah! ${clue}.`);
      } else if (isQuotingBot) {
        await m.reply('❌ Jawaban salah!');
      }
      return true;
    }

    const jawaban = String(data[key]).toLowerCase().trim();
    if (bodyLower.trim() === jawaban) {
      const desk =
        title === 'Tebak Lontong' && caklontong_desk[key]
          ? `\nPenjelasan: ${caklontong_desk[key]}`
          : '';
      await m.reply(`*${title}*\nJawaban benar!${desk}\nKetik *${prefix + replay}* jika ingin bermain lagi.`);
      delete data[key];
      if (extraDelete) extraDelete();
      return true;
    }

    if (isQuotingBot) {
      await m.reply('❌ Jawaban salah!');
      return true;
    }
  }

  return false;
}

module.exports = { handleQuizAnswer };
