import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  test: {
    globals: false,
    environment: "node",
    include: ["tests/**/*.test.ts", "lib/**/*.test.ts"],
    // Disable CSS/PostCSS processing — Vitest is for backend/util tests here,
    // and the Tailwind PostCSS plugin would otherwise load and fail the run.
    css: false,
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
      include: ["lib/**/*.ts", "db/**/*.ts"],
      exclude: ["**/*.test.ts", "**/types.ts", "**/*.d.ts"],
    },
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
      "@tests": fileURLToPath(new URL("./tests", import.meta.url)),
    },
  },
});
