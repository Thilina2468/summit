import { useState, useEffect, useCallback } from "react";

type Status = "idle" | "loading" | "error" | "success";

export function useApi<T>(fetcher: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string>("");

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const result = await fetcher();
      setData(result);
      setStatus("success");
    } catch (e) {
      setError(String(e));
      setStatus("error");
    }
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    load();
  }, [load]);

  return { data, status, error, reload: load };
}
