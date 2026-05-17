// data.jsx — dynamic data from API (no hardcoded demo data)

const API = "/api";

// ── Globals populated by API fetch ──
let PROJECTS = [];
let MEETINGS = [];
let RECENT = [];
let TRANSCRIPT = [];
let HIGHLIGHTS = [];
let DECISIONS = [];
let ACTIONS = [];
let SOURCES = [];
let NOTIFICATIONS = [];
let OPEN_LOOPS = [];
let TIMELINE_DAYS = [];
let PREP_CARRYOVERS = [];
let NEXT_MEETING = { title: "No upcoming meeting", project: "", when: "", recap: "" };

const SPK_COLORS = {};
const DOC_CONTENT = {};
const WEEK_TASKS = [];
const ATTENTION = [];
const UPCOMING = [];
const SUGGESTED_QUERIES = [];
const PREP_AGENDA = [];

// ── Category/kind mapping ──
const catToKind = { saas: "saas", media: "media", "web-service": "web", other: "other" };
const catToTag = { saas: "saas", media: "media", "web-service": "web-service", other: "other" };

// ── Format helpers ──
function timeAgo(dateStr) {
  if (!dateStr) return "";
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return mins + "m ago";
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return hrs + "h ago";
  const days = Math.floor(hrs / 24);
  return days + "d";
}

function formatDate(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function shortDate(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function formatDuration(sec) {
  if (!sec) return "—";
  if (sec < 60) return sec + " sec";
  return Math.round(sec / 60) + " min";
}

// ── Load from API ──
async function loadData() {
  try {
    const [projectsRes, meetingsRes] = await Promise.all([
      fetch(API + "/projects").then((r) => r.json()),
      fetch(API + "/meetings").then((r) => r.json()),
    ]);

    const projList = Array.isArray(projectsRes) ? projectsRes : [];
    const mtgList = Array.isArray(meetingsRes) ? meetingsRes : [];

    // Dedupe projects by name (keep first of each)
    const seen = new Set();
    const uniqueProjects = [];
    for (const p of projList) {
      if (!seen.has(p.name)) {
        seen.add(p.name);
        uniqueProjects.push(p);
      }
    }

    // Count meetings per project
    const mtgCounts = {};
    mtgList.forEach((m) => {
      mtgCounts[m.project_id] = (mtgCounts[m.project_id] || 0) + 1;
    });

    // Build PROJECTS (mutate in-place so window.PROJECTS stays the same reference)
    PROJECTS.length = 0;
    PROJECTS.push(
      ...uniqueProjects.map((p) => ({
        id: p.id,
        title: p.name,
        count: mtgCounts[p.id] || 0,
        desc: p.description || "",
        tag: catToTag[p.category] || "other",
        last: timeAgo(p.created_at),
        created_at: p.created_at,
        icon: (p.name || "?")[0].toUpperCase(),
        kind: catToKind[p.category] || "other",
      })),
    );

    // Build MEETINGS
    MEETINGS.length = 0;
    MEETINGS.push(
      ...mtgList.map((m, i) => ({
        id: m.id,
        n: "M-" + String(i + 1).padStart(2, "0"),
        title: m.title || "Untitled",
        description: m.description || "",
        type: m.type === "online" ? "Online" : "In-person",
        dur: formatDuration(m.duration_sec),
        date: formatDate(m.recorded_at || m.created_at),
        short: shortDate(m.recorded_at || m.created_at),
        status: m.status || "ready",
        project_id: m.project_id,
      })),
    );

    // Build RECENT from latest meetings
    RECENT.length = 0;
    RECENT.push(
      ...mtgList.slice(0, 8).map((m) => {
        const proj = projList.find((p) => p.id === m.project_id);
        return {
          project: proj?.name || "Unknown",
          title: m.title || "Untitled",
          short: shortDate(m.recorded_at || m.created_at),
          dur: formatDuration(m.duration_sec),
        };
      }),
    );

    // Build TIMELINE_DAYS from recent meetings
    const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const today = new Date();
    const startOfWeek = new Date(today);
    startOfWeek.setDate(today.getDate() - today.getDay() + 1); // Monday

    TIMELINE_DAYS.length = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(startOfWeek);
      d.setDate(startOfWeek.getDate() + i);
      const dateStr = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      const dayMeetings = mtgList.filter((m) => {
        const md = new Date(m.recorded_at || m.created_at);
        return md.toDateString() === d.toDateString();
      });
      TIMELINE_DAYS.push({
        day: dayNames[d.getDay()],
        date: dateStr,
        isToday: d.toDateString() === today.toDateString(),
        dots: dayMeetings.map((m) => {
          const proj = projList.find((p) => p.id === m.project_id);
          const kind = proj ? catToKind[proj.category] || "other" : "other";
          return {
            kind,
            size: (m.duration_sec || 0) > 1800 ? "l" : (m.duration_sec || 0) > 600 ? "m" : "s",
            title: m.title || "Meeting",
            dur: formatDuration(m.duration_sec),
            topDecision: "",
            when: dateStr,
            future: d > today,
          };
        }),
      });
    }

    // PREP data from first upcoming meeting
    if (mtgList.length > 0) {
      const nextMtg = mtgList[0];
      const proj = projList.find((p) => p.id === nextMtg.project_id);
      NEXT_MEETING = {
        title: nextMtg.title || "Next Meeting",
        project: proj?.name || "",
        when: formatDate(nextMtg.recorded_at || nextMtg.created_at),
        recap: "",
      };
    }

    console.log(
      "[Data] Loaded: " + PROJECTS.length + " projects, " + MEETINGS.length + " meetings",
    );
  } catch (err) {
    console.error("[Data] Failed to load from API:", err);
  }
}

// Load immediately + notify when ready
let _dataReady = false;
let _dataCallbacks = [];
function onDataReady(cb) {
  if (_dataReady) cb();
  else _dataCallbacks.push(cb);
}
loadData().then(() => {
  _dataReady = true;
  _dataCallbacks.forEach((cb) => cb());
  _dataCallbacks = [];
});

// Expose globals
Object.assign(window, {
  PROJECTS,
  MEETINGS,
  TRANSCRIPT,
  HIGHLIGHTS,
  DECISIONS,
  ACTIONS,
  RECENT,
  SPK_COLORS,
  SOURCES,
  NOTIFICATIONS,
  DOC_CONTENT,
  WEEK_TASKS,
  ATTENTION,
  UPCOMING,
  SUGGESTED_QUERIES,
  PREP_CARRYOVERS,
  PREP_AGENDA,
  NEXT_MEETING,
  OPEN_LOOPS,
  TIMELINE_DAYS,
  loadData,
  onDataReady,
});
