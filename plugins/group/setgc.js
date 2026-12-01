const SETTINGS = {
  button: { type: 'bool', key: 'button', label: 'Button / Interactive', defaultVal: true },
  onlyadmin: { type: 'bool', key: 'onlyAdmin', label: 'Only Admin', defaultVal: false },
  welcome: { type: 'bool', key: 'wlcm', label: 'Welcome', defaultVal: true },
  left: { type: 'bool', key: 'left', label: 'Left', defaultVal: true },
  antilink: { type: 'level', key1: 'antilink1', key2: 'antilink2', label: 'Anti Link', refreshLink: true },
  antilinkgc: { type: 'level', key1: 'antilinkgc1', key2: 'antilinkgc2', label: 'Anti Link GC', refreshLink: true },
  antitoxic: { type: 'level', key1: 'antitoxic1', key2: 'antitoxic2', label: 'Anti Toxic' },
  antisw: { type: 'level', key1: 'antisw1', key2: 'antisw2', label: 'Anti SW' },
  antilinktt: { type: 'bool', key: 'antilinktt', label: 'Anti Link TikTok', defaultVal: false, needBotAdmin: true },
  antilinkyt: { type: 'bool', key: 'antilinkyt', label: 'Anti Link YouTube', defaultVal: false, needBotAdmin: true },
  antiwame: { type: 'bool', key: 'antiwame', label: 'Anti wa.me', defaultVal: false, needBotAdmin: true },
};

const ALIASES = {
  btn: 'button',
  wlcm: 'welcome',
};

function getSettingStatus(chats, cfg) {
  if (cfg.type === 'level') {
    if (chats[cfg.key2]) return 'KICK';
    if (chats[cfg.key1]) return 'DELETE';
    return 'OFF';
  }
  const val = chats[cfg.key] ?? cfg.defaultVal;
  return val ? 'ON' : 'OFF';
}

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
        const status = getSettingStatus(chats, cfg);
        const hint = cfg.type === 'level' ? ' [off/delete/kick]' : '';
        return `- *${name}* : ${status} (${cfg.label})${hint}`;
      });
      const text =
        `*PENGATURAN GRUP* (${groupName || 'Grup'})\n\n` +
        `${lines.join('\n')}\n\n` +
        `Cara ubah:\n` +
        `- *${prefix + command} <nama> on/off*\n` +
        `- *${prefix + command} antilink delete/kick/off*\n` +
        `Contoh: *${prefix + command} button off*`;
      return m.reply(text);
    }

    const resolvedName = ALIASES[targetRaw] || targetRaw;
    const cfg = SETTINGS[resolvedName];
    if (!cfg) {
      return m.reply(`Pengaturan *${targetRaw}* tidak ditemukan.\nKetik *${prefix + command}* untuk lihat daftarnya.`);
    }

    if (cfg.type === 'level') {
      const levelMap = {
        off: { v1: false, v2: false, text: 'OFF' },
        delete: { v1: true, v2: false, text: 'DELETE' },
        kick: { v1: false, v2: true, text: 'KICK' },
      };
      const chosen = levelMap[mode];
      if (!chosen) {
        return m.reply(`Cara pakai: *${prefix + command} ${resolvedName} off/delete/kick*`);
      }
      if (!isBotAdmins) return m.reply(mess.botAdmin);

      chats[cfg.key1] = chosen.v1;
      chats[cfg.key2] = chosen.v2;

      if (cfg.refreshLink) {
        try {
          const newLink = await lenwy.groupInviteCode(m.chat);
          chats.linkgc = `https://chat.whatsapp.com/${newLink}`;
        } catch (err) {
          console.error('[setgc] gagal ambil invite code:', err.message);
        }
      }

      fs.writeFileSync('./storage/database.json', JSON.stringify(global.db.data, null, 2));
      return m.reply(`Pengaturan *${resolvedName}* (${cfg.label}) berhasil diubah ke *${chosen.text}*.`);
    }

    if (mode !== 'on' && mode !== 'off') {
      return m.reply(`Cara pakai: *${prefix + command} ${resolvedName} on/off*`);
    }
    if (cfg.needBotAdmin && !isBotAdmins) return m.reply(mess.botAdmin);

    const isOn = mode === 'on';
    chats[cfg.key] = isOn;

    fs.writeFileSync('./storage/database.json', JSON.stringify(global.db.data, null, 2));
    return m.reply(`Pengaturan *${resolvedName}* (${cfg.label}) berhasil diubah ke *${isOn ? 'ON' : 'OFF'}*.`);
  },
};
