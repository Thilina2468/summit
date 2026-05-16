// screens.jsx — all 6 screens

const { useState } = React;

/* ===== Screen 1 — Home ===== */
const HomeScreen = ({ go }) => {
  const [filter, setFilter] = useState('All');
  return (
    <div className="screen" data-screen-label="01 Home">
      <div className="home-header">
        <div className="home-brand">Summit</div>
        <div className="home-actions">
          <button className="icon-btn" aria-label="Notifications"><Icons.Bell size={32} /></button>
          <div className="avatar">JS</div>
        </div>
      </div>

      <div className="filter-row">
        <div className="filter-pills">
          {['All', 'Saas', 'Media', 'Web Service'].map(p => (
            <button key={p} className={`pill ${filter === p ? 'active' : ''}`} onClick={() => setFilter(p)}>{p}</button>
          ))}
        </div>
        <button className="create-btn">Create Project <Icons.Plus size={22} /></button>
      </div>

      <div className="project-grid">
        {PROJECTS.map(p => (
          <button key={p.id} className="project-card" onClick={() => go('dashboard')}>
            <div className="title">{p.title}</div>
            <div className="sub">{p.count} meeting{p.count > 1 ? 's' : ''}</div>
            <div className="desc">{p.desc}</div>
            <div className="row">
              <span className="badge">{p.tag}</span>
              <span className="last">Last: {p.last}</span>
            </div>
          </button>
        ))}
        <button className="project-card empty" aria-label="New project" />
      </div>

      <div className="recent">
        <h2>Recent meetings</h2>
        <div className="recent-list">
          {RECENT.map((m, i) => (
            <button key={i} className="recent-row" onClick={() => go('meeting')}>
              <span className="dot" />
              <span className="title">{m.title}</span>
              <span className="meta">
                <span>{m.short}</span>
                <span>·</span>
                <span>{m.dur}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ===== Screen 2 — Dashboard ===== */
const DashboardScreen = ({ go, setTab }) => (
  <div className="screen" data-screen-label="02 Dashboard">
    <BackButton onClick={() => go('home')} />
    <NavPill active="Dashboard" onChange={t => setTab(t)} />

    <div className="dash">
      <div className="dash-grid">
        <div className="dash-card">
          <div className="hdr">Projects</div>
          <div className="big">3</div>
          <div className="list">
            {PROJECTS.map(p => (
              <div key={p.id} className="dash-row">
                <span className="name">{p.title}</span>
                <span className="sub">{p.count} meeting{p.count > 1 ? 's' : ''}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="dash-card">
          <div className="hdr">Total Meetings</div>
          <div className="big">4</div>
          <div className="list">
            {MEETINGS.map(m => (
              <div key={m.id} className="dash-row">
                <span className="name">{m.title}</span>
                <span className="right">
                  <span className="sub">{m.dur}</span>
                  <span className="status-pill">ready</span>
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="dash-bot">
          <div className="dash-card">
            <div className="hdr">Decisions</div>
            <div className="big">4</div>
            <div className="ftr">Across all meetings</div>
          </div>
          <div className="dash-card">
            <div className="hdr">Action Items</div>
            <div className="big">4</div>
            <div className="ftr">4 open</div>
          </div>
          <div className="dash-card">
            <div className="hdr" style={{ marginBottom: 16 }}>Recent Activity</div>
            <div className="list" style={{ marginTop: 0 }}>
              {MEETINGS.slice(0, 3).map(m => (
                <div key={m.id} className="activity-row">
                  <span className="dot" />
                  <span>{m.title}</span>
                  <span style={{ marginLeft: 'auto', color: 'var(--t40)' }}>ready</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>

    <ChatBar />
  </div>
);

/* ===== Screen 3 — Summit ===== */
const SummitScreen = ({ go, setTab }) => (
  <div className="screen" data-screen-label="03 Summit">
    <BackButton onClick={() => go('home')} />
    <NavPill active="Summit" onChange={t => setTab(t)} />

    <div className="summit-sub">Your workspace at a glance</div>

    <div className="summit-stage">
      <div className="summit-circle">
        <div style={{ textAlign: 'center' }}>
          <div className="num">4</div>
          <div className="lbl">meetings</div>
        </div>
      </div>
      <div className="summit-stats">
        <div className="stat"><div className="n">3</div><div className="l">Projects</div></div>
        <div className="stat"><div className="n">4</div><div className="l">Decisions</div></div>
        <div className="stat"><div className="n">4</div><div className="l">Action Items</div></div>
      </div>
    </div>

    <ChatBar />
  </div>
);

/* ===== Screen 4 — All Meetings ===== */
const MeetingsScreen = ({ go, setTab }) => (
  <div className="screen" data-screen-label="04 Meetings">
    <BackButton onClick={() => go('home')} />
    <NavPill active="Meetings" onChange={t => setTab(t)} />

    <div className="meetings-page">
      <h1>All Meetings</h1>
      {MEETINGS.map(m => (
        <button key={m.id} className="meeting-row" onClick={() => go('meeting')}>
          <div className="left">
            <div className="t">{m.title}</div>
            <div className="s">{m.type} · {m.dur} · {m.date}</div>
          </div>
          <div className="right"><span className="status-pill">ready</span></div>
        </button>
      ))}
      <div className="meeting-row empty" />
    </div>

    <ChatBar />
  </div>
);

/* ===== Screen 5/6 — Meeting Detail ===== */
const MeetingDetail = ({ go }) => {
  const [chatOpen, setChatOpen] = useState(false);
  const [checked, setChecked] = useState({});
  const [openDoc, setOpenDoc] = useState({ master: true, summary: false });
  const toggle = i => setChecked(c => ({ ...c, [i]: !c[i] }));

  return (
    <div className="screen" data-screen-label={chatOpen ? '06 Meeting Detail (chat)' : '05 Meeting Detail'}>
      <BackButton onClick={() => go('meetings')} />
      <div className="md-title">Meeting 01</div>

      <div className="md-cols">
        {/* Sources */}
        <div className="md-panel">
          <h3>Sources</h3>
          <div className="scroll">
            {TRANSCRIPT.map((s, i) => (
              <div key={i} className="seg">
                <div className="hdr">
                  <span className="spk">{s.spk}</span>
                  <span className="ts">{s.ts}</span>
                </div>
                <div className="txt">{s.txt}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Summary */}
        <div className="md-panel">
          <h3>Summary</h3>
          <div className="scroll">
            <div className="section-hdr">Highlights</div>
            {HIGHLIGHTS.map((h, i) => (
              <div key={i} className="hl-card">
                <div className="top">
                  <span className="dot" />
                  <span className="t">{h.t}</span>
                  <span className="ts">{h.ts}</span>
                </div>
                <div className="d">{h.d}</div>
              </div>
            ))}

            <div className="section-hdr">Decisions</div>
            {DECISIONS.map((d, i) => (
              <div key={i} className="dec-card">
                <div className="t">{d.t}</div>
                <div className="d">{d.d}</div>
              </div>
            ))}

            <div className="section-hdr">Action Items</div>
            {ACTIONS.map((a, i) => (
              <button key={i} className="act-row" onClick={() => toggle(i)} style={{ textAlign: 'left' }}>
                <span className={`checkbox ${checked[i] ? 'checked' : ''}`} />
                <span className="body">
                  <span className="t" style={{ textDecoration: checked[i] ? 'line-through' : 'none', opacity: checked[i] ? 0.5 : 1 }}>{a.t}</span>
                  <span className="meta">
                    <span>{a.who}</span>
                    <span>·</span>
                    <span>Due: {a.due}</span>
                    <span className={`prio ${a.prio}`}>{a.prio}</span>
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Documents */}
        <div className="md-panel">
          <h3>Documents</h3>
          <div className="scroll">
            <div className={`doc-card ${openDoc.master ? 'open' : ''}`}>
              <div className="head" onClick={() => setOpenDoc(d => ({ ...d, master: !d.master }))}>
                <span className="name">Master Document</span>
                <span className="badge-mini">master</span>
                <span className="chev"><Icons.Chevron size={14} /></span>
              </div>
              <div className="body">
                The canonical project document, maintained by the agent. Tracks decisions, open action items, current scope, and live risks. Updated after every meeting.
              </div>
            </div>

            <div className={`doc-card ${openDoc.summary ? 'open' : ''}`}>
              <div className="head" onClick={() => setOpenDoc(d => ({ ...d, summary: !d.summary }))}>
                <span className="name">Kickoff — Summary</span>
                <span className="badge-mini">summary</span>
                <span className="chev"><Icons.Chevron size={14} /></span>
              </div>
              <div className="body">
                Generated summary of the kickoff. Highlights the pricing decision, beta timeline change, and the SSO escalation, with citations back to the transcript.
              </div>
            </div>
          </div>
        </div>
      </div>

      {!chatOpen && (
        <button className="float-chat" onClick={() => setChatOpen(true)}>
          Chat <Icons.ChatUp size={14} />
        </button>
      )}

      {chatOpen && (
        <div className="chat-overlay">
          <button className="collapse" onClick={() => setChatOpen(false)} aria-label="Close chat">
            <Icons.Chevron size={14} dir="down" />
          </button>
          <div className="bubble left" style={{ width: 299 }}>What did we decide about pricing?</div>
          <div className="bubble left" style={{ width: 453 }}>And when does the trial start?</div>
          <div className="bubble right" style={{ width: 299 }}>Flat $99 per seat per month.</div>
          <div className="bubble right" style={{ width: 453 }}>14-day trial, no credit card required.</div>
        </div>
      )}

      <ChatBar placeholder="Ask anything about Meeting 01…" />
    </div>
  );
};

Object.assign(window, { HomeScreen, DashboardScreen, SummitScreen, MeetingsScreen, MeetingDetail });
