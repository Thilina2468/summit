import { NextRequest, NextResponse } from 'next/server';
import { listAllMeetings } from '@/db/queries/meetings';

export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest) {
  const meetings = await listAllMeetings();
  return NextResponse.json({ meetings });
}
