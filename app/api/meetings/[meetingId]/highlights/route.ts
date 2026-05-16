import { NextRequest, NextResponse } from 'next/server';
import { listHighlightsByMeeting } from '@/db/queries/highlights';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ meetingId: string }> },
) {
  const { meetingId } = await params;
  const highlights = await listHighlightsByMeeting(meetingId);
  return NextResponse.json({ highlights });
}
