import { _electron as electron, expect, test } from "@playwright/test";
import type { ElectronApplication, Locator, Page } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Marketplace end-to-end validation.
 *
 * Launches go through `e2e/helpers/electron-persistent-main.cjs`, which keeps
 * `IS_TEST=true` but points every launch in a test at the same userData
 * directory. That is what makes the relaunch/persistence assertions real: the
 * second launch reads the same SQLite settings and database as the first.
 */

const MAIN_ENTRY = path.resolve(
  process.cwd(),
  "e2e/helpers/electron-persistent-main.cjs",
);

const BASE_SETTINGS = {
  themePreference: "light",
  autoStartTimer: true,
  roundTo15Min: false,
  idleThresholdMinutes: 5,
  timerMode: "notch",
  autoUpdate: false,
  autoHideNotch: false,
  notchDisplayId: null,
  defaultVacationHours: 8,
  dailyGoalHours: 8,
  defaultVacationIssueKey: null,
  droplets: {},
  dropletEnabled: {},
  dropletOrder: [],
  dropletConfig: {},
  accentPack: "indigo",
};

const NEW_ADDONS = [
  "focus",
  "today",
  "scratchpad",
  "breaks",
  "week",
  "pinned",
] as const;

const ALL_ADDONS = ["media", "agents", ...NEW_ADDONS] as const;

interface Session {
  app: ElectronApplication;
  page: Page;
  dir: string;
}

function localDate(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

async function launchSession(reuseDir?: string): Promise<Session> {
  const dir =
    reuseDir ??
    fs.mkdtempSync(path.join(os.tmpdir(), "chronoflow-marketplace-e2e-"));
  const app = await electron.launch({
    args: [MAIN_ENTRY],
    env: {
      ...process.env,
      NODE_ENV: "production",
      IS_TEST: "true",
      CHRONOFLOW_MCP_PORT: "0",
      CF_E2E_USER_DATA: dir,
    },
  });
  const page = await app.firstWindow();
  await page.waitForSelector("app-root", { timeout: 30000 });
  // Keep the main window at the promise's 1440 px target width so the sidebar
  // is expanded and the catalog uses its 3-column layout.
  await app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0];
    if (!window) return;
    window.unmaximize();
    window.setSize(1440, 900);
  });
  await page.waitForTimeout(300);
  return { app, page, dir };
}

async function relaunchSession(session: Session): Promise<Session> {
  await session.app.close();
  return launchSession(session.dir);
}

async function closeSession(session: Session): Promise<void> {
  try {
    await session.app.close();
  } finally {
    fs.rmSync(session.dir, { recursive: true, force: true });
  }
}

async function seedSettings(
  page: Page,
  overrides: Record<string, unknown>,
): Promise<void> {
  await page.evaluate(
    async (settings) => {
      const api = window.electronAPI!;
      const stored = (await api.store.get("app")) as Record<string, unknown> | null;
      await api.store.set("app", { ...(stored ?? {}), ...settings });
    },
    { ...BASE_SETTINGS, ...overrides },
  );
  await page.reload();
  await page.waitForSelector("app-root");
}

function sidebar(page: Page) {
  return page.locator("app-side-nav");
}

async function navigate(page: Page, label: string): Promise<void> {
  await sidebar(page).getByRole("link", { name: label, exact: true }).click();
}

async function openMarketplace(page: Page): Promise<void> {
  await sidebar(page).getByRole("link", { name: /Marketplace/ }).click();
  await expect(
    page.getByRole("heading", { name: "Marketplace", level: 1 }),
  ).toBeVisible();
}

async function openMarketplaceFromSettings(page: Page): Promise<void> {
  await navigate(page, "Settings");
  await expect(
    page.getByRole("heading", { name: "Make the notch yours" }),
  ).toBeVisible();
  await page.getByRole("link", { name: /Open marketplace/ }).click();
  await expect(page).toHaveURL(/#\/marketplace/);
  await expect(
    page.getByRole("heading", { name: "Marketplace", level: 1 }),
  ).toBeVisible();
}

async function cardNames(page: Page): Promise<string[]> {
  return page
    .locator('#mp-catalog-grid button[aria-label^="View details for "]')
    .evaluateAll((buttons) =>
      buttons.map((button) =>
        (button.getAttribute("aria-label") ?? "").replace(
          "View details for ",
          "",
        ),
      ),
    );
}

async function openNotch(
  app: ElectronApplication,
  main: Page,
): Promise<Page> {
  const opened = app.waitForEvent("window");
  await main.evaluate(() => window.electronAPI!.timerWindow.create("notch"));
  const notch = await opened;
  await notch.waitForSelector("app-notch-timer", { timeout: 30000 });
  await expect(notch.locator("app-notch-timer")).toHaveCSS("width", "384px");
  return notch;
}

async function shelfOrder(notch: Page): Promise<string[]> {
  return notch
    .locator('button[aria-label$=" add-on"]')
    .evaluateAll((buttons) =>
      buttons.map(
        (button) =>
          (button.getAttribute("aria-label") ?? "").replace(" add-on", ""),
      ),
    );
}

async function notchOrder(page: Page): Promise<string[]> {
  const labels = await page
    .locator('button[aria-label^="Move "][aria-label$=" up"]')
    .evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute("aria-label") ?? ""),
    );
  return labels.map((label) => label.replace(/^Move /, "").replace(/ up$/, ""));
}

/** Computed custom property on an element, which is what the UI actually uses. */
async function cssVariable(locator: Locator, name: string): Promise<string> {
  return locator.evaluate(
    (element, variable) =>
      getComputedStyle(element).getPropertyValue(variable).trim(),
    name,
  );
}

async function storedSetting(
  page: Page,
  key: string,
): Promise<Record<string, unknown> | null> {
  return page.evaluate(
    async (storeKey) =>
      (await window.electronAPI!.store.get(storeKey)) as Record<
        string,
        unknown
      > | null,
    key,
  );
}

test.describe("marketplace catalog and discovery", () => {
  let session: Session;

  test.beforeEach(async () => {
    session = await launchSession();
  });

  test.afterEach(async () => {
    await closeSession(session);
  });

  test("sidebar and Settings card open the marketplace; discovery controls work", async () => {
    const { page } = session;

    await openMarketplace(page);
    await expect(page.getByRole("tab", { name: /^Discover/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.locator("#mp-hero-title")).toHaveText(
      "Protect a block of deep work",
    );
    await expect
      .poll(() => cardNames(page))
      .toEqual([
        "Focus",
        "Timer",
        "Media",
        "Agents",
        "Today",
        "Scratchpad",
        "Breaks",
        "Week",
        "Pinned Issues",
      ]);

    // The Settings entry point is a link, not a second storefront.
    await openMarketplaceFromSettings(page);

    // Search with no results shows the dedicated empty state.
    const search = page.getByRole("textbox", { name: "Search add-ons" });
    await search.fill("notion");
    await expect(page.locator("#mp-empty-title")).toContainText(
      "No add-ons match",
    );
    await expect(page.locator("#mp-empty-title")).toContainText("notion");
    await expect(
      page.locator('#mp-catalog-grid button[aria-label^="View details for "]'),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Clear search" }).last().click();
    await expect.poll(() => cardNames(page)).toHaveLength(9);

    // Search also matches feature copy, not only names.
    await search.fill("cover art");
    await expect.poll(() => cardNames(page)).toEqual(["Media"]);
    await search.fill("");

    // Category filter.
    await page.getByRole("button", { name: "Wellbeing", exact: true }).click();
    await expect.poll(() => cardNames(page)).toEqual(["Breaks"]);
    await expect(
      page.getByRole("button", { name: "Wellbeing", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "All", exact: true }).click();

    // Sort by name A-Z and by Featured.
    await page.getByRole("combobox", { name: "Sort add-ons" }).selectOption(
      "name",
    );
    await expect.poll(async () => (await cardNames(page))[0]).toBe("Agents");
    await page.getByRole("combobox", { name: "Sort add-ons" }).selectOption(
      "featured",
    );
    await expect.poll(async () => (await cardNames(page))[0]).toBe("Focus");
  });

  test("detail dialog closes on Escape and traps keyboard focus", async () => {
    const { page } = session;
    await openMarketplace(page);

    const openFocusDetails = async () => {
      await page
        .getByRole("button", { name: "View details for Focus" })
        .click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await expect(
        dialog.getByRole("heading", { name: "Focus", exact: true }),
      ).toBeVisible();
      return dialog;
    };

    let dialog = await openFocusDetails();
    await expect(dialog).toContainText(
      "A focus timer that lives in the notch.",
    );
    await expect(dialog).toContainText("Privacy & permissions");
    await expect(dialog).toContainText("v1.0.0");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    dialog = await openFocusDetails();
    // Initial focus lands on the close control.
    await expect
      .poll(() =>
        page.evaluate(() => document.activeElement?.getAttribute("aria-label")),
      )
      .toBe("Close details");

    // Shift+Tab from the first control wraps to the last control in the
    // dialog, so focus never escapes to the page behind it.
    await page.keyboard.press("Shift+Tab");
    await expect
      .poll(() =>
        page.evaluate(() => {
          const panel = document.querySelector('[role="dialog"]');
          return Boolean(panel && panel.contains(document.activeElement));
        }),
      )
      .toBe(true);
    await expect
      .poll(() =>
        page.evaluate(() => document.activeElement?.textContent?.trim() ?? ""),
      )
      .toContain("Install Focus");

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });
});

test.describe("marketplace install lifecycle", () => {
  let session: Session;

  test.beforeEach(async () => {
    session = await launchSession();
  });

  test.afterEach(async () => {
    await closeSession(session);
  });

  test("install, remove with confirmation, reinstall and survive a relaunch", async () => {
    let { page } = session;
    await openMarketplace(page);
    // The hero also offers "Install Focus"; scope card actions to the grid.
    const catalog = page.locator("#mp-catalog-grid");

    // Focus starts uninstalled in an isolated profile.
    await expect(
      catalog.getByRole("button", { name: "Install Focus" }),
    ).toBeVisible();
    await catalog.getByRole("button", { name: "Install Focus" }).click();
    await expect(
      catalog.getByRole("button", { name: "Manage Focus" }),
    ).toBeVisible();
    await expect(page.locator("#mp-catalog-grid")).toContainText("Built in");

    // Your notch lists the install and can remove it with confirmation.
    await page.getByRole("tab", { name: /Your notch/ }).click();
    await expect(
      page.getByRole("heading", { name: "Your notch", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Focus add-on actions" }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Focus add-on actions" })
      .click();
    await page.getByRole("menuitem", { name: "Remove from notch" }).click();

    const confirm = page.getByRole("dialog");
    await expect(
      confirm.getByRole("heading", { name: "Remove Focus?" }),
    ).toBeVisible();
    await expect(confirm).toContainText("This removes");
    await confirm.getByRole("button", { name: "Remove", exact: true }).click();
    // The mini notch also has a Browse add-ons action; scope to the order panel.
    const orderPanel = page.locator('[aria-labelledby="mp-order-heading"]');
    await expect(
      orderPanel.getByRole("heading", { name: "No add-ons yet" }),
    ).toBeVisible();
    await expect(
      orderPanel.getByRole("button", { name: "Browse add-ons" }),
    ).toBeVisible();

    // Built-in Timer is protected everywhere.
    await page.getByRole("tab", { name: /^Discover/ }).click();
    await expect(
      page.getByRole("button", { name: "Install Timer" }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Manage Timer" }),
    ).toHaveCount(0);
    const timerCard = page
      .locator("#mp-catalog-grid article")
      .filter({ has: page.getByRole("button", { name: "View details for Timer" }) });
    await expect(timerCard).toContainText("Built in");

    await page.getByRole("button", { name: "View details for Timer" }).click();
    const timerDialog = page.getByRole("dialog");
    await expect(timerDialog).toBeVisible();
    await expect(timerDialog).toContainText("Core add-on · Always on");
    await expect(
      timerDialog.getByRole("button", { name: "Remove", exact: true }),
    ).toHaveCount(0);
    await timerDialog.getByRole("button", { name: "Done" }).click();
    await expect(timerDialog).toBeHidden();

    // Reinstall after the removal.
    await expect(
      catalog.getByRole("button", { name: "Install Focus" }),
    ).toBeVisible();
    await catalog.getByRole("button", { name: "Install Focus" }).click();
    await expect(
      catalog.getByRole("button", { name: "Manage Focus" }),
    ).toBeVisible();
    await expect
      .poll(async () => {
        const stored = await storedSetting(page, "app");
        const droplets = stored?.["droplets"] as
          | Record<string, unknown>
          | undefined;
        return droplets?.["focus"];
      })
      .toBe(true);

    // Relaunch against the same userData directory: install state persists.
    session = await relaunchSession(session);
    page = session.page;
    await openMarketplace(page);
    await expect(
      page.getByRole("button", { name: "Manage Focus" }),
    ).toBeVisible();
    await page.getByRole("tab", { name: /Your notch/ }).click();
    await expect(
      page.getByRole("button", { name: "Focus add-on actions" }),
    ).toBeVisible();
    await expect(page.getByText("Always on", { exact: true })).toBeVisible();
  });
});

test.describe("notch management and add-on runtime", () => {
  let session: Session;

  test.beforeEach(async () => {
    session = await launchSession();
  });

  test.afterEach(async () => {
    await closeSession(session);
  });

  test("order, switches, chip cap and all six new add-ons work in the real notch", async () => {
    test.setTimeout(120000);
    const { app } = session;
    const main = session.page;
    const today = localDate();

    // Mock the Windows media session and agent usage so four add-ons want a
    // chip at once, which exercises the three-chip cap.
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler("media:set-enabled");
      ipcMain.handle("media:set-enabled", () => ({
        success: true,
        state: {
          active: true,
          status: "paused",
          title: "Demo track",
          artist: "Demo artist",
          durationMs: 60000,
        },
      }));
      ipcMain.removeHandler("agents:set-enabled");
      ipcMain.handle("agents:set-enabled", () => ({
        success: true,
        state: {
          codex: {
            available: true,
            primary: { usedPercent: 12, resetsAt: Date.now() / 1000 + 7200 },
          },
          claude: {
            available: false,
            error: "Sign in to Claude Code again to view usage limits.",
            scriptPath: "",
          },
          sessions: [],
        },
      }));
    });

    const order = [...ALL_ADDONS];
    await main.evaluate(
      async ({ settings, today }) => {
        const api = window.electronAPI!;
        await api.store.set("app", settings);
        await api.store.set("projects", [
          {
            id: "mp-project",
            name: "Validation",
            description: "",
            color: "#6366f1",
            createdAt: 1,
          },
        ]);
        await api.store.set("issues", [
          {
            id: "mp-issue",
            title: "Marketplace validation task",
            description: "",
            projectId: "mp-project",
            status: "todo",
            jiraIssueKey: "VAL-1",
            jiraConnectionId: null,
            estimate: 0,
            timeSpent: 0,
            isRunning: false,
            startTime: null,
            createdAt: Date.now(),
            date: today,
            color: "#6366f1",
          },
        ]);
        await api.timer.createEntry({
          id: "mp-entry-morning",
          issueId: "mp-issue",
          startTime: "09:00:00",
          endTime: "11:00:00",
          date: today,
          note: "Morning block",
          jiraWorklogId: null,
          isDirty: false,
        });
        await api.timer.createEntry({
          id: "mp-entry-afternoon",
          issueId: "mp-issue",
          startTime: "12:00:00",
          endTime: "14:00:00",
          date: today,
          note: "Afternoon block",
          jiraWorklogId: null,
          isDirty: false,
        });
        const now = Date.now();
        await api.store.set("focusState", {
          status: "focus",
          endsAt: now + 25 * 60_000,
          remainingMs: 25 * 60_000,
          completed: 1,
          date: today,
        });
        await api.store.set("breakState", {
          nextDueAt: now - 1000,
          paused: false,
          snoozedUntil: null,
          completed: 0,
          date: today,
          notified: true,
        });
      },
      {
        settings: {
          ...BASE_SETTINGS,
          droplets: Object.fromEntries(order.map((id) => [id, true])),
          dropletOrder: order,
        },
        today,
      },
    );
    await main.reload();
    await main.waitForSelector("app-root");

    const notch = await openNotch(app, main);

    // At most three live chips; the fourth add-on stays reachable in the shelf.
    const chips = notch.getByRole("button", {
      name: /^(Toggle now playing|Toggle agent usage|Toggle focus timer|Toggle break reminder)$/,
    });
    await expect(chips).toHaveCount(3);
    await expect(
      notch.getByRole("button", { name: "Toggle now playing" }),
    ).toBeVisible();
    await expect(
      notch.getByRole("button", { name: "Toggle agent usage" }),
    ).toBeVisible();
    await expect(
      notch.getByRole("button", { name: "Toggle focus timer" }),
    ).toBeVisible();
    await expect(
      notch.getByRole("button", { name: "Toggle break reminder" }),
    ).toHaveCount(0);

    await notch.getByRole("button", { name: "Add-on shelf" }).click();
    await expect
      .poll(() => shelfOrder(notch))
      .toEqual([
        "Media",
        "Agents",
        "Focus",
        "Today",
        "Scratchpad",
        "Breaks",
        "Week",
        "Pinned Issues",
      ]);
    await expect(
      notch.getByRole("button", { name: "Breaks add-on" }),
    ).toBeVisible();

    // The marketplace order controls are keyboard-accessible buttons, and the
    // chosen order is the order the real notch shelf renders.
    await openMarketplace(main);
    await main.getByRole("tab", { name: /Your notch/ }).click();
    await expect
      .poll(() => notchOrder(main))
      .toEqual([
        "Media",
        "Agents",
        "Focus",
        "Today",
        "Scratchpad",
        "Breaks",
        "Week",
        "Pinned Issues",
      ]);

    await main.getByRole("button", { name: "Move Scratchpad up" }).click();
    await expect
      .poll(() => shelfOrder(notch), { timeout: 12000 })
      .toEqual([
        "Media",
        "Agents",
        "Focus",
        "Scratchpad",
        "Today",
        "Breaks",
        "Week",
        "Pinned Issues",
      ]);

    await main.getByRole("button", { name: "Move Scratchpad down" }).click();
    await expect
      .poll(() => shelfOrder(notch), { timeout: 12000 })
      .toEqual([
        "Media",
        "Agents",
        "Focus",
        "Today",
        "Scratchpad",
        "Breaks",
        "Week",
        "Pinned Issues",
      ]);

    // Disabling keeps the add-on installed but removes it from the notch.
    await main
      .getByRole("switch", { name: "Hide Focus in the notch" })
      .click();
    await expect
      .poll(async () => (await shelfOrder(notch)).includes("Focus"), {
        timeout: 12000,
      })
      .toBe(false);
    await expect(
      notch.getByRole("button", { name: "Toggle focus timer" }),
    ).toHaveCount(0);
    await expect(
      main.getByRole("button", { name: "Focus add-on actions" }),
    ).toBeVisible();

    await main.getByRole("switch", { name: "Show Focus in the notch" }).click();
    await expect
      .poll(() => shelfOrder(notch), { timeout: 12000 })
      .toContain("Focus");

    // Focus: pause, reset, start, resume, reset from the notch panel.
    const shelfRow = (name: string) =>
      notch.getByRole("button", { name: `${name} add-on` });
    const backToShelf = () =>
      notch.getByRole("button", { name: "Back to all add-ons" }).click();

    await shelfRow("Focus").click();
    const focusPanel = notch.locator("app-focus-panel");
    await expect(focusPanel).toBeVisible();
    await expect(focusPanel).toContainText("Focusing");
    await focusPanel.getByRole("button", { name: "Pause" }).click();
    await expect(focusPanel).toContainText("Paused");
    await focusPanel.getByRole("button", { name: "Reset" }).click();
    await expect(focusPanel).toContainText("Ready");
    await focusPanel.getByRole("button", { name: "Start focus" }).click();
    await expect(focusPanel).toContainText("Focusing");
    await focusPanel.getByRole("button", { name: "Pause" }).click();
    await expect(focusPanel).toContainText("Paused");
    await focusPanel.getByRole("button", { name: "Resume" }).click();
    await expect(focusPanel).toContainText("Focusing");
    await focusPanel.getByRole("button", { name: "Reset" }).click();
    await expect(focusPanel).toContainText("Ready");
    await expect(focusPanel).toContainText("Done today");

    // Today: real time entries against the daily goal.
    await backToShelf();
    await shelfRow("Today").click();
    const todayPanel = notch.locator("app-today-panel");
    await expect(todayPanel).toBeVisible();
    await expect(todayPanel).toContainText("Today");
    await expect(todayPanel).toContainText("4h");
    await expect(todayPanel).toContainText("Goal 8h");
    await expect(todayPanel).toContainText("50%");
    await expect(todayPanel).toContainText("Entries");

    // Scratchpad: autosaves to the store, then clears with confirmation.
    await backToShelf();
    await shelfRow("Scratchpad").click();
    const scratchPanel = notch.locator("app-scratchpad-panel");
    const note = scratchPanel.getByRole("textbox", { name: "Scratchpad note" });
    await expect(scratchPanel).toBeVisible();
    await note.fill("Deep work note");
    await expect
      .poll(
        async () => {
          const stored = await storedSetting(main, "scratchpadNote");
          return stored as unknown as string;
        },
        { timeout: 10000 },
      )
      .toBe("Deep work note");
    await expect(scratchPanel).toContainText("Saved");
    await scratchPanel.getByRole("button", { name: "Clear" }).click();
    await expect(scratchPanel).toContainText("Clear this note?");
    await scratchPanel
      .getByRole("button", { name: "Clear", exact: true })
      .last()
      .click();
    await expect(note).toHaveValue("");

    // Breaks: snooze, pause, resume.
    await backToShelf();
    await shelfRow("Breaks").click();
    const breaksPanel = notch.locator("app-breaks-panel");
    await expect(breaksPanel).toBeVisible();
    await expect(breaksPanel).toContainText("Break due");
    await breaksPanel.getByRole("button", { name: "Snooze 5m" }).click();
    await expect(breaksPanel).toContainText("Snoozed");
    await breaksPanel.getByRole("button", { name: "Pause" }).click();
    await expect(breaksPanel).toContainText("Paused");
    await breaksPanel.getByRole("button", { name: "Resume" }).click();
    await expect(breaksPanel).toContainText("Next break");

    // Week: seven day bars against the 5-workday target.
    await backToShelf();
    await shelfRow("Week").click();
    const weekPanel = notch.locator("app-week-panel");
    await expect(weekPanel).toBeVisible();
    await expect(weekPanel).toContainText("4h");
    await expect(weekPanel).toContainText("of 40h target");
    await expect(weekPanel).toContainText("5 workdays");
    await expect(weekPanel.locator("div[title]")).toHaveCount(7);

    // Pinned Issues: pin a local issue and start/stop its timer.
    await backToShelf();
    await shelfRow("Pinned Issues").click();
    const pinnedPanel = notch.locator("app-pinned-panel");
    await expect(pinnedPanel).toBeVisible();
    await expect(pinnedPanel).toContainText("Pin up to three local issues");
    await pinnedPanel.getByRole("button", { name: "Pin an issue" }).click();
    await expect
      .poll(
        () =>
          pinnedPanel
            .getByRole("button", { name: /Marketplace validation task/ })
            .count(),
        { timeout: 10000 },
      )
      .toBeGreaterThan(0);
    await pinnedPanel
      .getByRole("button", { name: /Marketplace validation task/ })
      .click();
    await expect(pinnedPanel).toContainText("VAL-1");
    await pinnedPanel
      .getByRole("button", {
        name: "Start timer for Marketplace validation task",
      })
      .click();
    await expect(
      pinnedPanel.getByRole("button", {
        name: "Stop timer for Marketplace validation task",
      }),
    ).toBeVisible({ timeout: 10000 });
    await pinnedPanel
      .getByRole("button", {
        name: "Stop timer for Marketplace validation task",
      })
      .click();
    await expect(
      pinnedPanel.getByRole("button", {
        name: "Start timer for Marketplace validation task",
      }),
    ).toBeVisible({ timeout: 10000 });
  });
});

test.describe("accent packs", () => {
  let session: Session;

  test.beforeEach(async () => {
    session = await launchSession();
  });

  test.afterEach(async () => {
    await closeSession(session);
  });

  test("Apply changes the main and notch windows and persists after relaunch", async () => {
    let { app, page } = session;
    await seedSettings(page, { themePreference: "light" });
    await openMarketplace(page);

    await page.getByRole("button", { name: "Appearance", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Appearance", level: 1 }),
    ).toBeVisible();
    await expect(page.locator("#mp-accent-grid article")).toHaveCount(6);

    const emerald = page
      .locator("#mp-accent-grid article")
      .filter({ hasText: "Emerald" });
    await emerald.getByRole("button", { name: "Apply", exact: true }).click();
    await expect(
      emerald.getByRole("button", { name: "Applied" }),
    ).toBeDisabled();

    const rootPrimary = () => cssVariable(page.locator("app-root"), "--primary");
    await expect.poll(rootPrimary).toBe("160 84% 32%");

    const notch = await openNotch(app, page);
    await expect
      .poll(() => cssVariable(notch.locator("app-notch-timer"), "--primary"))
      .toBe("160 84% 32%");

    await expect
      .poll(async () => {
        const stored = await storedSetting(page, "app");
        return stored?.["accentPack"];
      })
      .toBe("emerald");

    // Relaunch on the same userData directory: the accent is restored.
    session = await relaunchSession(session);
    page = session.page;
    await openMarketplace(page);
    await page.getByRole("button", { name: "Appearance", exact: true }).click();
    const restoredEmerald = page
      .locator("#mp-accent-grid article")
      .filter({ hasText: "Emerald" });
    await expect(
      restoredEmerald.getByRole("button", { name: "Applied" }),
    ).toBeDisabled();
    await expect.poll(() => cssVariable(page.locator("app-root"), "--primary")).toBe(
      "160 84% 32%",
    );
  });

  test("dark theme uses the promised AA indigo and applies the pack in every window", async () => {
    const { app, page } = session;
    const primaryOn = (locator: Locator) => cssVariable(locator, "--primary");

    await seedSettings(page, { themePreference: "dark", accentPack: "indigo" });
    // Promise §6: dark Indigo is 64% (not 68%) so primary-button text meets AA.
    expect
      .soft(await primaryOn(page.locator("app-root")))
      .toBe("243 82% 64%");

    await page.evaluate(async () => {
      const api = window.electronAPI!;
      const stored = (await api.store.get("app")) as Record<string, unknown>;
      await api.store.set("app", { ...stored, accentPack: "emerald" });
    });
    await page.reload();
    await page.waitForSelector("app-root");

    expect
      .soft(await primaryOn(page.locator("app-root")))
      .toBe("160 70% 46%");

    const notch = await openNotch(app, page);
    expect
      .soft(await primaryOn(notch.locator("app-notch-timer")))
      .toBe("160 70% 46%");
  });
});
