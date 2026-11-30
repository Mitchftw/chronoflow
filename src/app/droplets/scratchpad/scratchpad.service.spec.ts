import { Injector, runInInjectionContext } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DropletRegistryService } from '../droplet-registry.service';
import { IpcService } from '../../services/ipc.service';
import {
  SCRATCHPAD_DEBOUNCE_MS,
  SCRATCHPAD_KEY,
  ScratchpadService,
  normalizeScratchpadNote,
  scratchpadPreview,
} from './scratchpad.service';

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

class FakeRegistry {
  constructor(private readonly confirm = true) {}

  configValue<T>(_id: string, _key: string): T {
    return this.confirm as unknown as T;
  }
}

interface Harness {
  service: ScratchpadService;
  ipc: FakeIpc;
  destroy: () => void;
}

function createService(ipc: FakeIpc, confirmClear = true): Harness {
  const injector = Injector.create({
    providers: [
      { provide: IpcService, useValue: ipc },
      { provide: DropletRegistryService, useValue: new FakeRegistry(confirmClear) },
    ],
  });
  const service = runInInjectionContext(
    injector,
    () => new ScratchpadService(),
  );
  return {
    service,
    ipc,
    destroy: () => {
      // EnvironmentInjector.destroy() fires the DestroyRef callbacks that
      // services register, matching a window/route teardown.
      (injector as Injector & { destroy(): void }).destroy();
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('scratchpad persistence', () => {
  it('loads the stored note', async () => {
    const ipc = new FakeIpc();
    ipc.values.set(SCRATCHPAD_KEY, 'remember the milk');
    const { service } = createService(ipc);

    await service.ready;

    expect(service.note()).toBe('remember the milk');
    expect(service.hasNote()).toBe(true);
    expect(service.saveLabel()).toBe('Saved');
  });

  it('debounces autosave and writes the latest text', async () => {
    const ipc = new FakeIpc();
    const { service } = createService(ipc);
    await service.ready;

    service.setNote('first');
    await vi.advanceTimersByTimeAsync(SCRATCHPAD_DEBOUNCE_MS - 1);
    expect(ipc.calls).toHaveLength(0);

    service.setNote('second');
    await vi.advanceTimersByTimeAsync(SCRATCHPAD_DEBOUNCE_MS - 1);
    expect(ipc.calls).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(1);
    expect(ipc.calls.at(-1)).toEqual({ key: SCRATCHPAD_KEY, value: 'second' });
    expect(service.saveState()).toBe('saved');
  });

  it('clears the note immediately and persists the empty value', async () => {
    const ipc = new FakeIpc();
    ipc.values.set(SCRATCHPAD_KEY, 'old note');
    const { service } = createService(ipc);
    await service.ready;

    service.clear();
    await vi.advanceTimersByTimeAsync(0);

    expect(service.note()).toBe('');
    expect(service.hasNote()).toBe(false);
    expect(ipc.calls.at(-1)).toEqual({ key: SCRATCHPAD_KEY, value: '' });
  });

  it('flushes a pending save when the service is destroyed', async () => {
    const ipc = new FakeIpc();
    const { service, destroy } = createService(ipc);
    await service.ready;

    service.setNote('unsaved thought');
    destroy();
    await vi.advanceTimersByTimeAsync(0);
    await Promise.resolve();
    await Promise.resolve();

    expect(ipc.calls.at(-1)).toEqual({
      key: SCRATCHPAD_KEY,
      value: 'unsaved thought',
    });
  });
});

describe('scratchpad helpers', () => {
  it('honors the confirmClear config', async () => {
    const ipc = new FakeIpc();
    const confirming = createService(ipc, true).service;
    const direct = createService(ipc, false).service;
    await confirming.ready;
    await direct.ready;

    expect(confirming.confirmClear()).toBe(true);
    expect(direct.confirmClear()).toBe(false);
  });

  it('normalizes stored values and builds a one-line preview', () => {
    expect(normalizeScratchpadNote('note')).toBe('note');
    expect(normalizeScratchpadNote(42)).toBe('');
    expect(normalizeScratchpadNote(null)).toBe('');
    expect(scratchpadPreview('')).toBe('Empty note');
    expect(scratchpadPreview('\n  first line  \nsecond')).toBe('first line');
  });
});
