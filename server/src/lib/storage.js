import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';

export const UPLOAD_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../uploads');

/** Allowed raster image types, verified by magic bytes rather than trusting the client's MIME type. */
const SIGNATURES = [
  { ext: 'jpg', mime: 'image/jpeg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: 'png', mime: 'image/png', test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { ext: 'webp', mime: 'image/webp', test: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' },
];

export function detectImageType(buffer) {
  return SIGNATURES.find((s) => buffer.length > 12 && s.test(buffer)) || null;
}

/**
 * Storage drivers share one interface: save(buffer, ext) -> public URL.
 * Add an object-storage driver (S3, R2, GCS...) here for production.
 */
const drivers = {
  local: {
    async save(buffer, ext) {
      const now = new Date();
      const sub = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
      const dir = path.join(UPLOAD_DIR, sub);
      await fs.mkdir(dir, { recursive: true });
      const name = `${crypto.randomBytes(12).toString('hex')}.${ext}`;
      await fs.writeFile(path.join(dir, name), buffer);
      return `${config.storage.publicPath}/${sub}/${name}`;
    },
  },
};

export async function saveImage(buffer) {
  const type = detectImageType(buffer);
  if (!type) {
    const err = new Error('Only JPEG, PNG or WebP images are allowed.');
    err.status = 400;
    throw err;
  }
  const driver = drivers[config.storage.driver];
  if (!driver) throw new Error(`Unknown storage driver: ${config.storage.driver}`);
  return driver.save(buffer, type.ext);
}
