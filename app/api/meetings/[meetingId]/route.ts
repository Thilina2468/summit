import { NextRequest, NextResponse } from 'next/server';
import { getMeeting } from '@/db/queries/meetings';
import { getSegmentsByMeeting } from '@/db/queries/segments';
import { listDecisionsByMeeting } from '@/db/queries/decisions';
import { listActionItemsByMeeting } from '@/db/queries/action-items';
import { listHighlightsByMeeting } from '@/db/queries/highlights';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ meetingId: string }> },
) {
  const { meetingId } = await params;
  const meeting = await getMeeting(meetingId);

  if (!meeting) {
    return NextResponse.json({ error: 'Meeting not found' }, { status: 404 });
  }

  const [segments, decisions, actionItems, highlights] = await Promise.all([
    getSegmentsByMeeting(meetingId),
    listDecisionsByMeeting(meetingId),
    listActionItemsByMeeting(meetingId),
    listHighlightsByMeeting(meetingId),
  ]);

  console.log(`📋 GET /api/meetings/${meetingId.slice(0, 12)}… → ${segments.length} segs, ${decisions.length} dec, ${actionItems.length} act, ${highlights.length} hl`);

  return NextResponse.json({
    meeting,
    segments,
    decisions,
    actionItems,
    highlights,
  });
}
