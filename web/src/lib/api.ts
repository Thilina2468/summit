/**
 * API client — all calls go through Vite proxy → FastAPI at :8000.
 */
import type { Project, Meeting, MeetingDetail, SearchResult, ProjectStats } from "@/types";

// eslint-disable-next-line @typescript-eslint/dot-notation
const RAW = (import.meta.env["VITE_API_URL"] ?? "/api") as string;
const BASE = RAW.replace(/\/$/, "");

function url(path: string): string {
  return `${BASE}${path.startsWith("/") ? path : `/${path}`}`;
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(url(path));
  if (!res.ok) throw new Error(`GET ${path} → ${res.status}`);
  return res.json() as Promise<T>;
}

async function post<T>(path: string, body?: unknown): Promise<T> {
  const init: RequestInit = {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  };
  if (body) init.body = JSON.stringify(body);
  const res = await fetch(url(path), init);
  if (!res.ok) throw new Error(`POST ${path} → ${res.status}`);
  return res.json() as Promise<T>;
}

async function del<T>(path: string): Promise<T> {
  const res = await fetch(url(path), { method: "DELETE" });
  return res.json() as Promise<T>;
}

// ── Projects ──
export const listProjects = (category?: string) =>
  get<Project[]>(`/projects${category && category !== "all" ? `?category=${category}` : ""}`);

export const getProject = (id: string) => get<Project | null>(`/projects/${id}`);

export const createProject = (data: { name: string; category?: string; description?: string }) =>
  post<{ id: string }>("/projects", data);

export const deleteProject = (id: string) => del(`/projects/${id}`);

// ── Meetings ──
export const listMeetings = (projectId?: string) =>
  get<Meeting[]>(`/meetings${projectId ? `?project_id=${projectId}` : ""}`).then(
    (r) => (r as unknown as { meetings: Meeting[] }).meetings ?? r,
  );

export const getMeetingDetail = (id: string) => get<MeetingDetail>(`/meetings/${id}`);

export const createMeeting = (data: { project_id: string; title?: string; type?: string }) =>
  post<{ id: string }>("/meetings", data);

export const deleteMeeting = (id: string) => del(`/meetings/${id}`);

// ── Search ──
export const search = (projectId: string, q: string) =>
  get<{ results: SearchResult[] }>(
    `/search?project_id=${projectId}&q=${encodeURIComponent(q)}`,
  ).then((r) => r.results);

// ── Chat (SSE stream) ──
export async function* chatStream(projectId: string, message: string): AsyncGenerator<string> {
  const res = await fetch(url("/chat"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ project_id: projectId, message }),
  });
  if (!res.ok || !res.body) throw new Error(`Chat failed: ${res.status}`);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (line.startsWith("data: ")) {
        const data = line.slice(6).trim();
        if (data === "[DONE]") return;
        try {
          const parsed = JSON.parse(data) as { text?: string };
          if (parsed.text) yield parsed.text;
        } catch {
          // skip
        }
      }
    }
  }
}

// ── Finalize (run pipeline) ──
export const finalizeMeeting = (meetingId: string) =>
  post<{ success: boolean; meeting_id: string; duration_ms?: number }>("/finalize", {
    meeting_id: meetingId,
  });

// ── Stats ──
export const getProjectStats = (id: string) => get<ProjectStats>(`/projects/${id}/stats`);

// ── Health ──
export const checkHealth = () => get<{ status: string; version: string }>("/health");
