import { NextRequest, NextResponse } from 'next/server';
import { listDecisionsByMeeting } from '@/db/queries/decisions';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ meetingId: string }> },
) {
  const { meetingId } = await params;
  const decisions = await listDecisionsByMeeting(meetingId);
  return NextResponse.json({ decisions });
}
