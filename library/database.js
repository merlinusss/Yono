const fs = require('fs');
const path = require('path');

const DB_PATH = path.resolve(__dirname, '..', 'storage', 'database.json');
const DEFAULT_DB = {
  users: {},
  chats: {},
  game: {},
  database: {},
  settings: {},
  setting: {},
  others: {},
  sticker: {},
};

let lastSavedDb = '';
let autoSaveTimer = null;

function initDatabase() {
  global.db = {
    data: null,
    async read() {
      try {
        if (fs.existsSync(DB_PATH)) {
          const raw = fs.readFileSync(DB_PATH, 'utf8');
          lastSavedDb = raw;
          this.data = { ...DEFAULT_DB, ...(JSON.parse(raw) || {}) };
        } else {
          this.data = { ...DEFAULT_DB };
        }
      } catch {
        this.data = { ...DEFAULT_DB };
      }
    },
    async write() {
      if (!this.data) return;
      const serialized = JSON.stringify(this.data, null, 2);
      if (serialized === lastSavedDb) return;
      lastSavedDb = serialized;
      fs.writeFileSync(DB_PATH, serialized, 'utf8');
    },
  };

  global.DATABASE = global.db;
  global.loadDatabase = async function loadDatabase() {
    if (global.db.data !== null) return global.db.data;
    await global.db.read();
    return global.db.data;
  };

  global.loadDatabase();

  if (!autoSaveTimer) {
    autoSaveTimer = setInterval(() => {
      global.db.write().catch(() => {});
    }, 2 * 60 * 1000);
  }

  return global.db;
}

module.exports = { initDatabase };
