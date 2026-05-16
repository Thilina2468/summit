import { NextRequest, NextResponse } from 'next/server';
import { getStorageProvider } from '@/lib/storage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const formData = await req.formData();
  const meetingId = formData.get('meetingId') as string;
  const chunkIndex = formData.get('chunkIndex') as string;
  const audioBlob = formData.get('audio') as Blob;

  if (!meetingId || !audioBlob) {
    return NextResponse.json({ error: 'Missing meetingId or audio' }, { status: 400 });
  }

  const storage = getStorageProvider();
  const buffer = Buffer.from(await audioBlob.arrayBuffer());
  const key = `meetings/${meetingId}/chunk-${chunkIndex ?? '0'}.webm`;

  await storage.put(key, buffer);

  return NextResponse.json({ success: true, key });
}
