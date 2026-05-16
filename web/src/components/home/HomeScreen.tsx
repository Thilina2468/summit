import { useEffect, useRef, useState } from "react";
import { Topbar, Brand, Crumb } from "@/components/chrome/Topbar";
import { Plus, ArrowRight, Filter, Sort, More } from "@/components/chrome/Icons";
import { FolderTree } from "@/components/folders/FolderTree";
import { ConfirmDialog } from "@/components/overlays/ConfirmDialog";
import { useApi } from "@/hooks/use-api";
import {
  listFolders,
  createFolder,
  renameFolder,
  deleteFolder,
  moveProjectToFolder,
  deleteProject,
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
  refresh: () => void;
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

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

interface ProjectCardProps {
  project: Project;
  onOpen: () => void;
  onRequestDelete: () => void;
}

function ProjectCard({ project: p, onOpen, onRequestDelete }: ProjectCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", onClick);
    return () => window.removeEventListener("mousedown", onClick);
  }, [menuOpen]);

  const count = p.meeting_count ?? 0;

  return (
    <div
      className="project-card"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("application/x-summit-project", p.id);
        e.dataTransfer.setData("text/plain", p.id);
      }}
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
      style={{ position: "relative" }}
    >
      <div className="head">
        <span className="badge">{projectTagLabel(p.category)}</span>
        <div
          ref={menuRef}
          style={{ display: "inline-flex", alignItems: "center", gap: 4, position: "relative" }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            aria-label="Project actions"
            className="folder-action-btn"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((v) => !v);
            }}
            style={{
              width: 22,
              height: 22,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              background: "transparent",
              border: 0,
              color: "hsl(var(--muted-foreground))",
              borderRadius: 4,
              cursor: "pointer",
            }}
          >
            <More size={12} />
          </button>
          {menuOpen ? (
            <div
              role="menu"
              style={{
                position: "absolute",
                top: 26,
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
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen(false);
                  onRequestDelete();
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
                Delete project
              </button>
            </div>
          ) : null}
          <span className="arrow-btn">
            <ArrowRight size={14} />
          </span>
        </div>
      </div>
      <div className="title">{p.name}</div>
      <div className="sub">
        {count} meeting{count === 1 ? "" : "s"}
      </div>
      <div className="desc">{p.description}</div>
      <div className="foot">
        <span className="last">Last updated · {formatLastUpdated(p.created_at)}</span>
      </div>
    </div>
  );
}

export function HomeScreen({
  theme,
  onToggleTheme,
  onSearch,
  onNavigate,
  openNotifications,
  openNewProject,
  toast,
  refresh,
  projects,
  meetings,
}: SharedProps) {
  const [filter, setFilter] = useState<FilterTab>("All");
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const foldersApi = useApi<Folder[]>(() => listFolders());
  const folders: Folder[] = foldersApi.data ?? [];

  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);
  const [folderToDelete, setFolderToDelete] = useState<Folder | null>(null);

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
      toast(`Failed to create folder: ${errorMessage(e)}`);
    }
  }

  async function handleRenameFolder(id: string, name: string): Promise<void> {
    try {
      await renameFolder(id, name);
      foldersApi.reload();
    } catch (e: unknown) {
      toast(`Failed to rename folder: ${errorMessage(e)}`);
    }
  }

  function requestDeleteFolder(id: string): void {
    const folder = folders.find((f) => f.id === id) ?? null;
    if (folder) setFolderToDelete(folder);
  }

  async function confirmDeleteFolder(): Promise<void> {
    const folder = folderToDelete;
    if (!folder) return;
    try {
      await deleteFolder(folder.id);
      if (selectedFolderId === folder.id) setSelectedFolderId(null);
      foldersApi.reload();
      toast(`Folder “${folder.name}” deleted`);
    } catch (e: unknown) {
      toast(`Failed to delete: ${errorMessage(e)}`);
    } finally {
      setFolderToDelete(null);
    }
  }

  async function handleMoveProject(projectId: string, folderId: string | null): Promise<void> {
    try {
      await moveProjectToFolder(projectId, folderId);
      foldersApi.reload();
      toast(folderId ? "Project moved" : "Project moved to top level");
    } catch (e: unknown) {
      toast(`Failed to move project: ${errorMessage(e)}`);
    }
  }

  async function confirmDeleteProject(): Promise<void> {
    const project = projectToDelete;
    if (!project) return;
    try {
      await deleteProject(project.id);
      toast(`Project “${project.name}” deleted`);
      refresh();
      foldersApi.reload();
    } catch (e: unknown) {
      toast(`Failed to delete: ${errorMessage(e)}`);
    } finally {
      setProjectToDelete(null);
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
                requestDeleteFolder(id);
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
              {visibleProjects.map((p) => (
                <ProjectCard
                  key={p.id}
                  project={p}
                  onOpen={() => onNavigate("dashboard", p.id)}
                  onRequestDelete={() => setProjectToDelete(p)}
                />
              ))}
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

      <ConfirmDialog
        open={projectToDelete !== null}
        title="Delete project?"
        message={
          projectToDelete
            ? `“${projectToDelete.name}” and all its meetings will be removed. This can't be undone.`
            : ""
        }
        confirmLabel="Delete project"
        destructive
        onConfirm={() => confirmDeleteProject()}
        onCancel={() => setProjectToDelete(null)}
      />

      <ConfirmDialog
        open={folderToDelete !== null}
        title="Delete folder?"
        message={
          folderToDelete
            ? `“${folderToDelete.name}” will be removed. Projects and subfolders inside will move to the top level.`
            : ""
        }
        confirmLabel="Delete folder"
        destructive
        onConfirm={() => confirmDeleteFolder()}
        onCancel={() => setFolderToDelete(null)}
      />
    </div>
  );
}
