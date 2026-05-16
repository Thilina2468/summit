import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";

const originalFetch = globalThis.fetch;

describe("App", () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify({ status: "ok" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    ) as unknown as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("renders the title and reports API health", async () => {
    render(<App />);
    expect(screen.getByText("summit")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText("ok")).toBeInTheDocument();
    });
  });
});
