import { NextRequest, NextResponse } from 'next/server';
import { processMeeting } from '@/lib/pipeline/process-meeting';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300; // 5 minutes for long meetings

export async function POST(req: NextRequest) {
  const body = (await req.json()) as { meetingId: string };

  if (!body.meetingId) {
    return NextResponse.json({ error: 'meetingId is required' }, { status: 400 });
  }

  try {
    await processMeeting(body.meetingId, (step, detail) => {
      console.log(`[pipeline] ${body.meetingId}: ${step}${detail ? ` — ${detail}` : ''}`);
    });

    return NextResponse.json({ success: true, meetingId: body.meetingId });
  } catch (err) {
    console.error('[pipeline] Error:', err);
    return NextResponse.json(
      { error: 'Pipeline failed', detail: String(err) },
      { status: 500 },
    );
  }
}
