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

  const start = Date.now();
  console.log(`\n🔍 SEARCH — project: ${projectId.slice(0, 16)}… | q: "${q}"`);

  const results = await hybridSearch(projectId, q, 10);
  const ms = Date.now() - start;

  console.log(`   ✅ ${results.length} results in ${ms}ms`);
  for (const r of results.slice(0, 3)) {
    console.log(`   → [${r.speaker} @${Math.round(r.startMs / 1000)}s] "${r.text.slice(0, 70)}…" (score: ${r.score.toFixed(4)})`);
  }

  return NextResponse.json({ results });
}
