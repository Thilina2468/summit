import { env } from "@/lib/env";

export interface StorageProvider {
  put(key: string, data: Buffer): Promise<void>;
  get(key: string): Promise<Buffer>;
  getSignedUrl(key: string, ttlSeconds: number): Promise<string>;
  delete(key: string): Promise<void>;
  list(prefix: string): Promise<string[]>;
}

let _provider: StorageProvider | null = null;

export function getStorageProvider(): StorageProvider {
  if (_provider) return _provider;

  if (env.STORAGE_PROVIDER === "r2") {
    const { R2StorageProvider } = require("./r2") as typeof import("./r2");
    _provider = new R2StorageProvider();
  } else {
    const { LocalStorageProvider } = require("./local") as typeof import("./local");
    _provider = new LocalStorageProvider();
  }

  return _provider;
}
