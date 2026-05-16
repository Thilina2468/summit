import { NextRequest, NextResponse } from 'next/server';
import { listActionItemsByMeeting, updateActionItem } from '@/db/queries/action-items';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ meetingId: string }> },
) {
  const { meetingId } = await params;
  const actionItems = await listActionItemsByMeeting(meetingId);
  return NextResponse.json({ actionItems });
}

export async function PATCH(req: NextRequest) {
  const body = (await req.json()) as { id: string; status?: string; ownerSpeaker?: string; dueDate?: string };
  if (!body.id) {
    return NextResponse.json({ error: 'id required' }, { status: 400 });
  }

  await updateActionItem(body.id, {
    status: body.status as 'open' | 'in_progress' | 'done' | 'cancelled' | undefined,
    ownerSpeaker: body.ownerSpeaker,
    dueDate: body.dueDate,
  });

  console.log(`✏️ PATCH action-item ${body.id} → ${body.status ?? 'updated'}`);
  return NextResponse.json({ success: true });
}
