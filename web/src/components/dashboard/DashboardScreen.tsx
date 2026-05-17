import { useApi } from "@/hooks/use-api";
import { listProjects, listMeetings } from "@/lib/api";
import { Topbar, Brand, Crumb } from "@/components/chrome/Topbar";
import { NavPill } from "@/components/chrome/NavPill";
import { ChatBar } from "@/components/chrome/ChatBar";
import { ArrowBack } from "@/components/chrome/Icons";
import type { Theme } from "@/hooks/use-theme";

interface Props {
  theme: Theme;
  onToggleTheme: () => void;
  searchQuery?: string;
  onSearchQueryChange?: (q: string) => void;
  onNavigate: (route: string) => void;
  onTab: (tab: string) => void;
}

export function DashboardScreen({
  theme,
  onToggleTheme,
  searchQuery,
  onSearchQueryChange,
  onNavigate,
  onTab,
}: Props) {
  const { data: projects } = useApi(() => listProjects());
  const { data: meetings } = useApi(() => listMeetings());

  const totalMeetings = meetings?.length ?? 0;
  const totalProjects = projects?.length ?? 0;

  return (
    <div className="screen">
      <Topbar
        left={
          <>
            <button className="btn-icon" onClick={() => onNavigate("home")}>
              <ArrowBack size={15} />
            </button>
            <Brand onClick={() => onNavigate("home")} />
            <Crumb>Dashboard</Crumb>
          </>
        }
        right={<NavPill active="Dashboard" onChange={onTab} />}
        theme={theme}
        onToggleTheme={onToggleTheme}
        searchQuery={searchQuery}
        onSearchQueryChange={onSearchQueryChange}
      />
      <div className="page">
        <div className="page-inner">
          <div className="dash-grid">
            {/* Projects card */}
            <div className="dash-card">
              <div className="dash-hdr">Projects</div>
              <div className="dash-big">{totalProjects}</div>
              <div className="dash-list">
                {(projects ?? []).map((p) => (
                  <div key={p.id} className="dash-row">
                    <span>{p.name}</span>
                    <span className="dash-sub">{p.meeting_count ?? 0} meetings</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Meetings card */}
            <div className="dash-card">
              <div className="dash-hdr">Total Meetings</div>
              <div className="dash-big">{totalMeetings}</div>
              <div className="dash-list">
                {(meetings ?? []).slice(0, 4).map((m) => (
                  <div key={m.id} className="dash-row">
                    <span>{m.title ?? "Untitled"}</span>
                    <span className="dash-sub">
                      {m.duration_sec ? `${Math.ceil(m.duration_sec / 60)}m` : "—"}
                    </span>
                    <span className="status-pill">{m.status}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Stats row */}
            <div className="dash-card dash-stat">
              <div className="dash-hdr">Decisions</div>
              <div className="dash-big">4</div>
              <div className="dash-foot">Across all meetings</div>
            </div>
            <div className="dash-card dash-stat">
              <div className="dash-hdr">Action Items</div>
              <div className="dash-big">4</div>
              <div className="dash-foot">4 open</div>
            </div>
            <div className="dash-card dash-stat">
              <div className="dash-hdr">Activity</div>
              <div className="dash-list">
                {(meetings ?? []).slice(0, 3).map((m) => (
                  <div key={m.id} className="dash-row">
                    <span className="dot-sm" />
                    <span>{m.title}</span>
                    <span className="dash-sub" style={{ marginLeft: "auto" }}>
                      {m.status}
                    </span>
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
}
