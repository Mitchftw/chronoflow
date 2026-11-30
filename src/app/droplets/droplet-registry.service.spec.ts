import { DestroyRef, Injector, runInInjectionContext, signal } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import {
  ACCENT_PACKS,
  DROPLETS,
  DropletRegistryService,
  filterDropletCatalog,
  resolveConfigValue,
  resolveDropletOrder,
  type DropletCategory,
  type DropletFilterOptions,
} from './droplet-registry.service';
import {
  createDefaultSettings,
  mergeStoredSettings,
  SettingsService,
  type AppSettings,
} from '../services/settings.service';
import { IpcService } from '../services/ipc.service';

class FakeSettingsService {
  private readonly state = signal<AppSettings>(createDefaultSettings());
  readonly settings = this.state.asReadonly();
  readonly updates: Partial<AppSettings>[] = [];
  readonly update = vi.fn((partial: Partial<AppSettings>): Promise<void> => {
    this.updates.push(partial);
    this.state.update((current) => ({ ...current, ...partial }));
    return Promise.resolve();
  });

  patch(partial: Partial<AppSettings>): void {
    this.state.update((current) => ({ ...current, ...partial }));
  }
}

function setup(initial?: Partial<AppSettings>): {
  registry: DropletRegistryService;
  fake: FakeSettingsService;
} {
  const fake = new FakeSettingsService();
  if (initial) fake.patch(initial);
  const injector = Injector.create({
    providers: [{ provide: SettingsService, useValue: fake as unknown as SettingsService }],
  });
  const registry = runInInjectionContext(
    injector,
    () => new DropletRegistryService(),
  );
  return { registry, fake };
}

function ids(defs: readonly { id: string }[]): string[] {
  return defs.map((def) => def.id);
}

const ALL: DropletFilterOptions = {
  query: '',
  category: 'All',
  installedOnly: false,
  sort: 'featured',
};

describe('droplet catalog', () => {
  it('contains the nine contract add-ons in catalog order', () => {
    expect(ids(DROPLETS)).toEqual([
      'timer',
      'media',
      'agents',
      'focus',
      'today',
      'scratchpad',
      'breaks',
      'week',
      'pinned',
    ]);
    expect(DROPLETS.filter((def) => def.builtin).map((def) => def.id)).toEqual(['timer']);
    expect(DROPLETS.filter((def) => def.featured).map((def) => def.id)).toEqual(['focus']);
  });

  it('exposes the exact config keys from the contract', () => {
    const configKeys = Object.fromEntries(
      DROPLETS.filter((def) => def.config.length > 0).map((def) => [
        def.id,
        def.config.map((field) => field.key),
      ]),
    );
    expect(configKeys).toEqual({
      focus: ['focusLength', 'breakLength', 'notify'],
      scratchpad: ['confirmClear'],
      breaks: ['interval', 'kind', 'notify'],
      week: ['workdays'],
    });
  });

  it('contains the six accent packs with Indigo as the default', () => {
    expect(ids(ACCENT_PACKS)).toEqual([
      'indigo',
      'emerald',
      'amber',
      'rose',
      'ocean',
      'orchid',
    ]);
  });
});

describe('filterDropletCatalog', () => {
  const isInstalled = (id: string): boolean => id === 'timer' || id === 'media';

  it('searches name, tagline, description, features and category case-insensitively', () => {
    const search = (query: string): string[] =>
      ids(filterDropletCatalog(DROPLETS, { ...ALL, query }, isInstalled));

    expect(search('SCRATCHPAD')).toEqual(['scratchpad']);
    expect(search('claude')).toEqual(['agents']);
    expect(search('wellbeing')).toEqual(['breaks']);
    expect(search('5-hour and weekly')).toEqual(['agents']);
    expect(search('nothing-matches-this')).toEqual([]);
  });

  it('requires every query term to match somewhere in the item', () => {
    const result = ids(
      filterDropletCatalog(DROPLETS, { ...ALL, query: 'deep work' }, isInstalled),
    );
    expect(result).toEqual(['focus']);
  });

  it('filters by category', () => {
    const categories: (DropletCategory | 'All')[] = [
      'Productivity',
      'Focus',
      'Planning',
      'AI',
      'Media',
      'Wellbeing',
    ];
    const byCategory = categories.map((category) => [
      category,
      ids(filterDropletCatalog(DROPLETS, { ...ALL, category }, isInstalled)),
    ]);
    expect(byCategory).toEqual([
      ['Productivity', ['timer', 'scratchpad', 'pinned']],
      ['Focus', ['focus']],
      ['Planning', ['today', 'week']],
      ['AI', ['agents']],
      ['Media', ['media']],
      ['Wellbeing', ['breaks']],
    ]);
  });

  it('filters to installed items, including the built-in Timer', () => {
    expect(
      ids(filterDropletCatalog(DROPLETS, { ...ALL, installedOnly: true }, isInstalled)),
    ).toEqual(['timer', 'media']);
  });

  it('sorts featured first then by catalog order', () => {
    expect(ids(filterDropletCatalog(DROPLETS, ALL, isInstalled))).toEqual([
      'focus',
      'timer',
      'media',
      'agents',
      'today',
      'scratchpad',
      'breaks',
      'week',
      'pinned',
    ]);
  });

  it('sorts by name A-Z with locale-aware comparison', () => {
    expect(
      ids(filterDropletCatalog(DROPLETS, { ...ALL, sort: 'name' }, isInstalled)),
    ).toEqual([
      'agents',
      'breaks',
      'focus',
      'media',
      'pinned',
      'scratchpad',
      'timer',
      'today',
      'week',
    ]);
  });

  it('sorts recently added first, with catalog order as the tie-breaker', () => {
    expect(
      ids(filterDropletCatalog(DROPLETS, { ...ALL, sort: 'recent' }, isInstalled)),
    ).toEqual([
      'focus',
      'today',
      'scratchpad',
      'breaks',
      'week',
      'pinned',
      'agents',
      'media',
      'timer',
    ]);
  });
});

describe('DropletRegistryService install state', () => {
  it('keeps the built-in Timer installed and enabled whatever is stored', () => {
    const { registry, fake } = setup({
      droplets: { timer: false },
      dropletEnabled: { timer: false },
    });
    expect(registry.isInstalled('timer')).toBe(true);
    expect(registry.isEnabled('timer')).toBe(true);

    registry.install('timer');
    registry.uninstall('timer');
    registry.setActive('timer', false);

    expect(registry.isInstalled('timer')).toBe(true);
    expect(registry.isEnabled('timer')).toBe(true);
    expect(fake.updates).toHaveLength(0);
  });

  it('ignores unknown ids', () => {
    const { registry, fake } = setup();
    expect(registry.isInstalled('not-a-droplet')).toBe(false);
    expect(registry.isEnabled('not-a-droplet')).toBe(false);

    registry.install('not-a-droplet');
    registry.uninstall('not-a-droplet');
    registry.setActive('not-a-droplet', true);
    registry.toggle('not-a-droplet');

    expect(fake.updates).toHaveLength(0);
  });

  it('installs an add-on as installed and active', () => {
    const { registry, fake } = setup();
    expect(registry.installedCount()).toBe(0);

    registry.install('media');

    expect(fake.settings().droplets).toEqual({ media: true });
    expect(fake.settings().dropletEnabled).toEqual({ media: true });
    expect(registry.isInstalled('media')).toBe(true);
    expect(registry.isEnabled('media')).toBe(true);
    expect(registry.installedManageable().map((def) => def.id)).toEqual(['media']);
    expect(registry.installedCount()).toBe(1);
    expect(registry.installedOrder()).toEqual(['media']);
    expect(registry.order()).toEqual(['media']);
    expect(registry.installed().map((def) => def.id)).toEqual(['timer', 'media']);
    expect(registry.active().map((def) => def.id)).toEqual(['timer', 'media']);
  });

  it('hides an installed add-on without uninstalling it', () => {
    const { registry, fake } = setup({ droplets: { media: true } });

    registry.setActive('media', false);

    expect(fake.settings().droplets).toEqual({ media: true });
    expect(fake.settings().dropletEnabled).toEqual({ media: false });
    expect(registry.isInstalled('media')).toBe(true);
    expect(registry.isEnabled('media')).toBe(false);
    expect(registry.installedCount()).toBe(1);
    expect(registry.installedOrder()).toEqual(['media']);
    expect(registry.order()).toEqual([]);
    expect(registry.active().map((def) => def.id)).toEqual(['timer']);

    registry.setActive('media', true);
    expect(registry.isEnabled('media')).toBe(true);
    expect(registry.order()).toEqual(['media']);
  });

  it('installs and activates an add-on through setActive', () => {
    const { registry, fake } = setup();

    registry.setActive('focus', true);

    expect(registry.isInstalled('focus')).toBe(true);
    expect(registry.isEnabled('focus')).toBe(true);
    expect(registry.installedOrder()).toEqual(['focus']);
    expect(fake.settings().dropletEnabled).toEqual({ focus: true });
  });

  it('does not hide an add-on that is not installed', () => {
    const { registry, fake } = setup();
    registry.setActive('focus', false);
    expect(fake.updates).toHaveLength(0);
  });

  it('uninstalls, removes the order entry and clears the notch switch', () => {
    const { registry, fake } = setup({
      droplets: { media: true },
      dropletEnabled: { media: true },
      dropletOrder: ['media'],
    });

    registry.uninstall('media');

    expect(fake.settings().droplets).toEqual({ media: false });
    expect(fake.settings().dropletEnabled).toEqual({});
    expect(registry.isInstalled('media')).toBe(false);
    expect(registry.isEnabled('media')).toBe(false);
    expect(registry.installedCount()).toBe(0);
    expect(registry.installedOrder()).toEqual([]);
    expect(registry.order()).toEqual([]);
  });

  it('flips the active state through the backwards-compatible toggle', () => {
    const { registry } = setup({ droplets: { media: true } });

    registry.toggle('media');
    expect(registry.isInstalled('media')).toBe(true);
    expect(registry.isEnabled('media')).toBe(false);

    registry.toggle('media');
    expect(registry.isInstalled('media')).toBe(true);
    expect(registry.isEnabled('media')).toBe(true);

    registry.toggle('focus');
    expect(registry.isInstalled('focus')).toBe(true);
    expect(registry.isEnabled('focus')).toBe(true);
  });
});

describe('DropletRegistryService order', () => {
  it('keeps installed-but-hidden add-ons in installedOrder but not order', () => {
    const { registry } = setup({
      droplets: { media: true, focus: true, week: true },
      dropletEnabled: { media: false },
      dropletOrder: ['week', 'ghost', 'media', 'week'],
    });
    expect(registry.installedOrder()).toEqual(['week', 'media', 'focus']);
    expect(registry.order()).toEqual(['week', 'focus']);
    expect(registry.installedCount()).toBe(3);
  });

  it('ignores uninstalled ids that are still present in the stored order', () => {
    const { registry } = setup({
      droplets: { media: false, week: true },
      dropletOrder: ['media', 'week'],
    });
    expect(registry.installedOrder()).toEqual(['week']);
    expect(registry.order()).toEqual(['week']);
  });

  it('moves an add-on one position in the installed order, including hidden add-ons', () => {
    const { registry, fake } = setup({
      droplets: { media: true, focus: true, week: true },
      dropletEnabled: { media: false },
      dropletOrder: ['week', 'media', 'focus'],
    });

    registry.move('media', -1);
    expect(registry.installedOrder()).toEqual(['media', 'week', 'focus']);
    expect(registry.order()).toEqual(['week', 'focus']);
    expect(fake.settings().dropletOrder).toEqual(['media', 'week', 'focus']);

    registry.move('focus', 1);
    expect(registry.installedOrder()).toEqual(['media', 'week', 'focus']);
    expect(fake.settings().dropletOrder).toEqual(['media', 'week', 'focus']);
    expect(fake.updates).toHaveLength(1);

    registry.move('unknown', 1);
    expect(fake.updates).toHaveLength(1);
  });

  it('resolves order through the pure helper', () => {
    expect(
      resolveDropletOrder(DROPLETS, (id) => id === 'today' || id === 'timer', [
        'today',
        'nope',
      ]),
    ).toEqual(['today']);
  });
});

describe('DropletRegistryService config', () => {
  it('returns field defaults when values are missing', () => {
    const { registry } = setup();
    expect(registry.configValue<number>('focus', 'focusLength')).toBe(25);
    expect(registry.configValue<number>('focus', 'breakLength')).toBe(5);
    expect(registry.configValue<boolean>('focus', 'notify')).toBe(true);
    expect(registry.configValue<boolean>('scratchpad', 'confirmClear')).toBe(true);
    expect(registry.configValue<number>('breaks', 'interval')).toBe(45);
    expect(registry.configValue<string>('breaks', 'kind')).toBe('both');
    expect(registry.configValue<number>('week', 'workdays')).toBe(5);
  });

  it('falls back for invalid stored values without crashing', () => {
    const { registry } = setup({
      dropletConfig: {
        focus: { focusLength: 999, breakLength: 10, notify: 'yes' },
        breaks: { interval: 30, kind: 'dance' },
        week: { workdays: Number.NaN },
      },
    });
    expect(registry.configValue<number>('focus', 'focusLength')).toBe(25);
    expect(registry.configValue<number>('focus', 'breakLength')).toBe(10);
    expect(registry.configValue<boolean>('focus', 'notify')).toBe(true);
    expect(registry.configValue<number>('breaks', 'interval')).toBe(30);
    expect(registry.configValue<string>('breaks', 'kind')).toBe('both');
    expect(registry.configValue<number>('week', 'workdays')).toBe(5);
  });

  it('persists valid values and rejects invalid ones', () => {
    const { registry, fake } = setup();

    registry.setConfig('focus', 'focusLength', 45);
    registry.setConfig('focus', 'notify', false);
    registry.setConfig('breaks', 'kind', 'hydrate');

    expect(registry.configValue<number>('focus', 'focusLength')).toBe(45);
    expect(registry.configValue<boolean>('focus', 'notify')).toBe(false);
    expect(registry.configValue<string>('breaks', 'kind')).toBe('hydrate');
    expect(fake.settings().dropletConfig).toEqual({
      focus: { focusLength: 45, notify: false },
      breaks: { kind: 'hydrate' },
    });

    const before = fake.updates.length;
    registry.setConfig('focus', 'focusLength', 0);
    registry.setConfig('focus', 'focusLength', 500);
    registry.setConfig('breaks', 'kind', 'nope');
    registry.setConfig('focus', 'notify', 'yes' as unknown as boolean);
    registry.setConfig('unknown', 'x', 1);
    expect(fake.updates).toHaveLength(before);
  });

  it('validates fields through the pure resolver', () => {
    const focusLength = DROPLETS.find((def) => def.id === 'focus')!.config[0]!;
    expect(resolveConfigValue(focusLength, 50)).toBe(50);
    expect(resolveConfigValue(focusLength, 4)).toBe(25);
    expect(resolveConfigValue(focusLength, '50')).toBe(25);
    expect(resolveConfigValue(focusLength, Number.POSITIVE_INFINITY)).toBe(25);
  });
});

describe('DropletRegistryService accents', () => {
  it('falls back to Indigo for unknown stored accent ids', () => {
    const { registry } = setup({ accentPack: 'neon' });
    expect(registry.activeAccent().id).toBe('indigo');
  });

  it('persists a known accent and ignores unknown ids', () => {
    const { registry, fake } = setup();
    expect(registry.activeAccent().id).toBe('indigo');

    registry.applyAccent('ocean');
    expect(fake.settings().accentPack).toBe('ocean');
    expect(registry.activeAccent().name).toBe('Ocean');

    const updates = fake.updates.length;
    registry.applyAccent('neon');
    expect(fake.updates).toHaveLength(updates);
    expect(registry.activeAccent().id).toBe('ocean');
  });
});

describe('settings merge and persistence', () => {
  it('keeps an old settings object intact and adds the new defaults', () => {
    const merged = mergeStoredSettings({
      themePreference: 'dark',
      droplets: { media: true, agents: false },
    });
    expect(merged.themePreference).toBe('dark');
    expect(merged.droplets).toEqual({ media: true, agents: false });
    expect(merged.dropletEnabled).toEqual({});
    expect(merged.dropletOrder).toEqual([]);
    expect(merged.dropletConfig).toEqual({});
    expect(merged.accentPack).toBe('indigo');
  });

  it('treats an old install as installed and active when dropletEnabled is missing', () => {
    const merged = mergeStoredSettings({ droplets: { media: true } });
    const { registry } = setup(merged);
    expect(registry.isInstalled('media')).toBe(true);
    expect(registry.isEnabled('media')).toBe(true);
    expect(registry.installedCount()).toBe(1);
    expect(registry.order()).toEqual(['media']);
  });

  it('keeps a stored hidden add-on installed but out of the notch', () => {
    const merged = mergeStoredSettings({
      droplets: { media: true },
      dropletEnabled: { media: false },
    });
    const { registry } = setup(merged);
    expect(registry.isInstalled('media')).toBe(true);
    expect(registry.isEnabled('media')).toBe(false);
    expect(registry.installedCount()).toBe(1);
    expect(registry.installedOrder()).toEqual(['media']);
    expect(registry.order()).toEqual([]);
    expect(
      ids(registry.filterDroplets({ ...ALL, installedOnly: true })),
    ).toEqual(['timer', 'media']);
  });

  it('sanitizes invalid types while keeping a stored unknown accent for read-time fallback', () => {
    const merged = mergeStoredSettings({
      themePreference: 'neon',
      autoStartTimer: 'yes',
      idleThresholdMinutes: Number.NaN,
      notchDisplayId: 'screen',
      droplets: { media: true, broken: 'yes' },
      dropletEnabled: { media: false, broken: 'yes' },
      dropletOrder: ['ghost', 42, 'media', 'ghost'],
      dropletConfig: {
        focus: { focusLength: 30, bad: { nested: true } },
        broken: 'nope',
      },
      accentPack: 'neon',
    });
    expect(merged.themePreference).toBe('system');
    expect(merged.autoStartTimer).toBe(true);
    expect(merged.idleThresholdMinutes).toBe(5);
    expect(merged.notchDisplayId).toBeNull();
    expect(merged.droplets).toEqual({ media: true });
    expect(merged.dropletEnabled).toEqual({ media: false });
    expect(merged.dropletOrder).toEqual(['ghost', 'media']);
    expect(merged.dropletConfig).toEqual({ focus: { focusLength: 30 } });
    expect(merged.accentPack).toBe('neon');
  });

  it('never writes undefined values when updating settings', async () => {
    const setSettings = vi.fn(
      async (_key: string, _value: unknown): Promise<void> => undefined,
    );
    const ipc = {
      getSettings: vi.fn(async () => ({})),
      setSettings,
    } as unknown as IpcService;
    const injector = Injector.create({
      providers: [
        { provide: IpcService, useValue: ipc },
        { provide: DestroyRef, useValue: { onDestroy: () => undefined } },
      ],
    });
    const service = runInInjectionContext(injector, () => new SettingsService());

    await service.update({ timerMode: undefined });

    expect(setSettings).toHaveBeenCalledTimes(1);
    const written = setSettings.mock.calls[0]![1] as Record<string, unknown>;
    expect(written['timerMode']).toBe('draggable');
    expect(written['dropletEnabled']).toEqual({});
    expect(Object.values(written).every((value) => value !== undefined)).toBe(true);
  });
});
