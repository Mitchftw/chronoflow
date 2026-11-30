import {
  Injector,
  ɵChangeDetectionScheduler as ChangeDetectionScheduler,
  ɵEffectScheduler as EffectScheduler,
  runInInjectionContext,
} from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import {
  FocusService,
  compactFocusCountdown,
  defaultFocusState,
  focusDurations,
  formatFocusCountdown,
  normalizeFocusState,
  remainingFocusMs,
  resetFocusDay,
  tickFocus,
  type FocusState,
} from './focus.service';
import { DropletRegistryService } from '../droplet-registry.service';
import { IpcService } from '../../services/ipc.service';
import { toLocalDate } from '../../utils/time';

const DURATIONS = { focusMs: 25 * 60_000, breakMs: 5 * 60_000 };

function state(overrides: Partial<FocusState> = {}): FocusState {
  return {
    status: 'focus',
    endsAt: 1_000_000,
    remainingMs: DURATIONS.focusMs,
    completed: 2,
    date: '2026-11-26',
    ...overrides,
  };
}

describe('focus countdown math', () => {
  it('counts down from endsAt and never goes below zero', () => {
    const focus = state({ endsAt: 1_000_000 });
    expect(remainingFocusMs(focus, 910_000)).toBe(90_000);
    expect(remainingFocusMs(focus, 1_000_000)).toBe(0);
    expect(remainingFocusMs(focus, 1_200_000)).toBe(0);
  });

  it('freezes the stored remaining time while paused', () => {
    const paused = state({ status: 'paused', endsAt: null, remainingMs: 90_000 });
    expect(remainingFocusMs(paused, 5_000_000)).toBe(90_000);
  });

  it('shows no time in idle', () => {
    expect(remainingFocusMs(defaultFocusState('2026-11-26'), 5_000)).toBe(0);
  });

  it('formats mm:ss and compact chip labels', () => {
    expect(formatFocusCountdown(25 * 60_000)).toBe('25:00');
    expect(formatFocusCountdown(61_000)).toBe('1:01');
    expect(formatFocusCountdown(0)).toBe('0:00');
    expect(compactFocusCountdown(25 * 60_000)).toBe('25m');
    expect(compactFocusCountdown(60_000)).toBe('1m');
    expect(compactFocusCountdown(59_000)).toBe('59s');
  });
});

describe('focus session transitions', () => {
  it('switches to a break when the focus block ends', () => {
    const result = tickFocus(state({ endsAt: 1_000 }), 1_000, DURATIONS);
    expect(result.completedFocus).toBe(true);
    expect(result.completedBreak).toBe(false);
    expect(result.state.status).toBe('break');
    expect(result.state.endsAt).toBe(1_000 + DURATIONS.breakMs);
    expect(result.state.remainingMs).toBe(DURATIONS.breakMs);
  });

  it('returns to idle when the break ends', () => {
    const breakState = state({
      status: 'break',
      endsAt: 2_000,
      remainingMs: DURATIONS.breakMs,
    });
    const result = tickFocus(breakState, 2_000, DURATIONS);
    expect(result.completedFocus).toBe(false);
    expect(result.completedBreak).toBe(true);
    expect(result.state.status).toBe('idle');
    expect(result.state.endsAt).toBeNull();
    expect(result.state.remainingMs).toBe(0);
  });

  it('resolves a long gap in one call instead of starting a fresh break', () => {
    const result = tickFocus(state({ endsAt: 1_000 }), 10_000_000, DURATIONS);
    expect(result.completedFocus).toBe(true);
    expect(result.completedBreak).toBe(true);
    expect(result.state.status).toBe('idle');
  });

  it('does not transition a paused block', () => {
    const paused = state({ status: 'paused', endsAt: null, remainingMs: 1_000 });
    const result = tickFocus(paused, 10_000_000, DURATIONS);
    expect(result.completedFocus).toBe(false);
    expect(result.completedBreak).toBe(false);
    expect(result.state).toBe(paused);
  });
});

describe('focus daily reset', () => {
  it('keeps the completed count on the same local day', () => {
    const current = state({ completed: 3, date: '2026-11-26' });
    expect(resetFocusDay(current, '2026-11-26')).toBe(current);
  });

  it('clears the completed count on a new day without stopping the session', () => {
    const current = state({ completed: 3, date: '2026-11-25', endsAt: 9_999 });
    const next = resetFocusDay(current, '2026-11-26');
    expect(next.completed).toBe(0);
    expect(next.date).toBe('2026-11-26');
    expect(next.status).toBe('focus');
    expect(next.endsAt).toBe(9_999);
  });
});

describe('focus config fallback', () => {
  it('uses 25/5 minutes for missing or invalid values', () => {
    expect(focusDurations({})).toEqual(DURATIONS);
    expect(focusDurations({ focusLength: 0, breakLength: -2 })).toEqual(DURATIONS);
    expect(focusDurations({ focusLength: Number.NaN, breakLength: 999 })).toEqual(DURATIONS);
    expect(focusDurations({ focusLength: '30', breakLength: true })).toEqual(DURATIONS);
  });

  it('honors values inside the contract bounds', () => {
    expect(focusDurations({ focusLength: 50, breakLength: 10 })).toEqual({
      focusMs: 50 * 60_000,
      breakMs: 10 * 60_000,
    });
  });
});

describe('focus persisted state normalization', () => {
  it('falls back to a clean idle state for malformed data', () => {
    expect(normalizeFocusState(null, '2026-11-26')).toEqual(
      defaultFocusState('2026-11-26'),
    );
    expect(normalizeFocusState('nope', '2026-11-26')).toEqual(
      defaultFocusState('2026-11-26'),
    );
  });

  it('drops a running block that has no end time', () => {
    const normalized = normalizeFocusState(
      { status: 'focus', endsAt: null, remainingMs: 5_000, completed: 1, date: '2026-11-26' },
      '2026-11-26',
    );
    expect(normalized.status).toBe('idle');
    expect(normalized.remainingMs).toBe(0);
  });

  it('drops a paused block with no time left', () => {
    const normalized = normalizeFocusState(
      { status: 'paused', endsAt: null, remainingMs: 0, completed: 1, date: '2026-11-26' },
      '2026-11-26',
    );
    expect(normalized.status).toBe('idle');
  });

  it('resets the daily count when the stored date is stale', () => {
    const normalized = normalizeFocusState(
      {
        status: 'paused',
        endsAt: null,
        remainingMs: 60_000,
        completed: 4,
        date: '2026-11-20',
      },
      '2026-11-26',
    );
    expect(normalized.status).toBe('paused');
    expect(normalized.completed).toBe(0);
    expect(normalized.date).toBe('2026-11-26');
  });
});

class FakeIpc {
  readonly values = new Map<string, unknown>();
  readonly calls: { key: string; value: unknown }[] = [];
  readonly notifications: { title: string; body: string }[] = [];

  async getSetting<T>(key: string): Promise<T | null> {
    return (this.values.get(key) ?? null) as T | null;
  }

  async setSettings(key: string, value: unknown): Promise<void> {
    this.values.set(key, value);
    this.calls.push({ key, value });
  }

  async notify(options: { title: string; body: string }): Promise<void> {
    this.notifications.push(options);
  }
}

class FakeRegistry {
  constructor(private readonly notify = true) {}

  isEnabled(): boolean {
    return true;
  }

  configValue<T>(_id: string, key: string): T {
    const config: Record<string, unknown> = {
      focusLength: 25,
      breakLength: 5,
      notify: this.notify,
    };
    return config[key] as T;
  }
}

interface FocusHarness {
  service: FocusService;
  ipc: FakeIpc;
  destroy: () => void;
}

function createFocus(raw?: unknown, notify = true): FocusHarness {
  const ipc = new FakeIpc();
  if (raw !== undefined) ipc.values.set('focusState', raw);
  const injector = Injector.create({
    providers: [
      { provide: IpcService, useValue: ipc },
      { provide: DropletRegistryService, useValue: new FakeRegistry(notify) },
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
  const service = runInInjectionContext(injector, () => new FocusService());
  return {
    service,
    ipc,
    destroy: () => (injector as Injector & { destroy(): void }).destroy(),
  };
}

async function flushWrites(): Promise<void> {
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
}

describe('focus persistence', () => {
  it('persists start, pause, resume and reset', async () => {
    const { service, ipc, destroy } = createFocus();
    try {
      await service.ready;

      service.start();
      await flushWrites();
      const started = ipc.calls.at(-1)!;
      expect(started.key).toBe('focusState');
      expect(started.value).toMatchObject({
        status: 'focus',
        completed: 0,
        remainingMs: 25 * 60_000,
      });
      expect((started.value as FocusState).endsAt).toBeGreaterThan(
        Date.now() + 24 * 60_000,
      );

      service.pause();
      await flushWrites();
      const paused = ipc.calls.at(-1)!.value as FocusState;
      expect(paused.status).toBe('paused');
      expect(paused.endsAt).toBeNull();
      expect(paused.remainingMs).toBeGreaterThan(0);

      service.resume();
      await flushWrites();
      expect((ipc.calls.at(-1)!.value as FocusState).status).toBe('focus');

      service.reset();
      await flushWrites();
      expect(ipc.calls.at(-1)!.value).toMatchObject({
        status: 'idle',
        endsAt: null,
        remainingMs: 0,
      });
    } finally {
      destroy();
    }
  });

  it('resets a stale daily count on load and persists the cleaned state', async () => {
    const { service, ipc, destroy } = createFocus({
      status: 'paused',
      endsAt: null,
      remainingMs: 60_000,
      completed: 4,
      date: '2020-01-01',
    });
    try {
      await service.ready;
      expect(service.state().completed).toBe(0);
      expect(service.state().date).toBe(toLocalDate());
      expect(service.completedToday()).toBe(0);
      await flushWrites();
      expect(ipc.calls.at(-1)!.value).toMatchObject({
        status: 'paused',
        completed: 0,
        date: toLocalDate(),
      });
    } finally {
      destroy();
    }
  });

  it('reads the notification toggle from config', async () => {
    const on = createFocus(undefined, true);
    const off = createFocus(undefined, false);
    try {
      await on.service.ready;
      await off.service.ready;
      expect(on.service.notifyEnabled()).toBe(true);
      expect(off.service.notifyEnabled()).toBe(false);
    } finally {
      on.destroy();
      off.destroy();
    }
  });

  it('notifies once when a focus block ends, only when enabled', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-11-26T10:00:00'));
      const start = Date.now();
      const on = createFocus(
        {
          status: 'focus',
          endsAt: start + 1_000,
          remainingMs: 1_000,
          completed: 2,
          date: toLocalDate(),
        },
        true,
      );
      await on.service.ready;

      vi.setSystemTime(start + 2_000);
      (on.service as unknown as { tick(): void }).tick();

      expect(on.ipc.notifications).toHaveLength(1);
      expect(on.ipc.notifications[0]!.title).toBe('Focus session complete');
      expect(on.ipc.notifications[0]!.body).toContain('5 minute');
      expect(on.service.state()).toMatchObject({
        status: 'break',
        completed: 3,
      });

      // The same focus event must not notify again.
      (on.service as unknown as { tick(): void }).tick();
      expect(on.ipc.notifications).toHaveLength(1);
      on.destroy();

      const off = createFocus(
        {
          status: 'focus',
          endsAt: start + 1_000,
          remainingMs: 1_000,
          completed: 2,
          date: toLocalDate(),
        },
        false,
      );
      await off.service.ready;
      (off.service as unknown as { tick(): void }).tick();
      expect(off.ipc.notifications).toHaveLength(0);
      off.destroy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('completes once when paused exactly at zero', async () => {
    vi.useFakeTimers();
    const harness = createFocus(
      {
        status: 'focus',
        endsAt: Date.now() + 1_000,
        remainingMs: 1_000,
        completed: 2,
        date: toLocalDate(),
      },
      true,
    );
    try {
      await harness.service.ready;
      vi.setSystemTime(Date.now() + 1_000);

      harness.service.pause();

      expect(harness.service.state()).toMatchObject({
        status: 'break',
        completed: 3,
      });
      expect(harness.service.state().endsAt).not.toBeNull();
      expect(harness.ipc.notifications).toHaveLength(1);

      // A second pause must not count or notify for the same session.
      harness.service.pause();
      expect(harness.service.state().completed).toBe(3);
      expect(harness.ipc.notifications).toHaveLength(1);

      await flushWrites();
      expect(harness.ipc.calls.at(-1)!.value).toMatchObject({
        status: 'break',
        completed: 3,
      });
    } finally {
      harness.destroy();
      vi.useRealTimers();
    }
  });
});
