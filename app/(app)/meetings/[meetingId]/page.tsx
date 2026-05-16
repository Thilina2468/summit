import { getMeeting } from "@/db/queries/meetings";
import { getSegmentsByMeeting } from "@/db/queries/segments";
import { listDecisionsByMeeting } from "@/db/queries/decisions";
import { listActionItemsByMeeting } from "@/db/queries/action-items";
import { listHighlightsByMeeting } from "@/db/queries/highlights";
import { listFilesByProject } from "@/db/queries/files";
import { MeetingDetailView } from "@/components/meetings/meeting-detail-view";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function MeetingDetailPage({
  params,
}: {
  params: Promise<{ meetingId: string }>;
}) {
  const { meetingId } = await params;
  const meeting = await getMeeting(meetingId);

  if (!meeting) {
    return (
      <div style={{ textAlign: "center", padding: "100px 0" }}>
        <p style={{ font: "500 24px/1 Inter", color: "var(--t40)" }}>Meeting not found</p>
        <Link
          href="/meetings"
          style={{
            font: "400 16px/1 Inter",
            textDecoration: "underline",
            marginTop: 16,
            display: "inline-block",
          }}
        >
          Back to All Meetings
        </Link>
      </div>
    );
  }

  const segments = await getSegmentsByMeeting(meetingId);
  const decisions = await listDecisionsByMeeting(meetingId);
  const actionItems = await listActionItemsByMeeting(meetingId);
  const highlights = await listHighlightsByMeeting(meetingId);
  const files = await listFilesByProject(meeting.projectId);

  return (
    <MeetingDetailView
      title={meeting.title ?? "Meeting 01"}
      segments={segments.map((s) => ({
        spk: s.speaker,
        ts: fmtMs(s.startMs),
        txt: s.text,
      }))}
      highlights={highlights.map((h) => ({
        t: h.label,
        d: h.rationale ?? "",
        ts: `${fmtMs(h.startMs)}–${fmtMs(h.endMs)}`,
      }))}
      decisions={decisions.map((d) => ({
        t: d.statement,
        d: d.rationale ?? "",
      }))}
      actions={actionItems.map((a) => ({
        t: a.title,
        who: a.ownerSpeaker ?? "",
        due: a.dueDate ?? "",
        prio: a.priority,
      }))}
      docs={files.map((f) => ({
        name: f.title,
        badge: f.kind,
        body: f.content.slice(0, 200),
      }))}
    />
  );
}

function fmtMs(ms: number): string {
  const sec = Math.floor(ms / 1000);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
