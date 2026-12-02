import fs from 'fs/promises';
import path from 'path';
import multer from 'multer';
import { v2 as cloudinary } from 'cloudinary';
import { HttpError } from '../middleware/error.js';
import {
  config,
  isCloudinarySignedConfigured,
  isCloudinaryUnsignedConfigured,
} from '../config.js';

if (isCloudinarySignedConfigured()) {
  cloudinary.config({
    cloud_name: config.cloudinary.cloudName,
    api_key: config.cloudinary.apiKey,
    api_secret: config.cloudinary.apiSecret,
  });
}

export const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      cb(new Error('Only image files are allowed'));
      return;
    }
    cb(null, true);
  },
});

async function uploadUnsignedCloudinary(file, cloudCfg, fetchImpl = globalThis.fetch) {
  const fd = new FormData();
  const blob = new Blob([file.buffer], { type: file.mimetype || 'image/jpeg' });
  fd.append('file', blob, file.originalname || 'student.jpg');
  fd.append('upload_preset', cloudCfg.uploadPreset);
  fd.append('folder', 'kalai-tuition/students');

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudCfg.cloudName)}/image/upload`;
  const res = await fetchImpl(endpoint, { method: 'POST', body: fd });
  const data = await res.json().catch(() => ({}));

  if (!res.ok || !data.secure_url) {
    throw new HttpError(
      502,
      data?.error?.message || `Cloudinary unsigned upload failed (HTTP ${res.status})`
    );
  }
  return data.secure_url;
}

export async function saveStudentPhoto(file, options = {}) {
  if (!file) return '';

  const cloudCfg = options.cloudinaryConfig || config.cloudinary;
  const isTestEnv =
    config.nodeEnv === 'test' ||
    process.env.NODE_ENV === 'test' ||
    process.execArgv.includes('--test');
  const allowRemote = options.forceRemote || !isTestEnv;
  const fetchImpl = options.fetchImpl || globalThis.fetch;

  if (allowRemote && isCloudinarySignedConfigured(cloudCfg)) {
    cloudinary.config({
      cloud_name: cloudCfg.cloudName,
      api_key: cloudCfg.apiKey,
      api_secret: cloudCfg.apiSecret,
    });
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: 'kalai-tuition/students',
          resource_type: 'image',
          transformation: [{ width: 600, height: 600, crop: 'limit', quality: 'auto' }],
        },
        (err, res) => {
          if (err) reject(new HttpError(502, err.message || 'Cloudinary upload failed'));
          else resolve(res);
        }
      );
      stream.end(file.buffer);
    });
    return result.secure_url;
  }

  if (allowRemote && isCloudinaryUnsignedConfigured(cloudCfg)) {
    return uploadUnsignedCloudinary(file, cloudCfg, fetchImpl);
  }

  const uploadsDir = options.uploadsDir || config.uploadsDir;
  await fs.mkdir(uploadsDir, { recursive: true });
  const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
  const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
  const filename = `student-${Date.now()}-${Math.random().toString(16).slice(2, 8)}${safeExt}`;
  await fs.writeFile(path.join(uploadsDir, filename), file.buffer);
  return `/uploads/${filename}`;
}
