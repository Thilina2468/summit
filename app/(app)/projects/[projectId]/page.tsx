import Link from 'next/link';
import { getProject } from '@/db/queries/projects';
import { listMeetingsByProject } from '@/db/queries/meetings';
import { listFilesByProject } from '@/db/queries/files';

export default async function ProjectPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  const project = await getProject(projectId);
  const meetings = project ? await listMeetingsByProject(projectId) : [];
  const files = project ? await listFilesByProject(projectId) : [];

  if (!project) {
    return (
      <div className="flex items-center justify-center p-12">
        <p className="text-2xl text-black/50">Project not found</p>
      </div>
    );
  }

  return (
    <div className="px-[63px] pb-8">
      <h1 className="mb-6 text-[36px] font-semibold text-black">
        {project.name}
      </h1>

      <div className="flex gap-8">
        {/* Meetings list */}
        <div className="flex-1">
          <h2 className="mb-4 text-xl font-medium text-black/70">Meetings</h2>
          <div className="flex flex-col gap-3">
            {meetings.map((m) => (
              <Link
                key={m.id}
                href={`/meetings/${m.id}`}
                className="flex h-[80px] items-center rounded-[15px] bg-[#d9d9d9] px-6 transition-opacity hover:opacity-80"
              >
                <p className="font-medium text-black">
                  {m.title ?? 'Untitled'}
                </p>
              </Link>
            ))}
          </div>
        </div>

        {/* Files list */}
        <div className="w-[300px]">
          <h2 className="mb-4 text-xl font-medium text-black/70">Files</h2>
          <div className="flex flex-col gap-2">
            {files.map((f) => (
              <div
                key={f.id}
                className="rounded-[10px] bg-[#d9d9d9] p-4"
              >
                <p className="text-sm font-medium text-black">{f.title}</p>
                <p className="text-xs text-black/40">{f.kind}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
