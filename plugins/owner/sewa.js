const SEWA_IMAGE_PATHS = [
  './storage/data/image/fotosewa.jpg',
  './storage/data/image/fotosewa.png',
  './storage/data/image/fotosewa.webp',
];

function buildSewaCard(proto, imageMessage, bodyText, adminText) {
  return {
    body: proto.Message.InteractiveMessage.Body.fromObject({ text: bodyText }),
    footer: proto.Message.InteractiveMessage.Footer.fromObject({ text: 'Klik Admin Dibawah Ya' }),
    header: proto.Message.InteractiveMessage.Header.fromObject({
      hasMediaAttachment: true,
      imageMessage,
    }),
    nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.fromObject({
      buttons: [
        {
          name: 'cta_url',
          buttonParamsJson: JSON.stringify({
            display_text: `Admin - ${global.ownername}`,
            url: `https://api.whatsapp.com/send/?phone=${global.owner}&text=${adminText}&type=phone_number&app_absent=0`,
          }),
        },
        {
          name: 'cta_url',
          buttonParamsJson: JSON.stringify({
            display_text: `Developer - ${global.developername}`,
            url: `https://api.whatsapp.com/send/?phone=${global.developer}&text=%0AHaii+${global.developername}%0AAda+Yang+Bug+Nih&type=phone_number&app_absent=0`,
          }),
        },
      ],
    }),
  };
}

module.exports = {
  command: 'sewa',
  category: 'OWNER',
  async execute(ctx) {
    const { lenwy, m, prefix, libs } = ctx;
    const { generateWAMessageFromContent, proto, generateWAMessageContent, fs } = libs;

    const imagePath = SEWA_IMAGE_PATHS.find(p => fs.existsSync(p));
    if (!imagePath) {
      return m.reply(`Foto tidak tersedia, kamu harus ${prefix}setppsewa terlebih dahulu`);
    }

    const { imageMessage } = await generateWAMessageContent(
      { image: { url: imagePath } },
      { upload: lenwy.waUploadToServer }
    );

    const tekssewa = global.text_sewa || ` /) /) \n („• ֊ •„) \n╭───̇─∪─∪──̇──┈◯\n│❛ SEWA BOT ${global.botname} ˚\n│\n│1 вυℓαη : 𝖱𝗉 5.000\n│2 вυℓαη : 𝖱𝗉 10.000\n│𝟥 вυℓαη : 𝖱𝗉 15.000\n│𝟦 вυℓαη : 𝖱𝗉 18.000\n│𝟧 вυℓαη : 𝖱𝗉 21.000\n╰───────────✧✧✧`;
    const teksppj = global.text_ppj || '\n\n ╭─────────────❍\n │ ʚ˚̣̣̣͙ɞ・𝙥𝙚𝙧𝙥𝙖𝙣𝙟𝙖𝙣𝙜・ \n │\n │1 вυℓαη : 𝖱𝗉 5.000\n │𝟤 вυℓαη : 𝖱𝗉 10.000\n │𝟥 вυℓαη : 𝖱𝗉 15.000\n │ρєямαηєη : 𝖱𝗉 60.000\n │Tidak Ada,\n │Yang Abadi Tuan\n ╰─────────────❍';

    const cards = [
      buildSewaCard(proto, imageMessage, tekssewa, `Haii+${global.ownername}%0ANak+Nyewa`),
      buildSewaCard(proto, imageMessage, teksppj, `Haii+${global.ownername}%0ANak+Perpanjang`),
    ];

    const bot = generateWAMessageFromContent(m.chat, {
      viewOnceMessage: {
        message: {
          interactiveMessage: proto.Message.InteractiveMessage.fromObject({
            body: proto.Message.InteractiveMessage.Body.create({ text: 'Berikut Daftarnya' }),
            footer: proto.Message.InteractiveMessage.Footer.create({ text: `> ${global.botname}` }),
            header: proto.Message.InteractiveMessage.Header.create({ hasMediaAttachment: false }),
            carouselMessage: proto.Message.InteractiveMessage.CarouselMessage.fromObject({ cards }),
          }),
        },
      },
    }, { quoted: m });

    await lenwy.relayMessage(m.chat, bot.message, { messageId: bot.key.id });
  },
};
