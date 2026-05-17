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

export function SummitScreen({
  theme,
  onToggleTheme,
  searchQuery,
  onSearchQueryChange,
  onNavigate,
  onTab,
}: Props) {
  const { data: projects } = useApi(() => listProjects());
  const { data: meetings } = useApi(() => listMeetings());

  return (
    <div className="screen">
      <Topbar
        left={
          <>
            <button className="btn-icon" onClick={() => onNavigate("home")}>
              <ArrowBack size={15} />
            </button>
            <Brand onClick={() => onNavigate("home")} />
            <Crumb>Summit</Crumb>
          </>
        }
        right={<NavPill active="Summit" onChange={onTab} />}
        theme={theme}
        onToggleTheme={onToggleTheme}
        searchQuery={searchQuery}
        onSearchQueryChange={onSearchQueryChange}
      />
      <div className="page">
        <div className="summit-stage">
          <div className="summit-sub">Your workspace at a glance</div>
          <div className="summit-circle">
            <div className="summit-num">{meetings?.length ?? 0}</div>
            <div className="summit-lbl">meetings</div>
          </div>
          <div className="summit-stats">
            <div className="stat">
              <div className="stat-n">{projects?.length ?? 0}</div>
              <div className="stat-l">Projects</div>
            </div>
            <div className="stat">
              <div className="stat-n">4</div>
              <div className="stat-l">Decisions</div>
            </div>
            <div className="stat">
              <div className="stat-n">4</div>
              <div className="stat-l">Action Items</div>
            </div>
          </div>
        </div>
      </div>
      <ChatBar />
    </div>
  );
}
