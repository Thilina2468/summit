import Link from "next/link";
import { listAllMeetings } from "@/db/queries/meetings";

export const dynamic = "force-dynamic";

export default async function MeetingsPage() {
  const meetings = await listAllMeetings();

  return (
    <div className="meetings-page">
      <h1>All Meetings</h1>
      {meetings.map((m) => (
        <Link
          key={m.id}
          href={`/meetings/${m.id}`}
          className="meeting-row"
          style={{ display: "flex" }}
        >
          <div className="left">
            <div className="t">{m.title ?? "Untitled"}</div>
            <div className="s">
              {m.type === "online" ? "Online" : "In-person"} ·{" "}
              {m.durationSec ? `${Math.ceil(m.durationSec / 60)} min` : "—"} ·{" "}
              {m.recordedAt
                ? new Date(m.recordedAt).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })
                : ""}
            </div>
          </div>
          <div className="right">
            <span className="status-pill">{m.status}</span>
          </div>
        </Link>
      ))}
      <div className="meeting-row empty" />
    </div>
  );
}
