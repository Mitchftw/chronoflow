import {
  Injector,
  ɵChangeDetectionScheduler as ChangeDetectionScheduler,
  ɵEffectScheduler as EffectScheduler,
  runInInjectionContext,
} from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import {
  BREAK_CHIP_WINDOW_MS,
  BREAK_SNOOZE_MS,
  BreaksService,
  breakIntervalMs,
  breakKind,
  breakKindLabel,
  breakRemainingMs,
  compactBreakCountdown,
  completeBreak,
  defaultBreakState,
  effectiveBreakDueAt,
  formatBreakCountdown,
  isBreakDue,
  isBreakDueSoon,
  normalizeBreakState,
  pauseBreaks,
  resetBreakDay,
  resumeBreaks,
  shouldNotifyBreak,
  snoozeBreak,
  type BreakState,
} from './breaks.service';
import { DropletRegistryService } from '../droplet-registry.service';
import { IpcService } from '../../services/ipc.service';
import { toLocalDate } from '../../utils/time';

const INTERVAL_MS = 45 * 60_000;
const NOW = 1_000_000;

function state(overrides: Partial<BreakState> = {}): BreakState {
  return {
    nextDueAt: NOW + INTERVAL_MS,
    paused: false,
    snoozedUntil: null,
    completed: 2,
    date: '2026-11-26',
    notified: false,
    ...overrides,
  };
}

describe('break countdown and due logic', () => {
  it('is not due before the effective due time', () => {
    const reminder = state();
    expect(isBreakDue(reminder, NOW)).toBe(false);
    expect(breakRemainingMs(reminder, NOW)).toBe(INTERVAL_MS);
  });

  it('is due at and after the effective due time', () => {
    const reminder = state({ nextDueAt: NOW });
    expect(isBreakDue(reminder, NOW)).toBe(true);
    expect(isBreakDue(reminder, NOW + 5_000)).toBe(true);
    expect(breakRemainingMs(reminder, NOW + 5_000)).toBe(0);
  });

  it('is never due while paused', () => {
    const paused = pauseBreaks(state({ nextDueAt: NOW }));
    expect(isBreakDue(paused, NOW)).toBe(false);
    expect(isBreakDueSoon(paused, NOW)).toBe(false);
    expect(shouldNotifyBreak(paused, NOW)).toBe(false);
  });

  it('enters the chip window only inside ten minutes', () => {
    const reminder = state({ nextDueAt: NOW + BREAK_CHIP_WINDOW_MS + 1_000 });
    expect(isBreakDueSoon(reminder, NOW)).toBe(false);
    const inside = state({ nextDueAt: NOW + BREAK_CHIP_WINDOW_MS - 1_000 });
    expect(isBreakDueSoon(inside, NOW)).toBe(true);
    expect(isBreakDueSoon(state({ nextDueAt: NOW }), NOW)).toBe(true);
  });

  it('formats panel and compact labels', () => {
    expect(formatBreakCountdown(5 * 60_000)).toBe('5:00');
    expect(formatBreakCountdown(61_000)).toBe('1:01');
    expect(compactBreakCountdown(9 * 60_000, false)).toBe('9m');
    expect(compactBreakCountdown(30_000, false)).toBe('30s');
    expect(compactBreakCountdown(0, true)).toBe('Now');
  });
});

describe('break snooze', () => {
  it('postpones the due time by five minutes and re-arms the notification', () => {
    const reminder = state({ nextDueAt: NOW, notified: true });
    const snoozed = snoozeBreak(reminder, NOW);

    expect(snoozed.snoozedUntil).toBe(NOW + BREAK_SNOOZE_MS);
    expect(snoozed.notified).toBe(false);
    expect(effectiveBreakDueAt(snoozed)).toBe(NOW + BREAK_SNOOZE_MS);
    expect(isBreakDue(snoozed, NOW)).toBe(false);
    expect(isBreakDue(snoozed, NOW + BREAK_SNOOZE_MS)).toBe(true);
    expect(isBreakDueSoon(snoozed, NOW)).toBe(true);
  });

  it('honors a custom snooze length', () => {
    const snoozed = snoozeBreak(state({ nextDueAt: NOW }), NOW, 60_000);
    expect(snoozed.snoozedUntil).toBe(NOW + 60_000);
  });
});

describe('break completion and pause', () => {
  it('counts a completed break and schedules the next interval', () => {
    const due = state({ nextDueAt: NOW, notified: true });
    const next = completeBreak(due, NOW, INTERVAL_MS);

    expect(next.completed).toBe(3);
    expect(next.nextDueAt).toBe(NOW + INTERVAL_MS);
    expect(next.snoozedUntil).toBeNull();
    expect(next.notified).toBe(false);
    expect(isBreakDue(next, NOW)).toBe(false);
  });

  it('resuming starts a fresh interval instead of an immediate reminder', () => {
    const paused = pauseBreaks(state({ nextDueAt: NOW - 60_000 }));
    const resumed = resumeBreaks(paused, NOW, INTERVAL_MS);
    expect(resumed.paused).toBe(false);
    expect(resumed.nextDueAt).toBe(NOW + INTERVAL_MS);
    expect(resumed.snoozedUntil).toBeNull();
    expect(resumed.notified).toBe(false);
  });

  it('notifies once per due event', () => {
    const due = state({ nextDueAt: NOW });
    expect(shouldNotifyBreak(due, NOW)).toBe(true);
    expect(shouldNotifyBreak({ ...due, notified: true }, NOW)).toBe(false);
    expect(shouldNotifyBreak({ ...due, notified: false }, NOW - 1)).toBe(false);
  });
});

describe('break daily reset', () => {
  it('keeps the count on the same day', () => {
    const current = state({ date: '2026-11-26' });
    expect(resetBreakDay(current, NOW, INTERVAL_MS, '2026-11-26')).toBe(current);
  });

  it('clears completed breaks and reschedules on a new day', () => {
    const current = state({
      date: '2026-11-25',
      completed: 5,
      nextDueAt: NOW - 10_000,
      snoozedUntil: NOW + 60_000,
      notified: true,
    });
    const next = resetBreakDay(current, NOW, INTERVAL_MS, '2026-11-26');
    expect(next.completed).toBe(0);
    expect(next.date).toBe('2026-11-26');
    expect(next.nextDueAt).toBe(NOW + INTERVAL_MS);
    expect(next.snoozedUntil).toBeNull();
    expect(next.notified).toBe(false);
  });

  it('keeps the paused flag across the daily reset', () => {
    const paused = pauseBreaks(state({ date: '2026-11-25' }));
    const next = resetBreakDay(paused, NOW, INTERVAL_MS, '2026-11-26');
    expect(next.paused).toBe(true);
  });
});

describe('break config fallback', () => {
  it('uses 45 minutes for missing or invalid intervals', () => {
    expect(breakIntervalMs({})).toBe(INTERVAL_MS);
    expect(breakIntervalMs({ interval: 0 })).toBe(INTERVAL_MS);
    expect(breakIntervalMs({ interval: 999 })).toBe(INTERVAL_MS);
    expect(breakIntervalMs({ interval: '30' })).toBe(INTERVAL_MS);
  });

  it('honors intervals inside the contract bounds', () => {
    expect(breakIntervalMs({ interval: 60 })).toBe(60 * 60_000);
  });

  it('falls back to both for an unknown reminder kind', () => {
    expect(breakKind({})).toBe('both');
    expect(breakKind({ kind: 'dance' })).toBe('both');
    expect(breakKind({ kind: 'stand' })).toBe('stand');
    expect(breakKindLabel('hydrate')).toBe('Drink water');
  });
});

describe('break persisted state normalization', () => {
  it('builds a fresh reminder for malformed data', () => {
    expect(normalizeBreakState(null, NOW, INTERVAL_MS, '2026-11-26')).toEqual(
      defaultBreakState(NOW, INTERVAL_MS, '2026-11-26'),
    );
  });

  it('repairs invalid fields without losing a valid count', () => {
    const normalized = normalizeBreakState(
      {
        nextDueAt: 'soon',
        paused: 'yes',
        snoozedUntil: Number.NaN,
        completed: 4,
        date: '2026-11-26',
        notified: 1,
      },
      NOW,
      INTERVAL_MS,
      '2026-11-26',
    );
    expect(normalized.nextDueAt).toBe(NOW + INTERVAL_MS);
    expect(normalized.paused).toBe(false);
    expect(normalized.snoozedUntil).toBeNull();
    expect(normalized.completed).toBe(4);
    expect(normalized.notified).toBe(false);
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
      interval: 45,
      kind: 'both',
      notify: this.notify,
    };
    return config[key] as T;
  }
}

interface BreaksHarness {
  service: BreaksService;
  ipc: FakeIpc;
  destroy: () => void;
}

function createBreaks(raw?: unknown, notify = true): BreaksHarness {
  const ipc = new FakeIpc();
  if (raw !== undefined) ipc.values.set('breakState', raw);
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
  const service = runInInjectionContext(injector, () => new BreaksService());
  return {
    service,
    ipc,
    destroy: () => (injector as Injector & { destroy(): void }).destroy(),
  };
}

async function flushWrites(): Promise<void> {
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
}

function storedState(ipc: FakeIpc): BreakState {
  const call = ipc.calls.at(-1);
  expect(call?.key).toBe('breakState');
  return call!.value as BreakState;
}

describe('breaks persistence', () => {
  it('persists snooze, completion, pause and resume', async () => {
    const now = Date.now();
    const { service, ipc, destroy } = createBreaks({
      nextDueAt: now + INTERVAL_MS,
      paused: false,
      snoozedUntil: null,
      completed: 2,
      date: toLocalDate(),
      notified: false,
    });
    try {
      await service.ready;
      expect(service.state().completed).toBe(2);

      service.snooze();
      await flushWrites();
      const snoozed = storedState(ipc);
      expect(snoozed.snoozedUntil).toBeGreaterThanOrEqual(now + BREAK_SNOOZE_MS - 1000);
      expect(snoozed.notified).toBe(false);

      service.complete();
      await flushWrites();
      const completed = storedState(ipc);
      expect(completed.completed).toBe(3);
      expect(completed.snoozedUntil).toBeNull();
      expect(completed.nextDueAt).toBeGreaterThan(Date.now() + INTERVAL_MS - 2000);

      service.pause();
      await flushWrites();
      expect(storedState(ipc).paused).toBe(true);

      service.resume();
      await flushWrites();
      const resumed = storedState(ipc);
      expect(resumed.paused).toBe(false);
      expect(resumed.nextDueAt).toBeGreaterThan(Date.now() + INTERVAL_MS - 2000);
    } finally {
      destroy();
    }
  });

  it('clears a stale daily count on load and persists it', async () => {
    const { service, ipc, destroy } = createBreaks({
      nextDueAt: Date.now() - 60_000,
      paused: false,
      snoozedUntil: null,
      completed: 4,
      date: '2020-01-01',
      notified: false,
    });
    try {
      await service.ready;
      expect(service.state().completed).toBe(0);
      expect(service.state().date).toBe(toLocalDate());
      await flushWrites();
      expect(storedState(ipc)).toMatchObject({
        completed: 0,
        date: toLocalDate(),
      });
    } finally {
      destroy();
    }
  });

  it('shows a chip only in the ten minute window', async () => {
    const soon = createBreaks({
      nextDueAt: Date.now() + 5 * 60_000,
      paused: false,
      snoozedUntil: null,
      completed: 0,
      date: toLocalDate(),
      notified: false,
    });
    const later = createBreaks({
      nextDueAt: Date.now() + 20 * 60_000,
      paused: false,
      snoozedUntil: null,
      completed: 0,
      date: toLocalDate(),
      notified: false,
    });
    try {
      await soon.service.ready;
      await later.service.ready;
      expect(soon.service.wantsChip()).toBe(true);
      expect(later.service.wantsChip()).toBe(false);
    } finally {
      soon.destroy();
      later.destroy();
    }
  });

  it('reads the notification toggle from config', async () => {
    const on = createBreaks(undefined, true);
    const off = createBreaks(undefined, false);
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

  it('notifies once per due event, only when enabled', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-11-26T10:00:00'));
      const start = Date.now();
      const on = createBreaks(
        {
          nextDueAt: start + 1_000,
          paused: false,
          snoozedUntil: null,
          completed: 1,
          date: toLocalDate(),
          notified: false,
        },
        true,
      );
      await on.service.ready;

      vi.setSystemTime(start + 2_000);
      (on.service as unknown as { tick(): void }).tick();

      expect(on.ipc.notifications).toHaveLength(1);
      expect(on.ipc.notifications[0]!.title).toBe('Time for a break');
      expect(on.ipc.notifications[0]!.body).toContain('45 minutes');
      expect(on.service.state().notified).toBe(true);

      // The same due event must not notify again.
      (on.service as unknown as { tick(): void }).tick();
      expect(on.ipc.notifications).toHaveLength(1);
      on.destroy();

      // Loading an already-overdue reminder must not pop at launch.
      const off = createBreaks(
        {
          nextDueAt: start + 1_000,
          paused: false,
          snoozedUntil: null,
          completed: 1,
          date: toLocalDate(),
          notified: false,
        },
        true,
      );
      await off.service.ready;
      expect(off.ipc.notifications).toHaveLength(0);
      expect(off.service.state().notified).toBe(true);
      off.destroy();
    } finally {
      vi.useRealTimers();
    }
  });
});
