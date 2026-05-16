import { useState } from "react";
import { Topbar, Brand, Crumb } from "@/components/chrome/Topbar";
import { Plus, ArrowRight, Filter, Sort } from "@/components/chrome/Icons";
import { FolderTree } from "@/components/folders/FolderTree";
import { useApi } from "@/hooks/use-api";
import {
  listFolders,
  createFolder,
  renameFolder,
  deleteFolder,
  moveProjectToFolder,
} from "@/lib/api";
import type { Theme } from "@/hooks/use-theme";
import type { Project, Meeting, Folder } from "@/types";

interface SharedProps {
  theme: Theme;
  onToggleTheme: () => void;
  onSearch: () => void;
  onNavigate: (route: string, projectId?: string) => void;
  openNotifications: () => void;
  openAvatar: () => void;
  openSettings: () => void;
  openNewProject: () => void;
  startRecording: () => void;
  toast: (msg: string) => void;
  project: Project | null;
  meeting: Meeting | null;
  projects: Project[];
  meetings: Meeting[];
  loading: boolean;
}

type FilterTab = "All" | "Saas" | "Media" | "Web Service";

const FILTER_TABS: FilterTab[] = ["All", "Saas", "Media", "Web Service"];

const FILTER_KIND: Record<Exclude<FilterTab, "All">, string[]> = {
  Saas: ["saas"],
  Media: ["media"],
  "Web Service": ["web", "web-service", "web_service"],
};

function matchesFilter(project: Project, tab: FilterTab): boolean {
  if (tab === "All") return true;
  const category = (project.category ?? "").toLowerCase();
  return FILTER_KIND[tab].some((token) => category.includes(token));
}

function projectTagLabel(category: string): string {
  if (!category) return "project";
  return category.replace(/[-_]/g, " ");
}

function formatLastUpdated(iso: string | undefined | null): string {
  if (!iso) return "—";
  const created = new Date(iso);
  if (Number.isNaN(created.getTime())) return iso.slice(0, 10);
  const days = Math.max(0, Math.floor((Date.now() - created.getTime()) / 86_400_000));
  if (days === 0) return "today";
  if (days === 1) return "1d";
  return `${days}d`;
}

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function formatDuration(seconds: number | null): string {
  if (!seconds || seconds <= 0) return "";
  const minutes = Math.max(1, Math.round(seconds / 60));
  return `${minutes} min`;
}

function countMeetingsThisWeek(meetings: Meeting[]): number {
  const now = Date.now();
  const weekMs = 7 * 86_400_000;
  return meetings.filter((m) => {
    const stamp = m.recorded_at ?? m.created_at;
    if (!stamp) return false;
    const t = new Date(stamp).getTime();
    return !Number.isNaN(t) && now - t <= weekMs;
  }).length;
}

export function HomeScreen({
  theme,
  onToggleTheme,
  onSearch,
  onNavigate,
  openNotifications,
  openNewProject,
  toast,
  projects,
  meetings,
}: SharedProps) {
  const [filter, setFilter] = useState<FilterTab>("All");
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const foldersApi = useApi<Folder[]>(() => listFolders());
  const folders: Folder[] = foldersApi.data ?? [];

  const matchesFolder = (p: Project): boolean => {
    if (selectedFolderId === null) return true;
    return (p.folder_id ?? null) === selectedFolderId;
  };

  const visibleProjects = projects.filter(
    (p) => matchesFilter(p, filter) && matchesFolder(p),
  );
  const recentMeetings = meetings.slice(0, 4);
  const weekCount = countMeetingsThisWeek(meetings);

  async function handleCreateFolder(parentId: string | null): Promise<void> {
    const name = window.prompt("New folder name");
    const trimmed = name?.trim();
    if (!trimmed) return;
    try {
      await createFolder({ name: trimmed, parent_id: parentId });
      foldersApi.reload();
    } catch (e: unknown) {
      toast(`Failed to create folder: ${String(e)}`);
    }
  }

  async function handleRenameFolder(id: string, name: string): Promise<void> {
    try {
      await renameFolder(id, name);
      foldersApi.reload();
    } catch (e: unknown) {
      toast(`Failed to rename folder: ${String(e)}`);
    }
  }

  async function handleDeleteFolder(id: string): Promise<void> {
    try {
      await deleteFolder(id);
      if (selectedFolderId === id) setSelectedFolderId(null);
      foldersApi.reload();
    } catch (e: unknown) {
      toast(`Failed to delete folder: ${String(e)}`);
    }
  }

  async function handleMoveProject(projectId: string, folderId: string | null): Promise<void> {
    try {
      await moveProjectToFolder(projectId, folderId);
      foldersApi.reload();
      // Project list is owned by parent; signal via toast so the user sees the move
      toast(folderId ? "Project moved" : "Project moved to top level");
    } catch (e: unknown) {
      toast(`Failed to move project: ${String(e)}`);
    }
  }

  return (
    <div className="screen" data-screen-label="01 Home">
      <Topbar
        left={
          <>
            <Brand onClick={() => onNavigate("home")} />
            <Crumb>Workspace</Crumb>
          </>
        }
        theme={theme}
        onToggleTheme={onToggleTheme}
        onSearch={onSearch}
        onNotifications={openNotifications}
      />

      <div className="page no-bar">
        <div
          className="page-inner"
          style={{ display: "flex", gap: 24, alignItems: "flex-start" }}
        >
          <aside
            style={{
              position: "sticky",
              top: 0,
              width: 240,
              flexShrink: 0,
              paddingTop: 4,
            }}
          >
            <FolderTree
              folders={folders}
              projects={projects}
              selectedFolderId={selectedFolderId}
              onSelectFolder={setSelectedFolderId}
              onCreateFolder={(parentId) => {
                void handleCreateFolder(parentId);
              }}
              onRenameFolder={(id, name) => {
                void handleRenameFolder(id, name);
              }}
              onDeleteFolder={(id) => {
                void handleDeleteFolder(id);
              }}
              onMoveProject={(projectId, folderId) => {
                void handleMoveProject(projectId, folderId);
              }}
            />
          </aside>
          <div style={{ flex: 1, minWidth: 0 }}>
          <div className="home-hero">
            <div>
              <h1>Good morning, Jules</h1>
              <p>
                {weekCount} meeting{weekCount === 1 ? "" : "s"} captured this week ·{" "}
                {projects.length} active project{projects.length === 1 ? "" : "s"}
              </p>
            </div>
            <button className="btn btn-default btn-md" onClick={openNewProject}>
              <Plus size={13} /> New project
            </button>
          </div>

          <div className="filter-row">
            <div className="tabs">
              {FILTER_TABS.map((t) => (
                <button
                  key={t}
                  className={`tab ${filter === t ? "active" : ""}`}
                  onClick={() => setFilter(t)}
                >
                  {t}
                </button>
              ))}
            </div>
            <div className="spacer" />
            <button className="btn btn-outline btn-sm" onClick={() => toast("Filter coming soon")}>
              <Filter size={13} /> Filter
            </button>
            <button className="btn btn-outline btn-sm" onClick={() => toast("Sort coming soon")}>
              <Sort size={13} /> Sort
            </button>
          </div>

          <div className="section-title">Projects · {visibleProjects.length}</div>
          {visibleProjects.length === 0 ? (
            <div
              style={{
                padding: "32px",
                border: "1px dashed hsl(var(--border))",
                borderRadius: 12,
                textAlign: "center",
                color: "hsl(var(--muted-foreground))",
                font: '450 13px/1.5 Inter',
              }}
            >
              No projects match this filter.{" "}
              <button
                onClick={() => setFilter("All")}
                style={{
                  color: "hsl(var(--foreground))",
                  textDecoration: "underline",
                  background: "none",
                  border: 0,
                  cursor: "pointer",
                  padding: 0,
                }}
              >
                Reset
              </button>
            </div>
          ) : (
            <div className="project-grid">
              {visibleProjects.map((p) => {
                const count = p.meeting_count ?? 0;
                return (
                  <button
                    key={p.id}
                    className="project-card"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("application/x-summit-project", p.id);
                      e.dataTransfer.setData("text/plain", p.id);
                    }}
                    onClick={() => onNavigate("dashboard", p.id)}
                  >
                    <div className="head">
                      <span className="badge">{projectTagLabel(p.category)}</span>
                      <span className="arrow-btn">
                        <ArrowRight size={14} />
                      </span>
                    </div>
                    <div className="title">{p.name}</div>
                    <div className="sub">
                      {count} meeting{count === 1 ? "" : "s"}
                    </div>
                    <div className="desc">{p.description}</div>
                    <div className="foot">
                      <span className="last">Last updated · {formatLastUpdated(p.created_at)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <div className="section-title">Recent meetings · {recentMeetings.length}</div>
          <div className="list">
            {recentMeetings.map((m) => {
              const proj = projects.find((p) => p.id === m.project_id);
              return (
                <button
                  key={m.id}
                  className="list-row"
                  onClick={() =>
                    proj ? onNavigate("dashboard", proj.id) : onNavigate("dashboard")
                  }
                >
                  <span className="dot" />
                  <span className="title">{m.title ?? "Untitled meeting"}</span>
                  <span className="meta">
                    {proj ? <span className="badge badge-outline">{proj.name}</span> : null}
                    <span>{formatShortDate(m.recorded_at ?? m.created_at)}</span>
                    {formatDuration(m.duration_sec) ? (
                      <>
                        <span>·</span>
                        <span>{formatDuration(m.duration_sec)}</span>
                      </>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}
