import { mkdir, writeFile, readFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import type { StorageProvider } from './index';

const BASE_DIR = join(process.cwd(), '.data', 'storage');

export class LocalStorageProvider implements StorageProvider {
  async put(key: string, data: Buffer): Promise<void> {
    const path = join(BASE_DIR, key);
    const dir = path.substring(0, path.lastIndexOf('/'));
    await mkdir(dir, { recursive: true });
    await writeFile(path, data);
  }

  async get(key: string): Promise<Buffer> {
    const path = join(BASE_DIR, key);
    return readFile(path);
  }

  async getSignedUrl(key: string, _ttlSeconds: number): Promise<string> {
    // Local dev: just return a file path — not a real signed URL
    return `/api/storage/${key}`;
  }

  async delete(key: string): Promise<void> {
    const path = join(BASE_DIR, key);
    await unlink(path).catch(() => {});
  }
}
