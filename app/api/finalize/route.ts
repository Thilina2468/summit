import { NextRequest, NextResponse } from "next/server";
import { processMeeting } from "@/lib/pipeline/process-meeting";
import { assembleMeetingAudio } from "@/lib/pipeline/assemble-audio";
import { getMeeting, updateMeetingStatus } from "@/db/queries/meetings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300; // 5 minutes for long meetings

export async function POST(req: NextRequest) {
  const body = (await req.json()) as { meetingId?: string };

  if (!body.meetingId) {
    return NextResponse.json({ error: "meetingId is required" }, { status: 400 });
  }
  const { meetingId } = body;

  const meeting = await getMeeting(meetingId);
  if (!meeting) {
    return NextResponse.json({ error: "meeting not found" }, { status: 404 });
  }

  console.info(`\n🚀 FINALIZE — meetingId: ${meetingId}`);
  const start = Date.now();

  try {
    const assembled = await assembleMeetingAudio(meetingId);
    if (assembled) {
      await updateMeetingStatus(meetingId, meeting.status, {
        audioKey: assembled.audioKey,
      });
      console.info(
        `📦 assembled ${assembled.chunkCount} chunks → ${assembled.audioKey} (${assembled.bytes} bytes)`,
      );
    }

    await processMeeting(meetingId, (step, detail) => {
      console.info(`[pipeline] ${meetingId}: ${step}${detail ? ` — ${detail}` : ""}`);
    });

    const durationMs = Date.now() - start;
    console.info(
      `\n🏁 FINALIZE DONE — ${meetingId} in ${(durationMs / 1000).toFixed(1)}s`,
    );
    return NextResponse.json({
      success: true,
      meetingId,
      audioKey: assembled?.audioKey ?? null,
      bytes: assembled?.bytes ?? 0,
      chunkCount: assembled?.chunkCount ?? 0,
      durationMs,
    });
  } catch (err) {
    const durationMs = Date.now() - start;
    console.error(
      `\n💥 FINALIZE FAILED — ${meetingId} after ${(durationMs / 1000).toFixed(1)}s: ${String(err)}`,
    );
    return NextResponse.json(
      { error: "Pipeline failed", detail: String(err) },
      { status: 500 },
    );
  }
}
