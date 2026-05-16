import { describe, expect, it } from "vitest";
import { greet } from "@/index";

describe("greet", () => {
  it("greets a given name", () => {
    expect(greet("summit")).toBe("Hello, summit. Summit is alive.");
  });
});
