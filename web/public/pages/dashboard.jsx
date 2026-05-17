// pages/dashboard.jsx — Dashboard with timeline, prep card, loops (project-scoped)

const TimelineStrip = ({ ctx, go, projectMeetings = [] }) => {
  const [range, setRange] = React.useState("Week");
  const dayNames = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  const monthNames = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const today = new Date();
  const todayMidnight = new Date(today);
  todayMidnight.setHours(0, 0, 0, 0);

  const fmtCount = (n) => (n === 0 ? "" : n + " meeting" + (n === 1 ? "" : "s"));

  // Build items based on range
  let items = [];
  let headerLabel = "";
  let subLabel = "";

  if (range === "Week") {
    const startOfWeek = new Date(todayMidnight);
    startOfWeek.setDate(todayMidnight.getDate() - ((todayMidnight.getDay() + 6) % 7));
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 6);
    headerLabel = "This week";
    subLabel =
      startOfWeek.toLocaleDateString("en-US", { month: "short", day: "numeric" }) +
      " - " +
      endOfWeek.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

    for (let i = 0; i < 7; i++) {
      const d = new Date(startOfWeek);
      d.setDate(startOfWeek.getDate() + i);
      const isToday = d.toDateString() === today.toDateString();
      const isPast = d < todayMidnight;
      const dayMtgs = projectMeetings.filter(
        (m) => new Date(m.date).toDateString() === d.toDateString(),
      );
      const dayMtg = dayMtgs[0];
      items.push({
        date: dayNames[d.getDay()] + " \u00b7 " + d.getDate(),
        current: isToday && dayMtgs.length > 0,
        done: dayMtgs.length > 0 && isPast,
        empty: dayMtgs.length === 0,
        title: dayMtg ? dayMtg.title + (dayMtgs.length > 1 ? " +" + (dayMtgs.length - 1) : "") : "",
        desc: dayMtg ? dayMtg.dur : "",
      });
    }
  } else {
    // Month
    // 4 weekly cells ending with the week containing today
    const startThisWeek = new Date(todayMidnight);
    startThisWeek.setDate(todayMidnight.getDate() - ((todayMidnight.getDay() + 6) % 7));
    const monthStart = new Date(startThisWeek);
    monthStart.setDate(startThisWeek.getDate() - 21);
    const monthEnd = new Date(startThisWeek);
    monthEnd.setDate(startThisWeek.getDate() + 6);
    headerLabel = "This month";
    subLabel =
      monthStart.toLocaleDateString("en-US", { month: "short", day: "numeric" }) +
      " - " +
      monthEnd.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

    for (let w = 0; w < 4; w++) {
      const wStart = new Date(startThisWeek);
      wStart.setDate(startThisWeek.getDate() - (3 - w) * 7);
      const wEnd = new Date(wStart);
      wEnd.setDate(wStart.getDate() + 6);
      const wEndIncl = new Date(wEnd);
      wEndIncl.setHours(23, 59, 59, 999);
      const isCurrent = todayMidnight >= wStart && todayMidnight <= wEndIncl;
      const isPast = wEndIncl < todayMidnight;
      const mtgs = projectMeetings.filter((m) => {
        const md = new Date(m.date);
        return md >= wStart && md <= wEndIncl;
      });
      items.push({
        date: "WEEK OF " + monthNames[wStart.getMonth()].toUpperCase() + " " + wStart.getDate(),
        current: isCurrent && mtgs.length > 0,
        done: mtgs.length > 0 && isPast,
        empty: mtgs.length === 0,
        title: mtgs.length > 0 ? fmtCount(mtgs.length) : "",
        desc: mtgs.length > 0 && mtgs[0] ? mtgs[0].title : "",
      });
    }
  }

  items.reverse();

  return (
    <div className="timeline">
      <div className="timeline-hd">
        <div>
          <span className="t">{headerLabel}</span>
          <span className="sub">{subLabel}</span>
        </div>
        <div className="timeline-range">
          {["Week", "Month"].map((r) => (
            <button key={r} className={range === r ? "active" : ""} onClick={() => setRange(r)}>
              {r}
            </button>
          ))}
        </div>
      </div>
      <div className="tl" style={{ gridTemplateColumns: "repeat(" + items.length + ", 1fr)" }}>
        {items.map((it, i) => {
          const cls = it.current ? "current" : it.done ? "done" : it.empty ? "scheduled" : "";
          return (
            <div
              key={i}
              className={`tl-item ${cls} ${!it.empty ? "clickable" : ""}`}
              onClick={!it.empty ? () => ctx.goToProject(ctx.project?.id, "meeting") : undefined}
            >
              <div className="tl-header">
                <div className="tl-date">{it.date}</div>
                <div className="tl-title">{it.title || ""}</div>
                <div className="tl-axis">
                  <div className="tl-indicator" />
                </div>
              </div>
              <div className="tl-content">{it.desc || ""}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ============ Brief card \u2014 AI-generated project summary ============ */
const BriefCard = ({ ctx, projectMeetings = [] }) => {
  const pid = ctx.project?.id;
  const [brief, setBrief] = React.useState(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState(null);

  const load = React.useCallback(
    async (refresh = false) => {
      if (!pid) return;
      setLoading(true);
      setError(null);
      try {
        const url = API + "/projects/" + pid + "/brief" + (refresh ? "?refresh=true" : "");
        const data = await fetch(url).then((r) => r.json());
        if (data.error) setError(data.error);
        else setBrief(data);
      } catch (e) {
        setError(String(e));
      }
      setLoading(false);
    },
    [pid],
  );

  React.useEffect(() => {
    load(false);
  }, [load]);

  return (
    <div className="prep-card">
      <div className="bg-orb" />
      <div className="prep-eyebrow">
        <span className="dot" />
        {ctx.project?.title || "Project"} brief
      </div>

      {projectMeetings.length === 0 ? (
        <div
          style={{
            font: "450 13px/1.55 Inter",
            color: "hsl(var(--muted-foreground))",
            padding: "16px 0 8px",
          }}
        >
          Record your first meeting and a project brief will be generated automatically.
        </div>
      ) : loading && !brief?.brief ? (
        <div
          style={{
            font: "450 12.5px Inter",
            color: "hsl(var(--muted-foreground))",
            padding: "16px 0",
          }}
        >
          Generating brief\u2026
        </div>
      ) : error ? (
        <div
          style={{
            font: "450 12.5px/1.5 Inter",
            color: "hsl(var(--destructive))",
            padding: "12px 0",
          }}
        >
          Couldn't generate brief: {error}
        </div>
      ) : brief?.brief ? (
        <p
          style={{
            margin: "12px 0 4px",
            font: "450 13.5px/1.6 Inter",
            color: "hsl(var(--foreground))",
            whiteSpace: "pre-wrap",
          }}
        >
          {brief.brief}
        </p>
      ) : (
        <div
          style={{
            font: "450 12.5px Inter",
            color: "hsl(var(--muted-foreground))",
            padding: "12px 0",
          }}
        >
          No brief yet.
        </div>
      )}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginTop: 14,
          paddingTop: 12,
          borderTop: "1px solid hsl(var(--border))",
          font: "450 11px Inter",
          color: "hsl(var(--muted-foreground))",
        }}
      >
        <span>
          {brief?.generated_at
            ? "Updated " +
              new Date(brief.generated_at).toLocaleString(undefined, {
                month: "short",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit",
              })
            : projectMeetings.length === 0
              ? ""
              : "\u2014"}
        </span>
        <button
          onClick={() => load(true)}
          disabled={loading || projectMeetings.length === 0}
          style={{
            background: "transparent",
            border: "none",
            cursor: "pointer",
            color: "hsl(var(--indigo))",
            font: "500 11.5px Inter",
            opacity: loading || projectMeetings.length === 0 ? 0.4 : 1,
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
          }}
        >
          <svg
            width="11"
            height="11"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5" />
          </svg>
          {loading ? "Refreshing\u2026" : "Refresh"}
        </button>
      </div>
    </div>
  );
};

/* ============ Action items card \u2014 open work across the project ============ */
const ActionItemsCard = ({ ctx }) => {
  const pid = ctx.project?.id;
  const [items, setItems] = React.useState(null);
  const [busy, setBusy] = React.useState({}); // {id: true} while toggling

  const load = React.useCallback(async () => {
    if (!pid) return;
    try {
      const data = await fetch(API + "/projects/" + pid + "/action-items").then((r) => r.json());
      setItems(data.items || []);
    } catch {
      setItems([]);
    }
  }, [pid]);

  React.useEffect(() => {
    load();
  }, [load]);

  const toggle = async (item) => {
    const newStatus = item.status === "done" ? "open" : "done";
    setBusy((b) => ({ ...b, [item.id]: true }));
    // Optimistic: remove from list immediately when marking done
    setItems((curr) => curr.filter((i) => i.id !== item.id));
    try {
      await fetch(API + "/projects/action-items/" + item.id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
    } catch {
      // On failure, reload to restore state
      load();
    }
    setBusy((b) => {
      const c = { ...b };
      delete c[item.id];
      return c;
    });
  };

  const priorityColor = (p) =>
    ({
      urgent: "hsl(var(--destructive))",
      high: "hsl(32 95% 50%)",
      medium: "hsl(var(--muted-foreground))",
      low: "hsl(var(--muted-foreground) / 0.6)",
    })[p] || "hsl(var(--muted-foreground))";

  const visible = items ? items.slice(0, 6) : null;

  return (
    <div className="loops-card">
      <div className="h">
        <h2>Open action items</h2>
        <span className="badge badge-secondary">{items ? items.length : "\u2026"}</span>
      </div>
      <div className="sub">Pending commitments across this project</div>
      <div className="body" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {items === null && (
          <div
            style={{ padding: 12, font: "450 12px Inter", color: "hsl(var(--muted-foreground))" }}
          >
            Loading\u2026
          </div>
        )}
        {items && items.length === 0 && (
          <div
            style={{ padding: 12, font: "450 12px Inter", color: "hsl(var(--muted-foreground))" }}
          >
            Nothing pending. Action items extracted from your meetings will appear here.
          </div>
        )}
        {visible &&
          visible.map((it) => (
            <div
              key={it.id}
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 10,
                padding: "8px 10px",
                borderRadius: 8,
                background: busy[it.id] ? "hsl(var(--muted) / 0.4)" : "transparent",
                transition: "background 0.15s",
              }}
            >
              <button
                onClick={() => toggle(it)}
                disabled={!!busy[it.id]}
                aria-label="Mark done"
                style={{
                  width: 16,
                  height: 16,
                  marginTop: 2,
                  flexShrink: 0,
                  border: "1.5px solid hsl(var(--border))",
                  borderRadius: 4,
                  background: "transparent",
                  cursor: "pointer",
                  padding: 0,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    font: "500 12.5px/1.4 Inter",
                    color: "hsl(var(--foreground))",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    display: "-webkit-box",
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: "vertical",
                  }}
                >
                  {it.title}
                </div>
                <div
                  style={{
                    marginTop: 3,
                    font: "450 11px/1 Inter",
                    color: "hsl(var(--muted-foreground))",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    flexWrap: "wrap",
                  }}
                >
                  {it.owner_speaker && <span>{it.owner_speaker}</span>}
                  {it.owner_speaker && it.meeting_title && (
                    <span style={{ opacity: 0.5 }}>\u00b7</span>
                  )}
                  {it.meeting_title && (
                    <button
                      onClick={() => ctx.goToProject(pid, "meeting")}
                      style={{
                        background: "none",
                        border: "none",
                        padding: 0,
                        font: "inherit",
                        color: "hsl(var(--indigo))",
                        cursor: "pointer",
                      }}
                    >
                      {it.meeting_title}
                    </button>
                  )}
                  {it.due_date && (
                    <>
                      <span style={{ opacity: 0.5 }}>\u00b7</span>
                      <span>Due {it.due_date}</span>
                    </>
                  )}
                  {it.priority && it.priority !== "medium" && (
                    <>
                      <span style={{ opacity: 0.5 }}>\u00b7</span>
                      <span
                        style={{
                          color: priorityColor(it.priority),
                          textTransform: "uppercase",
                          font: "600 9.5px/1 Inter",
                          letterSpacing: "0.05em",
                        }}
                      >
                        {it.priority}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        {items && items.length > 6 && (
          <div
            style={{
              padding: "6px 10px 2px",
              font: "450 11px Inter",
              color: "hsl(var(--muted-foreground))",
            }}
          >
            +{items.length - 6} more
          </div>
        )}
      </div>
    </div>
  );
};

const DashboardScreen = ({ go, setTab, ctx }) => {
  const pid = ctx.project?.id;
  const projectMeetings = MEETINGS.filter((m) => m.project_id === pid);

  return (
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
              <p>{ctx.project?.desc || "Project overview and meeting activity."}</p>
            </div>
          </div>
          <TimelineStrip ctx={ctx} go={go} projectMeetings={projectMeetings} />
          <div className="dash-3-cols" style={{ marginTop: 16 }}>
            <BriefCard ctx={ctx} projectMeetings={projectMeetings} />
            <ActionItemsCard ctx={ctx} />
          </div>
          {projectMeetings.length > 0 && (
            <>
              <div className="section-title" style={{ marginTop: 24 }}>
                Meetings · {projectMeetings.length}
              </div>
              <div className="list">
                {projectMeetings.map((m, i) => (
                  <button
                    key={i}
                    className="list-row"
                    onClick={() => ctx.goToProject(pid, "meeting")}
                  >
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
            </>
          )}
        </div>
      </div>
    </div>
  );
};

Object.assign(window, { DashboardScreen });
