import { Injectable, Signal, computed, inject } from '@angular/core';
import {
  SettingsService,
  type DropletConfigValue,
} from '../services/settings.service';

export type DropletCategory =
  | 'Productivity'
  | 'Focus'
  | 'Planning'
  | 'AI'
  | 'Media'
  | 'Wellbeing';

export type DropletPreview =
  | 'timer'
  | 'media'
  | 'agents'
  | 'focus'
  | 'today'
  | 'scratchpad'
  | 'breaks'
  | 'week'
  | 'pinned';

export type ConfigField =
  | { key: string; label: string; help?: string; type: 'toggle'; default: boolean }
  | {
      key: string;
      label: string;
      help?: string;
      type: 'number';
      default: number;
      min: number;
      max: number;
      step: number;
      unit: string;
    }
  | {
      key: string;
      label: string;
      help?: string;
      type: 'select';
      default: string;
      options: readonly { value: string; label: string }[];
    };

export interface DropletDef {
  id: string;
  name: string;
  tagline: string;
  description: string;
  category: DropletCategory;
  builtin: boolean;
  defaultEnabled: boolean;
  version: string;
  releaseNote: string;
  features: readonly string[];
  permissions: readonly string[];
  config: readonly ConfigField[];
  preview: DropletPreview;
  /** ISO date, used only for the Recently added sort. */
  addedAt: string;
  featured?: boolean;
}

export interface AccentPalette {
  /** HSL channels only, e.g. '243 75% 59%'. */
  primary: string;
  primaryForeground: string;
  accent: string;
  accentForeground: string;
  ring: string;
}

export interface AccentPackDef {
  id: string;
  name: string;
  description: string;
  /** CSS colours for swatches. */
  swatch: { light: string; dark: string };
  light: AccentPalette;
  dark: AccentPalette;
}

export type DropletSort = 'featured' | 'name' | 'recent';

export interface DropletFilterOptions {
  query: string;
  category: DropletCategory | 'All';
  installedOnly: boolean;
  sort: DropletSort;
}

export const DEFAULT_ACCENT_ID = 'indigo';

export const DROPLET_CATEGORIES: readonly DropletCategory[] = [
  'Productivity',
  'Focus',
  'Planning',
  'AI',
  'Media',
  'Wellbeing',
];

const TIMER_PERMISSIONS = ['Reads your local issues and time entries'] as const;

/**
 * Catalog order is also the fallback notch order: the order shown here is used
 * for "Featured" sorting, for appending newly installed add-ons, and as the
 * stable tie-breaker for every other sort.
 */
export const DROPLETS: readonly DropletDef[] = [
  {
    id: 'timer',
    name: 'Timer',
    tagline: 'Track time from the notch',
    description: 'Start, stop and switch your time tracking right from the notch.',
    category: 'Productivity',
    builtin: true,
    defaultEnabled: true,
    version: '1.0.0',
    releaseNote: 'Core add-on, always available.',
    features: [
      'Search issues and start a timer',
      'Live elapsed time',
      'Stop with a note',
    ],
    permissions: TIMER_PERMISSIONS,
    config: [],
    preview: 'timer',
    addedAt: '2025-01-01',
    featured: false,
  },
  {
    id: 'media',
    name: 'Media',
    tagline: 'Now playing in your notch',
    description:
      'Now playing and controls for Spotify, your browser and other players.',
    category: 'Media',
    builtin: false,
    defaultEnabled: false,
    version: '1.0.0',
    releaseNote: 'Included with ChronoFlow 0.1.19.',
    features: [
      'Cover art, title and artist',
      'Play, pause, previous and next',
      'Works with any player Windows reports',
    ],
    permissions: [
      'Reads Windows media session metadata',
      'Sends playback controls to the active player',
    ],
    config: [],
    preview: 'media',
    addedAt: '2026-10-01',
    featured: false,
  },
  {
    id: 'agents',
    name: 'Agents',
    tagline: 'Live Claude Code & Codex progress',
    description:
      'See live Claude Code and Codex progress in your notch: the current tool call, the file being edited and the lines changed, plus your 5-hour and weekly plan limits.',
    category: 'AI',
    builtin: false,
    defaultEnabled: false,
    version: '1.1.0',
    releaseNote: 'Adds Claude Code usage rings and live sessions.',
    features: [
      'Live coding agent sessions with per-tool activity',
      'Claude Code and Codex CLI usage limits (5-hour and weekly)',
      'Current file, tool call and lines changed',
      'Small notch pill and expanded card',
      'Fully local, reads only your own agent session logs',
    ],
    permissions: [
      'Reads local Claude Code and Codex session logs',
      'Reads local usage files',
    ],
    config: [],
    preview: 'agents',
    addedAt: '2026-10-15',
    featured: false,
  },
  {
    id: 'focus',
    name: 'Focus',
    tagline: 'Protect a block of deep work',
    description:
      'A focus timer that lives in the notch. Run a session, take a short break, and keep count of the deep-work blocks you finish today.',
    category: 'Focus',
    builtin: false,
    defaultEnabled: false,
    version: '1.0.0',
    releaseNote: 'First release.',
    features: [
      'Adjustable focus and break lengths',
      'Countdown in the notch while a session runs',
      'Start, pause and reset from the panel',
      'Completed sessions for today',
      'Optional desktop notification when a session ends',
    ],
    permissions: [
      'Stores its timer state locally',
      'Shows desktop notifications only when you enable them',
    ],
    config: [
      {
        key: 'focusLength',
        label: 'Focus length',
        help: 'How long one deep-work block lasts.',
        type: 'number',
        default: 25,
        min: 5,
        max: 120,
        step: 5,
        unit: 'min',
      },
      {
        key: 'breakLength',
        label: 'Break length',
        help: 'How long the break between blocks lasts.',
        type: 'number',
        default: 5,
        min: 1,
        max: 30,
        step: 1,
        unit: 'min',
      },
      {
        key: 'notify',
        label: 'Desktop notifications',
        help: 'Desktop notification when a focus block ends.',
        type: 'toggle',
        default: true,
      },
    ],
    preview: 'focus',
    addedAt: '2026-11-26',
    featured: true,
  },
  {
    id: 'today',
    name: 'Today',
    tagline: "See today's progress at a glance",
    description:
      "Tracks today's hours against your daily goal, with a progress ring and the time you have left to log.",
    category: 'Planning',
    builtin: false,
    defaultEnabled: false,
    version: '1.0.0',
    releaseNote: 'First release.',
    features: [
      "Today's tracked time and goal",
      'Live update while a timer runs',
      'Remaining hours at a glance',
      'Opens from the notch shelf',
    ],
    permissions: ['Reads your local time entries and daily goal'],
    config: [],
    preview: 'today',
    addedAt: '2026-11-26',
    featured: false,
  },
  {
    id: 'scratchpad',
    name: 'Scratchpad',
    tagline: 'A note that stays in reach',
    description:
      'One autosaving scratchpad for the thought you need to keep while you work. It survives restarts and never leaves your machine.',
    category: 'Productivity',
    builtin: false,
    defaultEnabled: false,
    version: '1.0.0',
    releaseNote: 'First release.',
    features: [
      'Autosaves as you type',
      'Copy the whole note',
      'Clear with optional confirmation',
      'Survives app restarts',
    ],
    permissions: ['Stores the note in your local settings'],
    config: [
      {
        key: 'confirmClear',
        label: 'Confirm before clearing',
        help: 'Ask before clearing the note.',
        type: 'toggle',
        default: true,
      },
    ],
    preview: 'scratchpad',
    addedAt: '2026-11-26',
    featured: false,
  },
  {
    id: 'breaks',
    name: 'Breaks',
    tagline: 'Stand up before your back complains',
    description:
      'Reminds you to stand or drink water on a rhythm that fits your day. Snooze when you are in flow, pause when you are away.',
    category: 'Wellbeing',
    builtin: false,
    defaultEnabled: false,
    version: '1.0.0',
    releaseNote: 'First release.',
    features: [
      'Configurable reminder interval',
      'Stand, hydrate or both',
      'Snooze for five minutes',
      'Completed breaks today',
      'Optional desktop notification',
    ],
    permissions: [
      'Stores reminder state locally',
      'Shows desktop notifications only when you enable them',
    ],
    config: [
      {
        key: 'interval',
        label: 'Reminder interval',
        help: 'How often to take a break.',
        type: 'number',
        default: 45,
        min: 15,
        max: 120,
        step: 5,
        unit: 'min',
      },
      {
        key: 'kind',
        label: 'Break type',
        help: 'What the reminder should nudge you to do.',
        type: 'select',
        default: 'both',
        options: [
          { value: 'stand', label: 'Stand up' },
          { value: 'hydrate', label: 'Drink water' },
          { value: 'both', label: 'Both' },
        ],
      },
      {
        key: 'notify',
        label: 'Desktop notifications',
        help: 'Desktop notification when a break is due.',
        type: 'toggle',
        default: true,
      },
    ],
    preview: 'breaks',
    addedAt: '2026-11-26',
    featured: false,
  },
  {
    id: 'week',
    name: 'Week',
    tagline: 'Know where the week stands',
    description:
      "This week's tracked hours against your target, with a bar for each day and the hours still left to log.",
    category: 'Planning',
    builtin: false,
    defaultEnabled: false,
    version: '1.0.0',
    releaseNote: 'First release.',
    features: [
      'Seven day bars for the current week',
      'Week total against a configurable target',
      'Remaining hours',
      'Updates while you track',
    ],
    permissions: ['Reads your local time entries and daily goal'],
    config: [
      {
        key: 'workdays',
        label: 'Workdays per week',
        help: 'Used to work out your weekly target.',
        type: 'number',
        default: 5,
        min: 1,
        max: 7,
        step: 1,
        unit: 'days',
      },
    ],
    preview: 'week',
    addedAt: '2026-11-26',
    featured: false,
  },
  {
    id: 'pinned',
    name: 'Pinned Issues',
    tagline: 'Your three tasks, one click away',
    description:
      'Pin up to three local issues and start or stop their timers without leaving the notch.',
    category: 'Productivity',
    builtin: false,
    defaultEnabled: false,
    version: '1.0.0',
    releaseNote: 'First release.',
    features: [
      'Pin up to three local issues',
      'Start and stop tracking from the panel',
      'Shows project colour and issue key',
      'Follows your existing time entries',
    ],
    permissions: ['Reads your local issues', 'Starts and stops your timer'],
    config: [],
    preview: 'pinned',
    addedAt: '2026-11-26',
    featured: false,
  },
];

const INDIGO_SWATCH =
  'linear-gradient(135deg, hsl(243 75% 59%), hsl(243 82% 64%))';
const EMERALD_SWATCH =
  'linear-gradient(135deg, hsl(160 84% 32%), hsl(160 70% 46%))';
const AMBER_SWATCH =
  'linear-gradient(135deg, hsl(38 92% 45%), hsl(38 92% 55%))';
const ROSE_SWATCH =
  'linear-gradient(135deg, hsl(347 77% 45%), hsl(347 77% 52%))';
const OCEAN_SWATCH =
  'linear-gradient(135deg, hsl(199 89% 36%), hsl(199 89% 50%))';
const ORCHID_SWATCH =
  'linear-gradient(135deg, hsl(262 83% 55%), hsl(262 83% 62%))';

export const ACCENT_PACKS: readonly AccentPackDef[] = [
  {
    id: 'indigo',
    name: 'Indigo',
    description: 'The original ChronoFlow indigo.',
    swatch: { light: INDIGO_SWATCH, dark: INDIGO_SWATCH },
    light: {
      primary: '243 75% 59%',
      primaryForeground: '0 0% 100%',
      accent: '243 75% 59%',
      accentForeground: '0 0% 100%',
      ring: '243 75% 59%',
    },
    dark: {
      primary: '243 82% 64%',
      primaryForeground: '0 0% 100%',
      accent: '243 82% 64%',
      accentForeground: '0 0% 100%',
      ring: '243 82% 64%',
    },
  },
  {
    id: 'emerald',
    name: 'Emerald',
    description: 'A calm green with a crisp dark label.',
    swatch: { light: EMERALD_SWATCH, dark: EMERALD_SWATCH },
    light: {
      primary: '160 84% 32%',
      primaryForeground: '230 30% 9%',
      accent: '160 84% 32%',
      accentForeground: '230 30% 9%',
      ring: '160 84% 32%',
    },
    dark: {
      primary: '160 70% 46%',
      primaryForeground: '230 30% 9%',
      accent: '160 70% 46%',
      accentForeground: '230 30% 9%',
      ring: '160 70% 46%',
    },
  },
  {
    id: 'amber',
    name: 'Amber',
    description: 'Warm amber with a dark label for contrast.',
    swatch: { light: AMBER_SWATCH, dark: AMBER_SWATCH },
    light: {
      primary: '38 92% 45%',
      primaryForeground: '230 30% 9%',
      accent: '38 92% 45%',
      accentForeground: '230 30% 9%',
      ring: '38 92% 45%',
    },
    dark: {
      primary: '38 92% 55%',
      primaryForeground: '230 30% 9%',
      accent: '38 92% 55%',
      accentForeground: '230 30% 9%',
      ring: '38 92% 55%',
    },
  },
  {
    id: 'rose',
    name: 'Rose',
    description: 'A confident rose for a warmer workspace.',
    swatch: { light: ROSE_SWATCH, dark: ROSE_SWATCH },
    light: {
      primary: '347 77% 45%',
      primaryForeground: '0 0% 100%',
      accent: '347 77% 45%',
      accentForeground: '0 0% 100%',
      ring: '347 77% 45%',
    },
    dark: {
      primary: '347 77% 52%',
      primaryForeground: '0 0% 100%',
      accent: '347 77% 52%',
      accentForeground: '0 0% 100%',
      ring: '347 77% 52%',
    },
  },
  {
    id: 'ocean',
    name: 'Ocean',
    description: 'Cool cyan that reads clearly on dark surfaces.',
    swatch: { light: OCEAN_SWATCH, dark: OCEAN_SWATCH },
    light: {
      primary: '199 89% 36%',
      primaryForeground: '0 0% 100%',
      accent: '199 89% 36%',
      accentForeground: '0 0% 100%',
      ring: '199 89% 36%',
    },
    dark: {
      primary: '199 89% 50%',
      primaryForeground: '230 30% 9%',
      accent: '199 89% 50%',
      accentForeground: '230 30% 9%',
      ring: '199 89% 50%',
    },
  },
  {
    id: 'orchid',
    name: 'Orchid',
    description: 'A soft violet with a bright edge.',
    swatch: { light: ORCHID_SWATCH, dark: ORCHID_SWATCH },
    light: {
      primary: '262 83% 55%',
      primaryForeground: '0 0% 100%',
      accent: '262 83% 55%',
      accentForeground: '0 0% 100%',
      ring: '262 83% 55%',
    },
    dark: {
      primary: '262 83% 62%',
      primaryForeground: '0 0% 100%',
      accent: '262 83% 62%',
      accentForeground: '0 0% 100%',
      ring: '262 83% 62%',
    },
  },
];

const DROPLET_BY_ID = new Map(DROPLETS.map((droplet) => [droplet.id, droplet]));
const ACCENT_BY_ID = new Map(ACCENT_PACKS.map((pack) => [pack.id, pack]));

/**
 * Resolve the persisted order into the order the notch should render:
 * unknown ids are dropped, duplicates and excluded add-ons are skipped, and
 * included add-ons missing from the stored order are appended in catalog
 * order. `included` is `isInstalled` for the installed order and `isEnabled`
 * for the active notch order.
 */
export function resolveDropletOrder(
  defs: readonly DropletDef[],
  included: (id: string) => boolean,
  storedOrder: readonly string[],
): string[] {
  const includedIds = new Set(
    defs.filter((def) => !def.builtin && included(def.id)).map((def) => def.id),
  );
  const result: string[] = [];
  for (const id of storedOrder) {
    if (includedIds.has(id) && !result.includes(id)) result.push(id);
  }
  for (const def of defs) {
    if (includedIds.has(def.id) && !result.includes(def.id)) result.push(def.id);
  }
  return result;
}

/** Validate a stored config value against its schema field. */
export function resolveConfigValue(
  field: ConfigField,
  raw: unknown,
): DropletConfigValue {
  switch (field.type) {
    case 'toggle':
      return typeof raw === 'boolean' ? raw : field.default;
    case 'number':
      return typeof raw === 'number' &&
        Number.isFinite(raw) &&
        raw >= field.min &&
        raw <= field.max
        ? raw
        : field.default;
    case 'select':
      return typeof raw === 'string' &&
        field.options.some((option) => option.value === raw)
        ? raw
        : field.default;
  }
}

/** Read-time accent fallback: an unknown id resolves to Indigo. */
export function resolveAccentPack(
  packs: readonly AccentPackDef[],
  id: string,
): AccentPackDef {
  return (
    packs.find((pack) => pack.id === id) ??
    packs.find((pack) => pack.id === DEFAULT_ACCENT_ID) ??
    packs[0]
  );
}

function matchesQuery(def: DropletDef, terms: readonly string[]): boolean {
  if (terms.length === 0) return true;
  const haystack = [
    def.name,
    def.tagline,
    def.description,
    def.category,
    ...def.features,
  ]
    .join(' ')
    .toLocaleLowerCase();
  return terms.every((term) => haystack.includes(term));
}

/**
 * Search, category and install filtering plus the three catalog sorts. The
 * catalog index is always the tie-breaker, so results are deterministic.
 */
export function filterDropletCatalog(
  defs: readonly DropletDef[],
  options: DropletFilterOptions,
  isInstalled: (id: string) => boolean,
): DropletDef[] {
  const terms = options.query
    .toLocaleLowerCase()
    .split(/\s+/)
    .filter((term) => term.length > 0);

  const rows = defs
    .map((def, index) => ({ def, index }))
    .filter(({ def }) => {
      if (!matchesQuery(def, terms)) return false;
      if (options.category !== 'All' && def.category !== options.category) return false;
      // installedOnly reflects installation, not the notch switch: an
      // installed-but-hidden add-on is still installed.
      if (options.installedOnly && !isInstalled(def.id)) return false;
      return true;
    });

  const catalogRanks = new Map(defs.map((def, index) => [def.id, index]));
  rows.sort((a, b) => {
    switch (options.sort) {
      case 'name': {
        const byName = a.def.name.localeCompare(b.def.name, undefined, {
          sensitivity: 'base',
        });
        return byName !== 0
          ? byName
          : (catalogRanks.get(a.def.id) ?? 0) - (catalogRanks.get(b.def.id) ?? 0);
      }
      case 'recent': {
        const aDate = Date.parse(a.def.addedAt) || 0;
        const bDate = Date.parse(b.def.addedAt) || 0;
        return bDate !== aDate
          ? bDate - aDate
          : (catalogRanks.get(a.def.id) ?? 0) - (catalogRanks.get(b.def.id) ?? 0);
      }
      case 'featured':
      default: {
        const aFeatured = a.def.featured === true ? 1 : 0;
        const bFeatured = b.def.featured === true ? 1 : 0;
        return aFeatured !== bFeatured
          ? bFeatured - aFeatured
          : (catalogRanks.get(a.def.id) ?? 0) - (catalogRanks.get(b.def.id) ?? 0);
      }
    }
  });

  return rows.map(({ def }) => def);
}

@Injectable({ providedIn: 'root' })
export class DropletRegistryService {
  private settings = inject(SettingsService);

  readonly all: readonly DropletDef[] = DROPLETS;
  readonly accents: readonly AccentPackDef[] = ACCENT_PACKS;
  readonly categories: readonly DropletCategory[] = DROPLET_CATEGORIES;

  readonly installed: Signal<DropletDef[]> = computed(() =>
    // Installation, including add-ons installed but hidden from the notch.
    this.all.filter((def) => this.isInstalled(def.id)),
  );

  readonly installedManageable: Signal<DropletDef[]> = computed(() =>
    this.installed().filter((def) => !def.builtin),
  );

  readonly active: Signal<DropletDef[]> = computed(() =>
    // Installed and switched into the notch. The built-in Timer is always on.
    this.all.filter((def) => this.isEnabled(def.id)),
  );

  readonly installedCount: Signal<number> = computed(
    () => this.installedManageable().length,
  );

  readonly installedOrder: Signal<string[]> = computed(() =>
    resolveDropletOrder(
      this.all,
      (id) => this.isInstalled(id),
      this.settings.settings().dropletOrder,
    ),
  );

  readonly order: Signal<string[]> = computed(() =>
    // Active manageable ids in installed order: what the notch renders.
    resolveDropletOrder(
      this.all,
      (id) => this.isEnabled(id),
      this.settings.settings().dropletOrder,
    ),
  );

  readonly activeAccent: Signal<AccentPackDef> = computed(() =>
    resolveAccentPack(this.accents, this.settings.settings().accentPack),
  );

  isInstalled(id: string): boolean {
    const def = DROPLET_BY_ID.get(id);
    if (!def) return false;
    if (def.builtin) return true;
    return this.settings.settings().droplets?.[id] ?? def.defaultEnabled;
  }

  isEnabled(id: string): boolean {
    const def = DROPLET_BY_ID.get(id);
    if (!def) return false;
    if (def.builtin) return true;
    return (
      this.isInstalled(id) &&
      (this.settings.settings().dropletEnabled?.[id] ?? true)
    );
  }

  install(id: string): void {
    const def = DROPLET_BY_ID.get(id);
    if (!def || def.builtin) return;

    const settings = this.settings.settings();
    const installedOrder = this.installedOrder();
    const nextOrder = installedOrder.includes(id)
      ? installedOrder
      : [...installedOrder, id];
    const alreadyInstalled = this.isInstalled(id);
    const alreadyActive = this.isEnabled(id);
    if (alreadyInstalled && alreadyActive) return;

    void this.settings.update({
      droplets: { ...settings.droplets, [id]: true },
      dropletEnabled: { ...settings.dropletEnabled, [id]: true },
      dropletOrder: nextOrder,
    });
  }

  uninstall(id: string): void {
    const def = DROPLET_BY_ID.get(id);
    if (!def || def.builtin) return;

    const settings = this.settings.settings();
    const nextEnabled = { ...settings.dropletEnabled };
    delete nextEnabled[id];

    void this.settings.update({
      droplets: { ...settings.droplets, [id]: false },
      dropletEnabled: nextEnabled,
      dropletOrder: this.installedOrder().filter((entry) => entry !== id),
    });
  }

  setActive(id: string, active: boolean): void {
    const def = DROPLET_BY_ID.get(id);
    if (!def || def.builtin) return;

    if (active) {
      // Installing also makes an add-on active; a hidden install just needs
      // its notch switch turned back on.
      if (!this.isInstalled(id)) {
        this.install(id);
        return;
      }
      if (this.isEnabled(id)) return;
      const settings = this.settings.settings();
      void this.settings.update({
        dropletEnabled: { ...settings.dropletEnabled, [id]: true },
      });
      return;
    }

    // Hiding only makes sense for an installed add-on; it stays installed.
    if (!this.isInstalled(id) || !this.isEnabled(id)) return;
    const settings = this.settings.settings();
    void this.settings.update({
      dropletEnabled: { ...settings.dropletEnabled, [id]: false },
    });
  }

  toggle(id: string): void {
    // Backwards-compatible active toggle for existing callers.
    this.setActive(id, !this.isEnabled(id));
  }

  configValue<T extends DropletConfigValue>(id: string, key: string): T {
    const field = DROPLET_BY_ID.get(id)?.config.find((entry) => entry.key === key);
    if (!field) return undefined as unknown as T;
    const raw = this.settings.settings().dropletConfig?.[id]?.[key];
    return resolveConfigValue(field, raw) as T;
  }

  setConfig(id: string, key: string, value: DropletConfigValue): void {
    const field = DROPLET_BY_ID.get(id)?.config.find((entry) => entry.key === key);
    if (!field) return;
    const validated = resolveConfigValue(field, value);
    // A value that fails validation is rejected rather than persisted; it would
    // only fall back to the default on read anyway.
    const valid =
      (field.type === 'toggle' && typeof value === 'boolean') ||
      (field.type === 'number' &&
        typeof value === 'number' &&
        Number.isFinite(value) &&
        value >= field.min &&
        value <= field.max) ||
      (field.type === 'select' &&
        typeof value === 'string' &&
        field.options.some((option) => option.value === value));
    if (!valid) return;

    const current = this.settings.settings().dropletConfig ?? {};
    void this.settings.update({
      dropletConfig: {
        ...current,
        [id]: { ...(current[id] ?? {}), [key]: validated },
      },
    });
  }

  move(id: string, direction: -1 | 1): void {
    // Order controls operate on everything installed, including hidden
    // add-ons, so switching one back on keeps its chosen position.
    const current = this.installedOrder();
    const index = current.indexOf(id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= current.length) return;
    const next = [...current];
    const moved = next[index];
    next[index] = next[target];
    next[target] = moved;
    void this.settings.update({ dropletOrder: next });
  }

  applyAccent(id: string): void {
    if (!ACCENT_BY_ID.has(id)) return;
    void this.settings.update({ accentPack: id });
  }

  filterDroplets(options: DropletFilterOptions): DropletDef[] {
    return filterDropletCatalog(
      this.all,
      options,
      (id) => this.isInstalled(id),
    );
  }
}
