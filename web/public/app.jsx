// app.jsx — root router with hash-based URLs + theme

const { useState, useEffect, useRef } = React;

// ── Hash router helpers ──
function parseHash() {
  const hash = window.location.hash.replace(/^#\/?/, "") || "";
  const parts = hash.split("/");
  // #/ → home
  // #/projects/:id → dashboard
  // #/projects/:id/summit → summit
  // #/projects/:id/meetings → meetings
  // #/projects/:id/meeting → meeting detail
  if (parts[0] === "projects" && parts[1]) {
    const projectId = decodeURIComponent(parts[1]);
    const sub = parts[2] || "dashboard";
    return { route: sub, projectId };
  }
  return { route: "home", projectId: null };
}

function buildHash(route, projectId) {
  if (route === "home" || !projectId) return "#/";
  return "#/projects/" + encodeURIComponent(projectId) + (route === "dashboard" ? "" : "/" + route);
}

function App() {
  const [dataLoaded, setDataLoaded] = useState(false);
  useEffect(() => {
    onDataReady(() => setDataLoaded(true));
  }, []);

  // Parse initial route from URL hash
  const [navState, setNavState] = useState(parseHash);

  const route = navState.route;
  const currentProject = navState.projectId;

  const [summitMode, setSummitMode] = useState("voice");
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("summit-theme") || "dark";
    } catch {
      return "dark";
    }
  });
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [newProjOpen, setNewProjOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [editingMeeting, setEditingMeeting] = useState(null);
  const [recording, setRecording] = useState(null);
  const [startMeetingOpen, setStartMeetingOpen] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (msg, ms = 2400) => {
    setToast(msg);
    setTimeout(() => setToast(null), ms);
  };

  const openStartMeeting = () => setStartMeetingOpen(true);

  const startRecording = () => {
    setRecording({ startedAt: Date.now() });
    showToast("Recording started");
  };

  const stopRecording = () => {
    setRecording(null);
    showToast("Stopped — processing transcript...");
    setTimeout(() => {
      navigate("meeting", currentProject);
      showToast("Meeting ready");
    }, 1200);
  };

  useEffect(() => {
    try {
      localStorage.setItem("summit-theme", theme);
    } catch {}
  }, [theme]);

  // ── Navigation — updates hash + state ──
  const navigate = (screen, projectId) => {
    const hash = buildHash(screen, projectId);
    window.location.hash = hash;
    setNavState({ route: screen, projectId: projectId || null });
  };

  const goToProject = (projectId, screen = "dashboard") => navigate(screen, projectId);

  const goRoute = (screen) => {
    if (screen === "home") navigate("home", null);
    else navigate(screen, currentProject);
  };

  const setTab = (tab) => {
    const tabMap = { Dashboard: "dashboard", Summit: "summit", Meetings: "meetings" };
    navigate(tabMap[tab] || "dashboard", currentProject);
  };

  // Listen for browser back/forward
  useEffect(() => {
    const onHash = () => setNavState(parseHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const canvasRef = useRef(null);

  // Keyboard shortcuts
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
    summitMode,
    setSummitMode,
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
    openEditProject: (p) => setEditingProject(p),
    openEditMeeting: (m) => setEditingMeeting(m),
    startRecording: openStartMeeting,
    toast: showToast,
    project,
    goToProject,
  };

  if (!dataLoaded) {
    return (
      <div className="stage" data-bg={theme}>
        <div
          className="canvas"
          data-theme={theme}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            height: "100vh",
          }}
        >
          <div style={{ textAlign: "center", color: "hsl(var(--muted-foreground))" }}>
            <div style={{ font: "500 14px Inter", marginBottom: 8 }}>Loading Summit...</div>
            <span className="thinking-dots">
              <span />
              <span />
              <span />
            </span>
          </div>
        </div>
      </div>
    );
  }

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
          open={newProjOpen || !!editingProject}
          initial={editingProject}
          onClose={() => {
            setNewProjOpen(false);
            setEditingProject(null);
          }}
          onCreate={async (p) => {
            const catMap = { saas: "saas", media: "media", web: "web-service" };
            try {
              const res = await fetch("/api/projects", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  name: p.name,
                  category: catMap[p.kind] || "other",
                  description: p.desc,
                }),
              });
              const data = await res.json();
              await fetch("/api/meetings", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  project_id: data.id,
                  title: "First Meeting",
                  type: "in_person",
                }),
              });
              await loadData();
              showToast('Project "' + p.name + '" created');
              goToProject(data.id, "dashboard");
            } catch (err) {
              showToast("Error creating project");
            }
          }}
          onUpdate={async (p) => {
            const catMap = { saas: "saas", media: "media", web: "web-service" };
            const pid = editingProject?.id;
            if (!pid) return;
            try {
              await fetch("/api/projects/" + pid, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  name: p.name,
                  category: catMap[p.kind] || "other",
                  description: p.desc,
                }),
              });
              await loadData();
              showToast('Project "' + p.name + '" updated');
            } catch (err) {
              showToast("Error updating project");
            }
          }}
        />
        <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} ctx={ctx} />

        <EditMeetingModal
          open={!!editingMeeting}
          initial={editingMeeting}
          onClose={() => setEditingMeeting(null)}
          onSave={async ({ name, desc, mode }) => {
            const mid = editingMeeting?.id;
            if (!mid) return;
            try {
              await fetch("/api/meetings/" + mid, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  title: name,
                  description: desc || "",
                  type: mode === "online" ? "online" : "in_person",
                }),
              });
              await loadData();
              showToast('Meeting "' + name + '" updated');
            } catch (err) {
              showToast("Error updating meeting");
            }
          }}
        />

        <StartMeetingModal
          open={startMeetingOpen}
          onClose={() => setStartMeetingOpen(false)}
          ctx={ctx}
          onStart={async (cfg) => {
            try {
              const pid = currentProject || (PROJECTS[0] && PROJECTS[0].id);
              if (!pid) {
                showToast("Create a project first");
                return;
              }
              const res = await fetch("/api/meetings", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  project_id: pid,
                  title: cfg.name || "New Meeting",
                  description: cfg.desc || null,
                  type: cfg.mode === "online" ? "online" : "in_person",
                }),
              });
              await loadData();
              showToast('Meeting "' + (cfg.name || "New Meeting") + '" created');
              navigate("meeting", pid);
            } catch (err) {
              showToast("Error creating meeting");
            }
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
