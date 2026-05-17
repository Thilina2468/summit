import { useState } from "react";
import { useApi } from "@/hooks/use-api";
import { listProjects, listMeetings } from "@/lib/api";
import { Topbar, Brand, Crumb } from "@/components/chrome/Topbar";
import { Plus, ArrowRight, Filter, Sort } from "@/components/chrome/Icons";
import type { Theme } from "@/hooks/use-theme";

interface Props {
  theme: Theme;
  onToggleTheme: () => void;
  searchQuery?: string;
  onSearchQueryChange?: (q: string) => void;
  onNavigate: (route: string, projectId?: string) => void;
}

export function HomeScreen({
  theme,
  onToggleTheme,
  searchQuery = "",
  onSearchQueryChange,
  onNavigate,
}: Props) {
  const [filter, setFilter] = useState("All");
  const { data: projects } = useApi(() => listProjects());
  const { data: meetings } = useApi(() => listMeetings());

  const filters = ["All", "Saas", "Media", "Web Service"];
  const q = searchQuery.trim().toLowerCase();
  const matchesQuery = (s: string | null | undefined) => !q || (s ?? "").toLowerCase().includes(q);

  const byCategory =
    filter === "All"
      ? projects
      : projects?.filter((p) => p.category === filter.toLowerCase().replace(" ", "-"));
  const filtered = byCategory?.filter((p) => matchesQuery(p.name) || matchesQuery(p.description));
  const filteredMeetings = meetings?.filter((m) => matchesQuery(m.title));

  return (
    <div className="screen">
      <Topbar
        left={
          <>
            <Brand onClick={() => onNavigate("home")} />
            <Crumb>Workspace</Crumb>
          </>
        }
        theme={theme}
        onToggleTheme={onToggleTheme}
        searchQuery={searchQuery}
        onSearchQueryChange={onSearchQueryChange}
      />
      <div className="page no-bar">
        <div className="page-inner">
          {/* Hero */}
          <div className="home-hero">
            <div>
              <h1>Good morning, Jules</h1>
              <p>
                {meetings?.length ?? 0} meetings captured · {projects?.length ?? 0} active projects
              </p>
            </div>
            <button className="btn-primary" onClick={() => onNavigate("new-project")}>
              <Plus size={13} /> New project
            </button>
          </div>

          {/* Filter tabs */}
          <div className="filter-row">
            <div className="tabs">
              {filters.map((f) => (
                <button
                  key={f}
                  className={`tab ${filter === f ? "active" : ""}`}
                  onClick={() => setFilter(f)}
                >
                  {f}
                </button>
              ))}
            </div>
            <div style={{ flex: 1 }} />
            <button className="btn-outline">
              <Filter size={13} /> Filter
            </button>
            <button className="btn-outline">
              <Sort size={13} /> Sort
            </button>
          </div>

          {/* Projects grid */}
          <div className="section-title">Projects · {filtered?.length ?? 0}</div>
          <div className="project-grid">
            {(filtered ?? []).map((p) => (
              <button
                key={p.id}
                className="project-card"
                onClick={() => onNavigate("dashboard", p.id)}
              >
                <div className="head">
                  <span className="badge">{p.category}</span>
                  <span className="arrow-btn">
                    <ArrowRight size={14} />
                  </span>
                </div>
                <div className="title">{p.name}</div>
                <div className="sub">
                  {p.meeting_count ?? 0} meeting{(p.meeting_count ?? 0) !== 1 ? "s" : ""}
                </div>
                <div className="desc">{p.description}</div>
                <div className="foot">
                  <span className="last">Last updated · {p.created_at?.slice(0, 10)}</span>
                </div>
              </button>
            ))}
          </div>

          {/* Recent meetings */}
          <div className="section-title">Recent meetings · {filteredMeetings?.length ?? 0}</div>
          <div className="list">
            {(filteredMeetings ?? []).slice(0, 5).map((m) => (
              <button
                key={m.id}
                className="list-row"
                onClick={() => onNavigate("meeting", m.project_id)}
              >
                <span className="dot" />
                <span className="row-title">{m.title ?? "Untitled"}</span>
                <span style={{ flex: 1 }} />
                <span className="row-meta">{m.recorded_at?.slice(0, 10)}</span>
                <span className="row-meta">
                  {m.duration_sec ? `${Math.ceil(m.duration_sec / 60)} min` : ""}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
