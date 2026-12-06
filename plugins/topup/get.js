const ALIAS_MAP = {
  ml: 'mobile legends',
  mli: 'mobile legends indonesia',
  mlg: 'mobile legends global',
  mlm: 'mobile legends membership',
  ff: 'free fire',
  pb: 'point blank',
  pubg: 'pubg mobile',
  tsel: 'telkomsel',
  tselpulsa: 'telkomsel',
  isat: 'indosat',
  byu: 'by.u',
};

const MAX_DIRECT_CATEGORY_ITEMS = 20;
const MAX_DIRECT_MULTI_CAT_ITEMS = 25;
const MAX_SINGLE_BRAND_ITEMS = 60;
const MAX_KEYWORD_RESULTS = 25;

function normalizeQuery(str) {
  const cleaned = String(str || '').toLowerCase().trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  if (ALIAS_MAP[cleaned]) return ALIAS_MAP[cleaned];

  const parts = cleaned.split(' ');
  if (parts.length > 1 && ALIAS_MAP[parts[0]]) {
    return `${ALIAS_MAP[parts[0]]} ${parts.slice(1).join(' ')}`;
  }
  return cleaned;
}

function getTypeLabel(product) {
  const type = String(product.type || 'Umum').trim();
  return type || 'Umum';
}

function getBrandTypeKey(product) {
  const brand = String(product.brand || '').toLowerCase().trim();
  const type = getTypeLabel(product).toLowerCase();
  return type !== 'umum' ? `${brand} ${type}` : brand;
}

const CATALOG_HEADER =
  `.  ׅ  ⢀⣤⣤             \n` +
  ` ⢀⣾⠛⣿⠁  𝗉𝖾𝖺𝖼𝖾   𝗈𝖿    𝗁𝖾𝖺𝗏𝖾𝗇;  🌙    \n` +
  ` ⣾⠇  ⣿⡀    ꣑୧  ּ ִֶָ   𝖻𝖾 𝗅𝗂𝗄𝖾 𝗍𝗁𝖾 𝗆𝗈𝗈𝗇       \n` +
  ` ⣿⡄   ⠘⢷⣤⣀⣀⣀⣠⣦  ┈──────┈     \n` +
  ` ⠘⢿⣄    ⠉⠉⠉⣩⡿⠃ 𝗂𝗇𝗌𝗉𝗂𝗋𝗂𝗇𝗀  𝗉𝖾𝗈𝗉𝗅𝖾  𝖾𝗏𝖾𝗇\n` +
  `    ⠙⠻⠷⠶⠶⠶⠟  𝗐𝗁𝖾𝗇 𝗒𝗈𝗎 𝖺𝗋𝖾 𝗌𝗈 𝖿𝖺𝗋 ±\n`;

const CATALOG_FOOTER =
  `\n\nㅤ    𝖼⃘𐑋±  𝟨𝟨'𝗌   𝗌𝗂𝗅𝖾𝗇𝖼𝖾   🌙.   𝗅𝗂𝗀𝗁𝗍 !\n` +
  `ㅤ        🏛   𝗇𝗈𝗍𝖾𝗌   ¿?   𝗅𝗂𝗍𝖾𝗋𝖺𝖼𝗒  ¡!\n` +
  `ㅤ   ⓘ.  𝗉𝗈𝗐𝖾𝗋𝖾𝖽 𝖻𝗒 𝗒𝗈𝗎𝗋 𝖻𝗈𝗍`;

const PRICELIST_HEADER =
  `⠀⠀⠀⢸⣦⡀⠀⠀⠀⠀⢀⡄ \n` +
  `⠀⠀⠀⢸⣏⠻⣶⣤⡶⢾⡿⠁ 𝗅𝗂𝗍𝗍𝗅𝖾 𝗌𝗍𝖺𝗋𝗌 𝗐𝗂𝗍𝗁 𝖽𝗋𝖾𝖺𝗆𝗌\n` +
  `⠀⠀⣀⣼⠷⠀⠀⠁⢀⣿⠃⠀╰     ⁺ִ 💫.    ╮  𝖳𝗁𝖾 𝗌𝗍𝖺𝗋𝗌 .\n` +
  `⠴⣾⣯⣅⣀⠀⠀⠀⠈⢻⣦⡀ 𝖽𝗈𝗇𝗍 𝖼𝗈𝗆𝗉𝖾𝗍𝖾 𝖿𝗈𝗋\n` +
  `⠀⠀⠀⠉⢻⡇⣤⣾⣿⣷⣿⣿⡄ 𝖺𝗍𝗍𝖾𝗇𝗍𝗂𝗈𝗇, 𝗍𝗁𝖾𝗒 𝗃𝗎𝗌𝗍 \n` +
  `⠀⠀⠀⠀⠸⣿⡿⠏ 𝗌𝗁𝗂𝗇𝖾 𝗂𝗇 𝗍𝗁𝖾𝗂𝗋 𝗈𝗐𝗇 𝗐𝖺𝗒. !! ‹𝟹  \n` +
  `⠀⠀⠀⠀⠀⠟⠁┈─────┈ 𝖼𝗁𝖾𝖼𝗄 𝗒𝗈𝗎𝗋 𝗉𝗋𝗂𝖼𝖾𝗅𝗂𝗌𝗍 ¡!\n\n`;

function formatProductLine(product, { isDetailMode, userRole, config, formatSaldo, calcAllRolePrices, calcRolePrice }) {
  const statusIcon = product.seller_product_status && product.buyer_product_status ? '✅' : '⛔';
  const basePrice = Number(product.price || 0);

  if (isDetailMode) {
    const prices = calcAllRolePrices(basePrice, config);
    const roles = global.settings?.roles || {};
    return (
      `ㅤ╭⫍🏛 ╮${product.product_name}\n` +
      `ㅤ.. 𖹭 ╯ Kode produk ⦂ ${product.buyer_sku_code}\n` +
      `ㅤ╰ 𖹭..  Status ⦂ ${statusIcon}\n` +
      `ㅤ.. 𖹭 ╯ Harga ${roles.role2 || 'Silver'} ⦂ ${formatSaldo(prices.role2)}\n` +
      `ㅤ╰ 𖹭..  Harga ${roles.role1 || 'Bronze'} ⦂ ${formatSaldo(prices.role1)}\n` +
      `ㅤ.. 𖹭 ╯ Harga ${roles.role3 || 'Gold'} ⦂ ${formatSaldo(prices.role3)}`
    );
  }

  const price = calcRolePrice(basePrice, userRole, config);
  return (
    `ㅤ╭⫍🏛 ╮${product.product_name}\n` +
    `ㅤ.. 𖹭 ╯ Kode produk ⦂ ${product.buyer_sku_code}\n` +
    `ㅤ╰ 𖹭..  Status ⦂ ${statusIcon}\n` +
    `ㅤ.. 𖹭 ╯ Harga ⦂ ${formatSaldo(price)}`
  );
}

function renderProductsGrouped(products, opts) {
  const groups = new Map();
  for (const p of products) {
    const type = getTypeLabel(p);
    const groupKey = type !== 'Umum' ? `${p.category} — ${p.brand} (${type})` : `${p.category} — ${p.brand}`;
    if (!groups.has(groupKey)) groups.set(groupKey, []);
    groups.get(groupKey).push(p);
  }

  const sections = [];
  for (const [title, items] of groups.entries()) {
    items.sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
    const lines = items.map(p => formatProductLine(p, opts)).join('\n\n');
    sections.push(`*${title.toUpperCase()}* (${items.length})\n${lines}`);
  }
  return sections.join('\n\n');
}

function buildCategoryBrandSummary(products) {
  const byBrandType = new Map();
  for (const p of products) {
    const key = getBrandTypeKey(p);
    byBrandType.set(key, (byBrandType.get(key) || 0) + 1);
  }
  return [...byBrandType.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, count]) => `• ${name} (${count})`)
    .join('\n');
}

module.exports = {
  command: 'get',
  aliases: ['detail'],
  category: 'TOPUP',
  async execute(ctx) {
    const { lenwy, m, text, command, prefix, isGcTopup, libs } = ctx;
    const { cekLayananDigiPrabayar, formatSaldo, topupHelper } = libs;
    const {
      readBuyers,
      findBuyerIndex,
      readConfig,
      getRoleName,
      calcRolePrice,
      calcAllRolePrices,
    } = topupHelper;

    if (!isGcTopup) return m.reply('Group ini tidak terdaftar di group Topup.');

    const users = readBuyers();
    const userIdx = findBuyerIndex(users, m.sender);
    if (userIdx === -1) return m.reply(`Ketik ${prefix}daftar terlebih dahulu.`);

    const responseDigi = await cekLayananDigiPrabayar();
    const allProducts = Array.isArray(responseDigi?.data) ? responseDigi.data : [];
    if (allProducts.length === 0) return m.reply('Data produk sedang tidak tersedia.');

    const userRole = String(users[userIdx].role || '1');
    const config = readConfig();
    const isDetailMode = command === 'detail' || command === 'daftarharga';
    const formatOpts = { isDetailMode, userRole, config, formatSaldo, calcAllRolePrices, calcRolePrice };

    const categoryMap = new Map();
    for (const p of allProducts) {
      const cat = String(p.category || 'Lainnya').trim();
      const catKey = cat.toLowerCase();
      if (!categoryMap.has(catKey)) categoryMap.set(catKey, { name: cat, items: [] });
      categoryMap.get(catKey).items.push(p);
    }

    const rawInput = String(text || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!rawInput) {
      const catLines = [...categoryMap.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, cat]) => {
          const brands = [...new Set(cat.items.map(getBrandTypeKey))].sort();
          const brandRows = brands.map(b => ` ㅤ ㅤ╎ 𑣿 ⤾ ׂ ${b}`).join('\n');
          return (
            `\n ㅤ ㅤ ┈─────┈  ${cat.name}\n` +
            ` ㅤ ㅤ╰     ⁺ִ 🏛.    ╮\n` +
            `${brandRows}\n` +
            `ㅤㅤㅤㅤ• ──────── ╯`
          );
        })
        .join('\n');

      return lenwy.sendMessage(
        m.chat,
        {
          text:
            `${CATALOG_HEADER}${catLines}${CATALOG_FOOTER}\n\n` +
            `Role Anda: ${getRoleName(userRole)}\n` +
            `Contoh: *${prefix}get ml* | *${prefix}get data* | *${prefix}get data by.u*`,
        },
        { quoted: m }
      );
    }

    const sortedCategoryKeys = [...categoryMap.keys()].sort((a, b) => b.length - a.length);
    const matchedCatKey = sortedCategoryKeys.find(
      catKey => rawInput === catKey || rawInput.startsWith(`${catKey} `)
    );

    if (matchedCatKey) {
      const catObj = categoryMap.get(matchedCatKey);
      const subRaw = rawInput.slice(matchedCatKey.length).trim();

      if (!subRaw) {
        if (catObj.items.length <= MAX_DIRECT_CATEGORY_ITEMS) {
          const body = renderProductsGrouped(catObj.items, formatOpts);
          return lenwy.sendMessage(
            m.chat,
            {
              text:
                `${PRICELIST_HEADER}*KATEGORI ${catObj.name.toUpperCase()}* (${catObj.items.length} produk)\n` +
                `Role: ${getRoleName(userRole)}\n\n${body}`,
              mentions: [m.sender],
            },
            { quoted: m }
          );
        }

        return lenwy.sendMessage(
          m.chat,
          {
            text:
              `*KATEGORI ${catObj.name.toUpperCase()}* (${catObj.items.length} produk)\n` +
              `Pilih brand/varian:\n\n${buildCategoryBrandSummary(catObj.items)}\n\n` +
              `Ketik: *${prefix + command} ${matchedCatKey} <nama>*`,
          },
          { quoted: m }
        );
      }

      const subQuery = normalizeQuery(subRaw);
      let matched = catObj.items.filter(
        p => getTypeLabel(p).toLowerCase() !== 'umum' && getBrandTypeKey(p) === subQuery
      );
      let extraVariantsHint = '';

      if (matched.length === 0) {
        const brandOnly = catObj.items.filter(p => p.brand.toLowerCase() === subQuery);
        if (brandOnly.length > MAX_SINGLE_BRAND_ITEMS) {
          const umumOnly = brandOnly.filter(p => getTypeLabel(p).toLowerCase() === 'umum');
          matched = umumOnly.length > 0 ? umumOnly : brandOnly.slice(0, MAX_SINGLE_BRAND_ITEMS);
          const otherTypes = [...new Set(brandOnly.map(p => getTypeLabel(p).toLowerCase()))]
            .filter(t => t !== 'umum')
            .map(t => `${prefix + command} ${matchedCatKey} ${subQuery} ${t}`);
          if (otherTypes.length > 0) {
            extraVariantsHint = `\n\nVarian lain:\n• ${otherTypes.join('\n• ')}`;
          }
        } else {
          matched = brandOnly;
        }
      }

      if (matched.length === 0) {
        matched = catObj.items.filter(
          p =>
            p.product_name.toLowerCase().includes(subQuery) ||
            p.buyer_sku_code.toLowerCase().includes(subQuery) ||
            getBrandTypeKey(p).includes(subQuery)
        );
      }

      if (matched.length === 0) {
        return m.reply(`❌ Produk "${subRaw}" tidak ditemukan di kategori *${catObj.name}*.`);
      }

      const clipped = matched.slice(0, MAX_SINGLE_BRAND_ITEMS);
      const body = renderProductsGrouped(clipped, formatOpts);
      const clipNote = matched.length > clipped.length ? `\n\n_(Menampilkan ${clipped.length} dari ${matched.length} produk)_` : '';
      return lenwy.sendMessage(
        m.chat,
        { text: `${PRICELIST_HEADER}Role: ${getRoleName(userRole)}\n\n${body}${extraVariantsHint}${clipNote}`, mentions: [m.sender] },
        { quoted: m }
      );
    }

    const query = normalizeQuery(rawInput);
    let exactMatches = allProducts.filter(
      p => getTypeLabel(p).toLowerCase() !== 'umum' && getBrandTypeKey(p) === query
    );
    let extraVariantsHint = '';

    if (exactMatches.length === 0) {
      const brandMatches = allProducts.filter(p => p.brand.toLowerCase() === query);
      if (brandMatches.length > MAX_SINGLE_BRAND_ITEMS) {
        const umumOnly = brandMatches.filter(p => getTypeLabel(p).toLowerCase() === 'umum');
        exactMatches = umumOnly.length > 0 ? umumOnly : brandMatches.slice(0, MAX_SINGLE_BRAND_ITEMS);
        const otherTypes = [...new Set(brandMatches.map(p => getTypeLabel(p).toLowerCase()))]
          .filter(t => t !== 'umum')
          .map(t => `${prefix + command} ${query} ${t}`);
        if (otherTypes.length > 0) {
          extraVariantsHint = `\n\nVarian lain:\n• ${otherTypes.join('\n• ')}`;
        }
      } else {
        exactMatches = brandMatches;
      }
    }

    if (exactMatches.length > 0) {
      const matchedCategories = [...new Set(exactMatches.map(p => p.category))];
      if (matchedCategories.length > 1 && exactMatches.length > MAX_DIRECT_MULTI_CAT_ITEMS) {
        const choices = matchedCategories.map(c => `• ${prefix + command} ${c.toLowerCase()} ${rawInput}`).join('\n');
        return m.reply(
          `Brand *${query.toUpperCase()}* ada di beberapa kategori.\nPilih kategori:\n${choices}`
        );
      }

      const splitHint =
        matchedCategories.length > 1
          ? `\n\nFilter khusus kategori:\n` +
            matchedCategories.map(c => `• ${prefix + command} ${c.toLowerCase()} ${rawInput}`).join('\n')
          : '';
      const body = renderProductsGrouped(exactMatches, formatOpts);
      return lenwy.sendMessage(
        m.chat,
        { text: `${PRICELIST_HEADER}Role: ${getRoleName(userRole)}\n\n${body}${extraVariantsHint}${splitHint}`, mentions: [m.sender] },
        { quoted: m }
      );
    }

    const keywordMatches = allProducts.filter(
      p =>
        p.product_name.toLowerCase().includes(query) ||
        p.buyer_sku_code.toLowerCase().includes(query) ||
        getBrandTypeKey(p).includes(query)
    );

    if (keywordMatches.length === 0) {
      return m.reply(`❌ Produk atau kategori "${text}" tidak ditemukan. Ketik *${prefix}get* untuk melihat daftar.`);
    }

    const limited = keywordMatches.slice(0, MAX_KEYWORD_RESULTS);
    const body = renderProductsGrouped(limited, formatOpts);
    const moreNote =
      keywordMatches.length > limited.length
        ? `\n\n_(Menampilkan ${limited.length} dari ${keywordMatches.length} hasil, ketik lebih spesifik)_`
        : '';
    return lenwy.sendMessage(
      m.chat,
      { text: `${PRICELIST_HEADER}Hasil pencarian "${text}" (Role: ${getRoleName(userRole)})\n\n${body}${moreNote}`, mentions: [m.sender] },
      { quoted: m }
    );
  },
};
