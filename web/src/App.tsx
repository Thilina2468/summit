import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { DashboardScreen } from "@/components/dashboard/DashboardScreen";
import { SummitScreen } from "@/components/dashboard/SummitScreen";
import { HomeScreen } from "@/components/home/HomeScreen";
import { MeetingsScreen } from "@/components/meetings/MeetingsScreen";
import { MeetingDetail } from "@/components/meetings/MeetingDetail";
import {
  AvatarMenu,
  NewProjectModal,
  NotificationsPopover,
  RecordingBar,
  SearchDialog,
  SettingsModal,
  StartMeetingModal,
  Toast,
  type NewProjectPayload,
  type StartMeetingPayload,
} from "@/components/overlays/AppOverlays";
import { useTheme } from "@/hooks/use-theme";
import { createMeeting, createProject, listMeetings, listProjects } from "@/lib/api";
import type { Meeting, Project } from "@/types";

type Route =
  | { name: "home" }
  | { name: "dashboard"; projectId?: string }
  | { name: "summit"; projectId?: string }
  | { name: "meetings"; projectId?: string }
  | { name: "meeting"; meetingId: string; projectId?: string };

type RecordingState = {
  startedAt: number;
  meetingId: string;
  projectId: string;
  title: string;
};

function showCanvas(canvas: HTMLDivElement | null) {
  if (!canvas) return;
  const width = window.innerWidth;
  const height = window.innerHeight;
  const scale = Math.min(width / 1440, height / 1024);
  canvas.style.transform = `translate(-50%, -50%) scale(${scale})`;
}

export function App() {
  const { theme, setTheme, toggle } = useTheme();
  const canvasRef = useRef<HTMLDivElement>(null);

  const [route, setRoute] = useState<Route>({ name: "home" });
  const [projects, setProjects] = useState<Project[]>([]);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [startMeetingOpen, setStartMeetingOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [recording, setRecording] = useState<RecordingState | null>(null);

  const selectedMeeting = useMemo(
    () => ("meetingId" in route ? meetings.find((meeting) => meeting.id === route.meetingId) ?? null : null),
    [meetings, route],
  );

  const selectedProjectId =
    ("projectId" in route ? route.projectId : undefined) ??
    selectedMeeting?.project_id ??
    projects[0]?.id;

  const selectedProject = useMemo(
    () => projects.find((project) => project.id === selectedProjectId) ?? null,
    [projects, selectedProjectId],
  );

  const refreshData = async () => {
    setLoading(true);
    try {
      const [projectList, meetingList] = await Promise.all([listProjects(), listMeetings()]);
      setProjects(projectList);
      setMeetings(meetingList);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshData();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2400);
    return () => window.clearTimeout(id);
  }, [toast]);

  useLayoutEffect(() => {
    showCanvas(canvasRef.current);
    const onResize = () => showCanvas(canvasRef.current);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key === ",") {
        event.preventDefault();
        setSettingsOpen(true);
        return;
      }
      if (event.key === "Escape" && route.name !== "home" && !searchOpen && !notificationsOpen && !avatarOpen) {
        setRoute({ name: "home" });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [avatarOpen, notificationsOpen, route.name, searchOpen]);

  const openToast = (message: string) => setToast(message);

  const navigate = (nextRoute: Route) => {
    setSearchOpen(false);
    setNotificationsOpen(false);
    setAvatarOpen(false);
    setRoute(nextRoute);
  };

  const setTab = (tab: string) => {
    if (tab === "Dashboard") navigate({ name: "dashboard", projectId: selectedProjectId });
    else if (tab === "Summit") navigate({ name: "summit", projectId: selectedProjectId });
    else navigate({ name: "meetings", projectId: selectedProjectId });
  };

  const handleCreateProject = async (payload: NewProjectPayload) => {
    const result = await createProject(payload);
    await refreshData();
    navigate({ name: "dashboard", projectId: result.id });
    openToast(`Project “${payload.name}” created`);
  };

  const handleStartMeeting = async (payload: StartMeetingPayload) => {
    const result = await createMeeting({
      project_id: payload.projectId,
      title: payload.title,
      type: payload.type === "in_person" ? "in_person" : "online",
    });
    await refreshData();
    setRecording({
      startedAt: Date.now(),
      meetingId: result.id,
      projectId: payload.projectId,
      title: payload.title,
    });
    openToast(`Meeting “${payload.title}” created`);
  };

  const stopRecording = () => {
    if (!recording) return;
    const next = recording;
    setRecording(null);
    navigate({ name: "meeting", meetingId: next.meetingId, projectId: next.projectId });
    openToast(`Meeting “${next.title}” ready`);
  };

  const shared = {
    loading,
    theme,
    onToggleTheme: toggle,
    onSearch: () => setSearchOpen(true),
    onNavigate: (name: string, projectId?: string) => {
      if (name === "home") navigate({ name: "home" });
      else if (name === "dashboard") navigate({ name: "dashboard", projectId });
      else if (name === "summit") navigate({ name: "summit", projectId });
      else if (name === "meetings") navigate({ name: "meetings", projectId });
    },
    openNotifications: () => {
      setAvatarOpen(false);
      setNotificationsOpen(true);
    },
    openAvatar: () => {
      setNotificationsOpen(false);
      setAvatarOpen(true);
    },
    openSettings: () => setSettingsOpen(true),
    openNewProject: () => setNewProjectOpen(true),
    startRecording: () => setStartMeetingOpen(true),
    toast: openToast,
    refresh: () => {
      void refreshData();
    },
    project: selectedProject,
    meeting: selectedMeeting,
    projects,
    meetings,
  };

  return (
    <div className="stage" data-bg={theme}>
      <div className="canvas" data-theme={theme} ref={canvasRef}>
        {route.name === "home" ? <HomeScreen {...shared} /> : null}
        {route.name === "dashboard" ? <DashboardScreen {...shared} onTab={setTab} /> : null}
        {route.name === "summit" ? <SummitScreen {...shared} onTab={setTab} /> : null}
        {route.name === "meetings" ? (
          <MeetingsScreen
            {...shared}
            onTab={setTab}
            onMeeting={(meetingId) => {
              const meeting = meetings.find((item) => item.id === meetingId);
              navigate({ name: "meeting", meetingId, projectId: meeting?.project_id });
            }}
          />
        ) : null}
        {route.name === "meeting" ? (
          <MeetingDetail
            {...shared}
            meetingId={route.meetingId}
            onNavigate={(name) => {
              if (name === "home") navigate({ name: "home" });
              else if (name === "meetings") navigate({ name: "meetings", projectId: selectedProjectId });
            }}
          />
        ) : null}

        <SearchDialog
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          theme={theme}
          onToggleTheme={toggle}
          onNewProject={() => setNewProjectOpen(true)}
          onStartMeeting={() => setStartMeetingOpen(true)}
          projects={projects}
          meetings={meetings}
          projectId={selectedProjectId}
          onNavigate={(args) => {
            if (args.route === "home") navigate({ name: "home" });
            else if (args.route === "meeting") navigate({ name: "meeting", meetingId: args.meetingId, projectId: args.projectId });
            else navigate({ name: args.route, projectId: args.projectId });
          }}
          onNavigateToSegment={(meetingId) => {
            const meeting = meetings.find((item) => item.id === meetingId);
            navigate({ name: "meeting", meetingId, projectId: meeting?.project_id });
          }}
        />
        <NotificationsPopover open={notificationsOpen} onClose={() => setNotificationsOpen(false)} />
        <AvatarMenu
          open={avatarOpen}
          onClose={() => setAvatarOpen(false)}
          onSettings={() => {
            setAvatarOpen(false);
            setSettingsOpen(true);
          }}
        />
        <NewProjectModal
          open={newProjectOpen}
          onClose={() => setNewProjectOpen(false)}
          onCreate={handleCreateProject}
        />
        <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} theme={theme} setTheme={setTheme} />
        <StartMeetingModal
          open={startMeetingOpen}
          onClose={() => setStartMeetingOpen(false)}
          projects={projects}
          selectedProjectId={selectedProjectId}
          onStart={handleStartMeeting}
        />
        <RecordingBar
          active={recording !== null}
          startedAt={recording?.startedAt ?? 0}
          meetingId={recording?.meetingId ?? null}
          onStop={stopRecording}
          onError={openToast}
        />
        <Toast message={toast} />
      </div>
    </div>
  );
}
