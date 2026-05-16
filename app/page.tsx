import Link from 'next/link';
import { listProjects } from '@/db/queries/projects';
import { listAllMeetings } from '@/db/queries/meetings';
import { HomeClient } from '@/components/home/home-client';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const projects = await listProjects();
  const meetings = await listAllMeetings();

  return (
    <HomeClient
      projects={projects.map((p) => ({
        id: p.id,
        title: p.name,
        count: p.meetingCount,
        desc: p.description ?? '',
        tag: p.category,
        last: p.lastMeetingAt ? getRelative(p.lastMeetingAt) : '',
      }))}
      meetings={meetings.slice(0, 4).map((m) => ({
        id: m.id,
        title: m.title ?? 'Untitled',
        short: m.recordedAt
          ? new Date(m.recordedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
          : '',
        dur: m.durationSec ? `${Math.ceil(m.durationSec / 60)} min` : '',
      }))}
    />
  );
}

function getRelative(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const d = Math.floor(ms / 86400000);
  if (d < 1) return 'today';
  if (d < 7) return `${d}d`;
  return `${Math.floor(d / 7)}w`;
}
