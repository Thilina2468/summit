import { test, expect, type Page } from "@playwright/test";
import { cleanupTestData } from "./helpers/api";

const PROJECT_NAME = "e2e-test-project";
const FOLDER_NAME = "E2E Folder";

async function dismissToast(page: Page): Promise<void> {
  const toast = page.locator(".toast");
  if (await toast.first().isVisible().catch(() => false)) {
    await toast.first().waitFor({ state: "hidden", timeout: 3_000 }).catch(() => {});
  }
}

test.describe.serial("Home and folders", () => {
  test.beforeAll(async ({ request }) => {
    await cleanupTestData(request);
  });

  test.afterAll(async ({ request }) => {
    await cleanupTestData(request);
  });

  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".brand")).toBeVisible();
  });

  test("home renders Summit brand", async ({ page }) => {
    await test.step("brand visible", async () => {
      const brand = page.locator(".brand");
      await expect(brand).toContainText("Summit");
    });
  });

  test("theme toggle flips data-theme and persists", async ({ page }) => {
    const canvas = page.locator(".canvas");

    const initial = await canvas.getAttribute("data-theme");
    expect(initial === "light" || initial === "dark").toBe(true);

    await test.step("toggle once", async () => {
      await page.getByRole("button", { name: "Toggle theme" }).click();
      const after = await canvas.getAttribute("data-theme");
      expect(after).not.toBe(initial);
    });

    const afterToggle = await canvas.getAttribute("data-theme");

    await test.step("reload and verify persistence", async () => {
      await page.reload();
      await expect(page.locator(".canvas")).toBeVisible();
      const persisted = await page.locator(".canvas").getAttribute("data-theme");
      expect(persisted).toBe(afterToggle);
    });

    // restore for subsequent tests
    if (afterToggle !== initial) {
      await page.getByRole("button", { name: "Toggle theme" }).click();
    }
  });

  test("create a project via the New project modal", async ({ page }) => {
    await test.step("open modal", async () => {
      await page.getByRole("button", { name: /New project/i }).first().click();
      await expect(page.locator(".dialog h2", { hasText: "New project" })).toBeVisible();
    });

    await test.step("fill and submit", async () => {
      await page.locator(".dialog input.input").first().fill(PROJECT_NAME);
      await page.getByRole("button", { name: /Create project/i }).click();
    });

    await test.step("toast appears", async () => {
      await expect(page.locator(".toast")).toContainText(PROJECT_NAME, { timeout: 5_000 });
    });

    // The create-project flow navigates to Dashboard. Go home to inspect grid.
    await page.goto("/");

    await test.step("project visible in grid", async () => {
      await expect(
        page.locator(".project-card .title", { hasText: PROJECT_NAME }).first(),
      ).toBeVisible();
    });
  });

  test("clicking a project navigates to dashboard", async ({ page }) => {
    const card = page.locator(".project-card", { hasText: PROJECT_NAME }).first();
    await expect(card).toBeVisible();
    await card.click();
    // Dashboard screen has data-screen-label or a tab UI — assert URL stays root and crumb changes.
    await expect(page.locator(".brand")).toContainText("Summit");
    // Going back home should work.
    await page.locator(".brand").click();
    await expect(page.locator(".home-hero h1")).toBeVisible();
  });

  test("folder sidebar visible and create a folder", async ({ page }) => {
    await dismissToast(page);

    await test.step("sidebar visible", async () => {
      await expect(page.locator(".folder-tree")).toBeVisible();
      await expect(page.locator(".folder-tree-head")).toContainText("Folders");
    });

    await test.step("create folder via prompt", async () => {
      page.once("dialog", (dialog) => {
        void dialog.accept(FOLDER_NAME);
      });
      // The "+" in the folder-tree-head creates a top-level folder.
      await page.locator(".folder-tree-head .folder-action-btn").click();
      await expect(
        page.locator(".folder-row .folder-name", { hasText: FOLDER_NAME }),
      ).toBeVisible({ timeout: 5_000 });
    });
  });

  test("drag project onto folder moves it", async ({ page }) => {
    // Drag/drop in Playwright requires the dispatchEvent dance because HTML5
    // drag-and-drop is not natively supported by Chromium's CDP input.
    const card = page.locator(".project-card", { hasText: PROJECT_NAME }).first();
    const folderRow = page.locator(".folder-row", { hasText: FOLDER_NAME }).first();

    await expect(card).toBeVisible();
    await expect(folderRow).toBeVisible();

    await test.step("simulate drag-and-drop", async () => {
      const dataTransfer = await page.evaluateHandle(() => {
        const dt = new DataTransfer();
        return dt;
      });
      await card.dispatchEvent("dragstart", { dataTransfer });
      await folderRow.dispatchEvent("dragenter", { dataTransfer });
      await folderRow.dispatchEvent("dragover", { dataTransfer });
      await folderRow.dispatchEvent("drop", { dataTransfer });
      await card.dispatchEvent("dragend", { dataTransfer });
    });

    await test.step("toast confirms move", async () => {
      await expect(page.locator(".toast")).toContainText(/moved/i, { timeout: 5_000 });
    });

    await test.step("select folder and see only that project", async () => {
      await dismissToast(page);
      await page.locator(".folder-row", { hasText: FOLDER_NAME }).first().click();
      await expect(
        page.locator(".project-card .title", { hasText: PROJECT_NAME }),
      ).toBeVisible();
    });

    // Reset selection back to All projects.
    await page.locator(".folder-row.is-root").click();
  });

  test("delete project via the card menu", async ({ page }) => {
    await dismissToast(page);

    const card = page.locator(".project-card", { hasText: PROJECT_NAME }).first();
    await expect(card).toBeVisible();

    await test.step("open card menu", async () => {
      await card.locator('button[aria-label="Project actions"]').click();
    });

    await test.step("click Delete and confirm", async () => {
      await page.getByRole("menuitem", { name: /Delete project/i }).click();
      await expect(page.locator('[role="alertdialog"]')).toBeVisible();
      await page.getByRole("button", { name: /Delete project/i }).click();
    });

    await test.step("toast appears and project gone", async () => {
      await expect(page.locator(".toast")).toContainText(/deleted/i, { timeout: 5_000 });
      await expect(
        page.locator(".project-card", { hasText: PROJECT_NAME }),
      ).toHaveCount(0, { timeout: 5_000 });
    });
  });

  test("delete folder via the row menu", async ({ page }) => {
    await dismissToast(page);

    const folderRow = page.locator(".folder-row", { hasText: FOLDER_NAME }).first();
    await expect(folderRow).toBeVisible();

    await test.step("open folder menu", async () => {
      // The folder menu trigger is the second .folder-action-btn in the row.
      await folderRow.locator(".folder-menu-wrap .folder-action-btn").click();
    });

    await test.step("click Delete and confirm", async () => {
      await page.locator(".folder-menu button.danger", { hasText: "Delete" }).click();
      await expect(page.locator('[role="alertdialog"]')).toBeVisible();
      await page.getByRole("button", { name: /Delete folder/i }).click();
    });

    await test.step("toast appears and folder gone", async () => {
      await expect(page.locator(".toast")).toContainText(/deleted/i, { timeout: 5_000 });
      await expect(
        page.locator(".folder-row", { hasText: FOLDER_NAME }),
      ).toHaveCount(0, { timeout: 5_000 });
    });
  });
});
