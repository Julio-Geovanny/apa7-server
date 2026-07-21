import initSqlJs from 'sql.js';
import fs from 'fs';
import path from 'path';
import { CONFIG } from '../config.js';

const dbDir = path.dirname(CONFIG.DB_PATH);
if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });

let db = null;
const SQL = await initSqlJs({
  locateFile: file => path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', file)
});

function getDb() {
  if (db) return db;

  if (fs.existsSync(CONFIG.DB_PATH)) {
    const buffer = fs.readFileSync(CONFIG.DB_PATH);
    db = new SQL.Database(buffer);
  } else {
    db = new SQL.Database();
  }

  db.run('PRAGMA journal_mode=WAL');
  initSchema();
  return db;
}

function initSchema() {
  db.run(`
    CREATE TABLE IF NOT EXISTS devices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      token TEXT UNIQUE,
      last_seen DATETIME,
      battery_level INTEGER,
      is_online INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS screenshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id INTEGER REFERENCES devices(id),
      image_path TEXT,
      captured_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS camera_captures (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id INTEGER REFERENCES devices(id),
      image_path TEXT,
      is_front_camera INTEGER DEFAULT 0,
      captured_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS files (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id INTEGER REFERENCES devices(id),
      file_path TEXT,
      file_name TEXT,
      file_size INTEGER,
      mime_type TEXT,
      synced_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS gallery_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id INTEGER REFERENCES devices(id),
      original_path TEXT,
      file_name TEXT,
      file_size INTEGER,
      mime_type TEXT,
      thumbnail_path TEXT,
      synced_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);
  saveDb();
}

function saveDb() {
  const data = db.export();
  const buffer = Buffer.from(data);
  const tempPath = CONFIG.DB_PATH + '.tmp';
  fs.writeFileSync(tempPath, buffer);
  fs.renameSync(tempPath, CONFIG.DB_PATH);
}

const dbWrapper = {
  prepare(sql) {
    const stmt = getDb().prepare(sql);
    return {
      run(...params) {
        if (params.length > 0) {
          stmt.bind(params);
        }
        stmt.step();
        stmt.free();
        saveDb();
      },
      get(...params) {
        if (params.length > 0) {
          stmt.bind(params);
        }
        if (stmt.step()) {
          const result = stmt.getAsObject();
          stmt.free();
          return result;
        }
        stmt.free();
        return undefined;
      },
      all(...params) {
        if (params.length > 0) {
          stmt.bind(params);
        }
        const results = [];
        while (stmt.step()) {
          results.push(stmt.getAsObject());
        }
        stmt.free();
        return results;
      }
    };
  },
  run(sql, params) {
    getDb().run(sql, params);
    saveDb();
  },
  exec(sql) {
    return getDb().exec(sql);
  },
  close() {
    if (db) {
      saveDb();
      db.close();
      db = null;
    }
  }
};

export default dbWrapper;
