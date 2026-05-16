import { NextRequest, NextResponse } from 'next/server';
import { getProject } from '@/db/queries/projects';
import { listMeetingsByProject } from '@/db/queries/meetings';
import { listDecisionsByProject } from '@/db/queries/decisions';
import { listActionItemsByProject } from '@/db/queries/action-items';
import { listOpenBlockers } from '@/db/queries/blockers';
import { listTopicsByProject } from '@/db/queries/topics';
import { listSpeakersByProject } from '@/db/queries/speakers';
import { listFilesByProject } from '@/db/queries/files';
import { listChangesByProject } from '@/db/queries/changes';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ projectId: string }> },
) {
  const { projectId } = await params;
  const project = await getProject(projectId);
  if (!project) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 });
  }

  const [meetings, decisions, actionItems, blockers, topics, speakers, files, changes] = await Promise.all([
    listMeetingsByProject(projectId),
    listDecisionsByProject(projectId),
    listActionItemsByProject(projectId),
    listOpenBlockers(projectId),
    listTopicsByProject(projectId),
    listSpeakersByProject(projectId),
    listFilesByProject(projectId),
    listChangesByProject(projectId),
  ]);

  const stats = {
    project,
    counts: {
      meetings: meetings.length,
      decisions: decisions.length,
      actionItems: actionItems.length,
      openActionItems: actionItems.filter((a) => a.status === 'open').length,
      blockers: blockers.length,
      topics: topics.length,
      speakers: speakers.length,
      files: files.length,
      changes: changes.length,
    },
    meetings,
    decisions,
    actionItems,
    blockers,
    topics,
    speakers,
    files,
    changes,
  };

  console.log(`📊 GET /api/projects/${projectId.slice(0, 12)}…/stats → ${meetings.length} mtg, ${decisions.length} dec, ${actionItems.length} act`);

  return NextResponse.json(stats);
}
