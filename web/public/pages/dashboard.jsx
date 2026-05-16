// pages/dashboard.jsx — Dashboard with timeline, prep card, loops (project-scoped)

const TimelineStrip = ({ ctx, go, projectMeetings = [] }) => {
  const [range, setRange] = React.useState('Week');
  const dayNames = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const today = new Date();

  const startOfWeek = new Date(today);
  startOfWeek.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const weekStart = startOfWeek.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const endOfWeek = new Date(startOfWeek);
  endOfWeek.setDate(startOfWeek.getDate() + 6);
  const weekEnd = endOfWeek.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  const items = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(startOfWeek);
    d.setDate(startOfWeek.getDate() + i);
    const dayLabel = dayNames[d.getDay()] + ' \u00b7 ' + d.getDate();
    const isToday = d.toDateString() === today.toDateString();
    const isPast = d < today && !isToday;
    const dayMtg = projectMeetings.find(m => new Date(m.date).toDateString() === d.toDateString());

    items.push({
      date: dayLabel, current: isToday, done: !!dayMtg && isPast, empty: !dayMtg,
      title: dayMtg ? dayMtg.title : null,
      desc: dayMtg ? dayMtg.dur : 'No meeting',
    });
  }

  return (
    <div className="timeline">
      <div className="timeline-hd">
        <div>
          <span className="t">This week</span>
          <span className="sub">{weekStart} - {weekEnd}</span>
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
          return (
            <div key={i} className={`tl-item ${cls} ${!it.empty ? 'clickable' : ''}`}
              onClick={!it.empty ? () => ctx.goToProject(ctx.project?.id, 'meeting') : undefined}>
              <div className="tl-header">
                <div className="tl-date">{it.date}</div>
                <div className="tl-title">{it.title || '\u2014'}</div>
                <div className="tl-axis"><div className="tl-indicator"/></div>
              </div>
              <div className="tl-content">{it.desc || ''}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const PrepCard = ({ ctx, go, projectMeetings = [] }) => (
  <div className="prep-card">
    <div className="bg-orb" />
    <div className="prep-eyebrow">
      <span className="dot" />
      {ctx.project?.title || 'Project'}
    </div>
    <h2>{projectMeetings.length} meeting{projectMeetings.length !== 1 ? 's' : ''}</h2>
    <div className="prep-meta">
      <span className="badge badge-outline">{ctx.project?.tag || ''}</span>
    </div>
    {projectMeetings.length === 0 ? (
      <div style={{ font: '450 12px/1.5 Inter', color: 'hsl(var(--muted-foreground))', padding: '12px 0' }}>
        No meetings yet. Start one to begin capturing.
      </div>
    ) : (
      projectMeetings.slice(0, 4).map((m, i) => (
        <div key={i} className="carryover" onClick={() => ctx.goToProject(ctx.project?.id, 'meeting')} style={{ cursor: 'pointer' }}>
          <span className="t">{m.title}</span>
          <span className="who">{m.dur}</span>
        </div>
      ))
    )}
    <div className="prep-actions">
      <button className="btn btn-default btn-md" onClick={ctx.startRecording}>
        <Icons.Plus size={13}/> Start meeting
      </button>
    </div>
  </div>
);

const LoopsCard = ({ ctx }) => {
  const [stats, setStats] = React.useState(null);
  React.useEffect(() => {
    const pid = ctx.project?.id;
    if (!pid) return;
    fetch(API + '/projects/' + pid + '/stats').then(r => r.json()).then(setStats).catch(() => {});
  }, [ctx.project?.id]);

  const loops = [];
  if (stats) {
    if (stats.open_actions > 0) loops.push({ kind: 'overdue', glyph: '!', t: stats.open_actions + ' open action items', s: stats.action_items + ' total' });
    if (stats.open_blockers > 0) loops.push({ kind: 'revised', glyph: '\u21bb', t: stats.open_blockers + ' open blockers', s: 'Unresolved' });
    if (stats.decisions > 0) loops.push({ kind: 'unanswered', glyph: '\u2713', t: stats.decisions + ' decisions tracked', s: 'From meetings' });
    if (stats.segments > 0) loops.push({ kind: 'unanswered', glyph: '\u266a', t: stats.segments + ' transcript segments', s: 'Captured' });
  }

  return (
    <div className="loops-card">
      <div className="h">
        <h2>Project stats</h2>
        <span className="badge badge-secondary">{stats ? stats.meetings : '...'}</span>
      </div>
      <div className="sub">Activity and insights for this project</div>
      <div className="body">
        {!stats && <div style={{ padding: 12, font: '450 12px Inter', color: 'hsl(var(--muted-foreground))' }}>Loading...</div>}
        {stats && loops.length === 0 && <div style={{ padding: 12, font: '450 12px Inter', color: 'hsl(var(--muted-foreground))' }}>No activity yet. Start a meeting to generate insights.</div>}
        {loops.map((l, i) => (
          <button key={i} className={'loop-row ' + l.kind}>
            <span className="ico-tile" aria-hidden>{l.glyph}</span>
            <div className="body">
              <div className="t">{l.t}</div>
              <div className="s">{l.s}</div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};

const DashboardScreen = ({ go, setTab, ctx }) => {
  const pid = ctx.project?.id;
  const projectMeetings = MEETINGS.filter(m => m.project_id === pid);

  return (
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
              <p>{ctx.project?.desc || 'Project overview and meeting activity.'}</p>
            </div>
          </div>
          <TimelineStrip ctx={ctx} go={go} projectMeetings={projectMeetings} />
          <div className="dash-3-cols" style={{ marginTop: 16 }}>
            <PrepCard ctx={ctx} go={go} projectMeetings={projectMeetings} />
            <LoopsCard ctx={ctx} />
          </div>
          {projectMeetings.length > 0 && (<>
            <div className="section-title" style={{ marginTop: 24 }}>Meetings · {projectMeetings.length}</div>
            <div className="list">
              {projectMeetings.map((m, i) => (
                <button key={i} className="list-row" onClick={() => ctx.goToProject(pid, 'meeting')}>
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
          </>)}
        </div>
      </div>
    </div>
  );
};

Object.assign(window, { DashboardScreen });
