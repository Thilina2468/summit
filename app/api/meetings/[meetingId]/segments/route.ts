import { NextRequest, NextResponse } from 'next/server';
import { getSegmentsByMeeting } from '@/db/queries/segments';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ meetingId: string }> },
) {
  const { meetingId } = await params;
  const segments = await getSegmentsByMeeting(meetingId);
  return NextResponse.json({ segments });
}
