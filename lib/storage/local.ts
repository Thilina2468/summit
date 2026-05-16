import { mkdir, writeFile, readFile, unlink, readdir, stat } from "node:fs/promises";
import { join, dirname, posix } from "node:path";
import type { StorageProvider } from "./index";

const DEFAULT_BASE_DIR = join(process.cwd(), ".data", "storage");

export class LocalStorageProvider implements StorageProvider {
  constructor(private readonly baseDir: string = DEFAULT_BASE_DIR) {}

  async put(key: string, data: Buffer): Promise<void> {
    const path = join(this.baseDir, ...key.split("/"));
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, data);
  }

  async get(key: string): Promise<Buffer> {
    const path = join(this.baseDir, ...key.split("/"));
    return readFile(path);
  }

  async getSignedUrl(key: string, _ttlSeconds: number): Promise<string> {
    // Local dev: just return a file path — not a real signed URL
    return `/api/storage/${key}`;
  }

  async delete(key: string): Promise<void> {
    const path = join(this.baseDir, ...key.split("/"));
    await unlink(path).catch(() => {});
  }

  async list(prefix: string): Promise<string[]> {
    const dir = join(this.baseDir, ...prefix.split("/"));
    const exists = await stat(dir).then(
      (s) => s.isDirectory(),
      () => false,
    );
    if (!exists) return [];

    const entries = await readdir(dir, { withFileTypes: true });
    const out: string[] = [];
    const cleanPrefix = prefix.replace(/\/+$/, "");

    for (const e of entries) {
      if (e.isFile()) {
        out.push(cleanPrefix ? posix.join(cleanPrefix, e.name) : e.name);
      } else if (e.isDirectory()) {
        const childPrefix = cleanPrefix ? posix.join(cleanPrefix, e.name) : e.name;
        const nested = await this.list(`${childPrefix}/`);
        out.push(...nested);
      }
    }
    return out;
  }
}
