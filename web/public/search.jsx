// search.jsx — global cmdk-style search dialog

const { useState: useStateS, useEffect: useEffectS, useRef: useRefS } = React;

const SEARCH_DATA = [
  {
    group: "Quick actions",
    items: [
      {
        id: "qa-1",
        name: "Start a meeting",
        sub: "Capture audio in real time",
        ico: <Icons.Mic size={14} />,
        shortcut: "⌘M",
      },
      {
        id: "qa-2",
        name: "New project",
        sub: "Create a project folder",
        ico: <Icons.Plus size={14} />,
        shortcut: "⌘N",
      },
      {
        id: "qa-3",
        name: "Toggle theme",
        sub: "Light or dark",
        ico: <Icons.Moon size={14} />,
        shortcut: "⌘T",
      },
    ],
  },
  {
    group: "Projects",
    items: PROJECTS.map((p) => ({
      id: `proj-${p.id}`,
      name: p.title,
      sub: `${p.count} meeting${p.count > 1 ? "s" : ""}`,
      ico: (
        <span
          className={`project-icon ${p.kind}`}
          style={{ width: 22, height: 22, borderRadius: 5, fontSize: 11 }}
        >
          {p.icon}
        </span>
      ),
    })),
  },
  {
    group: "Meetings",
    items: MEETINGS.map((m) => ({
      id: `mtg-${m.id}`,
      name: m.title,
      sub: `${m.date} · ${m.dur}`,
      ico: <Icons.Doc size={14} />,
    })),
  },
  {
    group: "Pages",
    items: [
      { id: "p-1", name: "Dashboard", sub: "Workspace overview", ico: <Icons.Grid size={14} /> },
      { id: "p-2", name: "Summit", sub: "At a glance", ico: <Icons.SummitMark size={14} /> },
      { id: "p-3", name: "All meetings", sub: "Browse meetings", ico: <Icons.Table size={14} /> },
    ],
  },
];

function SearchDialog({ open, onClose, onNavigate }) {
  const [q, setQ] = useStateS("");
  const inputRef = useRefS(null);

  useEffectS(() => {
    if (open) {
      setQ("");
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  useEffectS(() => {
    if (!open) return;
    const h = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);

  if (!open) return null;

  const ql = q.trim().toLowerCase();
  const groups = SEARCH_DATA.map((g) => ({
    ...g,
    items: g.items.filter(
      (it) => !ql || it.name.toLowerCase().includes(ql) || it.sub.toLowerCase().includes(ql),
    ),
  })).filter((g) => g.items.length);

  const handle = (id) => {
    const projMatch = id.startsWith("proj-") ? id.replace("proj-", "") : null;
    if (id === "p-1" || id === "qa-2") onNavigate("dashboard");
    else if (id === "p-2") onNavigate("summit");
    else if (id === "p-3") onNavigate("meetings");
    else if (projMatch) onNavigate("dashboard", projMatch);
    else if (id.startsWith("mtg-")) onNavigate("meeting");
    onClose();
  };

  return (
    <div className="search-backdrop" onClick={onClose}>
      <div className="search-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="search-input-wrap">
          <span className="icon">
            <Icons.Search size={16} />
          </span>
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search projects, meetings, decisions, or run a command…"
          />
          <span className="esc">ESC</span>
        </div>

        <div className="search-body">
          {groups.length === 0 && (
            <div
              style={{
                padding: 32,
                textAlign: "center",
                color: "hsl(var(--muted-foreground))",
                font: "450 13px/1.4 Inter",
              }}
            >
              No results for “{q}”
            </div>
          )}
          {groups.map((g) => (
            <React.Fragment key={g.group}>
              <div className="search-group">{g.group}</div>
              {g.items.map((it) => (
                <button key={it.id} className="search-item" onClick={() => handle(it.id)}>
                  <span className="ico">{it.ico}</span>
                  <span className="name">{it.name}</span>
                  <span className="sub">{it.sub}</span>
                  {it.shortcut && <span className="shortcut">{it.shortcut}</span>}
                </button>
              ))}
            </React.Fragment>
          ))}
        </div>

        <div className="search-foot">
          <div className="hints">
            <span className="hint">
              <span className="kbd">↑↓</span> navigate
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

window.SearchDialog = SearchDialog;
