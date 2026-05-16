import { listProjects } from "@/db/queries/projects";
import { listAllMeetings } from "@/db/queries/meetings";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const projects = await listProjects();
  const meetings = await listAllMeetings();

  return (
    <div className="dash">
      <div className="dash-top">
        {/* Projects card */}
        <div className="dash-card" style={{ width: 552, height: 372 }}>
          <div className="hdr">Projects</div>
          <div className="big">{projects.length}</div>
          <div className="list">
            {projects.map((p) => (
              <div key={p.id} className="dash-row">
                <span className="name">{p.name}</span>
                <span className="d-sub">
                  {p.meetingCount} meeting{p.meetingCount !== 1 ? "s" : ""}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Meetings card */}
        <div className="dash-card" style={{ width: 748, height: 372 }}>
          <div className="hdr">Total Meetings</div>
          <div className="big">{meetings.length}</div>
          <div className="list">
            {meetings.map((m) => (
              <div key={m.id} className="dash-row">
                <span className="name">{m.title ?? "Untitled"}</span>
                <span className="right">
                  <span className="d-sub">
                    {m.durationSec ? `${Math.ceil(m.durationSec / 60)} min` : "—"}
                  </span>
                  <span className="status-pill">{m.status}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="dash-bot">
        {/* Decisions */}
        <div className="dash-card" style={{ width: 357, height: 280 }}>
          <div className="hdr">Decisions</div>
          <div className="big">4</div>
          <div className="ftr">Across all meetings</div>
        </div>

        {/* Action Items */}
        <div className="dash-card" style={{ width: 357, height: 280 }}>
          <div className="hdr">Action Items</div>
          <div className="big">4</div>
          <div className="ftr">4 open</div>
        </div>

        {/* Recent Activity */}
        <div className="dash-card" style={{ width: 561, height: 280 }}>
          <div className="hdr" style={{ marginBottom: 16 }}>
            Recent Activity
          </div>
          <div className="list" style={{ marginTop: 0 }}>
            {meetings.slice(0, 3).map((m) => (
              <div key={m.id} className="activity-row">
                <span className="dot" />
                <span>{m.title ?? "Meeting"}</span>
                <span style={{ marginLeft: "auto", color: "var(--t40)" }}>{m.status}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
