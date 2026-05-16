// Base URL for the FastAPI backend.
// - Dev: VITE_API_URL defaults to "/api", which Vite proxies to http://localhost:8000.
// - Tauri / prod: set VITE_API_URL to the absolute backend URL (e.g. http://127.0.0.1:8000).
const RAW = (import.meta.env["VITE_API_URL"] ?? "/api") as string;
const API_BASE = RAW.replace(/\/$/, "");

export function apiUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE}${normalized}`;
}
