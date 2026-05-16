# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: 04-theme-and-keyboard.spec.ts >> Theme and keyboard shortcuts >> Settings theme toggle persists across reload
- Location: e2e/04-theme-and-keyboard.spec.ts:15:3

# Error details

```
Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:5173/
Call log:
  - navigating to "http://localhost:5173/", waiting until "load"

```

# Test source

```ts
  1  | import { test, expect } from "@playwright/test";
  2  | 
  3  | test.describe("Theme and keyboard shortcuts", () => {
  4  |   test.beforeEach(async ({ page }) => {
> 5  |     await page.goto("/");
     |                ^ Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:5173/
  6  |     await expect(page.locator(".brand")).toBeVisible();
  7  |   });
  8  | 
  9  |   test("Cmd+, opens Settings modal", async ({ page }) => {
  10 |     await page.keyboard.press("Meta+,");
  11 |     await expect(page.locator(".settings-modal")).toBeVisible({ timeout: 5_000 });
  12 |     await expect(page.locator(".settings-modal h2", { hasText: /Appearance/i })).toBeVisible();
  13 |   });
  14 | 
  15 |   test("Settings theme toggle persists across reload", async ({ page }) => {
  16 |     const canvas = page.locator(".canvas");
  17 |     const initial = await canvas.getAttribute("data-theme");
  18 |     const target = initial === "dark" ? "light" : "dark";
  19 | 
  20 |     await test.step("open settings via shortcut", async () => {
  21 |       await page.keyboard.press("Meta+,");
  22 |       await expect(page.locator(".settings-modal")).toBeVisible();
  23 |     });
  24 | 
  25 |     await test.step("pick the opposite theme", async () => {
  26 |       await page.locator(".settings-modal .tab", { hasText: target === "dark" ? "Dark" : "Light" }).click();
  27 |       const after = await canvas.getAttribute("data-theme");
  28 |       expect(after).toBe(target);
  29 |     });
  30 | 
  31 |     await test.step("close settings via escape", async () => {
  32 |       await page.keyboard.press("Escape");
  33 |       await expect(page.locator(".settings-modal")).toBeHidden();
  34 |     });
  35 | 
  36 |     await test.step("reload and verify persistence", async () => {
  37 |       await page.reload();
  38 |       await expect(page.locator(".canvas")).toBeVisible();
  39 |       const persisted = await page.locator(".canvas").getAttribute("data-theme");
  40 |       expect(persisted).toBe(target);
  41 |     });
  42 | 
  43 |     // Restore for the next test.
  44 |     if (target !== initial) {
  45 |       await page.keyboard.press("Meta+,");
  46 |       await expect(page.locator(".settings-modal")).toBeVisible();
  47 |       await page
  48 |         .locator(".settings-modal .tab", { hasText: initial === "dark" ? "Dark" : "Light" })
  49 |         .click();
  50 |       await page.keyboard.press("Escape");
  51 |     }
  52 |   });
  53 | 
  54 |   test("Escape closes overlay and returns to home from another route", async ({ page }) => {
  55 |     // Open search, escape — back to home (already home, just confirm closed).
  56 |     await page.keyboard.press("Meta+k");
  57 |     await expect(page.locator(".search-dialog")).toBeVisible();
  58 |     await page.keyboard.press("Escape");
  59 |     await expect(page.locator(".search-dialog")).toBeHidden();
  60 | 
  61 |     // Now navigate to a non-home route via Cmd+K → Pages → Dashboard.
  62 |     await page.keyboard.press("Meta+k");
  63 |     await expect(page.locator(".search-dialog")).toBeVisible();
  64 |     const dashboardItem = page.locator(".search-item", { hasText: "Dashboard" }).first();
  65 |     if (await dashboardItem.isVisible().catch(() => false)) {
  66 |       await dashboardItem.click();
  67 |       // Press Escape on the now-non-home route — App.tsx handler routes us back home.
  68 |       await page.keyboard.press("Escape");
  69 |       // Confirm we're back home via the hero greeting.
  70 |       await expect(page.locator(".home-hero h1")).toBeVisible({ timeout: 5_000 });
  71 |     }
  72 |   });
  73 | });
  74 | 
```