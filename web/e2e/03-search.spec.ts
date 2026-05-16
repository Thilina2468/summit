import { test, expect } from "@playwright/test";

test.describe("Search dialog", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".brand")).toBeVisible();
  });

  test("Cmd+K opens search dialog", async ({ page }) => {
    await test.step("press the shortcut", async () => {
      // page.keyboard.press uses Meta on macOS via the modifier prefix.
      await page.keyboard.press("Meta+k");
    });

    await test.step("dialog visible with input focused", async () => {
      const dialog = page.locator(".search-dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog.locator("input")).toBeFocused();
    });
  });

  test("typing a query renders results or empty state", async ({ page }) => {
    await page.keyboard.press("Meta+k");
    const dialog = page.locator(".search-dialog");
    await expect(dialog).toBeVisible();

    await test.step("type query", async () => {
      await dialog.locator("input").fill("zzzznoreallytherearenosuchwords");
      // Wait for debounce + network round trip.
      await page.waitForTimeout(800);
    });

    await test.step("dialog handles empty/no-results state", async () => {
      // Either a transcript no-match line, the full empty-state, or the local
      // groups (Quick actions / Pages) will render. We just need the dialog to
      // still be alive and contain SOMETHING textual. We poll because the
      // search has a 250ms debounce and async fetches behind it.
      const body = dialog.locator(".search-body");
      await expect
        .poll(async () => ((await body.textContent()) ?? "").trim().length, {
          timeout: 5_000,
          intervals: [100, 250, 500],
        })
        .toBeGreaterThan(0);
    });
  });

  test("Escape closes the dialog", async ({ page }) => {
    await page.keyboard.press("Meta+k");
    const dialog = page.locator(".search-dialog");
    await expect(dialog).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden({ timeout: 3_000 });
  });
});
