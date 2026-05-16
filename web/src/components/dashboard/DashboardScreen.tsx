import { useMemo, useState } from "react";

import { useApi } from "@/hooks/use-api";
import { deleteProject, getProjectStats } from "@/lib/api";
import { Topbar, Brand, Crumb, BackButton } from "@/components/chrome/Topbar";
import { NavPill } from "@/components/chrome/NavPill";
import { ChatBar } from "@/components/chrome/ChatBar";
import { ConfirmDialog } from "@/components/overlays/ConfirmDialog";
import { ArrowRight, Plus } from "@/components/chrome/Icons";
import type { Theme } from "@/hooks/use-theme";
import type { Meeting, Project, ProjectStats } from "@/types";

interface Props {
  theme: Theme;
  onToggleTheme: () => void;
  onSearch: () => void;
  onNavigate: (route: string, projectId?: string) => void;
  onTab: (tab: string) => void;
  openNotifications: () => void;
  openAvatar: () => void;
  openSettings: () => void;
  openNewProject?: () => void;
  startRecording?: () => void;
  toast?: (message: string) => void;
  refresh?: () => void;
  project: Project | null;
  meeting: Meeting | null;
  projects: Project[];
  meetings: Meeting[];
  loading: boolean;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

interface TimelineItem {
  date: string;
  title?: string;
  desc?: string;
  empty?: boolean;
  current?: boolean;
  done?: boolean;
  meeting?: Meeting;
}

interface PrepCarryover {
  text: string;
  who: string;
}

interface OpenLoop {
  kind: "revised" | "overdue" | "unanswered" | "quiet";
  glyph: string;
  title: string;
  pill?: string;
  sub: string;
  days: number;
}

const PREP_CARRYOVERS: PrepCarryover[] = [
  { text: "Update billing integration to flat pricing", who: "Dex" },
  { text: "Onboarding wireframes ready for review", who: "Adel" },
  { text: "Escalate SSO vendor through their VP", who: "Sara" },
];

const FALLBACK_LOOPS: OpenLoop[] = [
  {
    kind: "revised",
    glyph: "↻",
    title: "Decision revised in M3",
    pill: "Pricing",
    sub: "Stripe → Paddle as billing provider",
    days: 2,
  },
  {
    kind: "overdue",
    glyph: "!",
    title: "2 action items overdue",
    pill: "Acme",
    sub: "Dex · billing integration · 1d late",
    days: 1,
  },
  {
    kind: "unanswered",
    glyph: "?",
    title: "1 unanswered question",
    pill: "Acme",
    sub: "Priya asked about EU pricing — never answered",
    days: 5,
  },
  {
    kind: "quiet",
    glyph: "◌",
    title: "9 days quiet",
    sub: "Last meeting was a while ago",
    days: 9,
  },
];

const DAY_LABELS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const;

function formatDuration(seconds: number | null | undefined): string {
  if (!seconds) return "—";
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.round(seconds / 60);
  return `${minutes} min`;
}

function formatShortDate(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function formatTimelineDateLabel(date: Date): string {
  const weekday = DAY_LABELS[(date.getDay() + 6) % 7] ?? "";
  return `${weekday} · ${date.getDate()}`;
}

function getWeekStart(reference: Date): Date {
  const start = new Date(reference);
  start.setHours(0, 0, 0, 0);
  const day = start.getDay();
  const offset = (day + 6) % 7;
  start.setDate(start.getDate() - offset);
  return start;
}

function buildTimeline(meetings: Meeting[], reference: Date): TimelineItem[] {
  const weekStart = getWeekStart(reference);
  const items: TimelineItem[] = [];

  for (let i = 0; i < 7; i += 1) {
    const day = new Date(weekStart);
    day.setDate(weekStart.getDate() + i);

    const dayKey = day.toDateString();
    const meetingOnDay = meetings.find((m) => {
      const ts = m.recorded_at ?? m.created_at;
      if (!ts) return false;
      const parsed = new Date(ts);
      return !Number.isNaN(parsed.getTime()) && parsed.toDateString() === dayKey;
    });

    const isToday = day.toDateString() === reference.toDateString();

    if (meetingOnDay) {
      items.push({
        date: formatTimelineDateLabel(day),
        title: meetingOnDay.title ?? "Untitled meeting",
        desc: `${formatDuration(meetingOnDay.duration_sec)} · ${meetingOnDay.status}`,
        meeting: meetingOnDay,
        done: !isToday,
        current: isToday,
      });
    } else if (isToday) {
      items.push({
        date: formatTimelineDateLabel(day),
        title: "Today",
        desc: "No meeting scheduled yet",
        current: true,
      });
    } else {
      items.push({ date: formatTimelineDateLabel(day), empty: true });
    }
  }

  return items;
}

function formatWeekRange(reference: Date): string {
  const start = getWeekStart(reference);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  const fmt = (d: Date) =>
    d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return `${fmt(start)} – ${fmt(end)}, ${end.getFullYear()}`;
}

interface CountBundle {
  meetings: number;
  decisions: number;
  actionItems: number;
  openActionItems: number;
}

function deriveCounts(
  stats: ProjectStats | null,
  projects: Project[],
  meetings: Meeting[],
): CountBundle {
  if (stats) {
    return {
      meetings: stats.counts.meetings,
      decisions: stats.counts.decisions,
      actionItems: stats.counts.action_items,
      openActionItems: stats.counts.open_action_items,
    };
  }

  const totalMeetings =
    meetings.length ||
    projects.reduce((sum, p) => sum + (p.meeting_count ?? 0), 0);

  // Conservative approximations until the stats endpoint returns data.
  const approxActions = Math.max(0, Math.round(totalMeetings * 1.5));
  return {
    meetings: totalMeetings,
    decisions: Math.max(0, totalMeetings),
    actionItems: approxActions,
    openActionItems: approxActions,
  };
}

function TimelineStrip({
  meetings,
  onMeeting,
}: {
  meetings: Meeting[];
  onMeeting: (meeting: Meeting) => void;
}) {
  const [range, setRange] = useState<"Week" | "Month" | "Quarter">("Week");
  const today = useMemo(() => new Date(), []);
  const items = useMemo(() => buildTimeline(meetings, today), [meetings, today]);
  const weekRange = useMemo(() => formatWeekRange(today), [today]);

  return (
    <div className="timeline">
      <div className="timeline-hd">
        <div>
          <span className="t">This week</span>
          <span className="sub">{weekRange}</span>
        </div>
        <div className="timeline-range">
          {(["Week", "Month", "Quarter"] as const).map((r) => (
            <button
              key={r}
              className={range === r ? "active" : ""}
              onClick={() => setRange(r)}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="tl">
        {items.map((item, i) => {
          const cls = item.current
            ? "current"
            : item.done
              ? "done"
              : item.empty
                ? "scheduled"
                : "";
          const clickable = Boolean(item.meeting);
          return (
            <div
              key={`${item.date}-${i}`}
              className={`tl-item ${cls} ${clickable ? "clickable" : ""}`}
              onClick={
                clickable && item.meeting
                  ? () => onMeeting(item.meeting as Meeting)
                  : undefined
              }
            >
              <div className="tl-header">
                <div className="tl-date">{item.date}</div>
                <div className="tl-title">{item.title ?? "—"}</div>
                <div className="tl-axis">
                  <div className="tl-indicator" />
                </div>
              </div>
              <div className="tl-content">
                {item.desc ?? (item.empty ? "No meeting" : "")}
              </div>
            </div>
          );
        })}
      </div>

      <div className="tl-legend">
        <span className="item">
          <span className="swatch" /> Past meeting
        </span>
        <span className="item">
          <span className="swatch current" /> Today
        </span>
        <span className="item">
          <span className="swatch scheduled" /> Scheduled
        </span>
      </div>
    </div>
  );
}

function PrepCard({
  nextMeetingTitle,
  projectName,
  onStart,
  onEditAgenda,
}: {
  nextMeetingTitle: string;
  projectName: string;
  onStart: () => void;
  onEditAgenda: () => void;
}) {
  const [checked, setChecked] = useState<Record<number, boolean>>({});

  return (
    <div className="prep-card">
      <div className="bg-orb" />
      <div className="prep-eyebrow">
        <span className="dot" /> Prep for next meeting
      </div>
      <h2>{nextMeetingTitle}</h2>
      <div className="prep-meta">
        <span className="badge badge-outline">{projectName}</span>
        <span>·</span>
        <span>Tomorrow, 10:00 AM</span>
      </div>

      <div className="prep-section-h">
        Carry-overs <span className="count">{PREP_CARRYOVERS.length}</span>
      </div>
      {PREP_CARRYOVERS.map((c, i) => {
        const isChecked = Boolean(checked[i]);
        return (
          <div key={i} className="carryover">
            <span
              className={`checkbox ${isChecked ? "checked" : ""}`}
              onClick={() => setChecked((s) => ({ ...s, [i]: !s[i] }))}
            />
            <span
              className="t"
              style={{
                textDecoration: isChecked ? "line-through" : "none",
                opacity: isChecked ? 0.5 : 1,
              }}
            >
              {c.text}
            </span>
            <span className="who">{c.who}</span>
          </div>
        );
      })}

      <div className="recap-snippet">
        <div>
          <div className="lbl">Last time you decided</div>
          Adopt flat $99/seat pricing; beta pushed to Aug 15.
        </div>
      </div>

      <div className="prep-actions">
        <button className="btn btn-outline btn-md" onClick={onEditAgenda}>
          Edit agenda
        </button>
        <button className="btn btn-default btn-md" onClick={onStart}>
          <Plus size={13} /> Start meeting
        </button>
      </div>
    </div>
  );
}

function LoopsCard({ loops }: { loops: OpenLoop[] }) {
  const visible = loops.slice(0, 5);
  return (
    <div className="loops-card">
      <div className="h">
        <h2>Open loops</h2>
        <span className="badge badge-secondary">{loops.length}</span>
      </div>
      <div className="sub">Unresolved across the workspace, sorted by staleness</div>
      <div className="body">
        {visible.map((l, i) => (
          <button key={i} className={`loop-row ${l.kind}`}>
            <span className="ico-tile" aria-hidden>
              {l.glyph}
            </span>
            <div className="body">
              <div className="t">
                {l.title}
                {l.pill ? <span className="pill">{l.pill}</span> : null}
              </div>
              <div className="s">{l.sub}</div>
            </div>
            <span
              style={{
                font: '500 10.5px/1 "Geist Mono", monospace',
                color: "hsl(var(--muted-foreground))",
                marginTop: 8,
                fontVariantNumeric: "tabular-nums",
                flexShrink: 0,
              }}
            >
              {l.days}d
            </span>
          </button>
        ))}
      </div>
      <div className="ftr">
        <span style={{ font: "450 11.5px/1 Inter", color: "hsl(var(--muted-foreground))" }}>
          {loops.length} open
        </span>
        <button className="ftr-link">
          View all <ArrowRight size={11} />
        </button>
      </div>
    </div>
  );
}

export function DashboardScreen({
  theme,
  onToggleTheme,
  onSearch,
  onNavigate,
  onTab,
  openNotifications,
  openNewProject,
  startRecording,
  toast,
  refresh,
  project,
  projects,
  meetings,
}: Props) {
  const projectId = project?.id;
  const [confirmDelete, setConfirmDelete] = useState(false);

  const { data: stats } = useApi<ProjectStats | null>(() =>
    projectId ? getProjectStats(projectId) : Promise.resolve(null),
  );

  const projectMeetings = useMemo(
    () => (projectId ? meetings.filter((m) => m.project_id === projectId) : meetings),
    [meetings, projectId],
  );

  const counts = useMemo(
    () => deriveCounts(stats, projects, projectMeetings),
    [stats, projects, projectMeetings],
  );

  const recentMeetings = useMemo(
    () =>
      [...projectMeetings]
        .sort((a, b) => {
          const aTime = new Date(a.recorded_at ?? a.created_at).getTime();
          const bTime = new Date(b.recorded_at ?? b.created_at).getTime();
          return bTime - aTime;
        })
        .slice(0, 6),
    [projectMeetings],
  );

  const projectName = project?.name ?? "Workspace";
  const nextMeetingTitle = project ? `Weekly ${projectName} Sync` : "Weekly Sync";

  const handleStart = () => {
    if (startRecording) startRecording();
    else toast?.("Start meeting from the home screen");
  };

  const handleEditAgenda = () => {
    toast?.("Agenda editor coming soon");
  };

  const goToMeeting = (meeting: Meeting) => {
    onNavigate("meeting", meeting.project_id);
  };

  const confirmDeleteProject = async (): Promise<void> => {
    if (!project) return;
    try {
      await deleteProject(project.id);
      toast?.(`Project “${project.name}” deleted`);
      refresh?.();
      onNavigate("home");
    } catch (error: unknown) {
      toast?.(`Failed to delete: ${errorMessage(error)}`);
    } finally {
      setConfirmDelete(false);
    }
  };

  return (
    <div className="screen" data-screen-label="02 Dashboard">
      <Topbar
        left={
          <>
            <BackButton onClick={() => onNavigate("home")} />
            <Brand onClick={() => onNavigate("home")} />
            <Crumb>{projectName}</Crumb>
          </>
        }
        center={<NavPill active="Dashboard" onChange={onTab} />}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onSearch={onSearch}
        onNotifications={openNotifications}
      />

      <div className="page no-bar">
        <div className="page-inner">
          <div className="dash-head">
            <div>
              <h1>Dashboard</h1>
              <p>What&apos;s next, what&apos;s lingering, and where the week is going.</p>
            </div>
            <div style={{ display: "inline-flex", gap: 8 }}>
              {openNewProject ? (
                <button className="btn btn-outline btn-sm" onClick={openNewProject}>
                  <Plus size={13} /> New project
                </button>
              ) : null}
              {project ? (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setConfirmDelete(true)}
                  style={{ color: "hsl(var(--destructive, 0 70% 50%))" }}
                >
                  Delete project
                </button>
              ) : null}
            </div>
          </div>

          <TimelineStrip meetings={projectMeetings} onMeeting={goToMeeting} />

          <div className="dash-3-cols" style={{ marginTop: 16 }}>
            <PrepCard
              nextMeetingTitle={nextMeetingTitle}
              projectName={projectName}
              onStart={handleStart}
              onEditAgenda={handleEditAgenda}
            />
            <LoopsCard loops={FALLBACK_LOOPS} />
          </div>

          <div className="dash-3-cols" style={{ marginTop: 16 }}>
            <div className="dash-card">
              <div className="hdr">
                <span className="name">Meetings</span>
              </div>
              <div className="big">{counts.meetings}</div>
            </div>
            <div className="dash-card">
              <div className="hdr">
                <span className="name">Decisions</span>
              </div>
              <div className="big">{counts.decisions}</div>
            </div>
            <div className="dash-card">
              <div className="hdr">
                <span className="name">Action items</span>
              </div>
              <div className="big">{counts.actionItems}</div>
              <div
                style={{
                  font: "450 12px/1 Inter",
                  color: "hsl(var(--muted-foreground))",
                  marginTop: 4,
                }}
              >
                {counts.openActionItems} open
              </div>
            </div>
          </div>

          <div className="section-title" style={{ marginTop: 24 }}>
            Recent meetings · {recentMeetings.length}
          </div>
          <div className="list">
            {recentMeetings.length === 0 ? (
              <div
                style={{
                  padding: 32,
                  border: "1px dashed hsl(var(--border))",
                  borderRadius: 12,
                  textAlign: "center",
                  color: "hsl(var(--muted-foreground))",
                  font: "450 13px/1.5 Inter",
                }}
              >
                No recent meetings yet.
              </div>
            ) : (
              recentMeetings.map((m) => {
                const proj = projects.find((p) => p.id === m.project_id);
                return (
                  <button
                    key={m.id}
                    className="list-row"
                    onClick={() => goToMeeting(m)}
                  >
                    <span className="dot" />
                    <span className="title">{m.title ?? "Untitled"}</span>
                    <span className="meta">
                      {proj ? (
                        <span className="badge badge-outline">{proj.name}</span>
                      ) : null}
                      <span>{formatShortDate(m.recorded_at ?? m.created_at)}</span>
                      <span>·</span>
                      <span>{formatDuration(m.duration_sec)}</span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      <ChatBar />

      <ConfirmDialog
        open={confirmDelete}
        title="Delete project?"
        message={
          project
            ? `“${project.name}” and all its meetings will be removed. This can't be undone.`
            : ""
        }
        confirmLabel="Delete project"
        destructive
        onConfirm={() => confirmDeleteProject()}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
