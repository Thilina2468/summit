import { useState, useEffect } from "react";

type Status = "idle" | "loading" | "error" | "success";

export function useApi<T>(fetcher: () => Promise<T>) {
  const [state, setState] = useState<{ data: T | null; status: Status; error: string }>({
    data: null,
    status: "loading",
    error: "",
  });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetcher().then(
      (result) => {
        if (!cancelled) setState({ data: result, status: "success", error: "" });
      },
      (e: unknown) => {
        if (!cancelled) setState({ data: null, status: "error", error: String(e) });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const reload = () => setTick((t) => t + 1);

  return { ...state, reload };
}
