/**
 * API client — all calls go through Vite proxy → FastAPI at :8000.
 */
import type {
  Project,
  Meeting,
  MeetingDetail,
  SearchResult,
  ProjectStats,
  Folder,
  Segment,
  Attachment,
} from "@/types";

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

async function patch<T>(path: string, body?: unknown): Promise<T> {
  const init: RequestInit = {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
  };
  if (body !== undefined) init.body = JSON.stringify(body);
  const res = await fetch(url(path), init);
  if (!res.ok) throw new Error(`PATCH ${path} → ${res.status}`);
  return res.json() as Promise<T>;
}

// ── Projects ──
export const listProjects = (category?: string) =>
  get<Project[]>(`/projects${category && category !== "all" ? `?category=${category}` : ""}`);

export const getProject = (id: string) => get<Project | null>(`/projects/${id}`);

export const createProject = (data: { name: string; category?: string; description?: string }) =>
  post<{ id: string }>("/projects", data);

export const deleteProject = (id: string) => del(`/projects/${id}`);

export const moveProjectToFolder = (projectId: string, folder_id: string | null) =>
  patch<unknown>(`/projects/${projectId}`, { folder_id });

// ── Folders ──
export const listFolders = () => get<Folder[]>("/folders");

export const createFolder = (body: { name: string; parent_id?: string | null }) =>
  post<{ id: string }>("/folders", body);

export const renameFolder = (id: string, name: string) =>
  patch<Folder>(`/folders/${id}`, { name });

export const moveFolder = (id: string, parent_id: string | null) =>
  patch<Folder>(`/folders/${id}`, { parent_id });

export const deleteFolder = (id: string) =>
  del<{ deleted: boolean }>(`/folders/${id}`);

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

// ── Voice (SSE stream from multipart audio) ──
export interface VoiceEvent {
  type: string;
  text: string;
}

export async function* voiceStream(
  projectId: string,
  blob: Blob,
): AsyncGenerator<VoiceEvent> {
  const form = new FormData();
  form.append("project_id", projectId);
  const ext = blob.type.includes("mp4") ? "m4a" : "webm";
  form.append("audio", blob, `recording.${ext}`);

  const res = await fetch(url("/voice"), { method: "POST", body: form });
  if (!res.ok || !res.body) throw new Error(`Voice failed: ${res.status}`);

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
      if (!line.startsWith("data: ")) continue;
      const data = line.slice(6).trim();
      if (!data || data === "[DONE]") continue;
      try {
        const parsed = JSON.parse(data) as { type?: string; text?: string };
        if (parsed.type) {
          yield { type: parsed.type, text: parsed.text ?? "" };
          if (parsed.type === "done") return;
        }
      } catch {
        // skip malformed payloads
      }
    }
  }
}

// ── Voice (single-shot, full TTS round-trip) ──
export interface VoiceFullResponse {
  transcription: string;
  answer: string;
  audio_base64: string;
}

export async function voiceFull(
  projectId: string,
  blob: Blob,
  voice = "troy",
): Promise<VoiceFullResponse> {
  const form = new FormData();
  form.append("project_id", projectId);
  form.append("voice", voice);
  const ext = blob.type.includes("mp4") ? "m4a" : "webm";
  form.append("audio", blob, `recording.${ext}`);

  const res = await fetch(url("/voice/full"), { method: "POST", body: form });
  if (!res.ok) {
    let detail = "";
    try {
      const body = (await res.json()) as { detail?: unknown };
      if (typeof body.detail === "string") detail = body.detail;
    } catch {
      // body wasn't JSON
    }
    throw new Error(detail || `Voice (full) failed: ${res.status}`);
  }
  return (await res.json()) as VoiceFullResponse;
}

// ── Live transcription ──
function pickAudioExt(blob: Blob): string {
  const t = blob.type;
  if (t.includes("mp4") || t.includes("m4a")) return "m4a";
  if (t.includes("ogg")) return "ogg";
  if (t.includes("mpeg") || t.includes("mp3")) return "mp3";
  if (t.includes("wav")) return "wav";
  return "webm";
}

export async function transcribeChunk(
  meetingId: string,
  blob: Blob,
  startMs: number,
  durationMs: number,
): Promise<{ segments: Segment[] }> {
  const form = new FormData();
  form.append("audio", blob, `chunk.${pickAudioExt(blob)}`);
  form.append("start_ms", String(startMs));
  form.append("duration_ms", String(durationMs));
  const res = await fetch(url(`/meetings/${meetingId}/transcribe-chunk`), {
    method: "POST",
    body: form,
  });
  if (!res.ok) throw new Error(`transcribe-chunk → ${res.status}`);
  return res.json() as Promise<{ segments: Segment[] }>;
}

export async function uploadMeetingAudio(
  meetingId: string,
  blob: Blob,
): Promise<{ audio_key: string }> {
  const form = new FormData();
  form.append("audio", blob, `meeting.${pickAudioExt(blob)}`);
  const res = await fetch(url(`/meetings/${meetingId}/audio`), {
    method: "POST",
    body: form,
  });
  if (!res.ok) throw new Error(`upload audio → ${res.status}`);
  return res.json() as Promise<{ audio_key: string }>;
}

// ── Attachments ──
export interface AttachmentCreated {
  id: string;
  key: string;
  title: string;
}

export async function uploadAttachment(
  meetingId: string,
  file: File,
): Promise<AttachmentCreated> {
  const form = new FormData();
  form.append("file", file, file.name);
  const res = await fetch(url(`/meetings/${meetingId}/attachments`), {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    let detail = "";
    try {
      const body = (await res.json()) as { detail?: unknown };
      if (typeof body.detail === "string") detail = body.detail;
    } catch {
      // body wasn't JSON
    }
    throw new Error(
      detail ? `${detail} (${res.status})` : `Attachment upload failed: ${res.status}`,
    );
  }
  return (await res.json()) as AttachmentCreated;
}

export async function addAttachmentUrl(
  meetingId: string,
  link: string,
  title?: string,
): Promise<AttachmentCreated> {
  const form = new FormData();
  form.append("url", link);
  if (title) form.append("title", title);
  const res = await fetch(url(`/meetings/${meetingId}/attachments`), {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    let detail = "";
    try {
      const body = (await res.json()) as { detail?: unknown };
      if (typeof body.detail === "string") detail = body.detail;
    } catch {
      // body wasn't JSON
    }
    throw new Error(
      detail ? `${detail} (${res.status})` : `Attachment URL failed: ${res.status}`,
    );
  }
  return (await res.json()) as AttachmentCreated;
}

export const listAttachments = (meetingId: string) =>
  get<{ attachments: Attachment[] }>(`/meetings/${meetingId}/attachments`).then(
    (r) => r.attachments,
  );

export const deleteAttachment = (id: string) =>
  del<{ deleted: boolean }>(`/attachments/${id}`);

// ── Finalize (run pipeline) ──
export const finalizeMeeting = (meetingId: string) =>
  post<{ success: boolean; meeting_id: string; duration_ms?: number }>("/finalize", {
    meeting_id: meetingId,
  });

// ── Studio generators ──
export type GenerateKind =
  | "summary"
  | "action_items"
  | "decision_log"
  | "follow_up_email"
  | "requirements_doc"
  | "briefing_doc";

export interface GeneratedDoc {
  id: string;
  kind: string;
  version: number;
  content: string;
}

export async function generateDoc(
  meetingId: string,
  kind: GenerateKind,
): Promise<GeneratedDoc> {
  const res = await fetch(url(`/meetings/${meetingId}/generate/${kind}`), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  if (!res.ok) {
    let detail = "";
    try {
      const body = (await res.json()) as { detail?: unknown };
      if (typeof body.detail === "string") detail = body.detail;
    } catch {
      // body wasn't JSON
    }
    throw new Error(
      detail
        ? `${detail} (${res.status})`
        : `Generate ${kind} failed: ${res.status}`,
    );
  }
  return (await res.json()) as GeneratedDoc;
}

// ── Files / master document ──
export interface MasterDoc {
  id: string;
  title: string;
  content: string;
  version: number;
  created_at: string;
}

export async function getMasterDoc(projectId: string): Promise<MasterDoc | null> {
  const res = await fetch(url(`/projects/${projectId}/master`));
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GET /projects/${projectId}/master → ${res.status}`);
  return (await res.json()) as MasterDoc;
}

// ── Stats ──
export const getProjectStats = (id: string) => get<ProjectStats>(`/projects/${id}/stats`);

// ── Health ──
export const checkHealth = () => get<{ status: string; version: string }>("/health");
