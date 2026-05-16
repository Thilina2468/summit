import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LocalStorageProvider } from "@/lib/storage/local";
import { assembleMeetingAudio } from "@/lib/pipeline/assemble-audio";

describe("assembleMeetingAudio", () => {
  let baseDir: string;
  let storage: LocalStorageProvider;
  const meetingId = "meet_test";

  beforeEach(async () => {
    baseDir = await mkdtemp(join(tmpdir(), "summit-assemble-"));
    storage = new LocalStorageProvider(baseDir);
  });

  afterEach(async () => {
    await rm(baseDir, { recursive: true, force: true });
  });

  it("returns null when no chunks exist", async () => {
    const result = await assembleMeetingAudio(meetingId, storage);
    expect(result).toBeNull();
  });

  it("writes a single-chunk meeting unchanged", async () => {
    const chunk = Buffer.from("only-chunk-data");
    await storage.put(`meetings/${meetingId}/chunks/chunk-0.webm`, chunk);

    const result = await assembleMeetingAudio(meetingId, storage);

    expect(result).not.toBeNull();
    expect(result!.audioKey).toBe(`meetings/${meetingId}/audio.webm`);
    expect(result!.chunkCount).toBe(1);
    expect(result!.bytes).toBe(chunk.byteLength);

    const merged = await storage.get(result!.audioKey);
    expect(merged.equals(chunk)).toBe(true);
  });

  it("concatenates multiple chunks in index order", async () => {
    const chunks = [Buffer.from("aaa"), Buffer.from("bbbb"), Buffer.from("cc")];
    for (let i = 0; i < chunks.length; i++) {
      await storage.put(`meetings/${meetingId}/chunks/chunk-${i}.webm`, chunks[i]!);
    }

    const result = await assembleMeetingAudio(meetingId, storage);

    expect(result!.chunkCount).toBe(3);
    const merged = await storage.get(result!.audioKey);
    expect(merged.toString()).toBe("aaabbbbcc");
    expect(result!.bytes).toBe(9);
  });

  it("sorts numerically — chunk-10 comes after chunk-2", async () => {
    // Verifies we do not lexicographically sort, which would place
    // chunk-10 before chunk-2 and corrupt the merged stream.
    await storage.put(`meetings/${meetingId}/chunks/chunk-2.webm`, Buffer.from("TWO"));
    await storage.put(`meetings/${meetingId}/chunks/chunk-10.webm`, Buffer.from("TEN"));
    await storage.put(`meetings/${meetingId}/chunks/chunk-1.webm`, Buffer.from("ONE"));

    const result = await assembleMeetingAudio(meetingId, storage);

    const merged = await storage.get(result!.audioKey);
    expect(merged.toString()).toBe("ONETWOTEN");
  });

  it("does not delete chunks after assembly", async () => {
    await storage.put(`meetings/${meetingId}/chunks/chunk-0.webm`, Buffer.from("x"));
    await assembleMeetingAudio(meetingId, storage);

    const remaining = await storage.list(`meetings/${meetingId}/chunks/`);
    expect(remaining).toContain(`meetings/${meetingId}/chunks/chunk-0.webm`);
  });

  it("ignores non-chunk files in the chunks prefix", async () => {
    await storage.put(`meetings/${meetingId}/chunks/chunk-0.webm`, Buffer.from("keep"));
    await storage.put(`meetings/${meetingId}/chunks/manifest.json`, Buffer.from("{}"));

    const result = await assembleMeetingAudio(meetingId, storage);

    expect(result!.chunkCount).toBe(1);
    const merged = await storage.get(result!.audioKey);
    expect(merged.toString()).toBe("keep");
  });
});
