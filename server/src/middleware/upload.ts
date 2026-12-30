import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { env } from '../config/env';
import { ALLOWED_IMAGE_MIME_TYPES } from '../utils/constants';
import { AppError } from '../utils/errors';

export function ensureUploadDir(): void {
  if (!fs.existsSync(env.uploadDir)) {
    fs.mkdirSync(env.uploadDir, { recursive: true });
  }
}

const MIME_EXT_MAP: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureUploadDir();
    cb(null, env.uploadDir);
  },
  filename: (_req, file, cb) => {
    const ext = MIME_EXT_MAP[file.mimetype] || path.extname(file.originalname).toLowerCase() || '.jpg';
    const safeName = `${Date.now()}-${crypto.randomBytes(12).toString('hex')}${ext}`;
    cb(null, safeName);
  },
});

export const evidenceUpload = multer({
  storage,
  limits: {
    fileSize: env.maxFileSizeBytes,
    files: 5,
  },
  fileFilter: (_req, file, cb) => {
    const isAllowed = (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(file.mimetype);
    if (!isAllowed) {
      cb(
        new AppError(
          'Only JPEG, PNG, WebP, or GIF image files are allowed as evidence',
          400,
          'INVALID_FILE_TYPE'
        )
      );
      return;
    }
    const ext = path.extname(file.originalname).toLowerCase();
    const validExts = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];
    if (ext && !validExts.includes(ext)) {
      cb(new AppError('Invalid image file extension', 400, 'INVALID_FILE_EXT'));
      return;
    }
    cb(null, true);
  },
});

export function computeFileSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}
