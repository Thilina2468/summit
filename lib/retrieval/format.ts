interface Segment {
  id: string;
  meetingId: string;
  startMs: number;
  endMs: number;
  speaker: string;
  text: string;
}

/**
 * Format retrieved segments as context for the LLM with citation markers.
 */
export function formatContext(segments: Segment[]): string[] {
  return segments.map(
    (s) =>
      `[seg:${s.id} | meeting:${s.meetingId} | ${formatMs(s.startMs)}-${formatMs(s.endMs)} | ${s.speaker}]\n${s.text}`,
  );
}

function formatMs(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}
