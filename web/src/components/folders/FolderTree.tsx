import { useMemo, useRef, useState } from "react";
import { Chevron, Plus, More } from "@/components/chrome/Icons";
import type { Folder, Project } from "@/types";

interface FolderTreeProps {
  folders: Folder[];
  projects: Project[];
  selectedFolderId: string | null;
  onSelectFolder: (id: string | null) => void;
  onCreateFolder: (parentId: string | null) => void;
  onRenameFolder: (id: string, name: string) => void;
  onDeleteFolder: (id: string) => void;
  onMoveProject: (projectId: string, folderId: string | null) => void;
}

interface FolderNode {
  folder: Folder;
  children: FolderNode[];
  /** Project count in this folder + all descendants. */
  totalCount: number;
}

function buildTree(folders: Folder[], projects: Project[]): FolderNode[] {
  const childrenByParent = new Map<string | null, Folder[]>();
  for (const f of folders) {
    const key = f.parent_id ?? null;
    const arr = childrenByParent.get(key) ?? [];
    arr.push(f);
    childrenByParent.set(key, arr);
  }

  const directCounts = new Map<string, number>();
  for (const p of projects) {
    const fid = p.folder_id ?? null;
    if (fid === null) continue;
    directCounts.set(fid, (directCounts.get(fid) ?? 0) + 1);
  }

  function build(parentId: string | null): FolderNode[] {
    const list = childrenByParent.get(parentId) ?? [];
    const sorted = [...list].sort((a, b) => a.name.localeCompare(b.name));
    return sorted.map((folder) => {
      const children = build(folder.id);
      const childTotal = children.reduce((acc, c) => acc + c.totalCount, 0);
      const totalCount = (directCounts.get(folder.id) ?? 0) + childTotal;
      return { folder, children, totalCount };
    });
  }

  return build(null);
}

interface FolderRowProps {
  node: FolderNode;
  depth: number;
  selectedFolderId: string | null;
  expanded: Set<string>;
  onToggleExpand: (id: string) => void;
  onSelectFolder: (id: string | null) => void;
  onCreateFolder: (parentId: string | null) => void;
  onRenameFolder: (id: string, name: string) => void;
  onDeleteFolder: (id: string) => void;
  onMoveProject: (projectId: string, folderId: string | null) => void;
}

function FolderRow({
  node,
  depth,
  selectedFolderId,
  expanded,
  onToggleExpand,
  onSelectFolder,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onMoveProject,
}: FolderRowProps) {
  const { folder, children, totalCount } = node;
  const isOpen = expanded.has(folder.id);
  const isSelected = selectedFolderId === folder.id;
  const hasChildren = children.length > 0;
  const [menuOpen, setMenuOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  function handleDragOver(e: React.DragEvent<HTMLDivElement>) {
    const types = e.dataTransfer.types;
    if (types.includes("application/x-summit-project")) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (!dragOver) setDragOver(true);
    }
  }

  function handleDragLeave() {
    if (dragOver) setDragOver(false);
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragOver(false);
    const projectId = e.dataTransfer.getData("application/x-summit-project");
    if (projectId) onMoveProject(projectId, folder.id);
  }

  function handleRename() {
    setMenuOpen(false);
    const next = window.prompt("Rename folder", folder.name);
    const trimmed = next?.trim();
    if (trimmed && trimmed !== folder.name) {
      onRenameFolder(folder.id, trimmed);
    }
  }

  function handleDelete() {
    setMenuOpen(false);
    const ok = window.confirm(
      `Delete folder "${folder.name}"? Projects and subfolders inside will move to the top level.`,
    );
    if (ok) onDeleteFolder(folder.id);
  }

  return (
    <>
      <div
        className={`folder-row ${isSelected ? "is-selected" : ""} ${dragOver ? "is-drag-over" : ""}`}
        style={{ paddingLeft: 8 + depth * 14 }}
        onClick={() => onSelectFolder(folder.id)}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <button
          type="button"
          className="folder-toggle"
          onClick={(e) => {
            e.stopPropagation();
            if (hasChildren) onToggleExpand(folder.id);
          }}
          aria-label={isOpen ? "Collapse" : "Expand"}
          data-empty={hasChildren ? "false" : "true"}
        >
          {hasChildren ? <Chevron size={11} dir={isOpen ? "down" : "right"} /> : null}
        </button>
        <span className="folder-name" title={folder.name}>
          {folder.name}
        </span>
        <span className="folder-count">{totalCount}</span>
        <span className="folder-actions">
          <button
            type="button"
            className="folder-action-btn"
            title="New subfolder"
            onClick={(e) => {
              e.stopPropagation();
              onCreateFolder(folder.id);
            }}
          >
            <Plus size={11} />
          </button>
          <div className="folder-menu-wrap" ref={menuRef}>
            <button
              type="button"
              className="folder-action-btn"
              title="More"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((v) => !v);
              }}
            >
              <More size={12} />
            </button>
            {menuOpen ? (
              <>
                <div
                  className="folder-menu-backdrop"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuOpen(false);
                  }}
                />
                <div className="folder-menu" onClick={(e) => e.stopPropagation()}>
                  <button type="button" onClick={handleRename}>
                    Rename
                  </button>
                  <button type="button" onClick={handleDelete} className="danger">
                    Delete
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </span>
      </div>
      {isOpen && hasChildren
        ? children.map((child) => (
            <FolderRow
              key={child.folder.id}
              node={child}
              depth={depth + 1}
              selectedFolderId={selectedFolderId}
              expanded={expanded}
              onToggleExpand={onToggleExpand}
              onSelectFolder={onSelectFolder}
              onCreateFolder={onCreateFolder}
              onRenameFolder={onRenameFolder}
              onDeleteFolder={onDeleteFolder}
              onMoveProject={onMoveProject}
            />
          ))
        : null}
    </>
  );
}

export function FolderTree({
  folders,
  projects,
  selectedFolderId,
  onSelectFolder,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onMoveProject,
}: FolderTreeProps) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [rootDragOver, setRootDragOver] = useState(false);

  const tree = useMemo(() => buildTree(folders, projects), [folders, projects]);
  const totalProjects = projects.length;

  function toggleExpand(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleRootDragOver(e: React.DragEvent<HTMLDivElement>) {
    const types = e.dataTransfer.types;
    if (types.includes("application/x-summit-project")) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (!rootDragOver) setRootDragOver(true);
    }
  }

  function handleRootDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setRootDragOver(false);
    const projectId = e.dataTransfer.getData("application/x-summit-project");
    if (projectId) onMoveProject(projectId, null);
  }

  return (
    <div className="folder-tree">
      <div className="folder-tree-head">
        <span className="folder-tree-title">Folders</span>
        <button
          type="button"
          className="folder-action-btn"
          title="New folder"
          onClick={() => onCreateFolder(null)}
        >
          <Plus size={11} />
        </button>
      </div>
      <div
        className={`folder-row is-root ${selectedFolderId === null ? "is-selected" : ""} ${
          rootDragOver ? "is-drag-over" : ""
        }`}
        onClick={() => onSelectFolder(null)}
        onDragOver={handleRootDragOver}
        onDragLeave={() => setRootDragOver(false)}
        onDrop={handleRootDrop}
      >
        <span className="folder-toggle" data-empty="true" />
        <span className="folder-name">All projects</span>
        <span className="folder-count">{totalProjects}</span>
      </div>
      <div className="tree-divider" />
      <div className="folder-tree-list">
        {tree.length === 0 ? (
          <div className="folder-empty">
            No folders yet.
            <button
              type="button"
              className="folder-empty-cta"
              onClick={() => onCreateFolder(null)}
            >
              Create one
            </button>
          </div>
        ) : (
          tree.map((node) => (
            <FolderRow
              key={node.folder.id}
              node={node}
              depth={0}
              selectedFolderId={selectedFolderId}
              expanded={expanded}
              onToggleExpand={toggleExpand}
              onSelectFolder={onSelectFolder}
              onCreateFolder={onCreateFolder}
              onRenameFolder={onRenameFolder}
              onDeleteFolder={onDeleteFolder}
              onMoveProject={onMoveProject}
            />
          ))
        )}
      </div>

      <style>{`
        .folder-tree {
          width: 240px;
          flex-shrink: 0;
          display: flex;
          flex-direction: column;
          font: 450 13px/1.4 Inter, system-ui, sans-serif;
          color: hsl(var(--foreground));
          user-select: none;
        }
        .folder-tree .folder-tree-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 4px 8px 8px;
        }
        .folder-tree .folder-tree-title {
          font: 600 11px/1 Inter, system-ui, sans-serif;
          letter-spacing: 0.06em;
          text-transform: uppercase;
          color: hsl(var(--muted-foreground));
        }
        .folder-tree .folder-row {
          position: relative;
          display: flex;
          align-items: center;
          gap: 6px;
          height: 30px;
          padding-right: 6px;
          border-radius: 6px;
          cursor: pointer;
          color: hsl(var(--foreground));
          transition: background-color 0.12s;
        }
        .folder-tree .folder-row:hover {
          background: hsl(var(--muted) / 0.6);
        }
        .folder-tree .folder-row.is-selected {
          background: hsl(var(--muted));
        }
        .folder-tree .folder-row.is-drag-over {
          background: hsl(var(--ring) / 0.14);
          outline: 1px dashed hsl(var(--ring) / 0.5);
          outline-offset: -2px;
        }
        .folder-tree .folder-toggle {
          width: 16px;
          height: 16px;
          flex-shrink: 0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: transparent;
          border: 0;
          padding: 0;
          color: hsl(var(--muted-foreground));
          cursor: pointer;
        }
        .folder-tree .folder-toggle[data-empty="true"] {
          cursor: default;
        }
        .folder-tree .folder-name {
          flex: 1;
          min-width: 0;
          overflow: hidden;
          white-space: nowrap;
          text-overflow: ellipsis;
          font-size: 13px;
        }
        .folder-tree .folder-count {
          font: 450 11px/1 Inter, system-ui, sans-serif;
          color: hsl(var(--muted-foreground));
          padding: 2px 6px;
          border-radius: 999px;
          background: hsl(var(--muted) / 0.5);
        }
        .folder-tree .folder-row.is-selected .folder-count {
          background: hsl(var(--background));
        }
        .folder-tree .folder-actions {
          display: none;
          align-items: center;
          gap: 2px;
        }
        .folder-tree .folder-row:hover .folder-actions {
          display: inline-flex;
        }
        .folder-tree .folder-action-btn {
          width: 20px;
          height: 20px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: transparent;
          color: hsl(var(--muted-foreground));
          border: 0;
          border-radius: 4px;
          cursor: pointer;
          padding: 0;
        }
        .folder-tree .folder-action-btn:hover {
          background: hsl(var(--background));
          color: hsl(var(--foreground));
        }
        .folder-tree .folder-menu-wrap {
          position: relative;
          display: inline-flex;
        }
        .folder-tree .folder-menu-backdrop {
          position: fixed;
          inset: 0;
          z-index: 30;
        }
        .folder-tree .folder-menu {
          position: absolute;
          top: 22px;
          right: 0;
          z-index: 31;
          min-width: 120px;
          background: hsl(var(--popover, var(--card)));
          border: 1px solid hsl(var(--border));
          border-radius: 8px;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
          padding: 4px;
          display: flex;
          flex-direction: column;
          gap: 1px;
        }
        .folder-tree .folder-menu button {
          text-align: left;
          padding: 6px 8px;
          font: 450 12px/1.2 Inter, system-ui, sans-serif;
          background: transparent;
          border: 0;
          border-radius: 4px;
          color: hsl(var(--foreground));
          cursor: pointer;
        }
        .folder-tree .folder-menu button:hover {
          background: hsl(var(--muted));
        }
        .folder-tree .folder-menu button.danger {
          color: hsl(var(--destructive, 0 70% 50%));
        }
        .folder-tree .tree-divider {
          height: 1px;
          background: hsl(var(--border));
          margin: 8px 0;
        }
        .folder-tree .folder-tree-list {
          display: flex;
          flex-direction: column;
          gap: 1px;
          overflow-y: auto;
        }
        .folder-tree .folder-empty {
          padding: 12px 8px;
          color: hsl(var(--muted-foreground));
          font-size: 12px;
        }
        .folder-tree .folder-empty-cta {
          display: block;
          margin-top: 4px;
          background: none;
          border: 0;
          padding: 0;
          color: hsl(var(--foreground));
          text-decoration: underline;
          cursor: pointer;
          font: inherit;
        }
      `}</style>
    </div>
  );
}
