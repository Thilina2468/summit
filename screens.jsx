// screens.jsx — all screens with shadcn primitives + light/dark + NotebookLM meeting detail

const { useState } = React;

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

/* ===== Screen 1 — Home ===== */
const HomeScreen = ({ go, ctx, goToProject }) => {
  const [filter, setFilter] = useState("All");

  const kindForFilter = { All: null, Saas: "saas", Media: "media", "Web Service": "web" };
  const visibleProjects =
    filter === "All" ? PROJECTS : PROJECTS.filter((p) => p.kind === kindForFilter[filter]);

  return (
    <div className="screen" data-screen-label="01 Home">
      <Topbar
        left={
          <>
            <Brand />
            <Crumb>Workspace</Crumb>
          </>
        }
        right={<TopRight ctx={ctx} />}
      />

      <div className="page no-bar">
        <div className="page-inner">
          <div className="home-hero">
            <div>
              <h1>Good morning, Jules</h1>
              <p>4 meetings captured this week · 3 active projects · 4 open action items</p>
            </div>
            <button className="btn btn-default btn-md" onClick={ctx.openNewProject}>
              <Icons.Plus size={13} /> New project
            </button>
          </div>

          <div className="filter-row">
            <div className="tabs">
              {["All", "Saas", "Media", "Web Service"].map((p) => (
                <button
                  key={p}
                  className={`tab ${filter === p ? "active" : ""}`}
                  onClick={() => setFilter(p)}
                >
                  {p}
                </button>
              ))}
            </div>
            <div className="spacer" />
            <button
              className="btn btn-outline btn-sm"
              onClick={() => ctx.toast("Filter coming soon")}
            >
              <Icons.Filter size={13} /> Filter
            </button>
            <button
              className="btn btn-outline btn-sm"
              onClick={() => ctx.toast("Sort coming soon")}
            >
              <Icons.Sort size={13} /> Sort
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
                font: "450 13px/1.5 Inter",
              }}
            >
              No projects match this filter.{" "}
              <button
                onClick={() => setFilter("All")}
                style={{ color: "hsl(var(--foreground))", textDecoration: "underline" }}
              >
                Reset
              </button>
            </div>
          ) : (
            <div className="project-grid">
              {visibleProjects.map((p) => (
                <button
                  key={p.id}
                  className="project-card"
                  onClick={() => goToProject(p.id, "dashboard")}
                >
                  <div className="head">
                    <span className="badge">{p.tag}</span>
                    <span className="arrow-btn">
                      <Icons.ArrowRight size={14} />
                    </span>
                  </div>
                  <div className="title">{p.title}</div>
                  <div className="sub">
                    {p.count} meeting{p.count > 1 ? "s" : ""}
                  </div>
                  <div className="desc">{p.desc}</div>
                  <div className="foot">
                    <span className="last">Last updated · {p.last}</span>
                  </div>
                </button>
              ))}
            </div>
          )}

          <div className="section-title">Recent meetings · 4</div>
          <div className="list">
            {RECENT.map((m, i) => {
              const proj = PROJECTS.find((p) => p.title === m.project);
              return (
                <button
                  key={i}
                  className="list-row"
                  onClick={() => (proj ? goToProject(proj.id, "meeting") : go("meeting"))}
                >
                  <span className="dot" />
                  <span className="title">{m.title}</span>
                  <span className="meta">
                    <span className="badge badge-outline">{m.project}</span>
                    <span>{m.short}</span>
                    <span>·</span>
                    <span>{m.dur}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ===== Screen 2 — Dashboard ===== */
const DashboardScreen = ({ go, setTab, ctx }) => (
  <div className="screen" data-screen-label="02 Dashboard">
    <Topbar
      left={
        <>
          <BackButton onClick={() => go("home")} />
          <Brand />
          <ProjectCrumb ctx={ctx} />
        </>
      }
      center={<NavPill active="Dashboard" onChange={setTab} />}
      right={<TopRight ctx={ctx} />}
    />

    <div className="page no-bar">
      <div className="page-inner">
        <div className="dash-head">
          <div>
            <h1>Dashboard</h1>
            <p>Overview of every project, meeting, and decision across your workspace.</p>
          </div>
          <button className="btn btn-outline btn-md" onClick={ctx.startRecording}>
            <Icons.Plus size={13} /> Capture meeting
          </button>
        </div>

        <div className="dash-grid">
          <div className="dash-card">
            <div className="hdr">
              <span className="name">Projects</span>
              <button className="btn btn-ghost btn-icon">
                <Icons.More size={14} />
              </button>
            </div>
            <div className="big">3</div>
            <div className="trend">
              <Icons.TrendUp size={11} /> +1 this month
            </div>
            <div className="body">
              {PROJECTS.map((p) => (
                <div key={p.id} className="dash-row">
                  <span className="name">
                    <span
                      className={`project-icon ${p.kind}`}
                      style={{ width: 20, height: 20, borderRadius: 5, fontSize: 10 }}
                    >
                      {p.icon}
                    </span>
                    {p.title}
                  </span>
                  <span className="right">
                    <span className="sub">
                      {p.count} meeting{p.count > 1 ? "s" : ""}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="dash-card">
            <div className="hdr">
              <span className="name">Total meetings</span>
              <button className="btn btn-ghost btn-icon">
                <Icons.More size={14} />
              </button>
            </div>
            <div className="big">4</div>
            <div className="trend">
              <Icons.TrendUp size={11} /> +4 this week
            </div>
            <div className="body" style={{ padding: "6px 0 0" }}>
              {MEETINGS.map((m) => (
                <div key={m.id} className="dash-row" style={{ padding: "10px 2px" }}>
                  <span className="name">
                    <span
                      className="dot"
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: "50%",
                        background: "hsl(var(--success))",
                        boxShadow: "0 0 0 3px hsl(var(--success) / 0.16)",
                        marginRight: 4,
                      }}
                    />
                    <span style={{ font: "500 13px/1.2 Inter" }}>{m.title}</span>
                  </span>
                  <span className="right">
                    <span className="badge badge-outline">Acme Corp</span>
                    <span className="sub">{m.short}</span>
                    <span className="sub">·</span>
                    <span className="sub">{m.dur}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="bot-row" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <div className="dash-card">
            <div className="hdr">
              <span className="name">Decisions</span>
              <Icons.Check size={12} />
            </div>
            <div className="big">4</div>
            <div className="trend" style={{ color: "hsl(var(--muted-foreground))" }}>
              Across all meetings
            </div>
            <div className="body">
              {DECISIONS.slice(0, 3).map((d, i) => (
                <div key={i} className="dash-row">
                  <span className="name" style={{ fontSize: 12 }}>
                    {d.t}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="dash-card">
            <div className="hdr">
              <span className="name">Action items</span>
              <Icons.Clock size={12} />
            </div>
            <div className="big">4</div>
            <div className="trend" style={{ color: "hsl(var(--warn))" }}>
              4 open · 1 urgent
            </div>
            <div className="body">
              {ACTIONS.slice(0, 3).map((a, i) => (
                <div key={i} className="dash-row">
                  <span className="name" style={{ fontSize: 12 }}>
                    <span className="checkbox" style={{ width: 11, height: 11 }} />
                    {a.t}
                  </span>
                  <span className="right">
                    <span className={`prio ${a.prio}`}>{a.prio}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="section-title" style={{ marginTop: 24 }}>
          Recent activity · {RECENT.length}
        </div>
        <div className="list">
          {RECENT.map((m, i) => {
            const proj = PROJECTS.find((p) => p.title === m.project);
            return (
              <button
                key={i}
                className="list-row"
                onClick={() => (proj ? ctx.goToProject(proj.id, "meeting") : go("meeting"))}
              >
                <span className="dot" />
                <span className="title">{m.title}</span>
                <span className="meta">
                  <span className="badge badge-outline">{m.project}</span>
                  <span>{m.short}</span>
                  <span>·</span>
                  <span>{m.dur}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  </div>
);

/* ===== Screen 3 — Summit (voice agent) ===== */
const SummitScreen = ({ go, setTab, ctx }) => {
  const [state, setState] = useState("idle");
  const orbConfig = React.useRef({ active: false, volume: 0 });

  // Auto-cycle the orb state to demonstrate the voice agent feel.
  React.useEffect(() => {
    let cancelled = false;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const run = async () => {
      while (!cancelled) {
        setState("listening");
        await sleep(2400);
        if (cancelled) return;
        setState("thinking");
        await sleep(900);
        if (cancelled) return;
        setState("speaking");
        await sleep(5200);
        if (cancelled) return;
        setState("idle");
        await sleep(1600);
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, []);

  // Drive the orb volume from state with a synthetic envelope.
  React.useEffect(() => {
    let raf = 0;
    const tick = () => {
      const t = performance.now();
      if (state === "speaking") {
        orbConfig.current.active = true;
        orbConfig.current.volume = Math.max(
          0,
          0.55 + Math.sin(t / 220) * 0.32 + Math.sin(t / 80) * 0.12 + (Math.random() - 0.5) * 0.08,
        );
      } else if (state === "listening") {
        orbConfig.current.active = true;
        orbConfig.current.volume = Math.max(
          0,
          0.18 + Math.sin(t / 800) * 0.05 + (Math.random() - 0.5) * 0.04,
        );
      } else if (state === "thinking") {
        orbConfig.current.active = true;
        orbConfig.current.volume = Math.max(0, 0.1 + Math.sin(t / 400) * 0.05);
      } else {
        orbConfig.current.active = false;
        orbConfig.current.volume = 0;
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [state]);

  return (
    <div className="screen" data-screen-label="03 Summit">
      <Topbar
        left={
          <>
            <BackButton onClick={() => go("home")} />
            <Brand />
            <ProjectCrumb ctx={ctx} />
          </>
        }
        center={<NavPill active="Summit" onChange={setTab} />}
        right={<TopRight ctx={ctx} />}
      />

      <div className="page summit-page">
        <div className="orb3d-wrap" data-state={state}>
          <div className="orb3d-halo" />
          <Orb3D config={orbConfig} size={520} intensity={3} color={0xc7d2fe} />
        </div>
      </div>

      <ChatBar placeholder="Ask Summit anything…" />
    </div>
  );
};

/* ===== Screen 4 — All Meetings ===== */
const MeetingsScreen = ({ go, setTab, ctx }) => (
  <div className="screen" data-screen-label="04 Meetings">
    <Topbar
      left={
        <>
          <BackButton onClick={() => go("home")} />
          <Brand />
          <ProjectCrumb ctx={ctx} />
        </>
      }
      center={<NavPill active="Meetings" onChange={setTab} />}
      right={<TopRight ctx={ctx} />}
    />

    <div className="page no-bar">
      <div className="page-inner">
        <div className="dash-head">
          <div>
            <h1>All meetings</h1>
            <p>Every captured session, transcribed and synthesized.</p>
          </div>
          <button className="btn btn-default btn-md" onClick={ctx.startRecording}>
            <Icons.Plus size={13} /> Start meeting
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
          {MEETINGS.map((m) => (
            <button key={m.id} className="meet-row" onClick={() => go("meeting")}>
              <span className="num-c">{m.n}</span>
              <span className="title-col">
                {m.title}
                <span className="s">Acme Corp · 4 speakers</span>
              </span>
              <span className="type">
                <span className="ind" />
                {m.type}
              </span>
              <span className="dur">{m.dur}</span>
              <span className="date">{m.date}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  </div>
);

/* ===== Screens 5 / 6 — Meeting Detail (NotebookLM-style) ===== */
const AddSourceModal = ({ open, onClose }) => {
  React.useEffect(() => {
    if (!open) return;
    const h = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="add-source-modal" onClick={(e) => e.stopPropagation()}>
        <button className="close" onClick={onClose} aria-label="Close">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
        <div className="body">
          <h2>
            Add sources to <span className="accent">your project</span>
          </h2>

          <div className="web-search-box">
            <div className="top">Search the web for new sources</div>
            <div className="row">
              <button className="web-pill">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
                </svg>
                Web <Icons.Chevron size={11} />
              </button>
              <button className="web-pill">
                <Icons.Sparkle size={12} /> Fast Research <Icons.Chevron size={11} />
              </button>
              <span className="spacer" />
              <button className="go">
                <Icons.Search size={14} />
              </button>
            </div>
          </div>

          <div className="drop-zone">
            <div className="heading">
              <div className="t">or drop your files</div>
              <div className="s">
                pdf, images, docs, audio, <u>and more</u>
              </div>
            </div>
            <div className="options">
              <button className="drop-opt">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <path d="m17 8-5-5-5 5M12 3v12" />
                </svg>
                Upload files
              </button>
              <button className="drop-opt">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                  <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                </svg>
                <span className="yt" />
                Websites
              </button>
              <button className="drop-opt">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                >
                  <path d="M12 2 4 16h6L18 2zM10 16l-4 6h12l-2-3M14 16l4 6" />
                </svg>
                Drive
              </button>
              <button className="drop-opt">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="8" y="2" width="8" height="4" rx="1" />
                  <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
                </svg>
                Copied text
              </button>
            </div>
          </div>
        </div>
        <div className="modal-progress">
          <div className="bar">
            <div className="fill" />
          </div>
          <span className="count">1 / 300</span>
        </div>
      </div>
    </div>
  );
};

const MeetingDetail = ({ go, ctx }) => {
  const [addOpen, setAddOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [docOpen, setDocOpen] = useState(null);
  const [recPanelOpen, setRecPanelOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [selected, setSelected] = useState(() =>
    Object.fromEntries(SOURCES.map((s) => [s.id, true])),
  );
  const selCount = Object.values(selected).filter(Boolean).length;
  const toggleSel = (id) => setSelected((s) => ({ ...s, [id]: !s[id] }));
  const allOn = selCount === SOURCES.length;
  const setAll = (v) => setSelected(Object.fromEntries(SOURCES.map((s) => [s.id, v])));

  const sourceColors = {
    transcript: "priya",
    pdf: "sara",
    doc: "priya",
    data: "dex",
    md: "adel",
    link: "dex",
  };

  const STUDIO_TILES = [
    { ico: <Icons.Doc size={18} />, label: "Meeting Summary", sub: "Recap & outcomes" },
    { ico: <Icons.Table size={18} />, label: "Action Items", sub: "Tasks · owners · due" },
    { ico: <Icons.Check size={18} />, label: "Decision Log", sub: "Decisions & reasons" },
    { ico: <Icons.Send size={18} />, label: "Follow-up Email", sub: "Ready-to-send recap" },
    {
      ico: <Icons.Cards size={18} />,
      label: "Requirements Doc",
      sub: "Functional · non-functional",
    },
    { ico: <Icons.Star size={18} />, label: "Briefing Doc", sub: "One-pager for missed" },
  ];

  const STUDIO_ITEMS = [
    {
      ico: <Icons.Doc size={14} />,
      name: "Kickoff — Meeting Summary",
      sub: "Generated · 2m ago",
      doc: "Meeting Summary",
    },
    {
      ico: <Icons.Send size={14} />,
      name: "Follow-up email · v2",
      sub: "Draft · 14m ago",
      doc: "Follow-up Email",
    },
    {
      ico: <Icons.Table size={14} />,
      name: "Action items export",
      sub: "4 tasks · yesterday",
      doc: "Action Items",
    },
  ];

  return (
    <div className="screen" data-screen-label="05 Meeting Detail">
      <Topbar
        left={
          <>
            <BackButton onClick={() => go("meetings")} />
            <Brand />
            <Crumb onClick={() => go("home")}>
              {ctx.project ? ctx.project.title : "Workspace"}
            </Crumb>
            <Crumb>Kickoff — Pricing &amp; Timeline</Crumb>
          </>
        }
        right={
          <>
            <button className="btn btn-outline btn-sm" onClick={() => setShareOpen(true)}>
              <Icons.Share size={13} /> Share
            </button>
            <button className="btn btn-outline btn-sm" onClick={ctx.openSettings}>
              <Icons.Settings size={13} /> Settings
            </button>
            <ThemeToggle theme={ctx.theme} onChange={ctx.setTheme} />
            <div
              style={{ width: 1, height: 18, background: "hsl(var(--border))", margin: "0 4px" }}
            />
            <button
              className="btn btn-ghost"
              style={{ padding: 0, borderRadius: "50%" }}
              onClick={ctx.openAvatar}
            >
              <div className="avatar avatar-grad">JS</div>
            </button>
          </>
        }
      />

      <div className="nb-page">
        {/* ============ Sources panel ============ */}
        <div className="nb-panel">
          <div className="nb-hd">
            <h3>Sources</h3>
            <button className="btn btn-ghost btn-icon" aria-label="Collapse">
              <Icons.Sort size={14} />
            </button>
          </div>

          <div style={{ padding: "0 12px 12px" }}>
            <button className="nb-add" onClick={() => setAddOpen(true)}>
              <Icons.Plus size={13} /> Add source
            </button>
          </div>

          <div style={{ padding: "0 12px 8px" }}>
            <div className="nb-search">
              <div className="nb-search-input">
                <Icons.Search size={13} />
                <input placeholder="Search sources…" />
                <Icons.Sparkle size={13} />
              </div>
              <div className="nb-search-row">
                <button className="nb-mode">
                  <Icons.Doc size={11} /> All files
                  <Icons.Chevron size={11} />
                </button>
                <button className="nb-mode">
                  <Icons.Filter size={11} /> Type
                  <Icons.Chevron size={11} />
                </button>
              </div>
            </div>
          </div>

          <div className="nb-body" style={{ paddingTop: 0 }}>
            <div className="nb-select-all">
              <span>Select all</span>
              <span
                className={`checkbox ${allOn ? "checked" : ""}`}
                onClick={() => setAll(!allOn)}
              />
            </div>

            {SOURCES.map((s) => (
              <div key={s.id} className="nb-source" onClick={() => toggleSel(s.id)}>
                <span className={`src-ico ${sourceColors[s.kind]}`}>
                  <Icons.Pdf size={14} />
                </span>
                <div className="src-meta">
                  <div className="src-name">{s.name}</div>
                  <div className="src-sub">{s.sub}</div>
                </div>
                <span className={`checkbox ${selected[s.id] ? "checked" : ""}`} />
              </div>
            ))}
          </div>
        </div>

        {/* ============ Chat (center) panel ============ */}
        <div className="nb-panel nb-chat">
          <div className="nb-hd">
            <h3>Chat</h3>
            <div className="actions">
              <button className="nb-customize">
                <Icons.Sparkle size={12} /> Customize
              </button>
              <button className="btn btn-ghost btn-icon">
                <Icons.Customize size={14} />
              </button>
              <button className="btn btn-ghost btn-icon">
                <Icons.More size={14} />
              </button>
            </div>
          </div>

          <div className="nb-chat-scroll">
            <h1 className="nb-doc-title">Kickoff — Pricing &amp; Timeline</h1>
            <div className="nb-doc-meta">{selCount} sources · May 10, 2026 · 4 speakers</div>

            <div className="nb-overview">
              The Acme team aligned on a <strong>flat $99/seat/month pricing model</strong>,
              replacing the previous per-meeting structure. The beta launch was{" "}
              <strong>delayed to August 15</strong> to accommodate an onboarding redesign. Two risks
              were raised: an <strong>SSO vendor blocker</strong> threatening two enterprise deals,
              and <strong>EU data residency demand</strong> from three customers — now added to Q3
              scope.
            </div>

            <div className="nb-suggestions">
              {[
                "What was decided about pricing?",
                "Who owns the SSO escalation?",
                "Summarize the Q3 timeline change.",
                "Draft a customer-facing one-pager.",
              ].map((q) => (
                <button key={q} className="nb-suggest" onClick={() => setChatInput(q)}>
                  <span className="qico">
                    <Icons.Sparkle size={11} />
                  </span>
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="nb-chat-foot">
            <div className="md-chat-bar">
              <div className="md-quick-row">
                <button className="md-quick" aria-label="History">
                  <Icons.Clock size={12} />
                </button>
                <button className="md-quick" onClick={() => setChatInput("What did I miss?")}>
                  <span className="slash">/</span> What did I miss
                </button>
                <button
                  className="md-quick"
                  onClick={() => setChatInput("Make me sound smart in this conversation.")}
                >
                  <span className="slash">/</span> Make me sound smart
                </button>
                <button
                  className="md-quick"
                  onClick={() => setChatInput("Suggest follow-up questions.")}
                >
                  <span className="slash">/</span> Suggest questions
                </button>
              </div>

              <div className="md-input-wrap">
                <input
                  className="md-input-bare"
                  placeholder="Ask anything"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && chatInput.trim()) {
                      ctx.toast(`Asked Summit: “${chatInput}”`);
                      setChatInput("");
                    }
                  }}
                  style={{ paddingLeft: 12 }}
                />
                <div className="md-input-actions">
                  <div className="md-rec-pill" aria-label="Recording controls">
                    <div className="wave">
                      <span className="b" />
                      <span className="b" />
                      <span className="b" />
                    </div>
                    <button
                      className="chev"
                      aria-label="Expand"
                      onClick={() => setRecPanelOpen(true)}
                    >
                      <Icons.Chevron size={11} dir="up" />
                    </button>
                    <button className="stop" aria-label="Stop recording">
                      <span className="sq" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ============ Studio panel ============ */}
        <div className="nb-panel">
          <div className="nb-hd">
            <h3>Studio</h3>
            <button className="btn btn-ghost btn-icon">
              <Icons.Grid size={14} />
            </button>
          </div>

          <div className="nb-body">
            <div className="nb-studio-grid">
              {STUDIO_TILES.map((t, i) => (
                <button key={i} className="studio-tile">
                  <div className="row">
                    {t.ico}
                    <Icons.Chevron size={12} dir="right" />
                  </div>
                  <div>
                    <div className="label">{t.label}</div>
                    <div className="tile-sub">{t.sub}</div>
                  </div>
                </button>
              ))}
            </div>

            <div className="nb-section-h">Generated</div>

            {STUDIO_ITEMS.map((it, i) => (
              <button key={i} className="studio-item" onClick={() => setDocOpen(it.doc)}>
                <span className="ico">{it.ico}</span>
                <div className="body">
                  <div className="name">{it.name}</div>
                  <div className="sub">{it.sub}</div>
                </div>
                <span className="more">
                  <Icons.More size={14} />
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <AddSourceModal open={addOpen} onClose={() => setAddOpen(false)} />
      <ShareModal open={shareOpen} onClose={() => setShareOpen(false)} />
      <DocViewerModal open={!!docOpen} name={docOpen} onClose={() => setDocOpen(null)} />
      <RecordingPanel open={recPanelOpen} onClose={() => setRecPanelOpen(false)} />
    </div>
  );
};

Object.assign(window, { HomeScreen, DashboardScreen, SummitScreen, MeetingsScreen, MeetingDetail });
