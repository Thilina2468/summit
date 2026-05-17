// modals.jsx — Overlays: New Project, Notifications, Avatar menu, Share,
// Settings, Recording bar, Doc Viewer, Toast

const { useState: useMS, useEffect: useME, useRef: useMR } = React;

/* ---------- Utility: shared keyboard close ---------- */
function useEscape(open, onClose) {
  useME(() => {
    if (!open) return;
    const h = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
}

/* ============ Notifications popover ============ */
const NotificationsPopover = ({ open, onClose }) => {
  useEscape(open, onClose);
  if (!open) return null;
  return (
    <>
      <div style={{ position: "absolute", inset: 0, zIndex: 80 }} onClick={onClose} />
      <div className="popover notif-pop" onClick={(e) => e.stopPropagation()}>
        <div className="notif-head">
          <h3>Notifications</h3>
          <button className="mark">Mark all read</button>
        </div>
        <div className="notif-body">
          {NOTIFICATIONS.map((n) => (
            <div key={n.id} className="notif-row">
              <div
                className={`avatar ${n.kind === "grad" ? "avatar-grad" : ""}`}
                style={
                  n.kind !== "grad"
                    ? { background: `hsl(var(--muted))`, color: "hsl(var(--foreground))" }
                    : null
                }
              >
                {n.avatar}
              </div>
              <div className="body">
                <div className="t">{n.t}</div>
                <div className="when">{n.when}</div>
              </div>
              {n.unread && <span className="unread" />}
            </div>
          ))}
        </div>
        <div className="notif-foot">
          <button>View all activity</button>
        </div>
      </div>
    </>
  );
};

/* ============ Avatar dropdown menu ============ */
const AvatarMenu = ({ open, onClose, onSettings }) => {
  useEscape(open, onClose);
  if (!open) return null;
  return (
    <>
      <div style={{ position: "absolute", inset: 0, zIndex: 80 }} onClick={onClose} />
      <div className="popover avatar-menu" onClick={(e) => e.stopPropagation()}>
        <div className="user-row">
          <div className="avatar avatar-grad" style={{ width: 36, height: 36, fontSize: 13 }}>
            JS
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="n">Jules Summit</div>
            <div className="e">jules@summit.so</div>
          </div>
        </div>
        <button className="popover-item">
          <span className="ico">
            <Icons.SummitMark size={13} />
          </span>
          Workspace · Acme team
          <span className="right">⌘.</span>
        </button>
        <button
          className="popover-item"
          onClick={() => {
            onClose();
            onSettings();
          }}
        >
          <span className="ico">
            <Icons.Settings size={13} />
          </span>
          Settings
          <span className="right">⌘,</span>
        </button>
        <button className="popover-item">
          <span className="ico">
            <Icons.Bell size={13} />
          </span>
          Notification preferences
        </button>
        <div className="popover-sep" />
        <div className="popover-group">Help</div>
        <button className="popover-item">
          <span className="ico">
            <Icons.Doc size={13} />
          </span>
          Docs & shortcuts
        </button>
        <button className="popover-item">
          <span className="ico">
            <Icons.Sparkle size={13} />
          </span>
          What's new
        </button>
        <div className="popover-sep" />
        <button className="popover-item" style={{ color: "hsl(var(--destructive))" }}>
          <span className="ico" style={{ color: "inherit" }}>
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
            </svg>
          </span>
          Sign out
        </button>
      </div>
    </>
  );
};

/* ============ New / Edit Project modal ============ */
const NewProjectModal = ({ open, onClose, onCreate, onUpdate, initial }) => {
  const isEdit = !!initial;
  const [name, setName] = useMS("");
  const [kind, setKind] = useMS("saas");
  const [desc, setDesc] = useMS("");
  useEscape(open, onClose);
  useME(() => {
    if (!open) return;
    if (initial) {
      setName(initial.title || "");
      setKind(initial.kind || "saas");
      setDesc(initial.desc || "");
    } else {
      setName("");
      setKind("saas");
      setDesc("");
    }
  }, [open, initial]);
  if (!open) return null;
  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog" onClick={(e) => e.stopPropagation()} style={{ width: 560 }}>
        <div className="hd">
          <div>
            <h2>{isEdit ? "Edit project" : "New project"}</h2>
            <div className="sub">
              {isEdit
                ? "Update name, type, or description."
                : "Group meetings, decisions, and docs under one workspace."}
            </div>
          </div>
          <button className="x" onClick={onClose}>
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="body">
          <div className="field">
            <label>
              Name <span style={{ color: "hsl(var(--destructive))" }}>*</span>
            </label>
            <input
              className="input"
              placeholder="e.g. Acme Corp"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </div>

          <div className="field">
            <label>
              Type <span style={{ color: "hsl(var(--destructive))" }}>*</span>
            </label>
            <div className="kind-grid">
              {[
                { id: "saas", label: "SaaS", tag: "saas" },
                { id: "media", label: "Media", tag: "media" },
                { id: "web", label: "Web service", tag: "web" },
              ].map((k) => (
                <button
                  key={k.id}
                  className={`kind-opt ${kind === k.id ? "on" : ""}`}
                  onClick={() => setKind(k.id)}
                >
                  {k.label}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label>Description</label>
            <textarea
              placeholder="What's this project about?"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
            />
          </div>
        </div>
        <div className="ft">
          <button className="btn btn-ghost btn-md" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-default btn-md"
            disabled={!name.trim()}
            onClick={() => {
              if (isEdit) onUpdate?.({ name, kind, desc });
              else onCreate?.({ name, kind, desc });
              onClose();
            }}
          >
            {isEdit ? "Save changes" : "Create project"}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ============ Share modal ============ */
const ShareModal = ({ open, onClose, title = "Kickoff — Pricing & Timeline" }) => {
  useEscape(open, onClose);
  const [link] = useMS("https://summit.so/m/acme/kickoff-x9k3");
  if (!open) return null;
  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <div className="hd">
          <div>
            <h2>Share &ldquo;{title}&rdquo;</h2>
            <div className="sub">Invite collaborators or share a read-only link.</div>
          </div>
          <button className="x" onClick={onClose}>
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="body">
          <label className="field" style={{ marginBottom: 4 }}>
            <span style={{ font: "550 12px/1 Inter" }}>Shareable link</span>
          </label>
          <div className="share-input">
            <Icons.Sparkle size={13} />
            <input value={link} readOnly />
            <button className="copy">Copy</button>
          </div>

          <label className="field" style={{ marginBottom: 6 }}>
            <span style={{ font: "550 12px/1 Inter" }}>Invite by email</span>
          </label>
          <div className="share-input">
            <input placeholder="add people by email…" />
            <select
              style={{
                background: "transparent",
                border: "none",
                color: "hsl(var(--muted-foreground))",
                padding: "0 6px",
              }}
            >
              <option>Viewer</option>
              <option>Editor</option>
              <option>Admin</option>
            </select>
            <button className="copy">Invite</button>
          </div>

          <div style={{ marginTop: 12 }}>
            <div
              style={{
                font: "600 11px/1 Inter",
                color: "hsl(var(--muted-foreground))",
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                padding: "8px 0",
              }}
            >
              People with access
            </div>
            {[
              { n: "Priya Mehta", e: "priya@acme.co", role: "Owner" },
              { n: "Dex Liu", e: "dex@summit.so", role: "Editor" },
              { n: "Sara Ramos", e: "sara@summit.so", role: "Editor" },
              { n: "Adel Quaresma", e: "adel@summit.so", role: "Viewer" },
            ].map((p) => (
              <div key={p.e} className="share-row">
                <div className="avatar" style={{ width: 30, height: 30, fontSize: 11 }}>
                  {p.n
                    .split(" ")
                    .map((s) => s[0])
                    .join("")}
                </div>
                <div className="who">
                  <div className="n">{p.n}</div>
                  <div className="e">{p.e}</div>
                </div>
                <select defaultValue={p.role}>
                  <option>Owner</option>
                  <option>Editor</option>
                  <option>Viewer</option>
                </select>
              </div>
            ))}
          </div>
        </div>
        <div className="ft">
          <button className="btn btn-ghost btn-md" onClick={onClose}>
            Close
          </button>
          <button className="btn btn-default btn-md" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

/* ============ Settings modal ============ */
const SETTINGS_TABS = [
  {
    id: "account",
    g: "You",
    label: "Account",
    ico: (
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0 1 16 0" />
      </svg>
    ),
  },
  {
    id: "appearance",
    g: "You",
    label: "Appearance",
    ico: (
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="10" />
        <path d="M2 12h20M12 2a14 14 0 0 1 0 20M12 2a14 14 0 0 0 0 20" />
      </svg>
    ),
  },
  { id: "notifications", g: "You", label: "Notifications", ico: <Icons.Bell size={14} /> },
  { id: "workspace", g: "Workspace", label: "Workspace", ico: <Icons.SummitMark size={13} /> },
  {
    id: "members",
    g: "Workspace",
    label: "Members",
    ico: (
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
  },
  { id: "integrations", g: "Workspace", label: "Integrations", ico: <Icons.Grid size={14} /> },
  { id: "audio", g: "Capture", label: "Audio & capture", ico: <Icons.Mic size={14} /> },
  {
    id: "billing",
    g: "Plan",
    label: "Billing",
    ico: (
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="2" y="5" width="20" height="14" rx="2" />
        <path d="M2 10h20" />
      </svg>
    ),
  },
  {
    id: "privacy",
    g: "Plan",
    label: "Privacy & data",
    ico: (
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 2 4 5v6c0 5 3.5 9 8 11 4.5-2 8-6 8-11V5z" />
      </svg>
    ),
  },
];

const SettingsModal = ({ open, onClose, ctx }) => {
  const [tab, setTab] = useMS("account");
  useEscape(open, onClose);
  if (!open) return null;
  const sections = SETTINGS_TABS.reduce((a, t) => {
    (a[t.g] = a[t.g] || []).push(t);
    return a;
  }, {});
  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog settings-modal" onClick={(e) => e.stopPropagation()}>
        <aside className="settings-side">
          <h3 className="ttl">Settings</h3>
          {Object.entries(sections).map(([grp, tabs]) => (
            <React.Fragment key={grp}>
              <div className="grp">{grp}</div>
              {tabs.map((t) => (
                <button
                  key={t.id}
                  className={`settings-tab ${tab === t.id ? "on" : ""}`}
                  onClick={() => setTab(t.id)}
                >
                  <span className="ico">{t.ico}</span>
                  {t.label}
                </button>
              ))}
            </React.Fragment>
          ))}
        </aside>
        <div className="settings-main">
          <div className="hd">
            <h2>{SETTINGS_TABS.find((t) => t.id === tab)?.label}</h2>
            <button className="x" onClick={onClose}>
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="body">
            <SettingsContent tab={tab} ctx={ctx} />
          </div>
        </div>
      </div>
    </div>
  );
};

const SwitchToggle = ({ on, onClick }) => (
  <button className={`switch ${on ? "on" : ""}`} onClick={onClick} aria-label="Toggle">
    <span className="thumb" />
  </button>
);

function SettingsContent({ tab, ctx }) {
  const [emails, setEmails] = useMS(true);
  const [push, setPush] = useMS(false);
  const [digest, setDigest] = useMS(true);
  const [autoRec, setAutoRec] = useMS(true);

  if (tab === "account")
    return (
      <>
        <div className="settings-section">
          <div className="info">
            <div className="t">Profile</div>
            <div className="d">Your display name, avatar, and email used across Summit.</div>
          </div>
          <div className="control" style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <div className="avatar avatar-grad" style={{ width: 44, height: 44, fontSize: 15 }}>
              JS
            </div>
            <button className="btn btn-outline btn-sm">Change</button>
          </div>
        </div>
        <div className="settings-section">
          <div className="info">
            <div className="t">Display name</div>
            <div className="d">Shown on comments and meeting attendance.</div>
          </div>
          <div className="control">
            <input className="input" defaultValue="Jules Summit" style={{ width: 220 }} />
          </div>
        </div>
        <div className="settings-section">
          <div className="info">
            <div className="t">Email</div>
            <div className="d">Primary account email.</div>
          </div>
          <div className="control">
            <input className="input" defaultValue="jules@summit.so" style={{ width: 220 }} />
          </div>
        </div>
        <div className="settings-section">
          <div className="info">
            <div className="t">Two-factor auth</div>
            <div className="d">Add a second layer of security on sign-in.</div>
          </div>
          <div className="control">
            <button className="btn btn-outline btn-sm">Set up</button>
          </div>
        </div>
      </>
    );

  if (tab === "appearance")
    return (
      <>
        <div className="settings-section">
          <div className="info">
            <div className="t">Theme</div>
            <div className="d">Match system, or choose light / dark.</div>
          </div>
          <div className="control">
            <div className="tabs">
              {["Light", "Dark", "System"].map((t) => (
                <button
                  key={t}
                  className={`tab ${ctx.theme === t.toLowerCase() ? "active" : ""}`}
                  onClick={() => ctx.setTheme(t === "System" ? "dark" : t.toLowerCase())}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="settings-section">
          <div className="info">
            <div className="t">Density</div>
            <div className="d">How tight the meeting and source lists pack.</div>
          </div>
          <div className="control">
            <div className="tabs">
              {["Compact", "Default", "Comfortable"].map((t) => (
                <button key={t} className={`tab ${t === "Default" ? "active" : ""}`}>
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="settings-section">
          <div className="info">
            <div className="t">Reduce motion</div>
            <div className="d">Dim or stop the orb's animation.</div>
          </div>
          <div className="control">
            <SwitchToggle on={false} onClick={() => {}} />
          </div>
        </div>
      </>
    );

  if (tab === "notifications")
    return (
      <>
        <div className="settings-section">
          <div className="info">
            <div className="t">Email</div>
            <div className="d">Action items, mentions, and weekly recap.</div>
          </div>
          <div className="control">
            <SwitchToggle on={emails} onClick={() => setEmails((v) => !v)} />
          </div>
        </div>
        <div className="settings-section">
          <div className="info">
            <div className="t">Push notifications</div>
            <div className="d">Live updates from open meetings on this device.</div>
          </div>
          <div className="control">
            <SwitchToggle on={push} onClick={() => setPush((v) => !v)} />
          </div>
        </div>
        <div className="settings-section">
          <div className="info">
            <div className="t">Daily digest</div>
            <div className="d">A single morning summary of the previous day.</div>
          </div>
          <div className="control">
            <SwitchToggle on={digest} onClick={() => setDigest((v) => !v)} />
          </div>
        </div>
      </>
    );

  if (tab === "workspace")
    return (
      <>
        <div className="settings-section">
          <div className="info">
            <div className="t">Workspace name</div>
            <div className="d">Shown to everyone you invite.</div>
          </div>
          <div className="control">
            <input className="input" defaultValue="Acme team" style={{ width: 220 }} />
          </div>
        </div>
        <div className="settings-section">
          <div className="info">
            <div className="t">Workspace URL</div>
            <div className="d">Public URL used for shared links.</div>
          </div>
          <div className="control">
            <input className="input" defaultValue="summit.so/acme" style={{ width: 220 }} />
          </div>
        </div>
        <div className="settings-section">
          <div className="info">
            <div className="t">Default project</div>
            <div className="d">Project used when a new meeting has no folder.</div>
          </div>
          <div className="control">
            <select className="input" defaultValue="Acme Corp" style={{ width: 220 }}>
              {PROJECTS.map((p) => (
                <option key={p.id}>{p.title}</option>
              ))}
            </select>
          </div>
        </div>
      </>
    );

  if (tab === "members")
    return (
      <>
        {[
          { n: "Jules Summit", e: "jules@summit.so", role: "Owner", av: "JS" },
          { n: "Dex Liu", e: "dex@summit.so", role: "Admin", av: "DX" },
          { n: "Sara Ramos", e: "sara@summit.so", role: "Editor", av: "SR" },
          { n: "Adel Quaresma", e: "adel@summit.so", role: "Editor", av: "AD" },
        ].map((m) => (
          <div className="settings-section" key={m.e}>
            <div className="info" style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div className="avatar" style={{ width: 32, height: 32, fontSize: 12 }}>
                {m.av}
              </div>
              <div>
                <div className="t">{m.n}</div>
                <div className="d">{m.e}</div>
              </div>
            </div>
            <div className="control">
              <select className="input" defaultValue={m.role}>
                <option>Owner</option>
                <option>Admin</option>
                <option>Editor</option>
                <option>Viewer</option>
              </select>
            </div>
          </div>
        ))}
        <div className="settings-section">
          <div className="info">
            <div className="t">Invite member</div>
            <div className="d">Send an invite to a new teammate.</div>
          </div>
          <div className="control">
            <button className="btn btn-default btn-sm">
              <Icons.Plus size={12} /> Invite
            </button>
          </div>
        </div>
      </>
    );

  if (tab === "integrations")
    return (
      <>
        {[
          { n: "Slack", d: "Post meeting summaries to a channel.", on: true },
          { n: "Linear", d: "Sync action items as Linear issues.", on: false },
          { n: "Jira", d: "Push tickets into Jira projects.", on: false },
          { n: "Notion", d: "Mirror generated docs into a Notion workspace.", on: true },
          { n: "GitHub", d: "Cross-reference commits and decisions.", on: false },
        ].map((i) => (
          <div className="settings-section" key={i.n}>
            <div className="info">
              <div className="t">{i.n}</div>
              <div className="d">{i.d}</div>
            </div>
            <div className="control">
              <button className={`btn btn-${i.on ? "outline" : "default"} btn-sm`}>
                {i.on ? "Configured · disconnect" : "Connect"}
              </button>
            </div>
          </div>
        ))}
      </>
    );

  if (tab === "audio")
    return (
      <>
        <div className="settings-section">
          <div className="info">
            <div className="t">Microphone</div>
            <div className="d">Used for in-person capture and the voice agent.</div>
          </div>
          <div className="control">
            <select className="input" defaultValue="MacBook Microphone" style={{ width: 240 }}>
              <option>MacBook Microphone</option>
              <option>AirPods Pro</option>
              <option>Studio Mic — USB</option>
            </select>
          </div>
        </div>
        <div className="settings-section">
          <div className="info">
            <div className="t">Capture quality</div>
            <div className="d">Higher quality uses more bandwidth and storage.</div>
          </div>
          <div className="control">
            <div className="tabs">
              {["16 kHz", "24 kHz", "48 kHz"].map((t) => (
                <button key={t} className={`tab ${t === "24 kHz" ? "active" : ""}`}>
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="settings-section">
          <div className="info">
            <div className="t">Auto-record</div>
            <div className="d">Start capture as soon as you open a meeting.</div>
          </div>
          <div className="control">
            <SwitchToggle on={autoRec} onClick={() => setAutoRec((v) => !v)} />
          </div>
        </div>
      </>
    );

  if (tab === "billing")
    return (
      <>
        <div className="settings-section">
          <div className="info">
            <div className="t">Current plan</div>
            <div className="d">Team — $99 / seat / month · 4 seats</div>
          </div>
          <div className="control">
            <button className="btn btn-outline btn-sm">Change plan</button>
          </div>
        </div>
        <div className="settings-section">
          <div className="info">
            <div className="t">Usage</div>
            <div className="d">12 of 50 meeting hours used this month.</div>
          </div>
          <div className="control" style={{ width: 200 }}>
            <div
              className="bar"
              style={{
                height: 6,
                background: "hsl(var(--muted))",
                borderRadius: 999,
                overflow: "hidden",
              }}
            >
              <div style={{ width: "24%", height: "100%", background: "hsl(var(--indigo))" }} />
            </div>
            <div
              style={{
                font: "450 11px/1 Inter",
                color: "hsl(var(--muted-foreground))",
                marginTop: 6,
              }}
            >
              24%
            </div>
          </div>
        </div>
        <div className="settings-section">
          <div className="info">
            <div className="t">Payment method</div>
            <div className="d">Visa ending in 4242 · expires 09/27</div>
          </div>
          <div className="control">
            <button className="btn btn-outline btn-sm">Update</button>
          </div>
        </div>
        <div className="settings-section">
          <div className="info">
            <div className="t">Billing history</div>
            <div className="d">Download invoices and receipts.</div>
          </div>
          <div className="control">
            <button className="btn btn-outline btn-sm">View invoices</button>
          </div>
        </div>
      </>
    );

  if (tab === "privacy")
    return (
      <>
        <div className="settings-section">
          <div className="info">
            <div className="t">EU data residency</div>
            <div className="d">Keep workspace data in the EU region.</div>
          </div>
          <div className="control">
            <SwitchToggle on={false} onClick={() => {}} />
          </div>
        </div>
        <div className="settings-section">
          <div className="info">
            <div className="t">Retention</div>
            <div className="d">How long to keep transcripts and generated docs.</div>
          </div>
          <div className="control">
            <select className="input" defaultValue="2 years" style={{ width: 180 }}>
              <option>30 days</option>
              <option>90 days</option>
              <option>1 year</option>
              <option>2 years</option>
              <option>Forever</option>
            </select>
          </div>
        </div>
        <div className="settings-section">
          <div className="info">
            <div className="t">Export your data</div>
            <div className="d">Download a zip of every transcript and doc.</div>
          </div>
          <div className="control">
            <button className="btn btn-outline btn-sm">Request export</button>
          </div>
        </div>
        <div className="settings-section">
          <div className="info">
            <div className="t">Delete workspace</div>
            <div className="d">Remove every meeting, doc, and member.</div>
          </div>
          <div className="control">
            <button className="btn btn-destructive btn-sm">Delete…</button>
          </div>
        </div>
      </>
    );

  return null;
}

/* ============ Recording bar ============ */
const RecordingBar = ({ on, onStop, startedAt }) => {
  const [elapsed, setElapsed] = useMS("00:00");
  useME(() => {
    if (!on) return;
    const tick = () => {
      const s = Math.floor((Date.now() - startedAt) / 1000);
      const mm = String(Math.floor(s / 60)).padStart(2, "0");
      const ss = String(s % 60).padStart(2, "0");
      setElapsed(`${mm}:${ss}`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [on, startedAt]);
  if (!on) return null;
  return (
    <div className="rec-bar">
      <span className="live">
        <span className="pulse" /> Recording
      </span>
      <span className="time">{elapsed}</span>
      <div className="wave">
        <span className="b" />
        <span className="b" />
        <span className="b" />
        <span className="b" />
        <span className="b" />
        <span className="b" />
        <span className="b" />
      </div>
      <button className="stop" onClick={onStop}>
        <span style={{ width: 9, height: 9, background: "#fff", borderRadius: 2 }} />
        Stop & process
      </button>
    </div>
  );
};

/* ============ Document Viewer modal ============ */
const DocViewerModal = ({ open, name, onClose }) => {
  useEscape(open, onClose);
  if (!open || !name) return null;
  const doc = DOC_CONTENT[name];
  if (!doc) return null;
  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog doc-viewer" onClick={(e) => e.stopPropagation()}>
        <div className="hd">
          <span className="icon-tile">
            <Icons.Doc size={16} />
          </span>
          <div className="title">
            <h2>{name}</h2>
            <div className="meta">{doc.meta}</div>
          </div>
          <div className="actions">
            <button className="btn btn-outline btn-sm">
              <Icons.Share size={12} /> Share
            </button>
            <button className="btn btn-outline btn-sm">
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
              </svg>
              Export
            </button>
            <button className="btn btn-ghost btn-icon" onClick={onClose}>
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
        <div className="body">
          {doc.sections.map((s, i) => (
            <React.Fragment key={i}>
              <h3>{s.h}</h3>
              {s.body}
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ============ Toast (transient) ============ */
const Toast = ({ message }) => {
  if (!message) return null;
  return (
    <div className="toast-wrap">
      <div className="toast">
        <span className="check">
          <svg
            width="11"
            height="11"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20 6 9 17l-5-5" />
          </svg>
        </span>
        {message}
      </div>
    </div>
  );
};

/* ============ Recording Panel — live transcription with speaker bubbles ============ */
const RecordingPanel = React.forwardRef(
  ({ open, onClose, meetingId, projectId, onSessionEnd, onRecordingChange }, ref) => {
    const [tick, setTick] = useMS(0);
    const [recording, setRecording] = useMS(false);
    const [saving, setSaving] = useMS(false);
    const [audioLevel, setAudioLevel] = useMS(0);
    const [allSegments, setAllSegments] = useMS([]);
    const [liveText, setLiveText] = useMS("");
    const mediaRef = React.useRef(null);
    const allChunksRef = React.useRef([]);
    const tickRef = React.useRef(null);
    const levelRef = React.useRef(null);
    const levelCtxRef = React.useRef(null);
    const scrollRef = React.useRef(null);
    useEscape(open, onClose);

    React.useEffect(() => {
      if (onRecordingChange) onRecordingChange(recording);
    }, [recording]);

    // Speaker colors
    const spkColors = ["hsl(var(--indigo))", "#10b981", "#f59e0b", "#ef4444"];

    useME(() => {
      if (!open || !recording) {
        if (tickRef.current) clearInterval(tickRef.current);
        return;
      }
      const start = Date.now() - tick * 1000;
      tickRef.current = setInterval(() => setTick(Math.floor((Date.now() - start) / 1000)), 500);
      return () => clearInterval(tickRef.current);
    }, [open, recording]);

    useME(() => {
      if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }, [allSegments, liveText]);

    const recognitionRef = React.useRef(null);
    const lastSpeechRef = React.useRef(Date.now());
    const speakerIdxRef = React.useRef(0);
    const activeRef = React.useRef(false); // master kill switch for whisper loop
    const spkNames = ["Speaker 1", "Speaker 2", "Speaker 3", "Speaker 4", "Speaker 5", "Speaker 6"];

    const startRec = async () => {
      try {
        // MediaRecorder for audio backup (End & Save uses this)
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mr = new MediaRecorder(stream, { mimeType: "audio/webm;codecs=opus" });
        allChunksRef.current = [];
        mr.ondataavailable = (e) => {
          if (e.data.size > 0) allChunksRef.current.push(e.data);
        };
        mr.start(1000);
        mediaRef.current = mr;
        activeRef.current = true;
        setRecording(true);
        setLiveText("");

        // Audio level meter
        const actx = new (window.AudioContext || window.webkitAudioContext)();
        levelCtxRef.current = actx;
        const src = actx.createMediaStreamSource(stream);
        const analyser = actx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const freqData = new Uint8Array(analyser.frequencyBinCount);
        levelRef.current = setInterval(() => {
          analyser.getByteFrequencyData(freqData);
          let sum = 0;
          for (let i = 0; i < freqData.length; i++) sum += freqData[i];
          setAudioLevel(Math.min(1, sum / freqData.length / 60));
        }, 100);

        // === Real-time transcription — try Web Speech API first, fall back to Whisper ===
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        lastSpeechRef.current = Date.now();
        speakerIdxRef.current = 0;

        if (SpeechRecognition) {
          // ── Path A: Web Speech API (free, instant, Chrome/Edge) ──
          console.log("[Rec] Using Web Speech API");
          const recognition = new SpeechRecognition();
          recognition.continuous = true;
          recognition.interimResults = true;
          recognition.lang = "en-US";
          recognition.maxAlternatives = 1;
          recognitionRef.current = recognition;

          recognition.onresult = (event) => {
            let finalText = "";
            let interimText = "";
            for (let i = event.resultIndex; i < event.results.length; i++) {
              const t = event.results[i][0].transcript.trim();
              if (event.results[i].isFinal) finalText += t + " ";
              else interimText += t;
            }
            if (interimText) setLiveText(interimText);
            if (finalText.trim()) {
              const now = Date.now();
              const gap = now - lastSpeechRef.current;
              // Only switch speaker after 8+ seconds of silence (real conversation turn)
              if (gap > 8000 && lastSpeechRef.current > 0) {
                speakerIdxRef.current = (speakerIdxRef.current + 1) % spkNames.length;
              }
              lastSpeechRef.current = now;
              const spk = spkNames[speakerIdxRef.current];

              // Merge with previous segment if same speaker (instead of creating new line each time)
              setAllSegments((prev) => {
                const last = prev[prev.length - 1];
                if (last && last.speaker === spk && gap < 8000) {
                  return [
                    ...prev.slice(0, -1),
                    { ...last, text: last.text + " " + finalText.trim() },
                  ];
                }
                return [...prev, { speaker: spk, text: finalText.trim(), start_ms: 0, end_ms: 0 }];
              });
              setLiveText("");
            }
          };
          recognition.onerror = (e) => {
            if (e.error !== "no-speech" && e.error !== "aborted")
              console.error("[Speech]", e.error);
          };
          recognition.onend = () => {
            if (recognitionRef.current)
              try {
                recognition.start();
              } catch {}
          };
          recognition.start();
        } else {
          // ── Path B: Whisper fallback ──
          // Use a separate short-lived recorder for each chunk (guaranteed valid WebM)
          console.log("[Rec] Web Speech unavailable, using Whisper chunks");
          const whisperLoop = async () => {
            while (activeRef.current && stream.active) {
              // Record 7s of audio with a fresh recorder → complete valid WebM
              const chunks = [];
              const tMr = new MediaRecorder(stream, { mimeType: "audio/webm;codecs=opus" });
              tMr.ondataavailable = (e) => {
                if (e.data.size > 0) chunks.push(e.data);
              };
              const stopped = new Promise((r) => {
                tMr.onstop = r;
              });
              tMr.start();
              setLiveText("Listening...");

              // Wait 3s for lowest latency
              await new Promise((r) => setTimeout(r, 3000));
              if (tMr.state === "recording") tMr.stop();
              await stopped;

              if (!activeRef.current) break;

              const blob = new Blob(chunks, { type: "audio/webm" });
              if (blob.size < 2000) continue;

              // Send to Whisper
              setLiveText("Transcribing...");
              try {
                const form = new FormData();
                form.append("audio", blob, "chunk.webm");
                if (projectId) form.append("project_id", projectId);
                const res = await fetch("/api/meetings/transcribe", { method: "POST", body: form });
                const data = await res.json();
                if (data.segments && data.segments.length > 0) {
                  // Merge all Whisper segments into one per chunk (same speaker within a chunk)
                  const merged = data.segments
                    .map((s) => s.text)
                    .join(" ")
                    .trim();
                  if (merged) {
                    const spk = spkNames[speakerIdxRef.current];
                    setAllSegments((prev) => {
                      const last = prev[prev.length - 1];
                      if (last && last.speaker === spk) {
                        return [...prev.slice(0, -1), { ...last, text: last.text + " " + merged }];
                      }
                      return [...prev, { speaker: spk, text: merged, start_ms: 0, end_ms: 0 }];
                    });
                  }
                }
              } catch (err) {
                console.error("[Whisper]", err);
              }
              setLiveText("");
            }
          };
          whisperLoop();
        }
      } catch (err) {
        console.error("Mic error:", err);
      }
    };

    const pauseRec = async () => {
      activeRef.current = false; // kill whisper loop
      // Stop speech recognition (Path A)
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
        recognitionRef.current = null;
      }
      // Stop audio level
      if (levelRef.current) clearInterval(levelRef.current);
      if (levelCtxRef.current) levelCtxRef.current.close().catch(() => {});
      setAudioLevel(0);
      // Stop MediaRecorder
      await new Promise((resolve) => {
        if (mediaRef.current && mediaRef.current.state === "recording") {
          mediaRef.current.onstop = resolve;
          mediaRef.current.stop();
        } else resolve();
      });
      if (mediaRef.current?.stream) mediaRef.current.stream.getTracks().forEach((t) => t.stop());
      setRecording(false);
      setLiveText("");
    };

    const endSession = async () => {
      if (recording) await pauseRec();
      if (allSegments.length === 0) {
        onClose();
        return;
      }

      setSaving(true);
      const fullText = allSegments.map((s) => "[" + s.speaker + "] " + s.text).join("\n");

      try {
        const blob = new Blob([fullText], { type: "text/plain" });
        const form = new FormData();
        form.append("project_id", projectId || "");
        form.append(
          "file",
          blob,
          "transcript-" +
            new Date().toISOString().slice(0, 16).replace("T", "-").replace(/:/g, "") +
            ".txt",
        );
        await fetch("/api/meetings/" + (meetingId || "") + "/sources", {
          method: "POST",
          body: form,
        });
      } catch {}

      setSaving(false);
      if (onSessionEnd) onSessionEnd({ segments: allSegments, text: fullText });
      setAllSegments([]);
      allChunksRef.current = [];
      setTick(0);
      onClose();
    };

    React.useImperativeHandle(ref, () => ({ startRec, endSession }));

    if (!open) return null;
    const mm = String(Math.floor(tick / 60)).padStart(2, "0");
    const ss = String(tick % 60).padStart(2, "0");
    const hasSegments = allSegments.length > 0;

    // Get unique speakers for color mapping
    const speakerSet = [...new Set(allSegments.map((s) => s.speaker))];

    return (
      <div className="rec-panel" style={{ maxHeight: "50vh" }}>
        <div className="rec-panel-hd">
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {recording && (
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  background: "#ef4444",
                  animation: "pulse 1.5s infinite",
                  flexShrink: 0,
                }}
              />
            )}
            <span style={{ font: "600 11px Inter", color: "hsl(var(--foreground))" }}>
              {mm}:{ss}
            </span>
            {hasSegments && (
              <span style={{ font: "400 10px Inter", color: "hsl(var(--muted-foreground))" }}>
                {allSegments.length} segments
              </span>
            )}
          </div>
          <div className="ico-grp">
            {saving && (
              <span style={{ font: "400 10px Inter", color: "hsl(var(--muted-foreground))" }}>
                Saving...
              </span>
            )}
            <button className="ic-btn" aria-label="Minimize" onClick={onClose}>
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M5 12h14" />
              </svg>
            </button>
          </div>
        </div>

        <div className="rec-panel-body" style={{ padding: 0 }}>
          <div
            ref={scrollRef}
            style={{
              maxHeight: 220,
              overflowY: "auto",
              padding: "8px 12px",
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            {!hasSegments && !recording && (
              <div
                style={{
                  font: "450 12px/1.5 Inter",
                  color: "hsl(var(--muted-foreground))",
                  padding: "4px 0",
                }}
              >
                Press the mic below to start. Speakers appear as they talk.
              </div>
            )}

            {allSegments.map((s, i) => {
              const spkIdx = speakerSet.indexOf(s.speaker);
              const color = spkColors[spkIdx % spkColors.length];
              const prevSpeaker = i > 0 ? allSegments[i - 1].speaker : null;
              const showLabel = s.speaker !== prevSpeaker;
              return (
                <div key={i} style={{ padding: "0 4px", animation: "chatIn 0.2s ease" }}>
                  {showLabel && (
                    <div
                      style={{
                        font: "600 9.5px/1 Inter",
                        color,
                        marginTop: i > 0 ? 8 : 0,
                        marginBottom: 3,
                      }}
                    >
                      {s.speaker}
                    </div>
                  )}
                  <div
                    style={{
                      font: "450 11.5px/1.55 Inter",
                      color: "hsl(var(--foreground))",
                      paddingLeft: 10,
                      borderLeft: "2px solid " + color,
                    }}
                  >
                    {s.text}
                  </div>
                </div>
              );
            })}

            {recording && (
              <div style={{ padding: "4px 4px", animation: "chatIn 0.15s ease" }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                    marginBottom: liveText ? 4 : 0,
                  }}
                >
                  {Array.from({ length: 8 }, (_, i) => (
                    <div
                      key={i}
                      style={{
                        width: 2.5,
                        borderRadius: 2,
                        background: "hsl(var(--indigo) / 0.5)",
                        height: Math.max(
                          3,
                          audioLevel * 14 * (0.5 + Math.sin(Date.now() / 150 + i * 0.9) * 0.5),
                        ),
                        transition: "height 0.08s",
                      }}
                    />
                  ))}
                  <span
                    style={{
                      font: "400 10px Inter",
                      color: "hsl(var(--muted-foreground))",
                      marginLeft: 4,
                    }}
                  >
                    {!liveText && !hasSegments ? "Listening..." : ""}
                  </span>
                </div>
                {liveText && (
                  <div
                    style={{
                      font: "450 11px/1.5 Inter",
                      color: "hsl(var(--muted-foreground))",
                      paddingLeft: 10,
                      borderLeft: "2px solid hsl(var(--indigo) / 0.3)",
                      fontStyle: "italic",
                    }}
                  >
                    {liveText}
                  </div>
                )}
              </div>
            )}
          </div>

          <div
            style={{
              marginTop: "auto",
              borderTop: "1px solid hsl(var(--border))",
              padding: "6px 12px",
              font: "400 10px Inter",
              color: "hsl(var(--muted-foreground))",
            }}
          >
            Always get consent when transcribing.
          </div>
        </div>
      </div>
    );
  },
);

Object.assign(window, {
  NotificationsPopover,
  AvatarMenu,
  NewProjectModal,
  ShareModal,
  SettingsModal,
  RecordingBar,
  DocViewerModal,
  Toast,
  StartMeetingModal,
  RecordingPanel,
  EditMeetingModal,
});

/* ============ Edit Meeting modal ============ */
function EditMeetingModal({ open, onClose, onSave, initial }) {
  const [name, setName] = useMS("");
  const [desc, setDesc] = useMS("");
  const [mode, setMode] = useMS("in-person");
  useEscape(open, onClose);
  useME(() => {
    if (!open) return;
    setName(initial?.title || "");
    setDesc(initial?.description || "");
    const t = (initial?.type || "In-person").toLowerCase();
    setMode(t.startsWith("online") ? "online" : "in-person");
  }, [open, initial]);

  if (!open) return null;
  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog" onClick={(e) => e.stopPropagation()} style={{ width: 480 }}>
        <div className="hd">
          <div>
            <h2>Edit meeting</h2>
            <div className="sub">Rename or change the meeting mode.</div>
          </div>
          <button className="x" onClick={onClose}>
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="body">
          <div className="field">
            <label>
              Meeting name <span style={{ color: "hsl(var(--destructive))" }}>*</span>
            </label>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </div>
          <div className="field">
            <label>Description</label>
            <input
              className="input"
              placeholder="Short summary — shown next to the title"
              maxLength={40}
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
            />
            <span className="hint">{desc.length}/40</span>
          </div>
          <div className="field">
            <label>Mode</label>
            <div className="tabs" style={{ width: "100%" }}>
              <button
                className={`tab ${mode === "in-person" ? "active" : ""}`}
                onClick={() => setMode("in-person")}
                style={{ flex: 1 }}
              >
                In person
              </button>
              <button
                className={`tab ${mode === "online" ? "active" : ""}`}
                onClick={() => setMode("online")}
                style={{ flex: 1 }}
              >
                Online
              </button>
            </div>
          </div>
        </div>
        <div className="ft">
          <button className="btn btn-ghost btn-md" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-default btn-md"
            disabled={!name.trim()}
            onClick={() => {
              onSave?.({ name, desc, mode });
              onClose();
            }}
          >
            Save changes
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============ Start Meeting modal ============ */
function StartMeetingModal({ open, onClose, onStart, ctx }) {
  const [name, setName] = useMS("");
  const [desc, setDesc] = useMS("");
  const [mode, setMode] = useMS("in-person");
  const [now, setNow] = useMS(() => new Date());

  useEscape(open, onClose);

  useME(() => {
    if (!open) return;
    setName("");
    setDesc("");
    setMode("in-person");
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, [open]);

  if (!open) return null;

  const dateStr = now.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const timeStr = now.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog" onClick={(e) => e.stopPropagation()} style={{ width: 560 }}>
        <div className="hd">
          <div>
            <h2>Start a meeting</h2>
            <div className="sub">
              Summit will capture audio, transcribe, and generate docs when you stop.
            </div>
          </div>
          <button className="x" onClick={onClose}>
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="body">
          <div className="field">
            <label>
              Meeting name <span style={{ color: "hsl(var(--destructive))" }}>*</span>
            </label>
            <input
              className="input"
              placeholder="e.g. Pricing review — round 2"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </div>

          <div className="field">
            <label>Description</label>
            <input
              className="input"
              placeholder="Short summary — shown next to the title"
              maxLength={40}
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
            />
            <span className="hint">{desc.length}/40</span>
          </div>

          <div className="field">
            <label>Mode</label>
            <div className="tabs" style={{ width: "100%" }}>
              <button
                className={`tab ${mode === "in-person" ? "active" : ""}`}
                onClick={() => setMode("in-person")}
                style={{ flex: 1 }}
              >
                In person
              </button>
              <button
                className={`tab ${mode === "online" ? "active" : ""}`}
                onClick={() => setMode("online")}
                style={{ flex: 1 }}
              >
                Online
              </button>
            </div>
            <span className="hint">
              {mode === "online"
                ? "System audio will also be captured."
                : "Only your microphone will be captured."}
            </span>
          </div>

          <div className="field">
            <label>
              Date &amp; time <span className="hint">— auto-detected</span>
            </label>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "10px 12px",
                border: "1px solid hsl(var(--border))",
                background: "hsl(var(--muted) / 0.4)",
                borderRadius: "var(--radius-sm)",
              }}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="hsl(var(--muted-foreground))"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3" y="5" width="18" height="16" rx="2" />
                <path d="M3 10h18M8 3v4M16 3v4" />
              </svg>
              <span style={{ font: "500 13px/1 Inter" }}>{dateStr}</span>
              <span
                style={{
                  font: '500 13px/1 \"Geist Mono\", monospace',
                  color: "hsl(var(--muted-foreground))",
                  marginLeft: "auto",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {timeStr}
              </span>
            </div>
          </div>
        </div>
        <div className="ft">
          <button className="btn btn-ghost btn-md" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-default btn-md"
            disabled={!name.trim()}
            onClick={() => {
              onStart?.({ name, desc, mode });
              onClose();
            }}
          >
            <Icons.Plus size={13} />
            Create meeting
          </button>
        </div>
      </div>
    </div>
  );
}
