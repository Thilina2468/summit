// app.jsx — root router + scaled stage + theme

const { useState, useEffect, useLayoutEffect, useRef } = React;

function App() {
  const [route, setRoute] = useState("home");
  const [currentProject, setCurrentProject] = useState(null);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("summit-theme") || "dark";
    } catch {
      return "dark";
    }
  });
  const [searchOpen, setSearchOpen] = useState(false);

  // Global overlay state
  const [notifOpen, setNotifOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [newProjOpen, setNewProjOpen] = useState(false);
  const [recording, setRecording] = useState(null); // { startedAt } | null
  const [startMeetingOpen, setStartMeetingOpen] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (msg, ms = 2400) => {
    setToast(msg);
    setTimeout(() => setToast(null), ms);
  };

  const startRecording = () => {
    setRecording({ startedAt: Date.now() });
    showToast("Recording started — capturing mic & system audio");
  };

  const openStartMeeting = () => setStartMeetingOpen(true);

  const stopRecording = () => {
    setRecording(null);
    showToast("Stopped — Summit is processing the transcript…");
    setTimeout(() => {
      setRoute("meeting");
      showToast("Meeting ready — transcript + 6 docs generated");
    }, 1200);
  };

  useEffect(() => {
    try {
      localStorage.setItem("summit-theme", theme);
    } catch {}
  }, [theme]);

  const goToProject = (projectId, screen = "dashboard") => {
    setCurrentProject(projectId);
    setRoute(screen);
  };

  const goRoute = (screen) => {
    if (screen === "home") setCurrentProject(null);
    setRoute(screen);
  };

  const setTab = (tab) => {
    if (tab === "Dashboard") setRoute("dashboard");
    else if (tab === "Summit") setRoute("summit");
    else setRoute("meetings");
  };

  const canvasRef = useRef(null);

  useLayoutEffect(() => {
    const fit = () => {
      const W = window.innerWidth,
        H = window.innerHeight;
      const s = Math.min(W / 1440, H / 1024);
      if (canvasRef.current) {
        canvasRef.current.style.transform = `scale(${s}) translate(-50%, -50%)`;
      }
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  useEffect(() => {
    const h = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === ",") {
        e.preventDefault();
        setSettingsOpen(true);
        return;
      }
      if (e.key === "Escape") {
        if (searchOpen || notifOpen || avatarOpen || settingsOpen || newProjOpen) return;
        if (route !== "home") goRoute("home");
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [route, searchOpen, notifOpen, avatarOpen, settingsOpen, newProjOpen]);

  const project = currentProject ? PROJECTS.find((p) => p.id === currentProject) : null;

  const ctx = {
    theme,
    setTheme,
    openSearch: () => setSearchOpen(true),
    openNotifications: () => {
      setAvatarOpen(false);
      setNotifOpen(true);
    },
    openAvatar: () => {
      setNotifOpen(false);
      setAvatarOpen(true);
    },
    openSettings: () => setSettingsOpen(true),
    openNewProject: () => setNewProjOpen(true),
    startRecording: openStartMeeting,
    toast: showToast,
    project,
    goToProject,
  };

  return (
    <div className="stage" data-bg={theme}>
      <div className="canvas" data-theme={theme} ref={canvasRef}>
        {route === "home" && <HomeScreen go={goRoute} ctx={ctx} goToProject={goToProject} />}
        {route === "dashboard" && <DashboardScreen go={goRoute} setTab={setTab} ctx={ctx} />}
        {route === "summit" && <SummitScreen go={goRoute} setTab={setTab} ctx={ctx} />}
        {route === "meetings" && <MeetingsScreen go={goRoute} setTab={setTab} ctx={ctx} />}
        {route === "meeting" && <MeetingDetail go={goRoute} ctx={ctx} />}

        <SearchDialog
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          onNavigate={(r, projId) => (projId ? goToProject(projId, r) : goRoute(r))}
        />

        <NotificationsPopover open={notifOpen} onClose={() => setNotifOpen(false)} />
        <AvatarMenu
          open={avatarOpen}
          onClose={() => setAvatarOpen(false)}
          onSettings={() => setSettingsOpen(true)}
        />
        <NewProjectModal
          open={newProjOpen}
          onClose={() => setNewProjOpen(false)}
          onCreate={(p) => showToast(`Project “${p.name}” created`)}
        />
        <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} ctx={ctx} />

        <StartMeetingModal
          open={startMeetingOpen}
          onClose={() => setStartMeetingOpen(false)}
          ctx={ctx}
          onStart={(cfg) => {
            showToast(`Meeting “${cfg.name}” created · ${cfg.people} people · ${cfg.mode}`);
            setRoute("meeting");
          }}
        />

        <RecordingBar
          on={!!recording}
          startedAt={recording?.startedAt || 0}
          onStop={stopRecording}
        />
        <Toast message={toast} />
      </div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
