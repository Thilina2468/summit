# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: 01-home-and-folders.spec.ts >> Home and folders >> drag project onto folder moves it
- Location: e2e/01-home-and-folders.spec.ts:118:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: locator('.project-card .title').filter({ hasText: 'e2e-test-project' })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 5000ms
  - waiting for locator('.project-card .title').filter({ hasText: 'e2e-test-project' })

```

```yaml
- banner:
  - button "Summit":
    - img
    - text: Summit
  - img
  - button "Workspace"
  - button "Search":
    - img
  - button "Notifications":
    - img
  - button "Toggle theme":
    - img
  - button "JS"
- complementary:
  - text: Folders
  - button "New folder":
    - img
  - text: All projects 5
  - button "Expand"
  - text: E2E Folder 0
  - button "New subfolder":
    - img
  - button "More":
    - img
  - button "Expand"
  - text: smoke-folder 0
- heading "Good morning, Jules" [level=1]
- paragraph: 3 meetings captured this week · 5 active projects
- button "New project":
  - img
  - text: New project
- button "All"
- button "Saas"
- button "Media"
- button "Web Service"
- button "Filter":
  - img
  - text: Filter
- button "Sort":
  - img
  - text: Sort
- text: Projects · 0 No projects match this filter.
- button "Reset"
- text: Recent meetings · 3
- button "Smoke Meeting 3 backend-smoke-3 May 16"
- button "Smoke Meeting 2 backend-smoke-2 May 16"
- button "Smoke Meeting backend-smoke May 16"
```

# Test source

```ts
  48  | 
  49  |     await test.step("reload and verify persistence", async () => {
  50  |       await page.reload();
  51  |       await expect(page.locator(".canvas")).toBeVisible();
  52  |       const persisted = await page.locator(".canvas").getAttribute("data-theme");
  53  |       expect(persisted).toBe(afterToggle);
  54  |     });
  55  | 
  56  |     // restore for subsequent tests
  57  |     if (afterToggle !== initial) {
  58  |       await page.getByRole("button", { name: "Toggle theme" }).click();
  59  |     }
  60  |   });
  61  | 
  62  |   test("create a project via the New project modal", async ({ page }) => {
  63  |     await test.step("open modal", async () => {
  64  |       await page.getByRole("button", { name: /New project/i }).first().click();
  65  |       await expect(page.locator(".dialog h2", { hasText: "New project" })).toBeVisible();
  66  |     });
  67  | 
  68  |     await test.step("fill and submit", async () => {
  69  |       await page.locator(".dialog input.input").first().fill(PROJECT_NAME);
  70  |       await page.getByRole("button", { name: /Create project/i }).click();
  71  |     });
  72  | 
  73  |     await test.step("toast appears", async () => {
  74  |       await expect(page.locator(".toast")).toContainText(PROJECT_NAME, { timeout: 5_000 });
  75  |     });
  76  | 
  77  |     // The create-project flow navigates to Dashboard. Go home to inspect grid.
  78  |     await page.goto("/");
  79  | 
  80  |     await test.step("project visible in grid", async () => {
  81  |       await expect(
  82  |         page.locator(".project-card .title", { hasText: PROJECT_NAME }).first(),
  83  |       ).toBeVisible();
  84  |     });
  85  |   });
  86  | 
  87  |   test("clicking a project navigates to dashboard", async ({ page }) => {
  88  |     const card = page.locator(".project-card", { hasText: PROJECT_NAME }).first();
  89  |     await expect(card).toBeVisible();
  90  |     await card.click();
  91  |     // Dashboard screen has data-screen-label or a tab UI — assert URL stays root and crumb changes.
  92  |     await expect(page.locator(".brand")).toContainText("Summit");
  93  |     // Going back home should work.
  94  |     await page.locator(".brand").click();
  95  |     await expect(page.locator(".home-hero h1")).toBeVisible();
  96  |   });
  97  | 
  98  |   test("folder sidebar visible and create a folder", async ({ page }) => {
  99  |     await dismissToast(page);
  100 | 
  101 |     await test.step("sidebar visible", async () => {
  102 |       await expect(page.locator(".folder-tree")).toBeVisible();
  103 |       await expect(page.locator(".folder-tree-head")).toContainText("Folders");
  104 |     });
  105 | 
  106 |     await test.step("create folder via prompt", async () => {
  107 |       page.once("dialog", (dialog) => {
  108 |         void dialog.accept(FOLDER_NAME);
  109 |       });
  110 |       // The "+" in the folder-tree-head creates a top-level folder.
  111 |       await page.locator(".folder-tree-head .folder-action-btn").click();
  112 |       await expect(
  113 |         page.locator(".folder-row .folder-name", { hasText: FOLDER_NAME }),
  114 |       ).toBeVisible({ timeout: 5_000 });
  115 |     });
  116 |   });
  117 | 
  118 |   test("drag project onto folder moves it", async ({ page }) => {
  119 |     // Drag/drop in Playwright requires the dispatchEvent dance because HTML5
  120 |     // drag-and-drop is not natively supported by Chromium's CDP input.
  121 |     const card = page.locator(".project-card", { hasText: PROJECT_NAME }).first();
  122 |     const folderRow = page.locator(".folder-row", { hasText: FOLDER_NAME }).first();
  123 | 
  124 |     await expect(card).toBeVisible();
  125 |     await expect(folderRow).toBeVisible();
  126 | 
  127 |     await test.step("simulate drag-and-drop", async () => {
  128 |       const dataTransfer = await page.evaluateHandle(() => {
  129 |         const dt = new DataTransfer();
  130 |         return dt;
  131 |       });
  132 |       await card.dispatchEvent("dragstart", { dataTransfer });
  133 |       await folderRow.dispatchEvent("dragenter", { dataTransfer });
  134 |       await folderRow.dispatchEvent("dragover", { dataTransfer });
  135 |       await folderRow.dispatchEvent("drop", { dataTransfer });
  136 |       await card.dispatchEvent("dragend", { dataTransfer });
  137 |     });
  138 | 
  139 |     await test.step("toast confirms move", async () => {
  140 |       await expect(page.locator(".toast")).toContainText(/moved/i, { timeout: 5_000 });
  141 |     });
  142 | 
  143 |     await test.step("select folder and see only that project", async () => {
  144 |       await dismissToast(page);
  145 |       await page.locator(".folder-row", { hasText: FOLDER_NAME }).first().click();
  146 |       await expect(
  147 |         page.locator(".project-card .title", { hasText: PROJECT_NAME }),
> 148 |       ).toBeVisible();
      |         ^ Error: expect(locator).toBeVisible() failed
  149 |     });
  150 | 
  151 |     // Reset selection back to All projects.
  152 |     await page.locator(".folder-row.is-root").click();
  153 |   });
  154 | 
  155 |   test("delete project via the card menu", async ({ page }) => {
  156 |     await dismissToast(page);
  157 | 
  158 |     const card = page.locator(".project-card", { hasText: PROJECT_NAME }).first();
  159 |     await expect(card).toBeVisible();
  160 | 
  161 |     await test.step("open card menu", async () => {
  162 |       await card.locator('button[aria-label="Project actions"]').click();
  163 |     });
  164 | 
  165 |     await test.step("click Delete and confirm", async () => {
  166 |       await page.getByRole("menuitem", { name: /Delete project/i }).click();
  167 |       await expect(page.locator('[role="alertdialog"]')).toBeVisible();
  168 |       await page.getByRole("button", { name: /Delete project/i }).click();
  169 |     });
  170 | 
  171 |     await test.step("toast appears and project gone", async () => {
  172 |       await expect(page.locator(".toast")).toContainText(/deleted/i, { timeout: 5_000 });
  173 |       await expect(
  174 |         page.locator(".project-card", { hasText: PROJECT_NAME }),
  175 |       ).toHaveCount(0, { timeout: 5_000 });
  176 |     });
  177 |   });
  178 | 
  179 |   test("delete folder via the row menu", async ({ page }) => {
  180 |     await dismissToast(page);
  181 | 
  182 |     const folderRow = page.locator(".folder-row", { hasText: FOLDER_NAME }).first();
  183 |     await expect(folderRow).toBeVisible();
  184 | 
  185 |     await test.step("open folder menu", async () => {
  186 |       // The folder menu trigger is the second .folder-action-btn in the row.
  187 |       await folderRow.locator(".folder-menu-wrap .folder-action-btn").click();
  188 |     });
  189 | 
  190 |     await test.step("click Delete and confirm", async () => {
  191 |       await page.locator(".folder-menu button.danger", { hasText: "Delete" }).click();
  192 |       await expect(page.locator('[role="alertdialog"]')).toBeVisible();
  193 |       await page.getByRole("button", { name: /Delete folder/i }).click();
  194 |     });
  195 | 
  196 |     await test.step("toast appears and folder gone", async () => {
  197 |       await expect(page.locator(".toast")).toContainText(/deleted/i, { timeout: 5_000 });
  198 |       await expect(
  199 |         page.locator(".folder-row", { hasText: FOLDER_NAME }),
  200 |       ).toHaveCount(0, { timeout: 5_000 });
  201 |     });
  202 |   });
  203 | });
  204 | 
```