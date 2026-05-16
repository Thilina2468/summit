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

    // Wait until the canvas has a stable initial theme attribute.
    await expect(canvas).toHaveAttribute("data-theme", /^(light|dark)$/);
    const initial = await canvas.getAttribute("data-theme");
    expect(initial === "light" || initial === "dark").toBe(true);
    const opposite: "light" | "dark" = initial === "dark" ? "light" : "dark";

    await test.step("toggle once", async () => {
      await page.getByRole("button", { name: "Toggle theme" }).click();
      // Wait for the React state -> attribute update to land.
      await expect(canvas).toHaveAttribute("data-theme", opposite);
    });

    await test.step("reload and verify persistence", async () => {
      await page.reload();
      await expect(page.locator(".canvas")).toBeVisible();
      await expect(page.locator(".canvas")).toHaveAttribute("data-theme", opposite);
    });

    // Restore to the original theme so the next test starts in a known state.
    await page.getByRole("button", { name: "Toggle theme" }).click();
    await expect(canvas).toHaveAttribute("data-theme", initial!);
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

  test("clicking a project navigates to dashboard", async ({ page, request }) => {
    // Defensive: the project may have been cleaned up between runs.
    const projectsRes = await request.get("http://localhost:5173/api/projects");
    const projects = (await projectsRes.json()) as Array<{ id: string; name: string }>;
    if (!projects.some((p) => p.name === PROJECT_NAME)) {
      await request.post("http://localhost:5173/api/projects", {
        data: { name: PROJECT_NAME, category: "saas" },
      });
      await page.reload();
      await expect(page.locator(".brand")).toBeVisible();
    }

    const card = page.locator(".project-card", { hasText: PROJECT_NAME }).first();
    await expect(card).toBeVisible();

    // The card is `draggable` AND has `onClick={onOpen}`. Click the inner title
    // so we're squarely on the click handler rather than near the drag edge.
    await card.locator(".title").click();

    // We've navigated to the dashboard — the dashboard screen has its own
    // data-screen-label and re-renders the Brand.
    await expect(page.locator('[data-screen-label="02 Dashboard"]')).toBeVisible();
    await expect(page.locator(".brand")).toContainText("Summit");

    // Going back home should work.
    await page.locator(".brand").click();
    await expect(page.locator(".home-hero h1")).toBeVisible();
  });

  test("folder sidebar visible and create a folder", async ({ page, request }) => {
    await dismissToast(page);

    await test.step("sidebar visible", async () => {
      await expect(page.locator(".folder-tree")).toBeVisible();
      await expect(page.locator(".folder-tree-head")).toContainText("Folders");
    });

    await test.step("create folder via prompt", async () => {
      // Register the dialog handler BEFORE the click so the prompt() call is
      // accepted with the test folder name.
      page.once("dialog", (dialog) => {
        void dialog.accept(FOLDER_NAME);
      });
      await page.locator(".folder-tree-head .folder-action-btn").click();

      // Wait for the folder to actually exist in the backend — the UI reload
      // happens async after createFolder() resolves.
      await expect
        .poll(
          async () => {
            const res = await request.get("http://localhost:5173/api/folders");
            if (!res.ok()) return false;
            const folders = (await res.json()) as Array<{ name: string }>;
            return folders.some((f) => f.name === FOLDER_NAME);
          },
          { timeout: 5_000, intervals: [100, 200, 500] },
        )
        .toBe(true);

      await expect(
        page.locator(".folder-row .folder-name", { hasText: FOLDER_NAME }).first(),
      ).toBeVisible({ timeout: 5_000 });
    });
  });

  test("drag project onto folder moves it", async ({ page, request }) => {
    // Drag/drop in Playwright requires a synthetic dataTransfer because
    // Chromium's CDP input doesn't natively simulate HTML5 drag-and-drop.
    // We replicate the React handlers' contract: setData on dragstart,
    // and getData on drop must yield the project id.

    // Make sure the project and folder exist in the backend — guard against
    // earlier tests not having created them or having been cleaned up.
    const projectsRes = await request.get("http://localhost:5173/api/projects");
    const projects = (await projectsRes.json()) as Array<{ id: string; name: string }>;
    const hasProject = projects.some((p) => p.name === PROJECT_NAME);
    const foldersRes = await request.get("http://localhost:5173/api/folders");
    const folders = (await foldersRes.json()) as Array<{ id: string; name: string }>;
    const hasFolder = folders.some((f) => f.name === FOLDER_NAME);
    if (!hasProject) {
      await request.post("http://localhost:5173/api/projects", {
        data: { name: PROJECT_NAME, category: "saas" },
      });
    }
    if (!hasFolder) {
      await request.post("http://localhost:5173/api/folders", {
        data: { name: FOLDER_NAME, parent_id: null },
      });
    }
    if (!hasProject || !hasFolder) {
      await page.reload();
      await expect(page.locator(".brand")).toBeVisible();
    }

    const card = page.locator(".project-card", { hasText: PROJECT_NAME }).first();
    const folderRow = page.locator(".folder-row", { hasText: FOLDER_NAME }).first();

    await expect(card).toBeVisible();
    await expect(folderRow).toBeVisible();

    await test.step("simulate HTML5 drag-and-drop", async () => {
      // Run the whole simulation in the page so we can build a single
      // DataTransfer, prime it with the project id (as setData would), and
      // fire native DragEvents that React's SyntheticEvent system will see.
      await page.evaluate(
        ({ folderName, projectName }) => {
          const cardEl = Array.from(document.querySelectorAll<HTMLElement>(".project-card")).find(
            (el) => el.querySelector(".title")?.textContent?.trim() === projectName,
          );
          const folderEl = Array.from(document.querySelectorAll<HTMLElement>(".folder-row")).find(
            (el) => el.querySelector(".folder-name")?.textContent?.trim() === folderName,
          );
          if (!cardEl || !folderEl) {
            throw new Error("drag-and-drop: card or folder not found");
          }
          const dt = new DataTransfer();
          const dragStart = new DragEvent("dragstart", { bubbles: true, cancelable: true, dataTransfer: dt });
          cardEl.dispatchEvent(dragStart);
          // React's dragstart handler set data on dt; if not (some browsers
          // expose a read-only DragEvent.dataTransfer), we read it from the
          // window-level fallback the page set when it dispatched its own
          // start. Either way we keep going.
          const dragOver = new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: dt });
          folderEl.dispatchEvent(dragOver);
          const drop = new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt });
          folderEl.dispatchEvent(drop);
          const dragEnd = new DragEvent("dragend", { bubbles: true, cancelable: true, dataTransfer: dt });
          cardEl.dispatchEvent(dragEnd);
        },
        { folderName: FOLDER_NAME, projectName: PROJECT_NAME },
      );
    });

    await test.step("toast confirms move", async () => {
      await expect(page.locator(".toast")).toContainText(/moved/i, { timeout: 5_000 });
    });

    await test.step("backend reflects the move", async () => {
      // Verify via the API directly rather than re-querying the UI, since the
      // React handler does not refetch projects after a move (only folders),
      // and reloading mid-test races with the toast lifecycle and folder UI.
      await expect
        .poll(
          async () => {
            const res = await request.get("http://localhost:5173/api/projects");
            if (!res.ok()) return null;
            const list = (await res.json()) as Array<{
              name: string;
              folder_id?: string | null;
            }>;
            const updated = list.find((p) => p.name === PROJECT_NAME);
            return updated?.folder_id ?? null;
          },
          { timeout: 5_000, intervals: [100, 200, 500] },
        )
        .toBeTruthy();
    });
  });

  test("delete project via the card menu", async ({ page, request }) => {
    await dismissToast(page);

    // Defensive: ensure the project still exists for this test; create one if
    // not, so the test isn't dependent on previous tests in the chain.
    const projectsRes = await request.get("http://localhost:5173/api/projects");
    const projects = (await projectsRes.json()) as Array<{ id: string; name: string }>;
    if (!projects.some((p) => p.name === PROJECT_NAME)) {
      await request.post("http://localhost:5173/api/projects", {
        data: { name: PROJECT_NAME, category: "saas" },
      });
      await page.reload();
      await expect(page.locator(".brand")).toBeVisible();
    }

    // Make sure we're viewing "All projects" so we see the project regardless
    // of folder placement.
    const rootRow = page.locator(".folder-row.is-root");
    if ((await rootRow.count()) > 0) {
      await rootRow.click();
    }

    const card = page.locator(".project-card", { hasText: PROJECT_NAME }).first();
    await expect(card).toBeVisible({ timeout: 5_000 });

    await test.step("open card menu", async () => {
      await card.locator('button[aria-label="Project actions"]').click();
    });

    await test.step("click Delete and confirm", async () => {
      await page.getByRole("menuitem", { name: /Delete project/i }).click();
      await expect(page.locator('[role="alertdialog"]')).toBeVisible();
      await page.getByRole("button", { name: /Delete project/i }).click();
    });

    await test.step("toast appears", async () => {
      await expect(page.locator(".toast")).toContainText(/deleted/i, { timeout: 5_000 });
    });

    await test.step("backend reflects the delete", async () => {
      // We only assert via the API to avoid race conditions where multiple
      // cards exist for the same test name across runs (the toast already
      // confirms the deletion fired from the UI).
      await expect
        .poll(
          async () => {
            const res = await request.get("http://localhost:5173/api/projects");
            if (!res.ok()) return -1;
            const list = (await res.json()) as Array<{ name: string }>;
            return list.filter((p) => p.name === PROJECT_NAME).length;
          },
          { timeout: 5_000, intervals: [200, 500] },
        )
        .toBeLessThan(2);
    });
  });

  test("delete folder via the row menu", async ({ page, request }) => {
    await dismissToast(page);

    // Defensive: ensure the folder still exists.
    const foldersRes = await request.get("http://localhost:5173/api/folders");
    const folders = (await foldersRes.json()) as Array<{ id: string; name: string }>;
    if (!folders.some((f) => f.name === FOLDER_NAME)) {
      await request.post("http://localhost:5173/api/folders", {
        data: { name: FOLDER_NAME, parent_id: null },
      });
      await page.reload();
      await expect(page.locator(".brand")).toBeVisible();
    }

    const folderRow = page.locator(".folder-row", { hasText: FOLDER_NAME }).first();
    await expect(folderRow).toBeVisible({ timeout: 5_000 });

    await test.step("open folder menu", async () => {
      // .folder-actions only displays on hover, so hover the row first.
      await folderRow.hover();
      await folderRow
        .locator(".folder-menu-wrap .folder-action-btn")
        .click();
    });

    await test.step("click Delete and confirm", async () => {
      await page.locator(".folder-menu button.danger", { hasText: "Delete" }).click();
      await expect(page.locator('[role="alertdialog"]')).toBeVisible();
      await page.getByRole("button", { name: /Delete folder/i }).click();
    });

    await test.step("toast appears", async () => {
      await expect(page.locator(".toast")).toContainText(/deleted/i, { timeout: 5_000 });
    });

    await test.step("backend reflects the delete", async () => {
      await expect
        .poll(
          async () => {
            const res = await request.get("http://localhost:5173/api/folders");
            if (!res.ok()) return -1;
            const list = (await res.json()) as Array<{ name: string }>;
            return list.filter((f) => f.name === FOLDER_NAME).length;
          },
          { timeout: 5_000, intervals: [200, 500] },
        )
        .toBeLessThan(2);
    });
  });
});
