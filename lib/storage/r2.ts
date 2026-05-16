import type { StorageProvider } from "./index";
import { env } from "@/lib/env";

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
      method: "PUT",
      headers: {
        Authorization: `Bearer ${env.R2_ACCESS_KEY_ID}:${env.R2_SECRET_ACCESS_KEY}`,
        "Content-Type": "application/octet-stream",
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
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${env.R2_ACCESS_KEY_ID}:${env.R2_SECRET_ACCESS_KEY}`,
      },
    });
  }

  async list(_prefix: string): Promise<string[]> {
    // TODO: implement S3 ListObjectsV2 with SigV4 signing.
    // Tracked alongside the broader "wire R2 with proper SigV4" follow-up — the
    // existing put/get/getSignedUrl methods in this file are also MVP stubs
    // (Bearer auth is not how R2/S3 actually authenticates), so list() is left
    // in the same state until all R2 methods can be done together.
    throw new Error("R2StorageProvider.list is not implemented yet");
  }
}
