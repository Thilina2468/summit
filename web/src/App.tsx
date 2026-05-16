import { useEffect, useState } from "react";
import { apiUrl } from "./lib/api";

type HealthStatus = "loading" | "ok" | "error";

export function App() {
  const [status, setStatus] = useState<HealthStatus>("loading");

  useEffect(() => {
    let cancelled = false;
    fetch(apiUrl("/health"))
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then(() => {
        if (!cancelled) setStatus("ok");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center">
      <div className="text-center space-y-3">
        <h1 className="text-4xl font-semibold tracking-tight">summit</h1>
        <p className="text-slate-400">Meeting summariser — scaffolded.</p>
        <p className="text-sm text-slate-500">
          API:{" "}
          <span
            className={
              status === "ok"
                ? "text-emerald-400"
                : status === "error"
                  ? "text-rose-400"
                  : "text-amber-400"
            }
          >
            {status}
          </span>
        </p>
      </div>
    </main>
  );
}
