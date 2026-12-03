import dotenv from 'dotenv';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(serverRoot, '..');
const isVercel = Boolean(process.env.VERCEL);

dotenv.config({ path: path.join(repoRoot, '.env') });
dotenv.config({ path: path.join(serverRoot, '.env') });

const defaultLocalDb = isVercel
  ? path.join(os.tmpdir(), 'kalai-db.json')
  : path.join(serverRoot, 'data', 'kalai-db.json');
const resolvedLocalDb = process.env.LOCAL_DB_PATH
  ? path.resolve(repoRoot, process.env.LOCAL_DB_PATH)
  : defaultLocalDb;

export const config = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET || 'kalai-dev-access-secret-change-in-prod',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'kalai-dev-refresh-secret-change-in-prod',
  jwtAccessExpires: process.env.JWT_ACCESS_EXPIRES || '30m',
  jwtRefreshExpires: process.env.JWT_REFRESH_EXPIRES || '7d',
  storageDriver: (process.env.STORAGE_DRIVER || 'local').toLowerCase(),
  localDbPath:
    isVercel && !resolvedLocalDb.startsWith(os.tmpdir() + path.sep)
      ? defaultLocalDb
      : resolvedLocalDb,
  uploadsDir: isVercel
    ? path.join(os.tmpdir(), 'kalai-uploads')
    : path.join(serverRoot, 'uploads'),
  googleSheets: {
    spreadsheetId: process.env.GOOGLE_SHEETS_ID || '',
    clientEmail: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '',
    privateKey: (process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
    appsScriptUrl: process.env.GOOGLE_APPS_SCRIPT_URL || '',
    appsScriptSecret: process.env.GOOGLE_APPS_SCRIPT_SECRET || '',
  },
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    uploadPreset: process.env.CLOUDINARY_UPLOAD_PRESET || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },
};

export function isCloudinarySignedConfigured(cfg = config.cloudinary) {
  return Boolean(cfg.cloudName && cfg.apiKey && cfg.apiSecret);
}

export function isCloudinaryUnsignedConfigured(cfg = config.cloudinary) {
  return Boolean(cfg.cloudName && cfg.uploadPreset);
}

export function isCloudinaryConfigured(cfg = config.cloudinary) {
  return isCloudinarySignedConfigured(cfg) || isCloudinaryUnsignedConfigured(cfg);
}

export function isAppsScriptConfigured(cfg = config.googleSheets) {
  return Boolean(cfg.appsScriptUrl);
}

export function isSheetsConfigured(cfg = config.googleSheets) {
  return Boolean(cfg.spreadsheetId && cfg.clientEmail && cfg.privateKey);
}
