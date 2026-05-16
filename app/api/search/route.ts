import { NextRequest, NextResponse } from 'next/server';
import { hybridSearch } from '@/lib/retrieval/hybrid';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get('projectId');
  const q = searchParams.get('q');

  if (!projectId || !q) {
    return NextResponse.json({ error: 'Missing projectId or q' }, { status: 400 });
  }

  const results = await hybridSearch(projectId, q, 10);
  return NextResponse.json({ results });
}
