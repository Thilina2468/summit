import { useEffect, useRef, useState } from "react";
import { Topbar, Brand, Crumb, BackButton } from "@/components/chrome/Topbar";
import { NavPill } from "@/components/chrome/NavPill";
import { More, Plus } from "@/components/chrome/Icons";
import { ConfirmDialog } from "@/components/overlays/ConfirmDialog";
import { deleteMeeting } from "@/lib/api";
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
  toast?: (message: string) => void;
  refresh?: () => void;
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

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

interface RowMenuProps {
  onDelete: () => void;
}

function RowMenu({ onDelete }: RowMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", handler);
    return () => window.removeEventListener("mousedown", handler);
  }, [open]);

  return (
    <span
      ref={ref}
      style={{ position: "relative", display: "inline-flex" }}
      onClick={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        aria-label="Meeting actions"
        onClick={(event) => {
          event.stopPropagation();
          setOpen((value) => !value);
        }}
        style={{
          width: 24,
          height: 24,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          background: "transparent",
          border: 0,
          borderRadius: 4,
          color: "hsl(var(--muted-foreground))",
          cursor: "pointer",
        }}
      >
        <More size={13} />
      </button>
      {open ? (
        <div
          role="menu"
          style={{
            position: "absolute",
            top: 28,
            right: 0,
            zIndex: 40,
            minWidth: 140,
            background: "hsl(var(--popover, var(--card)))",
            border: "1px solid hsl(var(--border))",
            borderRadius: 8,
            boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
            padding: 4,
          }}
        >
          <button
            type="button"
            role="menuitem"
            onClick={(event) => {
              event.stopPropagation();
              setOpen(false);
              onDelete();
            }}
            style={{
              display: "block",
              width: "100%",
              textAlign: "left",
              padding: "6px 8px",
              font: "450 12px/1.2 Inter, system-ui, sans-serif",
              background: "transparent",
              border: 0,
              borderRadius: 4,
              color: "hsl(var(--destructive, 0 70% 50%))",
              cursor: "pointer",
            }}
          >
            Delete meeting
          </button>
        </div>
      ) : null}
    </span>
  );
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
  toast,
  refresh,
}: MeetingsScreenProps) {
  const rows = meetings ?? [];
  const [meetingToDelete, setMeetingToDelete] = useState<Meeting | null>(null);

  const confirmDeleteMeeting = async (): Promise<void> => {
    const target = meetingToDelete;
    if (!target) return;
    try {
      await deleteMeeting(target.id);
      toast?.(`Meeting “${target.title ?? "Untitled"}” deleted`);
      refresh?.();
    } catch (error: unknown) {
      toast?.(`Failed to delete: ${errorMessage(error)}`);
    } finally {
      setMeetingToDelete(null);
    }
  };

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
                <div
                  key={m.id}
                  className="meet-row"
                  onClick={() => onMeeting(m.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onMeeting(m.id);
                    }
                  }}
                  style={{ cursor: "pointer" }}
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
                  <span
                    className="date"
                    style={{ display: "inline-flex", alignItems: "center", gap: 6, justifyContent: "space-between" }}
                  >
                    <span>{formatDate(m.recorded_at ?? m.created_at)}</span>
                    <RowMenu onDelete={() => setMeetingToDelete(m)} />
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={meetingToDelete !== null}
        title="Delete meeting?"
        message={
          meetingToDelete
            ? `“${meetingToDelete.title ?? "Untitled meeting"}” and its transcript will be removed. This can't be undone.`
            : ""
        }
        confirmLabel="Delete meeting"
        destructive
        onConfirm={() => confirmDeleteMeeting()}
        onCancel={() => setMeetingToDelete(null)}
      />
    </div>
  );
}
