import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, Dispatch, KeyboardEvent as ReactKeyboardEvent, SetStateAction } from "react";

import { useLiveRecorder } from "@/lib/live-recorder";
import { search as searchApi } from "@/lib/api";
import type { Meeting, Project, SearchResult, Segment } from "@/types";
import type { Theme } from "@/hooks/use-theme";
import {
  Bell,
  Chevron,
  Doc,
  Grid,
  Mic,
  Moon,
  Plus,
  Search,
  Settings,
  Sparkle,
  SummitMark,
  Sun,
} from "@/components/chrome/Icons";

type NavigateArgs =
  | { route: "home" }
  | { route: "dashboard" | "summit" | "meetings"; projectId?: string }
  | { route: "meeting"; meetingId: string; projectId?: string };

export interface NewProjectPayload {
  name: string;
  category: string;
  description?: string;
}

export interface StartMeetingPayload {
  title: string;
  type: "in_person" | "online";
  projectId: string;
}

interface SearchDialogProps {
  open: boolean;
  onClose: () => void;
  theme: Theme;
  onToggleTheme: () => void;
  onNewProject: () => void;
  onStartMeeting: () => void;
  projects: Project[];
  meetings: Meeting[];
  onNavigate: (args: NavigateArgs) => void;
  projectId?: string;
  onNavigateToSegment?: (meetingId: string, segmentId: string) => void;
}

interface TranscriptHit {
  result: SearchResult;
  projectId: string;
  projectName: string;
}

const SEARCH_DEBOUNCE_MS = 250;
const SEARCH_CROSS_PROJECT_LIMIT = 30;

function formatHitTimestamp(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

function truncate(text: string, max = 140): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);
}

function categoryIcon(category: string): string {
  if (category === "media") return "M";
  if (category === "web-service") return "W";
  return "S";
}

export function SearchDialog({
  open,
  onClose,
  theme,
  onToggleTheme,
  onNewProject,
  onStartMeeting,
  projects,
  meetings,
  onNavigate,
  projectId,
  onNavigateToSegment,
}: SearchDialogProps) {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [hits, setHits] = useState<TranscriptHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEscape(open, onClose);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setDebouncedQuery("");
    setHits([]);
    setActiveIndex(0);
  }, [open]);

  // Debounce the input.
  useEffect(() => {
    const handle = window.setTimeout(() => setDebouncedQuery(query.trim()), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [query]);

  const isCrossProject = !projectId;
  const projectName = useCallback(
    (id: string) => projects.find((project) => project.id === id)?.name ?? "Project",
    [projects],
  );

  // Run API search when debounced query changes.
  useEffect(() => {
    if (!open) return;
    const q = debouncedQuery;
    if (!q) {
      setHits([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    const runSearch = async () => {
      try {
        if (projectId) {
          const results = await searchApi(projectId, q);
          if (cancelled) return;
          setHits(
            results.map((result) => ({
              result,
              projectId,
              projectName: projectName(projectId),
            })),
          );
        } else {
          if (projects.length === 0) {
            setHits([]);
            return;
          }
          const perProject = await Promise.all(
            projects.map(async (project) => {
              try {
                const results = await searchApi(project.id, q);
                return results.map((result) => ({
                  result,
                  projectId: project.id,
                  projectName: project.name,
                }));
              } catch {
                return [] as TranscriptHit[];
              }
            }),
          );
          if (cancelled) return;
          const flat = perProject
            .flat()
            .sort((a, b) => b.result.score - a.result.score)
            .slice(0, SEARCH_CROSS_PROJECT_LIMIT);
          setHits(flat);
        }
      } catch {
        if (!cancelled) setHits([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void runSearch();
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, open, projectId, projectName, projects]);

  const localGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filter = (value: string) => !q || value.toLowerCase().includes(q);

    const data = [
      {
        group: "Quick actions",
        items: [
          { id: "start-meeting", name: "Start a meeting", sub: "Create and capture a session", icon: <Mic size={14} /> },
          { id: "new-project", name: "New project", sub: "Create a project folder", icon: <Plus size={14} /> },
          { id: "toggle-theme", name: "Toggle theme", sub: "Switch light or dark", icon: theme === "dark" ? <Sun size={14} /> : <Moon size={14} /> },
        ],
      },
      {
        group: "Projects",
        items: projects.map((project) => ({
          id: `project:${project.id}`,
          name: project.name,
          sub: `${project.meeting_count ?? 0} meetings`,
          icon: (
            <span className={`project-icon ${project.category}`} style={{ width: 22, height: 22, borderRadius: 5, fontSize: 11 }}>
              {categoryIcon(project.category)}
            </span>
          ),
        })),
      },
      {
        group: "Meetings",
        items: meetings.map((meeting) => ({
          id: `meeting:${meeting.id}`,
          name: meeting.title ?? "Untitled meeting",
          sub: `${meeting.recorded_at?.slice(0, 10) ?? meeting.created_at.slice(0, 10)} · ${meeting.type}`,
          icon: <Doc size={14} />,
        })),
      },
      {
        group: "Pages",
        items: [
          { id: "page:dashboard", name: "Dashboard", sub: "Workspace overview", icon: <Grid size={14} /> },
          { id: "page:summit", name: "Summit", sub: "Voice assistant", icon: <SummitMark size={14} /> },
          { id: "page:meetings", name: "All meetings", sub: "Captured sessions", icon: <Doc size={14} /> },
        ],
      },
    ];

    return data
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => filter(item.name) || filter(item.sub)),
      }))
      .filter((group) => group.items.length > 0);
  }, [meetings, projects, query, theme]);

  // Build a flat list of selectable items so arrow keys can traverse them.
  type Selectable =
    | { kind: "local"; id: string }
    | { kind: "hit"; hit: TranscriptHit };

  const flatItems = useMemo<Selectable[]>(() => {
    const local: Selectable[] = localGroups.flatMap((group) =>
      group.items.map((item) => ({ kind: "local", id: item.id })),
    );
    const transcript: Selectable[] = hits.map((hit) => ({ kind: "hit", hit }));
    return [...transcript, ...local];
  }, [hits, localGroups]);

  // Keep activeIndex within bounds when the item list changes.
  useEffect(() => {
    if (activeIndex >= flatItems.length) setActiveIndex(0);
  }, [activeIndex, flatItems.length]);

  // Scroll the active item into view.
  useEffect(() => {
    const container = listRef.current;
    if (!container) return;
    const el = container.querySelector<HTMLElement>(`[data-search-index="${activeIndex}"]`);
    if (el) el.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const handleSelectLocal = useCallback(
    (id: string) => {
      if (id === "new-project") onNewProject();
      else if (id === "start-meeting") onStartMeeting();
      else if (id === "toggle-theme") onToggleTheme();
      else if (id === "page:dashboard") onNavigate({ route: "dashboard", projectId: projects[0]?.id });
      else if (id === "page:summit") onNavigate({ route: "summit", projectId: projects[0]?.id });
      else if (id === "page:meetings") onNavigate({ route: "meetings", projectId: projects[0]?.id });
      else if (id.startsWith("project:"))
        onNavigate({ route: "dashboard", projectId: id.slice("project:".length) });
      else if (id.startsWith("meeting:")) {
        const meeting = meetings.find((item) => item.id === id.slice("meeting:".length));
        if (meeting) onNavigate({ route: "meeting", meetingId: meeting.id, projectId: meeting.project_id });
      }
      onClose();
    },
    [meetings, onClose, onNavigate, onNewProject, onStartMeeting, onToggleTheme, projects],
  );

  const handleSelectHit = useCallback(
    (hit: TranscriptHit) => {
      if (onNavigateToSegment) {
        onNavigateToSegment(hit.result.meeting_id, hit.result.id);
      } else {
        onNavigate({ route: "meeting", meetingId: hit.result.meeting_id, projectId: hit.projectId });
      }
      onClose();
    },
    [onClose, onNavigate, onNavigateToSegment],
  );

  const selectActive = useCallback(() => {
    const item = flatItems[activeIndex];
    if (!item) return;
    if (item.kind === "hit") handleSelectHit(item.hit);
    else handleSelectLocal(item.id);
  }, [activeIndex, flatItems, handleSelectHit, handleSelectLocal]);

  const handleInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (flatItems.length === 0) return;
      setActiveIndex((index) => (index + 1) % flatItems.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (flatItems.length === 0) return;
      setActiveIndex((index) => (index - 1 + flatItems.length) % flatItems.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      selectActive();
    }
  };

  if (!open) return null;

  const hasQuery = debouncedQuery.length > 0;
  const showEmptyState = hasQuery && !loading && hits.length === 0 && localGroups.length === 0;
  let runningIndex = 0;

  return (
    <div className="search-backdrop" onClick={onClose}>
      <div className="search-dialog" onClick={(event) => event.stopPropagation()}>
        <div className="search-input-wrap">
          <span className="icon">
            <Search size={16} />
          </span>
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Search transcripts, projects, meetings…"
          />
          {loading ? <span className="search-loading" style={searchLoadingStyle} aria-label="Searching" /> : null}
          <span className="esc">ESC</span>
        </div>

        <div className="search-body" ref={listRef}>
          {hits.length > 0 ? (
            <div>
              <div className="search-group">
                Transcript matches{loading ? " · searching…" : ""}
              </div>
              {hits.map((hit) => {
                const index = runningIndex++;
                const isActive = index === activeIndex;
                return (
                  <button
                    key={`hit:${hit.result.id}`}
                    type="button"
                    data-search-index={index}
                    className={`search-item search-result${isActive ? " active" : ""}`}
                    style={searchResultStyle}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => handleSelectHit(hit)}
                  >
                    <span className="ico">
                      <Doc size={14} />
                    </span>
                    <span className="name" style={searchResultNameStyle}>
                      <span style={searchResultSpeakerStyle}>{hit.result.speaker || "Speaker"}</span>
                      <span style={searchResultDotStyle}>·</span>
                      <span style={searchResultTimeStyle}>{formatHitTimestamp(hit.result.start_ms)}</span>
                      {isCrossProject ? (
                        <span style={searchResultBadgeStyle}>{hit.projectName}</span>
                      ) : null}
                    </span>
                    <span className="sub" style={searchResultTextStyle}>
                      {truncate(hit.result.text)}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}

          {hasQuery && !loading && hits.length === 0 && localGroups.length > 0 ? (
            <div style={searchNoHitsStyle}>No transcript matches for “{debouncedQuery}”.</div>
          ) : null}

          {localGroups.map((group) => (
            <div key={group.group}>
              <div className="search-group">{group.group}</div>
              {group.items.map((item) => {
                const index = runningIndex++;
                const isActive = index === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-search-index={index}
                    className={`search-item${isActive ? " active" : ""}`}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => handleSelectLocal(item.id)}
                  >
                    <span className="ico">{item.icon}</span>
                    <span className="name">{item.name}</span>
                    <span className="sub">{item.sub}</span>
                  </button>
                );
              })}
            </div>
          ))}

          {showEmptyState ? (
            <div style={searchEmptyStyle}>No results for “{debouncedQuery}”</div>
          ) : null}

          {!hasQuery && hits.length === 0 && localGroups.length === 0 ? (
            <div style={searchEmptyStyle}>Type to search transcripts, projects, and meetings.</div>
          ) : null}
        </div>

        <div className="search-foot">
          <div className="hints">
            <span className="hint">
              <span className="kbd">↑</span>
              <span className="kbd">↓</span> navigate
            </span>
            <span className="hint">
              <span className="kbd">↵</span> select
            </span>
            <span className="hint">
              <span className="kbd">esc</span> close
            </span>
          </div>
          <span>Summit search</span>
        </div>
      </div>
    </div>
  );
}

const searchLoadingStyle: CSSProperties = {
  width: 12,
  height: 12,
  borderRadius: "50%",
  border: "2px solid hsl(var(--muted-foreground) / 0.25)",
  borderTopColor: "hsl(var(--muted-foreground))",
  animation: "spin 0.8s linear infinite",
  marginRight: 8,
};

const searchResultStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "auto 1fr",
  gridTemplateRows: "auto auto",
  rowGap: 2,
  columnGap: 10,
  alignItems: "start",
  textAlign: "left",
};

const searchResultNameStyle: CSSProperties = {
  gridColumn: 2,
  display: "flex",
  alignItems: "center",
  gap: 6,
  fontWeight: 550,
};

const searchResultSpeakerStyle: CSSProperties = {
  color: "hsl(var(--foreground))",
};

const searchResultDotStyle: CSSProperties = {
  color: "hsl(var(--muted-foreground))",
};

const searchResultTimeStyle: CSSProperties = {
  fontVariantNumeric: "tabular-nums",
  color: "hsl(var(--muted-foreground))",
  fontSize: 11,
  fontWeight: 500,
};

const searchResultBadgeStyle: CSSProperties = {
  marginLeft: "auto",
  padding: "1px 8px",
  borderRadius: 999,
  fontSize: 10,
  fontWeight: 600,
  letterSpacing: 0.2,
  textTransform: "uppercase",
  background: "hsl(var(--muted) / 0.6)",
  color: "hsl(var(--muted-foreground))",
};

const searchResultTextStyle: CSSProperties = {
  gridColumn: 2,
  color: "hsl(var(--muted-foreground))",
  fontSize: 12.5,
  lineHeight: 1.45,
  whiteSpace: "normal",
  overflow: "hidden",
  display: "-webkit-box",
  WebkitLineClamp: 2,
  WebkitBoxOrient: "vertical",
};

const searchNoHitsStyle: CSSProperties = {
  padding: "10px 16px",
  font: "450 12px/1.4 Inter, sans-serif",
  color: "hsl(var(--muted-foreground))",
};

const searchEmptyStyle: CSSProperties = {
  padding: 32,
  textAlign: "center",
  color: "hsl(var(--muted-foreground))",
  font: "450 13px/1.4 Inter, sans-serif",
};

export function NotificationsPopover({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEscape(open, onClose);
  if (!open) return null;
  const rows = [
    { id: "1", title: "New master doc generated", when: "2m ago", unread: true },
    { id: "2", title: "Transcript ready for API review", when: "1h ago", unread: true },
    { id: "3", title: "Billing task completed", when: "Yesterday", unread: false },
  ];
  return (
    <>
      <div style={{ position: "absolute", inset: 0, zIndex: 80 }} onClick={onClose} />
      <div className="popover notif-pop" onClick={(event) => event.stopPropagation()}>
        <div className="notif-head">
          <h3>Notifications</h3>
          <button className="mark">Mark all read</button>
        </div>
        <div className="notif-body">
          {rows.map((row) => (
            <div key={row.id} className="notif-row">
              <div className="avatar avatar-grad" style={{ width: 34, height: 34, fontSize: 11 }}>
                AI
              </div>
              <div className="body">
                <div className="t">{row.title}</div>
                <div className="when">{row.when}</div>
              </div>
              {row.unread ? <span className="unread" /> : null}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

export function AvatarMenu({
  open,
  onClose,
  onSettings,
}: {
  open: boolean;
  onClose: () => void;
  onSettings: () => void;
}) {
  useEscape(open, onClose);
  if (!open) return null;

  return (
    <>
      <div style={{ position: "absolute", inset: 0, zIndex: 80 }} onClick={onClose} />
      <div className="popover avatar-menu" onClick={(event) => event.stopPropagation()}>
        <div className="user-row">
          <div className="avatar avatar-grad" style={{ width: 36, height: 36, fontSize: 13 }}>
            JS
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="n">Jules Summit</div>
            <div className="e">jules@summit.so</div>
          </div>
        </div>
        <button className="popover-item" onClick={onSettings}>
          <span className="ico">
            <Settings size={13} />
          </span>
          Settings
          <span className="right">⌘,</span>
        </button>
        <button className="popover-item">
          <span className="ico">
            <Bell size={13} />
          </span>
          Notification preferences
        </button>
      </div>
    </>
  );
}

export function NewProjectModal({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (payload: NewProjectPayload) => Promise<void> | void;
}) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState("saas");
  const [description, setDescription] = useState("");

  useEscape(open, onClose);

  useEffect(() => {
    if (!open) return;
    setName("");
    setCategory("saas");
    setDescription("");
  }, [open]);

  if (!open) return null;

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog" style={{ width: 560 }} onClick={(event) => event.stopPropagation()}>
        <div className="hd">
          <div>
            <h2>New project</h2>
            <div className="sub">Group meetings, decisions, and docs under one workspace.</div>
          </div>
          <button className="x" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="body">
          <div className="field">
            <label>Name</label>
            <input className="input" placeholder="e.g. Acme Corp" value={name} onChange={(event) => setName(event.target.value)} autoFocus />
          </div>
          <div className="field">
            <label>Type</label>
            <div className="kind-grid">
              {[
                { id: "saas", label: "SaaS", icon: "S" },
                { id: "media", label: "Media", icon: "M" },
                { id: "web-service", label: "Web service", icon: "W" },
              ].map((item) => (
                <button
                  key={item.id}
                  className={`kind-opt ${category === item.id ? "on" : ""}`}
                  onClick={() => setCategory(item.id)}
                >
                  <span className={`kico project-icon ${item.id}`}>{item.icon}</span>
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <label>
              Description <span className="hint">— optional</span>
            </label>
            <textarea
              placeholder="What's this project about?"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
        </div>
        <div className="ft">
          <button className="btn btn-ghost btn-md" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-default btn-md"
            disabled={!name.trim()}
            onClick={async () => {
              await onCreate({ name: name.trim(), category, description: description.trim() || undefined });
              onClose();
            }}
          >
            Create project
          </button>
        </div>
      </div>
    </div>
  );
}

export function SettingsModal({
  open,
  onClose,
  theme,
  setTheme,
}: {
  open: boolean;
  onClose: () => void;
  theme: Theme;
  setTheme: Dispatch<SetStateAction<Theme>>;
}) {
  useEscape(open, onClose);
  if (!open) return null;

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog settings-modal" onClick={(event) => event.stopPropagation()}>
        <aside className="settings-side">
          <h3 className="ttl">Settings</h3>
          <div className="grp">Appearance</div>
          <button className="settings-tab on">
            <span className="ico">
              <Sparkle size={13} />
            </span>
            Theme
          </button>
        </aside>
        <div className="settings-main">
          <div className="hd">
            <h2>Appearance</h2>
            <button className="x" onClick={onClose}>
              ×
            </button>
          </div>
          <div className="body">
            <div className="settings-section">
              <div className="info">
                <div className="t">Theme</div>
                <div className="d">Choose how Summit looks in your workspace.</div>
              </div>
              <div className="control">
                <div className="tabs">
                  <button className={`tab ${theme === "light" ? "active" : ""}`} onClick={() => setTheme("light")}>
                    Light
                  </button>
                  <button className={`tab ${theme === "dark" ? "active" : ""}`} onClick={() => setTheme("dark")}>
                    Dark
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function StartMeetingModal({
  open,
  onClose,
  projects,
  selectedProjectId,
  onStart,
}: {
  open: boolean;
  onClose: () => void;
  projects: Project[];
  selectedProjectId?: string;
  onStart: (payload: StartMeetingPayload) => Promise<void> | void;
}) {
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState(selectedProjectId ?? "");
  const [type, setType] = useState<"in_person" | "online">("in_person");

  useEscape(open, onClose);

  useEffect(() => {
    if (!open) return;
    setTitle("");
    setProjectId(selectedProjectId ?? projects[0]?.id ?? "");
    setType("in_person");
  }, [open, projects, selectedProjectId]);

  if (!open) return null;

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog" style={{ width: 560 }} onClick={(event) => event.stopPropagation()}>
        <div className="hd">
          <div>
            <h2>Start a meeting</h2>
            <div className="sub">Summit will capture the session and route you to the generated workspace.</div>
          </div>
          <button className="x" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="body">
          <div className="field">
            <label>Meeting name</label>
            <input className="input" placeholder="e.g. Pricing review — round 2" value={title} onChange={(event) => setTitle(event.target.value)} autoFocus />
          </div>
          <div className="field">
            <label>Project</label>
            <select className="input" value={projectId} onChange={(event) => setProjectId(event.target.value)}>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Mode</label>
            <div className="tabs" style={{ width: "100%" }}>
              <button className={`tab ${type === "in_person" ? "active" : ""}`} onClick={() => setType("in_person")} style={{ flex: 1 }}>
                In person
              </button>
              <button className={`tab ${type === "online" ? "active" : ""}`} onClick={() => setType("online")} style={{ flex: 1 }}>
                Online
              </button>
            </div>
          </div>
        </div>
        <div className="ft">
          <button className="btn btn-ghost btn-md" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-default btn-md"
            disabled={!title.trim() || !projectId}
            onClick={async () => {
              await onStart({ title: title.trim(), type, projectId });
              onClose();
            }}
          >
            <Plus size={13} /> Create meeting
          </button>
        </div>
      </div>
    </div>
  );
}

function formatTimestamp(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

interface RecordingBarProps {
  active: boolean;
  startedAt: number;
  meetingId: string | null;
  onStop: () => void;
  onError?: (message: string) => void;
}

export function RecordingBar({
  active,
  startedAt,
  meetingId,
  onStop,
  onError,
}: RecordingBarProps) {
  const [elapsed, setElapsed] = useState("00:00");

  useEffect(() => {
    if (!active) return;
    const tick = () => {
      setElapsed(formatTimestamp(Date.now() - startedAt));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [active, startedAt]);

  const live = useLiveRecorder({ meetingId: meetingId ?? "" });
  const startedRef = useRef(false);
  const [stopping, setStopping] = useState(false);
  const transcriptRef = useRef<HTMLDivElement | null>(null);
  const reportedErrorRef = useRef<string | null>(null);

  useEffect(() => {
    if (!active || !meetingId) {
      startedRef.current = false;
      return;
    }
    if (startedRef.current) return;
    startedRef.current = true;
    void live.start().catch((err: unknown) => {
      const message = err instanceof Error ? err.message : "Recording failed";
      if (onError && reportedErrorRef.current !== message) {
        reportedErrorRef.current = message;
        onError(message);
      }
    });
  }, [active, live, meetingId, onError]);

  useEffect(() => {
    if (!live.error) return;
    if (reportedErrorRef.current === live.error) return;
    reportedErrorRef.current = live.error;
    if (onError) onError(live.error);
  }, [live.error, onError]);

  useEffect(() => {
    const el = transcriptRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [live.segments]);

  if (!active) return null;

  const handleStop = async () => {
    if (stopping) return;
    setStopping(true);
    try {
      if (live.recording) {
        await live.stop();
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Stop failed";
      if (onError) onError(message);
    } finally {
      setStopping(false);
      onStop();
    }
  };

  const hasTranscript = live.segments.length > 0;

  return (
    <div className="rec-bar-wrap" style={recBarWrapStyle}>
      {hasTranscript ? (
        <div ref={transcriptRef} className="rec-transcript" style={transcriptStyle}>
          {live.segments.map((segment: Segment) => (
            <div key={segment.id} className="rec-transcript-row" style={transcriptRowStyle}>
              <span className="rec-transcript-speaker" style={transcriptSpeakerStyle}>
                {segment.speaker}
              </span>
              <span className="rec-transcript-time" style={transcriptTimeStyle}>
                {formatTimestamp(segment.start_ms)}
              </span>
              <span className="rec-transcript-text" style={transcriptTextStyle}>
                {segment.text}
              </span>
            </div>
          ))}
        </div>
      ) : null}
      <div className="rec-bar">
        <span className="live">
          <span className="pulse" /> Recording
        </span>
        <span className="time">{elapsed}</span>
        <div className="wave">
          <span className="b" />
          <span className="b" />
          <span className="b" />
          <span className="b" />
          <span className="b" />
        </div>
        <button className="stop" onClick={() => void handleStop()} disabled={stopping}>
          {stopping ? "Saving…" : "Stop & process"}
        </button>
      </div>
    </div>
  );
}

const recBarWrapStyle: CSSProperties = {
  position: "fixed",
  left: "50%",
  bottom: 24,
  transform: "translateX(-50%)",
  display: "flex",
  flexDirection: "column",
  gap: 10,
  alignItems: "stretch",
  zIndex: 70,
  pointerEvents: "none",
};

const transcriptStyle: CSSProperties = {
  pointerEvents: "auto",
  maxHeight: 220,
  width: 520,
  overflowY: "auto",
  padding: "12px 14px",
  borderRadius: 14,
  background: "hsl(var(--popover) / 0.96)",
  border: "1px solid hsl(var(--border))",
  boxShadow: "0 18px 40px -18px rgba(0,0,0,0.35)",
  backdropFilter: "blur(18px)",
  display: "flex",
  flexDirection: "column",
  gap: 8,
};

const transcriptRowStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "auto auto 1fr",
  gap: 10,
  alignItems: "baseline",
  font: "450 12.5px/1.45 Inter, sans-serif",
};

const transcriptSpeakerStyle: CSSProperties = {
  fontWeight: 600,
  color: "hsl(var(--foreground))",
};

const transcriptTimeStyle: CSSProperties = {
  fontVariantNumeric: "tabular-nums",
  color: "hsl(var(--muted-foreground))",
  fontSize: 11,
};

const transcriptTextStyle: CSSProperties = {
  color: "hsl(var(--foreground))",
  minWidth: 0,
};

export function Toast({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="toast-wrap">
      <div className="toast">{message}</div>
    </div>
  );
}
