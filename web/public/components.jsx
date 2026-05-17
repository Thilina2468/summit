// components.jsx — shared UI components used across pages

const { useState: useSt } = React;

// ── Confirm Dialog ──
// Portaled to document.body so it escapes any ancestor with `transform`,
// `filter`, `will-change`, or `contain` — those create a new containing block
// for `position: fixed` descendants and would otherwise clip the backdrop.
// `.project-card:hover` has `transform: translateY(-2px)`, which is exactly
// the case that breaks an inline-rendered dialog.
const ConfirmDialog = ({ open, title, message, confirmLabel, onConfirm, onCancel }) => {
  React.useEffect(() => {
    if (!open) return;
    const h = (e) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open]);
  if (!open) return null;
  return ReactDOM.createPortal(
    <div className="dialog-backdrop" onClick={onCancel}>
      <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="confirm-icon">
          <Icons.Trash size={20} />
        </div>
        <h3>{title}</h3>
        <p>{message}</p>
        <div className="confirm-actions">
          <button className="btn btn-ghost btn-md" onClick={onCancel}>
            Cancel
          </button>
          <button className="btn btn-danger btn-md" onClick={onConfirm}>
            {confirmLabel || "Delete"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

// ── Card Menu (three-dot dropdown) ──
// Module-level coordinator: only one menu can be open at a time.
const _menuListeners = new Set();
const _setOpenMenu = (id) => _menuListeners.forEach((fn) => fn(id));

const CardMenu = ({ onEdit, onDelete, entityLabel = "project", confirmMessage }) => {
  const myId = React.useMemo(() => Symbol("menu"), []);
  const [openId, setOpenId] = useSt(null);
  const [confirmOpen, setConfirmOpen] = useSt(false);
  const ref = React.useRef(null);
  const open = openId === myId;

  // Subscribe to the global coordinator so opening one closes all others.
  React.useEffect(() => {
    _menuListeners.add(setOpenId);
    return () => _menuListeners.delete(setOpenId);
  }, []);

  // Close on outside click. Only the currently-open menu listens, so closed
  // instances can't race and unmount the open dropdown before its click fires.
  React.useEffect(() => {
    if (!open) return;
    const close = (e) => {
      if (ref.current && !ref.current.contains(e.target)) _setOpenMenu(null);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [open]);

  const cap = entityLabel.charAt(0).toUpperCase() + entityLabel.slice(1);
  const defaultMsg =
    "This will permanently delete the " +
    entityLabel +
    " and all its associated data. This cannot be undone.";

  return (
    <>
      <span ref={ref} style={{ position: "relative" }}>
        <span
          className="card-dots"
          onClick={(e) => {
            e.stopPropagation();
            _setOpenMenu(open ? null : myId);
          }}
        >
          <Icons.More size={14} />
        </span>
        {open && (
          <div className="card-dropdown">
            {onEdit && (
              <button
                className="card-dropdown-item"
                onClick={(e) => {
                  e.stopPropagation();
                  _setOpenMenu(null);
                  onEdit();
                }}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
                </svg>
                Edit {entityLabel}
              </button>
            )}
            <button
              className="card-dropdown-item danger"
              onClick={(e) => {
                e.stopPropagation();
                _setOpenMenu(null);
                setConfirmOpen(true);
              }}
            >
              <Icons.Trash size={13} /> Delete {entityLabel}
            </button>
          </div>
        )}
      </span>
      <ConfirmDialog
        open={confirmOpen}
        title={"Delete " + entityLabel}
        message={confirmMessage || defaultMsg}
        confirmLabel={"Delete " + cap}
        onConfirm={() => {
          setConfirmOpen(false);
          onDelete();
        }}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
};

const TopRight = ({ ctx, extra }) => (
  <>
    {extra}
    <button className="btn btn-ghost btn-icon" aria-label="Search" onClick={ctx.openSearch}>
      <Icons.Search size={14} />
    </button>
    <button
      className="btn btn-ghost btn-icon"
      aria-label="Notifications"
      onClick={ctx.openNotifications}
    >
      <Icons.Bell size={14} />
      <span
        style={{
          position: "absolute",
          top: 3,
          right: 3,
          width: 6,
          height: 6,
          borderRadius: "50%",
          background: "hsl(var(--indigo))",
          boxShadow: "0 0 0 2px hsl(var(--background))",
        }}
      />
    </button>
    <ThemeToggle theme={ctx.theme} onChange={ctx.setTheme} />
    <div style={{ width: 1, height: 18, background: "hsl(var(--border))", margin: "0 4px" }} />
    <button
      className="btn btn-ghost"
      style={{ padding: 0, borderRadius: "50%" }}
      onClick={ctx.openAvatar}
    >
      <div className="avatar avatar-grad">JS</div>
    </button>
  </>
);

const ProjectCrumb = ({ ctx }) => <Crumb>{ctx.project ? ctx.project.title : "Workspace"}</Crumb>;

Object.assign(window, { CardMenu, ConfirmDialog, TopRight, ProjectCrumb });
