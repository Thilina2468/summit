import { NextRequest, NextResponse } from "next/server";
import { getStorageProvider } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const formData = await req.formData();
  const meetingId = formData.get("meetingId");
  const chunkIndexRaw = formData.get("chunkIndex");
  const audioBlob = formData.get("audio");

  if (typeof meetingId !== "string" || meetingId.length === 0) {
    return NextResponse.json({ error: "meetingId is required" }, { status: 400 });
  }
  if (!(audioBlob instanceof Blob) || audioBlob.size === 0) {
    return NextResponse.json({ error: "audio chunk is required" }, { status: 400 });
  }

  const chunkIndex = typeof chunkIndexRaw === "string" ? Number(chunkIndexRaw) : NaN;
  if (!Number.isInteger(chunkIndex) || chunkIndex < 0) {
    return NextResponse.json(
      { error: "chunkIndex must be a non-negative integer" },
      { status: 400 },
    );
  }

  const storage = getStorageProvider();
  const buffer = Buffer.from(await audioBlob.arrayBuffer());
  // Chunks live under a dedicated subprefix so R2 lifecycle rules can target
  // `meetings/*/chunks/` for expiry without touching merged audio/transcripts.
  const key = `meetings/${meetingId}/chunks/chunk-${chunkIndex}.webm`;

  await storage.put(key, buffer);

  return NextResponse.json({
    success: true,
    key,
    chunkIndex,
    bytes: buffer.byteLength,
  });
}
