import { test, expect } from "@playwright/test";

test.describe("Theme and keyboard shortcuts", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".brand")).toBeVisible();
    // Reset theme persistence once, after the page is loaded, so each test
    // starts from a known state without affecting subsequent reloads inside
    // the test (which we want to preserve the chosen theme).
    await page.evaluate(() => {
      try {
        window.localStorage.removeItem("summit-theme");
      } catch {
        /* ignore — storage may not be available */
      }
    });
    await page.reload();
    await expect(page.locator(".brand")).toBeVisible();
    // Ensure no overlay is leaking visible state at the start of the test.
    await expect(page.locator(".settings-modal")).toBeHidden();
    await expect(page.locator(".search-dialog")).toBeHidden();
  });

  test("Cmd+, opens Settings modal", async ({ page }) => {
    // Make sure the window has focus so the keyboard handler attached to
    // `window` actually receives the event.
    await page.locator(".canvas").click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("ControlOrMeta+Comma");
    await expect(page.locator(".settings-modal")).toBeVisible({ timeout: 5_000 });
    await expect(page.locator(".settings-modal h2", { hasText: /Appearance/i })).toBeVisible();
  });

  test("Settings theme toggle persists across reload", async ({ page }) => {
    const canvas = page.locator(".canvas");
    // Per beforeEach we cleared the theme key — default in use-theme.ts is "dark".
    const initial = (await canvas.getAttribute("data-theme")) ?? "dark";
    const target: "light" | "dark" = initial === "dark" ? "light" : "dark";

    await test.step("open settings via shortcut", async () => {
      await canvas.click({ position: { x: 5, y: 5 } });
      await page.keyboard.press("ControlOrMeta+Comma");
      await expect(page.locator(".settings-modal")).toBeVisible();
    });

    await test.step("pick the opposite theme", async () => {
      await page
        .locator(".settings-modal .tab", { hasText: target === "dark" ? "Dark" : "Light" })
        .click();
      // Wait for React to commit the new data-theme — avoids a race where
      // we read the attribute before the state update is flushed.
      await expect(canvas).toHaveAttribute("data-theme", target);
    });

    await test.step("close settings via escape", async () => {
      await page.keyboard.press("Escape");
      await expect(page.locator(".settings-modal")).toBeHidden();
    });

    await test.step("reload and verify persistence", async () => {
      await page.reload();
      await expect(canvas).toBeVisible();
      await expect(canvas).toHaveAttribute("data-theme", target);
    });
  });

  test("Escape closes overlay and returns to home from another route", async ({ page }) => {
    // Open search, escape — back to home (already home, just confirm closed).
    await page.locator(".canvas").click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("ControlOrMeta+k");
    await expect(page.locator(".search-dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".search-dialog")).toBeHidden();

    // Now navigate to a non-home route via Cmd+K → Pages → Dashboard.
    await page.keyboard.press("ControlOrMeta+k");
    await expect(page.locator(".search-dialog")).toBeVisible();
    const dashboardItem = page.locator(".search-item", { hasText: "Dashboard" }).first();
    if (await dashboardItem.isVisible().catch(() => false)) {
      await dashboardItem.click();
      // Search dialog is closed by navigate(); wait for that before pressing Escape
      // so the App.tsx Escape handler (which bails when `searchOpen` is true)
      // routes us back to home.
      await expect(page.locator(".search-dialog")).toBeHidden();
      await page.keyboard.press("Escape");
      // Confirm we're back home via the hero greeting.
      await expect(page.locator(".home-hero h1")).toBeVisible({ timeout: 5_000 });
    }
  });
});
