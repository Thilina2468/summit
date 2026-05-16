import { NextRequest, NextResponse } from 'next/server';
import { listMeetingsByProject } from '@/db/queries/meetings';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ projectId: string }> },
) {
  const { projectId } = await params;
  const meetings = await listMeetingsByProject(projectId);
  return NextResponse.json({ meetings });
}
