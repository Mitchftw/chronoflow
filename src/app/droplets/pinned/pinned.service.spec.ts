import {
  Injector,
  ɵChangeDetectionScheduler as ChangeDetectionScheduler,
  ɵEffectScheduler as EffectScheduler,
  runInInjectionContext,
  signal,
} from '@angular/core';
import { describe, expect, it } from 'vitest';
import {
  MAX_PINNED_ISSUES,
  PINNED_KEY,
  PinnedService,
  addPinnedId,
  normalizePinnedIds,
  prunePinnedIds,
  removePinnedId,
} from './pinned.service';
import { DropletRegistryService } from '../droplet-registry.service';
import { DatabaseService } from '../../services/database.service';
import { IpcService } from '../../services/ipc.service';
import { TimerService } from '../../services/timer.service';

describe('pinned issue limit', () => {
  it('adds ids up to three', () => {
    let ids: string[] = [];
    ids = addPinnedId(ids, 'a');
    ids = addPinnedId(ids, 'b');
    ids = addPinnedId(ids, 'c');
    expect(ids).toEqual(['a', 'b', 'c']);
    expect(ids).toHaveLength(MAX_PINNED_ISSUES);
  });

  it('ignores a fourth pin and duplicate ids', () => {
    const full = ['a', 'b', 'c'];
    expect(addPinnedId(full, 'd')).toEqual(full);
    expect(addPinnedId(full, 'a')).toEqual(full);
    expect(addPinnedId([], '')).toEqual([]);
  });

  it('removes a pin and keeps the rest in order', () => {
    expect(removePinnedId(['a', 'b', 'c'], 'b')).toEqual(['a', 'c']);
    expect(removePinnedId(['a'], 'missing')).toEqual(['a']);
  });
});

describe('pinned id normalization', () => {
  it('drops non-strings, duplicates and anything past the limit', () => {
    expect(
      normalizePinnedIds(['a', 'a', 42, null, 'b', 'c', 'd', 'e']),
    ).toEqual(['a', 'b', 'c']);
  });

  it('returns an empty list for malformed stored values', () => {
    expect(normalizePinnedIds(null)).toEqual([]);
    expect(normalizePinnedIds('a')).toEqual([]);
    expect(normalizePinnedIds({ 0: 'a' })).toEqual([]);
    expect(normalizePinnedIds([])).toEqual([]);
  });
});

describe('stale pinned ids', () => {
  it('drops ids whose issues were deleted', () => {
    const existing = new Set(['a', 'c']);
    expect(prunePinnedIds(['a', 'b', 'c'], existing)).toEqual(['a', 'c']);
  });

  it('keeps every id when all issues still exist', () => {
    const existing = new Set(['a', 'b']);
    expect(prunePinnedIds(['a', 'b'], existing)).toEqual(['a', 'b']);
  });

  it('returns an empty list when every pinned issue is gone', () => {
    expect(prunePinnedIds(['a', 'b'], new Set())).toEqual([]);
  });
});

class FakeIpc {
  readonly values = new Map<string, unknown>();
  readonly calls: { key: string; value: unknown }[] = [];

  async getSetting<T>(key: string): Promise<T | null> {
    return (this.values.get(key) ?? null) as T | null;
  }

  async setSettings(key: string, value: unknown): Promise<void> {
    this.values.set(key, value);
    this.calls.push({ key, value });
  }
}

class DeferredIpc extends FakeIpc {
  private resolveLoad: ((value: unknown) => void) | null = null;
  private readonly pending = new Promise<unknown>((resolve) => {
    this.resolveLoad = resolve;
  });

  override async getSetting<T>(_key: string): Promise<T | null> {
    return (await this.pending) as T | null;
  }

  resolve(value: unknown): void {
    this.resolveLoad?.(value);
  }
}

class FakeDb {
  readonly loading = signal(false);
  readonly issues = signal<unknown[]>([]);

  getIssueById(): undefined {
    return undefined;
  }

  getProjectById(): undefined {
    return undefined;
  }

  async reloadTimeEntries(): Promise<void> {}
}

class FakeTimer {
  readonly isRunning = signal(false);
  readonly issueId = signal<string | null>(null);

  async start(): Promise<boolean> {
    return true;
  }

  async stop(): Promise<void> {}
}

class FakeRegistry {
  isEnabled(): boolean {
    return true;
  }

  configValue<T>(): T {
    return undefined as T;
  }
}

interface PinnedHarness {
  service: PinnedService;
  ipc: FakeIpc;
  destroy: () => void;
}

function createPinned(raw: unknown, ipc = new FakeIpc()): PinnedHarness {
  ipc.values.set(PINNED_KEY, raw);
  const injector = Injector.create({
    providers: [
      { provide: IpcService, useValue: ipc },
      { provide: DatabaseService, useValue: new FakeDb() },
      { provide: TimerService, useValue: new FakeTimer() },
      { provide: DropletRegistryService, useValue: new FakeRegistry() },
      {
        provide: ChangeDetectionScheduler,
        useValue: { notify: () => {}, runningTick: false },
      },
      {
        provide: EffectScheduler,
        useValue: { schedule: () => {}, flush: () => {}, remove: () => {} },
      },
    ],
  });
  const service = runInInjectionContext(injector, () => new PinnedService());
  return {
    service,
    ipc,
    destroy: () => (injector as Injector & { destroy(): void }).destroy(),
  };
}

async function flushWrites(): Promise<void> {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
}

describe('pinned persistence', () => {
  it('persists pins and unpins, capped at three', async () => {
    const harness = createPinned([]);
    try {
      await harness.service.ready;

      harness.service.pin('a');
      harness.service.pin('b');
      harness.service.pin('c');
      harness.service.pin('d');
      await flushWrites();

      expect(harness.service.ids()).toEqual(['a', 'b', 'c']);
      expect(harness.ipc.calls.at(-1)).toEqual({
        key: PINNED_KEY,
        value: ['a', 'b', 'c'],
      });

      harness.service.unpin('b');
      await flushWrites();
      expect(harness.service.ids()).toEqual(['a', 'c']);
      expect(harness.ipc.calls.at(-1)).toEqual({
        key: PINNED_KEY,
        value: ['a', 'c'],
      });
    } finally {
      harness.destroy();
    }
  });

  it('keeps a pin made before the store answers', async () => {
    const ipc = new DeferredIpc();
    const harness = createPinned([], ipc);
    try {
      harness.service.pin('a');
      ipc.resolve(['b']);
      await harness.service.ready;
      await flushWrites();

      expect(harness.service.ids()).toEqual(['a']);
      expect(harness.ipc.calls.at(-1)).toEqual({
        key: PINNED_KEY,
        value: ['a'],
      });
    } finally {
      harness.destroy();
    }
  });

  it('normalizes a malformed stored list and writes it back', async () => {
    const harness = createPinned(['a', 'a', 42, 'b', 'c', 'd']);
    try {
      await harness.service.ready;
      await flushWrites();
      expect(harness.service.ids()).toEqual(['a', 'b', 'c']);
      expect(harness.ipc.calls.at(-1)).toEqual({
        key: PINNED_KEY,
        value: ['a', 'b', 'c'],
      });
    } finally {
      harness.destroy();
    }
  });
});
