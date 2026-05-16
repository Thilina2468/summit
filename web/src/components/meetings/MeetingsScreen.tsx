import { Topbar, Brand, Crumb, BackButton } from "@/components/chrome/Topbar";
import { NavPill } from "@/components/chrome/NavPill";
import { Plus } from "@/components/chrome/Icons";
import type { Theme } from "@/hooks/use-theme";
import type { Meeting, Project } from "@/types";

interface MeetingsScreenProps {
  theme: Theme;
  onToggleTheme: () => void;
  onSearch: () => void;
  onNavigate: (route: string, projectId?: string) => void;
  onTab: (tab: string) => void;
  onMeeting: (id: string) => void;
  meetings: Meeting[];
  project?: Project | null;
  startRecording?: () => void;
}

function formatDuration(sec: number | null): string {
  if (!sec || sec <= 0) return "—";
  const mins = Math.round(sec / 60);
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });
}

function formatType(type: string): string {
  if (!type) return "Unknown";
  return type.charAt(0).toUpperCase() + type.slice(1);
}

function rowNumber(index: number): string {
  return String(index + 1).padStart(3, "0");
}

export function MeetingsScreen({
  theme,
  onToggleTheme,
  onSearch,
  onNavigate,
  onTab,
  onMeeting,
  meetings,
  project,
  startRecording,
}: MeetingsScreenProps) {
  const rows = meetings ?? [];

  return (
    <div className="screen" data-screen-label="04 Meetings">
      <Topbar
        left={
          <>
            <BackButton onClick={() => onNavigate("home")} />
            <Brand onClick={() => onNavigate("home")} />
            {project ? <Crumb onClick={() => onNavigate("dashboard", project.id)}>{project.name}</Crumb> : null}
            <Crumb>Meetings</Crumb>
          </>
        }
        center={<NavPill active="Meetings" onChange={onTab} />}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onSearch={onSearch}
      />

      <div className="page no-bar">
        <div className="page-inner">
          <div className="dash-head">
            <div>
              <h1>All meetings</h1>
              <p>Every captured session, transcribed and synthesized.</p>
            </div>
            <button
              className="btn btn-default btn-md"
              onClick={startRecording}
              type="button"
            >
              <Plus size={13} /> Start meeting
            </button>
          </div>

          <div className="meet-list">
            <div className="meet-row head">
              <span>ID</span>
              <span>Title</span>
              <span>Type</span>
              <span>Duration</span>
              <span>Date</span>
            </div>

            {rows.length === 0 ? (
              <div className="meet-row" role="status">
                <span className="num-c">—</span>
                <span className="title-col">
                  No meetings yet
                  <span className="s">Start a meeting to see it captured here.</span>
                </span>
                <span className="type"><span className="ind" />—</span>
                <span className="dur">—</span>
                <span className="date">—</span>
              </div>
            ) : (
              rows.map((m, i) => (
                <button
                  key={m.id}
                  className="meet-row"
                  onClick={() => onMeeting(m.id)}
                  type="button"
                >
                  <span className="num-c">{rowNumber(i)}</span>
                  <span className="title-col">
                    {m.title ?? "Untitled meeting"}
                    <span className="s">{m.status ?? "—"}</span>
                  </span>
                  <span className="type">
                    <span className="ind" />
                    {formatType(m.type)}
                  </span>
                  <span className="dur">{formatDuration(m.duration_sec)}</span>
                  <span className="date">{formatDate(m.recorded_at ?? m.created_at)}</span>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
