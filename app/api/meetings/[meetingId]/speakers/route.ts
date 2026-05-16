import { NextRequest, NextResponse } from 'next/server';
import { getMeeting } from '@/db/queries/meetings';
import { listSpeakersByProject } from '@/db/queries/speakers';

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
  const speakers = await listSpeakersByProject(meeting.projectId);
  return NextResponse.json({ speakers });
}
