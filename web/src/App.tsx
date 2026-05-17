import { useState, useEffect } from "react";
import { useTheme } from "@/hooks/use-theme";
import { HomeScreen } from "@/components/home/HomeScreen";
import { DashboardScreen } from "@/components/dashboard/DashboardScreen";
import { SummitScreen } from "@/components/dashboard/SummitScreen";
import { MeetingsScreen } from "@/components/meetings/MeetingsScreen";
import { MeetingDetail } from "@/components/meetings/MeetingDetail";

type Route = "home" | "dashboard" | "summit" | "meetings" | "meeting";

export function App() {
  const [route, setRoute] = useState<Route>("home");
  const [_currentProject, setCurrentProject] = useState<string | null>(null);
  const [currentMeeting, setCurrentMeeting] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const { theme, toggle } = useTheme();

  const navigate = (r: string, id?: string) => {
    if (r === "home") {
      setCurrentProject(null);
      setCurrentMeeting(null);
    }
    if (id) setCurrentProject(id);
    setRoute(r as Route);
  };

  const setTab = (tab: string) => {
    if (tab === "Dashboard") setRoute("dashboard");
    else if (tab === "Summit") setRoute("summit");
    else setRoute("meetings");
  };

  const openMeeting = (id: string) => {
    setCurrentMeeting(id);
    setRoute("meeting");
  };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape" && route !== "home") {
        navigate("home");
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [route]);

  const shared = {
    theme,
    onToggleTheme: toggle,
    searchQuery,
    onSearchQueryChange: setSearchQuery,
    onNavigate: navigate,
  };

  return (
    <div className="app-root" data-theme={theme}>
      {route === "home" && <HomeScreen {...shared} />}
      {route === "dashboard" && <DashboardScreen {...shared} onTab={setTab} />}
      {route === "summit" && <SummitScreen {...shared} onTab={setTab} />}
      {route === "meetings" && (
        <MeetingsScreen {...shared} onTab={setTab} onMeeting={openMeeting} />
      )}
      {route === "meeting" && currentMeeting && (
        <MeetingDetail meetingId={currentMeeting} {...shared} />
      )}
    </div>
  );
}
