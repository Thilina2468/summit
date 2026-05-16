import { test, expect } from "@playwright/test";

test.describe("Theme and keyboard shortcuts", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".brand")).toBeVisible();
  });

  test("Cmd+, opens Settings modal", async ({ page }) => {
    await page.keyboard.press("Meta+,");
    await expect(page.locator(".settings-modal")).toBeVisible({ timeout: 5_000 });
    await expect(page.locator(".settings-modal h2", { hasText: /Appearance/i })).toBeVisible();
  });

  test("Settings theme toggle persists across reload", async ({ page }) => {
    const canvas = page.locator(".canvas");
    const initial = await canvas.getAttribute("data-theme");
    const target = initial === "dark" ? "light" : "dark";

    await test.step("open settings via shortcut", async () => {
      await page.keyboard.press("Meta+,");
      await expect(page.locator(".settings-modal")).toBeVisible();
    });

    await test.step("pick the opposite theme", async () => {
      await page.locator(".settings-modal .tab", { hasText: target === "dark" ? "Dark" : "Light" }).click();
      const after = await canvas.getAttribute("data-theme");
      expect(after).toBe(target);
    });

    await test.step("close settings via escape", async () => {
      await page.keyboard.press("Escape");
      await expect(page.locator(".settings-modal")).toBeHidden();
    });

    await test.step("reload and verify persistence", async () => {
      await page.reload();
      await expect(page.locator(".canvas")).toBeVisible();
      const persisted = await page.locator(".canvas").getAttribute("data-theme");
      expect(persisted).toBe(target);
    });

    // Restore for the next test.
    if (target !== initial) {
      await page.keyboard.press("Meta+,");
      await expect(page.locator(".settings-modal")).toBeVisible();
      await page
        .locator(".settings-modal .tab", { hasText: initial === "dark" ? "Dark" : "Light" })
        .click();
      await page.keyboard.press("Escape");
    }
  });

  test("Escape closes overlay and returns to home from another route", async ({ page }) => {
    // Open search, escape — back to home (already home, just confirm closed).
    await page.keyboard.press("Meta+k");
    await expect(page.locator(".search-dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".search-dialog")).toBeHidden();

    // Now navigate to a non-home route via Cmd+K → Pages → Dashboard.
    await page.keyboard.press("Meta+k");
    await expect(page.locator(".search-dialog")).toBeVisible();
    const dashboardItem = page.locator(".search-item", { hasText: "Dashboard" }).first();
    if (await dashboardItem.isVisible().catch(() => false)) {
      await dashboardItem.click();
      // Press Escape on the now-non-home route — App.tsx handler routes us back home.
      await page.keyboard.press("Escape");
      // Confirm we're back home via the hero greeting.
      await expect(page.locator(".home-hero h1")).toBeVisible({ timeout: 5_000 });
    }
  });
});
