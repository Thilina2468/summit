import type { StorageProvider } from './index';
import { env } from '@/lib/env';

export class R2StorageProvider implements StorageProvider {
  private endpoint: string;
  private bucket: string;

  constructor() {
    this.bucket = env.R2_BUCKET;
    this.endpoint = `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  }

  async put(key: string, data: Buffer): Promise<void> {
    const url = `${this.endpoint}/${this.bucket}/${key}`;
    const res = await fetch(url, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${env.R2_ACCESS_KEY_ID}:${env.R2_SECRET_ACCESS_KEY}`,
        'Content-Type': 'application/octet-stream',
      },
      body: data,
    });
    if (!res.ok) throw new Error(`R2 PUT failed: ${res.status}`);
  }

  async get(key: string): Promise<Buffer> {
    const url = `${this.endpoint}/${this.bucket}/${key}`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${env.R2_ACCESS_KEY_ID}:${env.R2_SECRET_ACCESS_KEY}`,
      },
    });
    if (!res.ok) throw new Error(`R2 GET failed: ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  }

  async getSignedUrl(key: string, _ttlSeconds: number): Promise<string> {
    // For a proper implementation, generate a presigned URL via AWS S3 SDK
    // This is a simplified version for the MVP
    return `${this.endpoint}/${this.bucket}/${key}`;
  }

  async delete(key: string): Promise<void> {
    const url = `${this.endpoint}/${this.bucket}/${key}`;
    await fetch(url, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${env.R2_ACCESS_KEY_ID}:${env.R2_SECRET_ACCESS_KEY}`,
      },
    });
  }
}
