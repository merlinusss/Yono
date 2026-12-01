const SETTINGS = {
  button: { key: 'button', label: 'Button / Interactive', defaultVal: true },
  onlyadmin: { key: 'onlyAdmin', label: 'Only Admin', defaultVal: false },
  welcome: { key: 'wlcm', label: 'Welcome', defaultVal: true },
  left: { key: 'left', label: 'Left', defaultVal: true },
  antilinktt: { key: 'antilinktt', label: 'Anti Link TikTok', defaultVal: false, needBotAdmin: true },
  antilinkyt: { key: 'antilinkyt', label: 'Anti Link YouTube', defaultVal: false, needBotAdmin: true },
  antiwame: { key: 'antiwame', label: 'Anti wa.me', defaultVal: false, needBotAdmin: true },
  antilink1: { key: 'antilink1', label: 'Anti Link (Delete)', defaultVal: false, needBotAdmin: true, refreshLink: true },
  antilink2: { key: 'antilink2', label: 'Anti Link (Kick)', defaultVal: false, needBotAdmin: true, refreshLink: true },
  antitoxic1: { key: 'antitoxic1', label: 'Anti Toxic (Warn)', defaultVal: false, needBotAdmin: true },
  antitoxic2: { key: 'antitoxic2', label: 'Anti Toxic (Kick)', defaultVal: false, needBotAdmin: true },
  antilinkgc1: { key: 'antilinkgc1', label: 'Anti Link GC (Delete)', defaultVal: false, needBotAdmin: true, refreshLink: true },
  antilinkgc2: { key: 'antilinkgc2', label: 'Anti Link GC (Kick)', defaultVal: false, needBotAdmin: true, refreshLink: true },
  antisw1: { key: 'antisw1', label: 'Anti SW (Delete)', defaultVal: false, needBotAdmin: true },
  antisw2: { key: 'antisw2', label: 'Anti SW (Kick)', defaultVal: false, needBotAdmin: true },
};

const ALIASES = {
  btn: 'button',
  wlcm: 'welcome',
};

module.exports = {
  command: 'setgc',
  aliases: ['settinggc', 'gcset'],
  category: 'GROUP',
  async execute(ctx) {
    const { lenwy, m, args, command, prefix, isAdmins, isCreator, isBotAdmins, groupName, mess, libs } = ctx;
    const { fs } = libs;

    if (!m.isGroup) return m.reply(mess.group);
    if (!isAdmins && !isCreator) return m.reply(mess.admin);

    const chats = (global.db.data.chats[m.chat] ??= {});
    const targetRaw = (args[0] || '').toLowerCase().trim();
    const mode = (args[1] || '').toLowerCase().trim();

    if (!targetRaw) {
      const lines = Object.entries(SETTINGS).map(([name, cfg]) => {
        const val = chats[cfg.key] ?? cfg.defaultVal;
        return `- *${name}* : ${val ? 'ON' : 'OFF'} (${cfg.label})`;
      });
      const text =
        `*PENGATURAN GRUP* (${groupName || 'Grup'})\n\n` +
        `${lines.join('\n')}\n\n` +
        `Cara ubah: *${prefix + command} <nama> on/off*\n` +
        `Contoh: *${prefix + command} button off*`;
      return m.reply(text);
    }

    const resolvedName = ALIASES[targetRaw] || targetRaw;
    const cfg = SETTINGS[resolvedName];
    if (!cfg) {
      return m.reply(`Pengaturan *${targetRaw}* tidak ditemukan.\nKetik *${prefix + command}* untuk lihat daftarnya.`);
    }

    if (mode !== 'on' && mode !== 'off') {
      return m.reply(`Cara pakai: *${prefix + command} ${resolvedName} on/off*`);
    }

    if (cfg.needBotAdmin && !isBotAdmins) {
      return m.reply(mess.botAdmin);
    }

    const isOn = mode === 'on';
    chats[cfg.key] = isOn;

    if (cfg.refreshLink) {
      try {
        const newLink = await lenwy.groupInviteCode(m.chat);
        chats.linkgc = `https://chat.whatsapp.com/${newLink}`;
      } catch (err) {
        console.error('[setgc] gagal ambil invite code:', err.message);
      }
    }

    fs.writeFileSync('./storage/database.json', JSON.stringify(global.db.data, null, 2));
    return m.reply(`Pengaturan *${resolvedName}* (${cfg.label}) berhasil diubah ke *${isOn ? 'ON' : 'OFF'}*.`);
  },
};
