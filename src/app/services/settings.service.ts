import { Injectable, inject, signal, computed, DestroyRef } from '@angular/core';
import { IpcService } from './ipc.service';
import {
  normalizeRecurringWorklogs,
  type RecurringWorklogRule,
} from '../models/recurring-worklog';

export type ThemePreference = 'light' | 'dark' | 'system';
export type TimerMode = 'draggable' | 'notch';
export type DropletConfigValue = string | number | boolean;

export interface AppSettings {
  themePreference: ThemePreference;
  autoStartTimer: boolean;
  roundTo15Min: boolean;
  idleThresholdMinutes: number;
  timerMode: TimerMode;
  autoUpdate: boolean;
  /** Auto-hide the notch window so it only shows when the mouse approaches
   *  the top of the screen (remote-desktop-taskbar style). Notch mode only. */
  autoHideNotch: boolean;
  /** Display the notch should appear on when multiple monitors are in use.
   *  null = auto: follow the main window's display (fallback: primary). */
  notchDisplayId: number | null;
  /** Default hours logged per workday when filling a vacation range on a
   *  Jira "verlof" ticket from /vacation. */
  defaultVacationHours: number;
  /** Target tracked hours per workday, used for the dashboard daily goal and
   *  the week overview bars. */
  dailyGoalHours: number;
  /** Optional remembered Jira key (e.g. `VERL-12`) that prefills the issue
   *  picker on /vacation. Null = no remembered ticket (user picks each time). */
  defaultVacationIssueKey: string | null;
  /** Weekly recurring-worklog templates (e.g. parental leave every Friday),
   *  materialised into time entries by RecurringWorklogService. Managed from
   *  the /recurring page; stored here alongside the other user preferences. */
  recurringWorklogs: RecurringWorklogRule[];
  /** Installed droplet map (id → installed). True = installed, including
   *  add-ons that are installed but hidden from the notch. Missing = default. */
  droplets: Record<string, boolean>;
  /** Whether an installed add-on appears in the notch. Missing = true. */
  dropletEnabled: Record<string, boolean>;
  /** Installed non-built-in droplet ids in notch order. */
  dropletOrder: string[];
  /** Per-droplet config values, keyed by droplet id then config key. */
  dropletConfig: Record<string, Record<string, DropletConfigValue>>;
  /** Active accent pack id. Unknown ids fall back to indigo at read time. */
  accentPack: string;
}

export const DEFAULT_ACCENT_PACK = 'indigo';

/** Fresh defaults. Returns new objects so callers can never mutate a shared
 *  settings template, which would leak between windows and between loads. */
export function createDefaultSettings(): AppSettings {
  return {
    themePreference: 'system',
    autoStartTimer: true,
    roundTo15Min: false,
    idleThresholdMinutes: 5,
    timerMode: 'draggable',
    autoUpdate: true,
    autoHideNotch: false,
    notchDisplayId: null,
    defaultVacationHours: 8,
    dailyGoalHours: 8,
    defaultVacationIssueKey: null,
    recurringWorklogs: [],
    droplets: {},
    dropletEnabled: {},
    dropletOrder: [],
    dropletConfig: {},
    accentPack: DEFAULT_ACCENT_PACK,
  };
}

const THEME_PREFERENCES: readonly ThemePreference[] = ['light', 'dark', 'system'];
const TIMER_MODES: readonly TimerMode[] = ['draggable', 'notch'];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isConfigValue(value: unknown): value is DropletConfigValue {
  return (
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  for (const entry of value) {
    if (typeof entry === 'string' && entry.length > 0) seen.add(entry);
  }
  return [...seen];
}

/**
 * Merge stored settings over the defaults, validating every field. Old settings
 * objects (before dropletEnabled / dropletOrder / dropletConfig / accentPack
 * existed) keep their `droplets` map exactly and simply receive the new
 * defaults. A missing `dropletEnabled[id]` means active, so existing installs
 * behave exactly as before.
 */
export function mergeStoredSettings(
  stored: Record<string, unknown> | null | undefined,
  base: AppSettings = createDefaultSettings(),
): AppSettings {
  const source = isPlainObject(stored) ? stored : {};
  const pickBoolean = (key: keyof AppSettings): boolean =>
    typeof source[key] === 'boolean' ? (source[key] as boolean) : (base[key] as boolean);
  const pickNumber = (key: keyof AppSettings): number => {
    const value = source[key];
    return typeof value === 'number' && Number.isFinite(value) ? value : (base[key] as number);
  };

  const theme = source['themePreference'];
  const timerMode = source['timerMode'];
  const notchDisplayId = source['notchDisplayId'];
  const vacationKey = source['defaultVacationIssueKey'];

  const droplets: Record<string, boolean> = {};
  if (isPlainObject(source['droplets'])) {
    for (const [id, enabled] of Object.entries(source['droplets'])) {
      if (typeof enabled === 'boolean') droplets[id] = enabled;
    }
  }

  const dropletEnabled: Record<string, boolean> = {};
  if (isPlainObject(source['dropletEnabled'])) {
    for (const [id, enabled] of Object.entries(source['dropletEnabled'])) {
      if (typeof enabled === 'boolean') dropletEnabled[id] = enabled;
    }
  }

  const dropletConfig: Record<string, Record<string, DropletConfigValue>> = {};
  if (isPlainObject(source['dropletConfig'])) {
    for (const [dropletId, values] of Object.entries(source['dropletConfig'])) {
      if (!isPlainObject(values)) continue;
      const clean: Record<string, DropletConfigValue> = {};
      for (const [key, value] of Object.entries(values)) {
        if (isConfigValue(value)) clean[key] = value;
      }
      dropletConfig[dropletId] = clean;
    }
  }

  return {
    themePreference: THEME_PREFERENCES.includes(theme as ThemePreference)
      ? (theme as ThemePreference)
      : base.themePreference,
    autoStartTimer: pickBoolean('autoStartTimer'),
    roundTo15Min: pickBoolean('roundTo15Min'),
    idleThresholdMinutes: pickNumber('idleThresholdMinutes'),
    timerMode: TIMER_MODES.includes(timerMode as TimerMode)
      ? (timerMode as TimerMode)
      : base.timerMode,
    autoUpdate: pickBoolean('autoUpdate'),
    autoHideNotch: pickBoolean('autoHideNotch'),
    notchDisplayId:
      notchDisplayId === null || (typeof notchDisplayId === 'number' && Number.isFinite(notchDisplayId))
        ? (notchDisplayId as number | null)
        : base.notchDisplayId,
    defaultVacationHours: pickNumber('defaultVacationHours'),
    dailyGoalHours: pickNumber('dailyGoalHours'),
    defaultVacationIssueKey:
      vacationKey === null || typeof vacationKey === 'string'
        ? vacationKey
        : base.defaultVacationIssueKey,
    // Older settings objects predate recurring worklogs and simply get [].
    recurringWorklogs: normalizeRecurringWorklogs(source['recurringWorklogs']),
    droplets,
    dropletEnabled,
    dropletOrder: stringArray(source['dropletOrder']),
    dropletConfig,
    accentPack:
      typeof source['accentPack'] === 'string' && source['accentPack'].length > 0
        ? source['accentPack']
        : base.accentPack,
  };
}

@Injectable({ providedIn: 'root' })
export class SettingsService {
  private ipc = inject(IpcService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly systemThemeQuery =
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null;

  private readonly _systemDark = signal(this.systemThemeQuery?.matches ?? false);
  /** Live OS dark-mode preference; updates when the user changes it. */
  readonly systemDark = this._systemDark.asReadonly();

  private readonly _settings = signal<AppSettings>(createDefaultSettings());

  readonly settings = this._settings.asReadonly();

  /** Set when an optimistic settings save failed and was rolled back. */
  readonly saveError = signal<string | null>(null);

  readonly resolvedTheme = computed<'light' | 'dark'>(() => {
    const pref = this._settings().themePreference;
    if (pref === 'light' || pref === 'dark') return pref;
    return this._systemDark() ? 'dark' : 'light';
  });

  constructor() {
    const query = this.systemThemeQuery;
    if (query) {
      const onChange = (event: MediaQueryListEvent): void => {
        this._systemDark.set(event.matches);
      };
      query.addEventListener('change', onChange);
      this.destroyRef.onDestroy(() => query.removeEventListener('change', onChange));
    }
    this.load();
  }

  async load(): Promise<void> {
    try {
      const stored = await this.ipc.getSettings();
      if (stored && Object.keys(stored).length > 0) {
        // Merge over fresh defaults: every setting the store does not contain
        // (including new ones from a later app version) gets its default while
        // stored values, including the existing `droplets` map, are preserved.
        this._settings.set(mergeStoredSettings(stored));
      }
    } catch (err) {
      console.error('Failed to load settings', err);
    }
  }

  async update(partial: Partial<AppSettings>): Promise<void> {
    // Never persist `undefined`: a partial update with an explicit undefined
    // must keep the current value instead of erasing it.
    const cleaned: Partial<AppSettings> = {};
    for (const [key, value] of Object.entries(partial)) {
      if (value !== undefined) {
        (cleaned as Record<string, unknown>)[key] = value;
      }
    }
    const previous = this._settings();
    const previousMode = previous.timerMode;
    this.saveError.set(null);
    this._settings.update((s) => ({ ...s, ...cleaned }));
    try {
      await this.ipc.setSettings('app', { ...this._settings() });
    } catch (err) {
      console.error('Failed to save settings', err);
      // Optimistic updates must not lie about persisted state: roll back the
      // in-memory object and let the settings page surface a small error.
      this._settings.set(previous);
      this.saveError.set('Could not save settings. Your change was reverted.');
      return;
    }
    // If the timerMode setting changed, propagate it to the currently-open
    // timer window. No-op in the main process if window is closed, so
    // toggling the setting alone won't pop the overlay. We isolate this in
    // its own try/catch so a window-sync failure doesn't masquerade as a
    // settings-save failure in the user's logs.
    if (
      partial.timerMode !== undefined &&
      partial.timerMode !== previousMode
    ) {
      try {
        await this.ipc.applyTimerMode(this._settings().timerMode);
      } catch (err) {
        console.error('Failed to apply timer mode to open window', err);
      }
    }
    // Propagate the auto-hide preference to the main process. Safe to call
    // even if the notch window isn't open — main process just stores the flag.
    if (partial.autoHideNotch !== undefined) {
      try {
        await this.ipc.applyNotchAutoHide(this._settings().autoHideNotch);
      } catch (err) {
        console.error('Failed to apply notch auto-hide to main process', err);
      }
    }
    // Propagate the chosen display to the main process (moves the live notch
    // window if one is open; otherwise stored for the next creation).
    if (partial.notchDisplayId !== undefined) {
      try {
        await this.ipc.applyNotchDisplay(this._settings().notchDisplayId);
      } catch (err) {
        console.error('Failed to apply notch display to main process', err);
      }
    }
  }

  toggleDarkMode(): void {
    const current = this._settings().themePreference;
    const next: ThemePreference =
      current === 'dark' ? 'light' : current === 'light' ? 'system' : 'dark';
    this.update({ themePreference: next });
  }

  toggleAutoStart(): void {
    this.update({ autoStartTimer: !this._settings().autoStartTimer });
  }

  applyTheme(theme: 'light' | 'dark'): void {
    document.documentElement.classList.remove('light', 'dark');
    document.documentElement.classList.add(theme);
  }
}
