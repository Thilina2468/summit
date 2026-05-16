import { test, expect, type Page } from "@playwright/test";
import { cleanupTestData } from "./helpers/api";

const PROJECT_NAME = "e2e-test-project";
const MEETING_TITLE = "e2e-meeting";

async function createProjectIfNeeded(page: Page): Promise<void> {
  const existing = page.locator(".project-card", { hasText: PROJECT_NAME }).first();
  if (await existing.isVisible().catch(() => false)) return;

  await page.getByRole("button", { name: /New project/i }).first().click();
  await expect(page.locator(".dialog h2", { hasText: "New project" })).toBeVisible();
  await page.locator(".dialog input.input").first().fill(PROJECT_NAME);
  await page.getByRole("button", { name: /Create project/i }).click();
  await expect(page.locator(".toast")).toContainText(PROJECT_NAME, { timeout: 5_000 });
  // The flow auto-navigates to dashboard. Head home and confirm.
  await page.goto("/");
  await expect(page.locator(".project-card", { hasText: PROJECT_NAME }).first()).toBeVisible();
}

async function dismissToast(page: Page): Promise<void> {
  const toast = page.locator(".toast");
  if (await toast.first().isVisible().catch(() => false)) {
    await toast.first().waitFor({ state: "hidden", timeout: 3_000 }).catch(() => {});
  }
}

test.describe.serial("Meeting flow", () => {
  test.beforeAll(async ({ request }) => {
    await cleanupTestData(request);
  });

  test.afterAll(async ({ request }) => {
    await cleanupTestData(request);
  });

  test.beforeEach(async ({ page, context }) => {
    // Grant the page mic permission so getUserMedia doesn't reject outright
    // (we won't actually capture audio).
    await context.grantPermissions(["microphone"], { origin: "http://localhost:5173" });
    await page.goto("/");
    await expect(page.locator(".brand")).toBeVisible();
  });

  test("create meeting, see recording bar, stop, land on detail", async ({ page }) => {
    await createProjectIfNeeded(page);
    await dismissToast(page);

    await test.step("open Start meeting modal", async () => {
      // Navigate into the project dashboard which has a Start meeting button.
      await page.locator(".project-card", { hasText: PROJECT_NAME }).first().click();
      // The Start meeting button lives in DashboardScreen / pages.
      // Hunt for any button containing "Start" or "meeting" text.
      const startBtn = page
        .locator("button", { hasText: /start (a )?meeting/i })
        .first();
      await startBtn.click({ timeout: 5_000 });
      await expect(page.locator(".dialog h2", { hasText: "Start a meeting" })).toBeVisible();
    });

    await test.step("fill modal and start", async () => {
      await page.locator(".dialog input.input").first().fill(MEETING_TITLE);
      // Click "Create meeting" — disabled until both title and project are set.
      await page.getByRole("button", { name: /Create meeting/i }).click();
    });

    await test.step("recording bar appears with red dot", async () => {
      await expect(page.locator(".rec-bar")).toBeVisible({ timeout: 5_000 });
      await expect(page.locator(".rec-bar .live .pulse")).toBeVisible();
      await expect(page.locator(".rec-bar .live")).toContainText(/Recording/i);
    });

    await test.step("stop recording", async () => {
      // Wait a beat for the bar to settle, then click stop.
      await page.waitForTimeout(1_000);
      const stopBtn = page.locator(".rec-bar button.stop");
      await expect(stopBtn).toBeVisible();
      await stopBtn.click();
    });

    await test.step("route to meeting detail", async () => {
      // The "ready" toast and the meeting detail screen should appear.
      await expect(page.locator(".toast")).toContainText(/ready/i, { timeout: 10_000 });
    });

    await test.step("verify 3-panel layout", async () => {
      await expect(page.locator("h3", { hasText: "Sources" })).toBeVisible();
      await expect(page.locator("h3", { hasText: "Chat" })).toBeVisible();
      await expect(page.locator("h3", { hasText: "Studio" })).toBeVisible();
    });

    await test.step("Run full pipeline button + 6 studio tiles visible", async () => {
      await expect(
        page.getByRole("button", { name: /Run full pipeline/i }),
      ).toBeVisible();
      // Studio tiles labels.
      const tileLabels = [
        "Meeting Summary",
        "Action Items",
        "Decision Log",
        "Follow-up Email",
        "Requirements Doc",
        "Briefing Doc",
      ];
      for (const label of tileLabels) {
        await expect(page.locator("text=" + label).first()).toBeVisible();
      }
    });

    await test.step("delete meeting via three-dot menu", async () => {
      await dismissToast(page);
      // The MeetingDetail has a delete button after the "Run full pipeline" button.
      const deleteBtn = page.locator('button[aria-label="Delete meeting"]').first();
      if (await deleteBtn.isVisible().catch(() => false)) {
        await deleteBtn.click();
      } else {
        // Fallback: hunt for the "More" / "..." trigger near the pipeline button.
        const moreBtn = page
          .locator("header .right button")
          .filter({ has: page.locator("svg") })
          .last();
        await moreBtn.click();
      }

      // Confirm dialog.
      const dialog = page.locator('[role="alertdialog"]');
      if (await dialog.isVisible({ timeout: 2_000 }).catch(() => false)) {
        await page.getByRole("button", { name: /Delete/i }).last().click();
        await expect(page.locator(".toast")).toContainText(/deleted/i, { timeout: 5_000 });
      }
    });
  });
});
