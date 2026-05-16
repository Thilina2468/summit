// components.jsx — shared UI components used across pages

const { useState: useSt } = React;

// ── Confirm Dialog ──
const ConfirmDialog = ({ open, title, message, confirmLabel, onConfirm, onCancel }) => {
  React.useEffect(() => {
    if (!open) return;
    const h = (e) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open]);
  if (!open) return null;
  return (
    <div className="dialog-backdrop" onClick={onCancel}>
      <div className="confirm-dialog" onClick={e => e.stopPropagation()}>
        <div className="confirm-icon">
          <Icons.Trash size={20}/>
        </div>
        <h3>{title}</h3>
        <p>{message}</p>
        <div className="confirm-actions">
          <button className="btn btn-ghost btn-md" onClick={onCancel}>Cancel</button>
          <button className="btn btn-danger btn-md" onClick={onConfirm}>{confirmLabel || 'Delete'}</button>
        </div>
      </div>
    </div>
  );
};

// ── Card Menu (three-dot dropdown) ──
const CardMenu = ({ onDelete }) => {
  const [open, setOpen] = useSt(false);
  const [confirmOpen, setConfirmOpen] = useSt(false);
  const ref = React.useRef(null);
  React.useEffect(() => {
    if (!open) return;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [open]);
  return (
    <>
      <span ref={ref} style={{ position: 'relative' }}>
        <span className="card-dots" onClick={() => setOpen(o => !o)}>
          <Icons.More size={14}/>
        </span>
        {open && (
          <div className="card-dropdown">
            <button className="card-dropdown-item danger" onClick={() => { setOpen(false); setConfirmOpen(true); }}>
              <Icons.Trash size={13}/> Delete project
            </button>
          </div>
        )}
      </span>
      <ConfirmDialog
        open={confirmOpen}
        title="Delete project"
        message="This will permanently delete the project and all its meetings, sources, and generated documents. This cannot be undone."
        confirmLabel="Delete project"
        onConfirm={() => { setConfirmOpen(false); onDelete(); }}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
};

const TopRight = ({ ctx, extra }) => (
  <>
    {extra}
    <button className="btn btn-ghost btn-icon" aria-label="Search" onClick={ctx.openSearch}><Icons.Search size={14}/></button>
    <button className="btn btn-ghost btn-icon" aria-label="Notifications" onClick={ctx.openNotifications}>
      <Icons.Bell size={14}/>
      <span style={{ position: 'absolute', top: 3, right: 3, width: 6, height: 6, borderRadius: '50%', background: 'hsl(var(--indigo))', boxShadow: '0 0 0 2px hsl(var(--background))' }}/>
    </button>
    <ThemeToggle theme={ctx.theme} onChange={ctx.setTheme} />
    <div style={{ width: 1, height: 18, background: 'hsl(var(--border))', margin: '0 4px' }} />
    <button className="btn btn-ghost" style={{ padding: 0, borderRadius: '50%' }} onClick={ctx.openAvatar}>
      <div className="avatar avatar-grad">JS</div>
    </button>
  </>
);

const ProjectCrumb = ({ ctx }) => (
  <Crumb>{ctx.project ? ctx.project.title : 'Workspace'}</Crumb>
);

Object.assign(window, { CardMenu, ConfirmDialog, TopRight, ProjectCrumb });
