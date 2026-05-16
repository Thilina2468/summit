import { getStorageProvider, type StorageProvider } from "@/lib/storage";

const CHUNK_KEY_RE = /\/chunks\/chunk-(\d+)\.webm$/;

export interface AssembleResult {
  audioKey: string;
  bytes: number;
  chunkCount: number;
}

/**
 * Concatenates uploaded MediaRecorder chunks for a meeting into a single
 * `meetings/{id}/audio.webm` object and returns its storage key.
 *
 * Naive byte-concatenation is intentional: MediaRecorder with `start(timeslice)`
 * emits a header in chunk 0 and continuation segments thereafter that form a
 * valid WebM stream when joined in order. This breaks if chunks come from
 * separate MediaRecorder sessions — callers must use one session per meeting.
 *
 * Chunks are NOT deleted here. Production retention is handled by an R2
 * bucket lifecycle rule on `meetings/*\/chunks/` (see README).
 *
 * Returns `null` if no chunks exist for the meeting.
 */
export async function assembleMeetingAudio(
  meetingId: string,
  storage: StorageProvider = getStorageProvider(),
): Promise<AssembleResult | null> {
  const prefix = `meetings/${meetingId}/chunks/`;
  const keys = await storage.list(prefix);

  const chunks = keys
    .map((key) => {
      const m = CHUNK_KEY_RE.exec(key);
      return m ? { key, index: Number(m[1]) } : null;
    })
    .filter((x): x is { key: string; index: number } => x !== null)
    .sort((a, b) => a.index - b.index);

  if (chunks.length === 0) return null;

  const buffers = await Promise.all(chunks.map((c) => storage.get(c.key)));
  const merged = Buffer.concat(buffers);
  const audioKey = `meetings/${meetingId}/audio.webm`;
  await storage.put(audioKey, merged);

  return { audioKey, bytes: merged.byteLength, chunkCount: chunks.length };
}
