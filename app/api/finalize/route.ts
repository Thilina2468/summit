import { NextRequest, NextResponse } from 'next/server';
import { processMeeting } from '@/lib/pipeline/process-meeting';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  const body = (await req.json()) as { meetingId: string };

  if (!body.meetingId) {
    return NextResponse.json({ error: 'meetingId is required' }, { status: 400 });
  }

  console.log(`\n🚀 FINALIZE — meetingId: ${body.meetingId}`);
  const start = Date.now();

  try {
    await processMeeting(body.meetingId);

    console.log(`\n🏁 FINALIZE DONE — ${body.meetingId} in ${((Date.now() - start) / 1000).toFixed(1)}s`);
    return NextResponse.json({ success: true, meetingId: body.meetingId, durationMs: Date.now() - start });
  } catch (err) {
    console.error(`\n💥 FINALIZE FAILED — ${body.meetingId} after ${((Date.now() - start) / 1000).toFixed(1)}s: ${err}`);
    return NextResponse.json({ error: 'Pipeline failed', detail: String(err) }, { status: 500 });
  }
}
