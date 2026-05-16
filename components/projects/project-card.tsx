import Link from 'next/link';

interface ProjectCardProps {
  id: string;
  name: string;
  category: string;
  meetingCount: number;
  lastMeetingAt: string | null;
  description: string | null;
}

export function ProjectCard({
  id,
  name,
  category,
  meetingCount,
  lastMeetingAt,
  description,
}: ProjectCardProps) {
  const relativeTime = lastMeetingAt ? getRelativeTime(lastMeetingAt) : null;

  return (
    <Link
      href={`/meetings?project=${id}`}
      className="flex h-[233px] w-[318px] shrink-0 flex-col justify-between rounded-[15px] bg-[#cacaca] p-6 transition-opacity hover:opacity-90"
    >
      <div>
        <p className="font-['Inter'] text-[20px] font-semibold text-black">{name}</p>
        <p className="mt-1 font-['Inter'] text-[14px] text-black/50">
          {meetingCount} meeting{meetingCount !== 1 ? 's' : ''}
        </p>
        {description && (
          <p className="mt-3 line-clamp-3 font-['Inter'] text-[13px] leading-[1.4] text-black/40">
            {description}
          </p>
        )}
      </div>
      <div className="flex items-center justify-between">
        <span className="rounded-full border border-black/20 px-3 py-1 text-[12px] font-medium text-black/60">
          {category}
        </span>
        {relativeTime && (
          <span className="text-[12px] text-black/30">
            Last: {relativeTime}
          </span>
        )}
      </div>
    </Link>
  );
}

function getRelativeTime(iso: string): string {
  const now = Date.now();
  const then = new Date(iso).getTime();
  const diffMs = now - then;
  const diffMin = Math.floor(diffMs / 60000);
  const diffH = Math.floor(diffMin / 60);
  const diffD = Math.floor(diffH / 24);
  if (diffMin < 60) return `${diffMin}m`;
  if (diffH < 24) return `${diffH}h`;
  if (diffD < 7) return `${diffD}d`;
  return `${Math.floor(diffD / 7)}w`;
}
