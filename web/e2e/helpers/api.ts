import type { APIRequestContext } from "@playwright/test";

/**
 * Helpers for hitting the FastAPI backend directly (via the Vite proxy),
 * mainly for test cleanup of any leftover "e2e-test-*" resources.
 */

interface Project {
  id: string;
  name: string;
}

interface Meeting {
  id: string;
  title: string | null;
}

interface Folder {
  id: string;
  name: string;
}

const PREFIX = "e2e-test-";
const E2E_NAMES = ["E2E Folder", "e2e-meeting", "e2e-test-project"];

function isE2eName(name: string | null | undefined): boolean {
  if (!name) return false;
  if (name.startsWith(PREFIX)) return true;
  return E2E_NAMES.includes(name);
}

export async function cleanupTestData(request: APIRequestContext): Promise<void> {
  const base = "http://localhost:5173/api";

  try {
    const meetingsRes = await request.get(`${base}/meetings`);
    if (meetingsRes.ok()) {
      const raw = await meetingsRes.json();
      const meetings: Meeting[] = Array.isArray(raw)
        ? (raw as Meeting[])
        : ((raw as { meetings?: Meeting[] }).meetings ?? []);
      for (const m of meetings) {
        if (isE2eName(m.title)) {
          await request.delete(`${base}/meetings/${m.id}`);
        }
      }
    }
  } catch {
    // ignore
  }

  try {
    const projectsRes = await request.get(`${base}/projects`);
    if (projectsRes.ok()) {
      const projects = (await projectsRes.json()) as Project[];
      for (const p of projects) {
        if (isE2eName(p.name)) {
          await request.delete(`${base}/projects/${p.id}`);
        }
      }
    }
  } catch {
    // ignore
  }

  try {
    const foldersRes = await request.get(`${base}/folders`);
    if (foldersRes.ok()) {
      const folders = (await foldersRes.json()) as Folder[];
      for (const f of folders) {
        if (isE2eName(f.name)) {
          await request.delete(`${base}/folders/${f.id}`);
        }
      }
    }
  } catch {
    // ignore
  }
}

export async function backendHealthy(request: APIRequestContext): Promise<boolean> {
  try {
    const res = await request.get("http://localhost:5173/api/projects");
    return res.ok();
  } catch {
    return false;
  }
}
