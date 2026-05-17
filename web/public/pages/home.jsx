// pages/home.jsx — Home screen with project grid + recent meetings

const HomeScreen = ({ go, ctx, goToProject }) => {
  const [filter, setFilter] = React.useState("All");
  const [activityFilter, setActivityFilter] = React.useState("all"); // 'all' | 'with-meetings' | 'empty'
  const [sortBy, setSortBy] = React.useState("recent"); // recent | oldest | most-meetings | name-asc | name-desc
  const [openMenu, setOpenMenu] = React.useState(null); // null | 'filter' | 'sort'

  // Outside-click close for filter/sort popovers
  React.useEffect(() => {
    if (!openMenu) return;
    const close = () => setOpenMenu(null);
    const id = setTimeout(() => document.addEventListener("click", close, { once: true }), 0);
    return () => {
      clearTimeout(id);
      document.removeEventListener("click", close);
    };
  }, [openMenu]);

  const kindForFilter = { All: null, Saas: "saas", Media: "media", "Web Service": "web" };
  const visibleProjects = React.useMemo(() => {
    let list =
      filter === "All" ? [...PROJECTS] : PROJECTS.filter((p) => p.kind === kindForFilter[filter]);

    if (activityFilter === "with-meetings") list = list.filter((p) => (p.count || 0) > 0);
    if (activityFilter === "empty") list = list.filter((p) => (p.count || 0) === 0);

    const cmp =
      {
        recent: (a, b) => (b.created_at || "").localeCompare(a.created_at || ""),
        oldest: (a, b) => (a.created_at || "").localeCompare(b.created_at || ""),
        "most-meetings": (a, b) => (b.count || 0) - (a.count || 0),
        "name-asc": (a, b) => (a.title || "").localeCompare(b.title || ""),
        "name-desc": (a, b) => (b.title || "").localeCompare(a.title || ""),
      }[sortBy] || (() => 0);
    list.sort(cmp);
    return list;
  }, [filter, activityFilter, sortBy]);

  const activityFilterLabel =
    { all: "All", "with-meetings": "With meetings", empty: "Empty" }[activityFilter] || "All";
  const sortLabel =
    {
      recent: "Newest",
      oldest: "Oldest",
      "most-meetings": "Most meetings",
      "name-asc": "A → Z",
      "name-desc": "Z → A",
    }[sortBy] || "Newest";

  const popStyle = {
    position: "absolute",
    top: "calc(100% + 4px)",
    right: 0,
    zIndex: 50,
    minWidth: 170,
    padding: 4,
    background: "hsl(var(--popover))",
    border: "1px solid hsl(var(--border))",
    borderRadius: 8,
    boxShadow: "0 8px 24px rgba(0,0,0,0.18)",
  };
  const itemStyle = (active) => ({
    width: "100%",
    textAlign: "left",
    padding: "7px 10px",
    borderRadius: 5,
    background: active ? "hsl(var(--accent))" : "transparent",
    color: "hsl(var(--foreground))",
    font: "450 12.5px Inter",
    cursor: "pointer",
    border: "none",
    display: "block",
  });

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
              <h1>
                Good{" "}
                {new Date().getHours() < 12
                  ? "morning"
                  : new Date().getHours() < 17
                    ? "afternoon"
                    : "evening"}
              </h1>
              <p>
                {MEETINGS.length} meeting{MEETINGS.length !== 1 ? "s" : ""} captured ·{" "}
                {PROJECTS.length} active project{PROJECTS.length !== 1 ? "s" : ""}
              </p>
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

            <div style={{ position: "relative" }} onClick={(e) => e.stopPropagation()}>
              <button
                className="btn btn-outline btn-sm"
                onClick={() => setOpenMenu(openMenu === "filter" ? null : "filter")}
              >
                <Icons.Filter size={13} /> Filter
                {activityFilter !== "all" ? ": " + activityFilterLabel : ""}
              </button>
              {openMenu === "filter" && (
                <div style={popStyle}>
                  {[
                    ["all", "All"],
                    ["with-meetings", "With meetings"],
                    ["empty", "Empty"],
                  ].map(([val, label]) => (
                    <button
                      key={val}
                      onClick={() => {
                        setActivityFilter(val);
                        setOpenMenu(null);
                      }}
                      style={itemStyle(activityFilter === val)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div style={{ position: "relative" }} onClick={(e) => e.stopPropagation()}>
              <button
                className="btn btn-outline btn-sm"
                onClick={() => setOpenMenu(openMenu === "sort" ? null : "sort")}
              >
                <Icons.Sort size={13} /> Sort: {sortLabel}
              </button>
              {openMenu === "sort" && (
                <div style={popStyle}>
                  {[
                    ["recent", "Newest"],
                    ["oldest", "Oldest"],
                    ["most-meetings", "Most meetings"],
                    ["name-asc", "A → Z"],
                    ["name-desc", "Z → A"],
                  ].map(([val, label]) => (
                    <button
                      key={val}
                      onClick={() => {
                        setSortBy(val);
                        setOpenMenu(null);
                      }}
                      style={itemStyle(sortBy === val)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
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
                    <span className="card-menu-wrap" onClick={(e) => e.stopPropagation()}>
                      <CardMenu
                        onEdit={() => ctx.openEditProject(p)}
                        onDelete={async () => {
                          await fetch(API + "/projects/" + p.id, { method: "DELETE" });
                          await loadData();
                          ctx.toast('"' + p.title + '" deleted');
                        }}
                      />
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

          <div className="section-title">Recent meetings · {RECENT.length}</div>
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

Object.assign(window, { HomeScreen });
