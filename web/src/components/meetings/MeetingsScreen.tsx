import { useApi } from "@/hooks/use-api";
import { listMeetings } from "@/lib/api";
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
  onMeeting: (id: string) => void;
}

export function MeetingsScreen({
  theme,
  onToggleTheme,
  searchQuery = "",
  onSearchQueryChange,
  onNavigate,
  onTab,
  onMeeting,
}: Props) {
  const { data: meetings, status } = useApi(() => listMeetings());
  const q = searchQuery.trim().toLowerCase();
  const visible = q
    ? (meetings ?? []).filter((m) => (m.title ?? "").toLowerCase().includes(q))
    : (meetings ?? []);

  return (
    <div className="screen">
      <Topbar
        left={
          <>
            <button className="btn-icon" onClick={() => onNavigate("home")}>
              <ArrowBack size={15} />
            </button>
            <Brand onClick={() => onNavigate("home")} />
            <Crumb>Meetings</Crumb>
          </>
        }
        right={<NavPill active="Meetings" onChange={onTab} />}
        theme={theme}
        onToggleTheme={onToggleTheme}
        searchQuery={searchQuery}
        onSearchQueryChange={onSearchQueryChange}
      />
      <div className="page">
        <div className="page-inner">
          <h2 className="page-title">All Meetings</h2>
          <div className="meeting-list">
            {status === "loading" && <div className="loading">Loading…</div>}
            {visible.map((m) => (
              <button key={m.id} className="meeting-row" onClick={() => onMeeting(m.id)}>
                <div className="meeting-left">
                  <div className="meeting-title">{m.title ?? "Untitled"}</div>
                  <div className="meeting-sub">
                    {m.type === "online" ? "Online" : "In-person"} ·{" "}
                    {m.duration_sec ? `${Math.ceil(m.duration_sec / 60)} min` : "—"} ·{" "}
                    {m.recorded_at?.slice(0, 10) ?? ""}
                  </div>
                </div>
                <span className="status-pill">{m.status}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <ChatBar />
    </div>
  );
}
