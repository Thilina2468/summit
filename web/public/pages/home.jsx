// pages/home.jsx — Home screen with project grid + recent meetings

const HomeScreen = ({ go, ctx, goToProject }) => {
  const [filter, setFilter] = React.useState('All');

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
              <h1>Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}</h1>
              <p>{MEETINGS.length} meeting{MEETINGS.length !== 1 ? 's' : ''} captured · {PROJECTS.length} active project{PROJECTS.length !== 1 ? 's' : ''}</p>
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
                    <span className="card-menu-wrap" onClick={e => e.stopPropagation()}>
                      <CardMenu onDelete={async () => {
                        await fetch(API + '/projects/' + p.id, { method: 'DELETE' });
                        await loadData();
                        ctx.toast('"' + p.title + '" deleted');
                      }} />
                    </span>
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

          <div className="section-title">Recent meetings · {RECENT.length}</div>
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

Object.assign(window, { HomeScreen });
