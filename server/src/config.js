import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const configPath = path.join(__dirname, '..', 'config.json');

let fileConfig = {};
if (fs.existsSync(configPath)) {
  try {
    fileConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    console.log('[config] Loaded config.json');
  } catch (e) {
    console.warn('[config] Failed to parse config.json:', e.message);
  }
}

export const CONFIG = {
  HOST: fileConfig.HOST || process.env.HOST || '0.0.0.0',
  PORT: fileConfig.PORT || process.env.PORT || 3456,
  DB_PATH: fileConfig.DB_PATH || process.env.DB_PATH || path.join(__dirname, '..', 'data', 'apa7.db'),
  STORAGE_DIR: fileConfig.STORAGE_DIR || process.env.STORAGE_DIR || path.join(__dirname, '..', 'storage'),
  PARENT_PASSWORD: fileConfig.PARENT_PASSWORD || process.env.PARENT_PASSWORD || 'admin123',
  CHILD_TOKEN: fileConfig.CHILD_TOKEN || process.env.CHILD_TOKEN || 'child-apa7-token',
  DEPLOYED_URL: fileConfig.DEPLOYED_URL || process.env.DEPLOYED_URL || '',
  GOOGLE_CLIENT_ID: fileConfig.GOOGLE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || '',
  GOOGLE_CLIENT_SECRET: fileConfig.GOOGLE_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET || '',
  GOOGLE_ANDROID_CLIENT_ID: fileConfig.GOOGLE_ANDROID_CLIENT_ID || process.env.GOOGLE_ANDROID_CLIENT_ID || '',
};
