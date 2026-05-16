// screens.jsx — all screens with shadcn primitives + light/dark + NotebookLM meeting detail

const { useState } = React;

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

/* ===== Screen 1 — Home ===== */
const HomeScreen = ({ go, ctx, goToProject }) => {
  const [filter, setFilter] = useState('All');

  const kindForFilter = { 'All': null, 'Saas': 'saas', 'Media': 'media', 'Web Service': 'web' };
  const visibleProjects = filter === 'All'
    ? PROJECTS
    : PROJECTS.filter(p => p.kind === kindForFilter[filter]);

  return (
    <div className="screen" data-screen-label="01 Home">
      <Topbar
        left={<><Brand /><Crumb>Workspace</Crumb></>}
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
              <Icons.Plus size={13}/> New project
            </button>
          </div>

          <div className="filter-row">
            <div className="tabs">
              {['All', 'Saas', 'Media', 'Web Service'].map(p => (
                <button key={p} className={`tab ${filter === p ? 'active' : ''}`} onClick={() => setFilter(p)}>{p}</button>
              ))}
            </div>
            <div className="spacer" />
            <button className="btn btn-outline btn-sm" onClick={() => ctx.toast('Filter coming soon')}><Icons.Filter size={13}/> Filter</button>
            <button className="btn btn-outline btn-sm" onClick={() => ctx.toast('Sort coming soon')}><Icons.Sort size={13}/> Sort</button>
          </div>

          <div className="section-title">Projects · {visibleProjects.length}</div>
          {visibleProjects.length === 0 ? (
            <div style={{
              padding: '32px',
              border: '1px dashed hsl(var(--border))',
              borderRadius: 12,
              textAlign: 'center',
              color: 'hsl(var(--muted-foreground))',
              font: '450 13px/1.5 Inter',
            }}>
              No projects match this filter. <button onClick={() => setFilter('All')} style={{ color: 'hsl(var(--foreground))', textDecoration: 'underline' }}>Reset</button>
            </div>
          ) : (
            <div className="project-grid">
              {visibleProjects.map(p => (
                <button key={p.id} className="project-card" onClick={() => goToProject(p.id, 'dashboard')}>
                  <div className="head">
                    <span className="badge">{p.tag}</span>
                    <span className="arrow-btn"><Icons.ArrowRight size={14}/></span>
                  </div>
                  <div className="title">{p.title}</div>
                  <div className="sub">{p.count} meeting{p.count > 1 ? 's' : ''}</div>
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
              const proj = PROJECTS.find(p => p.title === m.project);
              return (
                <button key={i} className="list-row" onClick={() => proj ? goToProject(proj.id, 'meeting') : go('meeting')}>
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
const TimelineStrip = ({ ctx, go }) => {
  const [range, setRange] = React.useState('Week');

  const meetingsByDay = {};
  RECENT.forEach(m => { meetingsByDay[m.short] = m; });

  // 7 items: 4 past meetings, 2 empty days, 1 scheduled today
  const items = [
    { date: 'MON · 10' },
    { date: 'TUE · 11' },
    { date: 'WED · 12' },
    { date: 'THU · 13' },
    { date: 'FRI · 14', empty: true },
    { date: 'SAT · 15', empty: true },
    { date: 'SUN · 16', current: true, title: 'Weekly Acme Sync', desc: 'Carry-overs from kickoff and pricing review. Tomorrow 10:00 AM.' },
  ];

  // Hydrate past meetings into items by short date
  const dayMap = { 'MON · 10': 'May 10', 'TUE · 11': 'May 11', 'WED · 12': 'May 12', 'THU · 13': 'May 13' };
  items.forEach(it => {
    const short = dayMap[it.date];
    const m = short && meetingsByDay[short];
    if (m) {
      it.title = m.title;
      it.desc = `${m.project} · ${m.dur}`;
      it.meeting = m;
      it.done = true;
    }
  });

  return (
    <div className="timeline">
      <div className="timeline-hd">
        <div>
          <span className="t">This week</span>
          <span className="sub">May 10 – May 16, 2026</span>
        </div>
        <div className="timeline-range">
          {['Week', 'Month', 'Quarter'].map(r => (
            <button key={r} className={range === r ? 'active' : ''} onClick={() => setRange(r)}>{r}</button>
          ))}
        </div>
      </div>

      <div className="tl">
        {items.map((it, i) => {
          const cls = it.current ? 'current' : it.done ? 'done' : it.empty ? 'scheduled' : '';
          const proj = it.meeting ? PROJECTS.find(p => p.title === it.meeting.project) : null;
          const clickable = !!it.meeting;
          return (
            <div
              key={i}
              className={`tl-item ${cls} ${clickable ? 'clickable' : ''}`}
              onClick={clickable ? () => proj ? ctx.goToProject(proj.id, 'meeting') : go('meeting') : undefined}
            >
              <div className="tl-header">
                <div className="tl-date">{it.date}</div>
                <div className="tl-title">{it.title || '—'}</div>
                <div className="tl-axis">
                  <div className="tl-indicator"/>
                </div>
              </div>
              <div className="tl-content">{it.desc || (it.empty ? 'No meeting' : '')}</div>
            </div>
          );
        })}
      </div>

      <div className="tl-legend">
        <span className="item"><span className="swatch"/> Past meeting</span>
        <span className="item"><span className="swatch current"/> Today</span>
        <span className="item"><span className="swatch scheduled"/> Scheduled</span>
      </div>
    </div>
  );
};

const PrepCard = ({ ctx, go }) => {
  const [checked, setChecked] = useState({});
  return (
    <div className="prep-card">
      <div className="bg-orb" />
      <div className="prep-eyebrow"><span className="dot" /> Prep for next meeting</div>
      <h2>{NEXT_MEETING.title}</h2>
      <div className="prep-meta">
        <span className="badge badge-outline">{NEXT_MEETING.project}</span>
        <span>·</span>
        <span>{NEXT_MEETING.when}</span>
      </div>

      <div className="prep-section-h">
        Carry-overs <span className="count">{PREP_CARRYOVERS.length}</span>
      </div>
      {PREP_CARRYOVERS.map((c, i) => (
        <div key={i} className="carryover">
          <span
            className={`checkbox ${checked[i] ? 'checked' : ''}`}
            onClick={() => setChecked(s => ({ ...s, [i]: !s[i] }))}
          />
          <span className="t" style={{ textDecoration: checked[i] ? 'line-through' : 'none', opacity: checked[i] ? 0.5 : 1 }}>{c.t}</span>
          <span className="who">{c.who}</span>
        </div>
      ))}

      <div className="recap-snippet">
        <div>
          <div className="lbl">Last time you decided</div>
          {NEXT_MEETING.recap}
        </div>
      </div>

      <div className="prep-actions">
        <button className="btn btn-outline btn-md">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
            <path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
          </svg>
          Edit agenda
        </button>
        <button className="btn btn-default btn-md" onClick={ctx.startRecording}>
          <Icons.Plus size={13}/> Start meeting
        </button>
      </div>
    </div>
  );
};

const LoopsCard = ({ ctx, go }) => (
  <div className="loops-card">
    <div className="h">
      <h2>Open loops</h2>
      <span className="badge badge-secondary">{OPEN_LOOPS.length}</span>
    </div>
    <div className="sub">Unresolved across the workspace, sorted by staleness</div>
    <div className="body">
      {OPEN_LOOPS.slice(0, 5).map((l, i) => (
        <button key={i} className={`loop-row ${l.kind}`}>
          <span className="ico-tile" aria-hidden>{l.glyph}</span>
          <div className="body">
            <div className="t">
              {l.t}
              {l.pill && <span className="pill">{l.pill}</span>}
            </div>
            <div className="s">{l.s}</div>
          </div>
          <span style={{ font: '500 10.5px/1 "Geist Mono", monospace', color: 'hsl(var(--muted-foreground))', marginTop: 8, fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>
            {l.days}d
          </span>
        </button>
      ))}
    </div>
    <div className="ftr">
      <span style={{ font: '450 11.5px/1 Inter', color: 'hsl(var(--muted-foreground))' }}>{OPEN_LOOPS.length} open</span>
      <button className="ftr-link">View all <Icons.ArrowRight size={11}/></button>
    </div>
  </div>
);

const DashboardScreen = ({ go, setTab, ctx }) => (
  <div className="screen" data-screen-label="02 Dashboard">
    <Topbar
      left={<><BackButton onClick={() => go('home')}/><Brand /><ProjectCrumb ctx={ctx} /></>}
      center={<NavPill active="Dashboard" onChange={setTab} />}
      right={<TopRight ctx={ctx} />}
    />

    <div className="page no-bar">
      <div className="page-inner">
        <div className="dash-head">
          <div>
            <h1>Dashboard</h1>
            <p>What's next, what's lingering, and where the week is going.</p>
          </div>
        </div>

        <TimelineStrip ctx={ctx} go={go} />

        <div className="dash-3-cols" style={{ marginTop: 16 }}>
          <PrepCard ctx={ctx} go={go} />
          <LoopsCard ctx={ctx} go={go} />
        </div>

        <div className="section-title" style={{ marginTop: 24 }}>Recent meetings · {RECENT.length}</div>
        <div className="list">
          {RECENT.map((m, i) => {
            const proj = PROJECTS.find(p => p.title === m.project);
            return (
              <button key={i} className="list-row" onClick={() => proj ? ctx.goToProject(proj.id, 'meeting') : go('meeting')}>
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
  const [state, setState] = useState('idle');
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const orbConfig = React.useRef({ active: false, volume: 0 });

  const EXCHANGES = React.useMemo(() => ({
    'what did we decide about pricing': 'Three decisions came out of the Acme kickoff. The team adopted a flat $99 per seat per month pricing model, settled on a 14-day free trial with no credit card, and pushed the beta launch to August 15.',
    'who owns the sso escalation': 'Sara is escalating it through the vendor\'s VP this week. Two enterprise deals depend on resolution within the next few days — flagged as urgent.',
    'when is the gdpr one-pager due': 'Dex is drafting it. Targeting end of day tomorrow, May 15th. Three customers are waiting on it.',
  }), []);

  const submitMessage = (text) => {
    const t = text.trim();
    if (!t) return;
    setMessages(prev => [...prev, { role: 'user', text: t }]);
    setInput('');
    setState('thinking');

    setTimeout(() => {
      setState('speaking');
      const key = Object.keys(EXCHANGES).find(k => t.toLowerCase().includes(k.split(' ')[0]));
      const reply = key
        ? EXCHANGES[key]
        : 'Let me check the meeting transcripts for that. Based on recent meetings, the team has been focused on pricing, the Q3 timeline, and the SSO vendor blocker.';
      let i = 0;
      const stream = setInterval(() => {
        i += 3 + Math.random() * 4;
        setMessages(prev => {
          const last = prev[prev.length - 1];
          if (last?.role === 'assistant' && last.streaming) {
            return [...prev.slice(0, -1), { ...last, text: reply.slice(0, Math.min(i, reply.length)) }];
          }
          return [...prev, { role: 'assistant', text: reply.slice(0, i), streaming: true }];
        });
        if (i >= reply.length) {
          clearInterval(stream);
          setMessages(prev => {
            const last = prev[prev.length - 1];
            return [...prev.slice(0, -1), { ...last, text: reply, streaming: false }];
          });
          setState('idle');
        }
      }, 60);
    }, 700);
  };

  // Volume envelope for the orb
  React.useEffect(() => {
    let raf = 0;
    const tick = () => {
      const t = performance.now();
      if (state === 'speaking') {
        orbConfig.current.active = true;
        orbConfig.current.volume = Math.max(0,
          0.55 + Math.sin(t / 220) * 0.32 + Math.sin(t / 80) * 0.12 + (Math.random() - 0.5) * 0.08);
      } else if (state === 'listening') {
        orbConfig.current.active = true;
        orbConfig.current.volume = Math.max(0, 0.18 + Math.sin(t / 800) * 0.05);
      } else if (state === 'thinking') {
        orbConfig.current.active = true;
        orbConfig.current.volume = Math.max(0, 0.10 + Math.sin(t / 400) * 0.05);
      } else {
        orbConfig.current.active = false;
        orbConfig.current.volume = 0;
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [state]);

  const active = messages.length > 0;

  // Auto-scroll
  const scrollRef = React.useRef(null);
  React.useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages]);

  return (
    <div className="screen" data-screen-label="03 Summit">
      <Topbar
        left={<><BackButton onClick={() => go('home')}/><Brand /><ProjectCrumb ctx={ctx} /></>}
        center={<NavPill active="Summit" onChange={setTab} />}
        right={<TopRight ctx={ctx} />}
      />

      <div className="summit-voice" data-active={active}>
        {active && (
          <div className="transcript" ref={scrollRef}>
            {messages.map((m, i) => (
              <div key={i} className={`msg ${m.role}`}>{m.text}</div>
            ))}
          </div>
        )}
        <div className="orb-shelf">
          <div className="wrap">
            <div className="orb3d-wrap" data-state={state}>
              <div className="orb3d-halo" />
              <Orb3D config={orbConfig} size={520} intensity={3} color={0xc7d2fe} />
            </div>
          </div>
        </div>
      </div>

      <div className="chat-bar">
        <div className="chat-wrap">
          <span className="chat-lead"><Icons.Search size={14}/></span>
          <input
            className="chat-input-bare"
            placeholder="Ask Summit anything…"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') submitMessage(input); }}
          />
          <button className="btn btn-ghost btn-icon" aria-label="Voice"><Icons.Mic size={14} /></button>
          <button className="btn btn-default btn-icon" aria-label="Send" onClick={() => submitMessage(input)}>
            <Icons.Send size={13} />
          </button>
        </div>
      </div>
    </div>
  );
};

/* ===== Screen 4 — All Meetings ===== */
const MeetingsScreen = ({ go, setTab, ctx }) => (
  <div className="screen" data-screen-label="04 Meetings">
    <Topbar
      left={<><BackButton onClick={() => go('home')}/><Brand /><ProjectCrumb ctx={ctx} /></>}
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
            <Icons.Plus size={13}/> Start meeting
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
          {MEETINGS.map(m => (
            <button key={m.id} className="meet-row" onClick={() => go('meeting')}>
              <span className="num-c">{m.n}</span>
              <span className="title-col">
                {m.title}
                <span className="s">Acme Corp · 4 speakers</span>
              </span>
              <span className="type"><span className="ind"/>{m.type}</span>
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
    const h = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="add-source-modal" onClick={e => e.stopPropagation()}>
        <button className="close" onClick={onClose} aria-label="Close">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 6 6 18M6 6l12 12"/>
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
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>
                Web <Icons.Chevron size={11}/>
              </button>
              <button className="web-pill">
                <Icons.Sparkle size={12}/> Fast Research <Icons.Chevron size={11}/>
              </button>
              <span className="spacer"/>
              <button className="go"><Icons.Search size={14}/></button>
            </div>
          </div>

          <div className="drop-zone">
            <div className="heading">
              <div className="t">or drop your files</div>
              <div className="s">pdf, images, docs, audio, <u>and more</u></div>
            </div>
            <div className="options">
              <button className="drop-opt">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5M12 3v12"/></svg>
                Upload files
              </button>
              <button className="drop-opt">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
                Websites
              </button>
              <button className="drop-opt">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M12 2 4 16h6L18 2zM10 16l-4 6h12l-2-3M14 16l4 6"/></svg>
                Drive
              </button>
              <button className="drop-opt">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg>
                Copied text
              </button>
            </div>
          </div>
        </div>
        <div className="modal-progress">
          <div className="bar"><div className="fill"/></div>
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
  const [recState, setRecState] = useState('recording'); // 'recording' | 'stopping'
  const [chatInput, setChatInput] = useState('');
  const [selected, setSelected] = useState(() => Object.fromEntries(SOURCES.map(s => [s.id, true])));
  const selCount = Object.values(selected).filter(Boolean).length;
  const toggleSel = (id) => setSelected(s => ({ ...s, [id]: !s[id] }));
  const allOn = selCount === SOURCES.length;
  const setAll = (v) => setSelected(Object.fromEntries(SOURCES.map(s => [s.id, v])));

  const sourceColors = {
    transcript: 'priya',
    pdf:        'sara',
    doc:        'priya',
    data:       'dex',
    md:         'adel',
    link:       'dex',
  };

  const STUDIO_TILES = [
    { ico: <Icons.Doc size={18}/>,    label: 'Meeting Summary',  sub: 'Recap & outcomes' },
    { ico: <Icons.Table size={18}/>,  label: 'Action Items',     sub: 'Tasks · owners · due' },
    { ico: <Icons.Check size={18}/>,  label: 'Decision Log',     sub: 'Decisions & reasons' },
    { ico: <Icons.Send size={18}/>,   label: 'Follow-up Email',  sub: 'Ready-to-send recap' },
    { ico: <Icons.Cards size={18}/>,  label: 'Requirements Doc', sub: 'Functional · non-functional' },
    { ico: <Icons.Star size={18}/>,   label: 'Briefing Doc',     sub: 'One-pager for missed' },
  ];

  const STUDIO_ITEMS = [
    { ico: <Icons.Doc size={14}/>,    name: 'Kickoff — Meeting Summary',  sub: 'Generated · 2m ago',    doc: 'Meeting Summary' },
    { ico: <Icons.Send size={14}/>,   name: 'Follow-up email · v2',        sub: 'Draft · 14m ago',        doc: 'Follow-up Email' },
    { ico: <Icons.Table size={14}/>,  name: 'Action items export',         sub: '4 tasks · yesterday',    doc: 'Action Items' },
  ];

  return (
    <div className="screen" data-screen-label="05 Meeting Detail">
      <Topbar
        left={
          <>
            <BackButton onClick={() => go('meetings')}/>
            <Brand />
            <Crumb onClick={() => go('home')}>{ctx.project ? ctx.project.title : 'Workspace'}</Crumb>
            <Crumb>Kickoff — Pricing &amp; Timeline</Crumb>
          </>
        }
        right={
          <>
            <ThemeToggle theme={ctx.theme} onChange={ctx.setTheme} />
            <div style={{ width: 1, height: 18, background: 'hsl(var(--border))', margin: '0 4px' }} />
            <button className="btn btn-ghost" style={{ padding: 0, borderRadius: '50%' }} onClick={ctx.openAvatar}>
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
            <button className="btn btn-ghost btn-icon" aria-label="Collapse"><Icons.Sort size={14}/></button>
          </div>

          <div style={{ padding: '0 12px 12px' }}>
            <button className="nb-add" onClick={() => setAddOpen(true)}><Icons.Plus size={13}/> Add source</button>
          </div>

          <div style={{ padding: '0 12px 8px' }}>
            <div className="nb-search">
              <div className="nb-search-input">
                <Icons.Search size={13}/>
                <input placeholder="Search sources…" />
                <Icons.Sparkle size={13}/>
              </div>
              <div className="nb-search-row">
                <button className="nb-mode">
                  <Icons.Doc size={11}/> All files
                  <Icons.Chevron size={11}/>
                </button>
                <button className="nb-mode">
                  <Icons.Filter size={11}/> Type
                  <Icons.Chevron size={11}/>
                </button>
              </div>
            </div>
          </div>

          <div className="nb-body" style={{ paddingTop: 0 }}>
            <div className="nb-select-all">
              <span>Select all</span>
              <span
                className={`checkbox ${allOn ? 'checked' : ''}`}
                onClick={() => setAll(!allOn)}
              />
            </div>

            {SOURCES.map((s) => (
              <div key={s.id} className="nb-source" onClick={() => toggleSel(s.id)}>
                <span className={`src-ico ${sourceColors[s.kind]}`}>
                  <Icons.Pdf size={14}/>
                </span>
                <div className="src-meta">
                  <div className="src-name">{s.name}</div>
                  <div className="src-sub">{s.sub}</div>
                </div>
                <span className={`checkbox ${selected[s.id] ? 'checked' : ''}`} />
              </div>
            ))}
          </div>
        </div>

        {/* ============ Chat (center) panel ============ */}
        <div className="nb-panel nb-chat">
          <div className="nb-hd">
            <h3>Chat</h3>
          </div>

          <div className="nb-chat-scroll">
            <h1 className="nb-doc-title">Kickoff — Pricing &amp; Timeline</h1>
            <div className="nb-doc-meta">{selCount} sources · May 10, 2026 · 4 speakers</div>

            <div className="nb-overview">
              The Acme team aligned on a <strong>flat $99/seat/month pricing model</strong>, replacing the previous per-meeting structure. The beta launch was <strong>delayed to August 15</strong> to accommodate an onboarding redesign. Two risks were raised: an <strong>SSO vendor blocker</strong> threatening two enterprise deals, and <strong>EU data residency demand</strong> from three customers — now added to Q3 scope.
            </div>

            <div className="nb-suggestions">
              {[
                'What was decided about pricing?',
                'Who owns the SSO escalation?',
                'Summarize the Q3 timeline change.',
                'Draft a customer-facing one-pager.',
              ].map(q => (
                <button key={q} className="nb-suggest" onClick={() => setChatInput(q)}>
                  <span className="qico"><Icons.Sparkle size={11}/></span>
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="nb-chat-foot">
            <RecordingPanel open={recPanelOpen} onClose={() => setRecPanelOpen(false)} />
            <div className="md-chat-bar">
              <div className="md-input-wrap">
                <input
                  className="md-input-bare"
                  placeholder="Ask anything"
                  value={chatInput}
                  onChange={e => setChatInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && chatInput.trim()) {
                      ctx.toast(`Asked Summit: “${chatInput}”`);
                      setChatInput('');
                    }
                  }}
                  style={{ paddingLeft: 12 }}
                />
                <div className="md-input-actions">
                  <div className="md-rec-pill" aria-label="Recording controls">
                    {chatInput.trim() ? (
                      <button
                        className="toggle send-toggle"
                        onClick={() => {
                          ctx.toast(`Asked Summit: “${chatInput}”`);
                          setChatInput('');
                        }}
                        aria-label="Send"
                      >
                        <Icons.Send size={13} />
                      </button>
                    ) : (
                      <button
                        className={`toggle ${recState === 'stopping' ? 'stopping' : ''}`}
                        onClick={() => {
                          if (recState === 'recording') {
                            setRecState('stopping');
                          } else {
                            ctx.toast('Recording stopped — processing transcript…');
                            setRecState('recording');
                          }
                        }}
                        aria-label={recState === 'recording' ? 'Stop' : 'Confirm stop'}
                      >
                        {recState === 'recording' ? (
                          <div className="wave">
                            <span className="b" /><span className="b" /><span className="b" />
                          </div>
                        ) : (
                          <span className="sq" />
                        )}
                      </button>
                    )}
                    <button className="chev" aria-label={recPanelOpen ? 'Collapse' : 'Expand'} onClick={() => setRecPanelOpen(o => !o)}>
                      <Icons.Chevron size={11} dir={recPanelOpen ? 'down' : 'up'}/>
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
            <button className="btn btn-ghost btn-icon"><Icons.Grid size={14}/></button>
          </div>

          <div className="nb-body">
            <div className="nb-studio-grid">
              {STUDIO_TILES.map((t, i) => (
                <button key={i} className="studio-tile">
                  <div className="row">
                    {t.ico}
                    <Icons.Chevron size={12} dir="right"/>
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
                <span className="more"><Icons.More size={14}/></span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <AddSourceModal   open={addOpen}      onClose={() => setAddOpen(false)} />
      <ShareModal       open={shareOpen}    onClose={() => setShareOpen(false)} />
      <DocViewerModal   open={!!docOpen}    name={docOpen} onClose={() => setDocOpen(null)} />
    </div>
  );
};

Object.assign(window, { HomeScreen, DashboardScreen, SummitScreen, MeetingsScreen, MeetingDetail });
