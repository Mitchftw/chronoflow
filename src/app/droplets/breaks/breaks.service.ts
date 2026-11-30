import {
  DestroyRef,
  Injectable,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { DropletRegistryService } from '../droplet-registry.service';
import { IpcService } from '../../services/ipc.service';
import { toLocalDate } from '../../utils/time';

export type BreakKind = 'stand' | 'hydrate' | 'both';

/** Persisted under the `breakState` store key (see the droplet contract). */
export interface BreakState {
  nextDueAt: number;
  paused: boolean;
  snoozedUntil: number | null;
  completed: number;
  date: string;
  /** True once the current due event has been handled, so it never repeats. */
  notified: boolean;
}

export const BREAK_STATE_KEY = 'breakState';
export const DEFAULT_BREAK_INTERVAL_MINUTES = 45;
export const BREAK_SNOOZE_MS = 5 * 60_000;
export const BREAK_CHIP_WINDOW_MS = 10 * 60_000;
const MIN_INTERVAL_MINUTES = 15;
const MAX_INTERVAL_MINUTES = 120;
const MINUTE_MS = 60_000;

export function breakIntervalMs(config: { interval?: unknown }): number {
  const minutes =
    typeof config.interval === 'number' &&
    Number.isFinite(config.interval) &&
    config.interval >= MIN_INTERVAL_MINUTES &&
    config.interval <= MAX_INTERVAL_MINUTES
      ? config.interval
      : DEFAULT_BREAK_INTERVAL_MINUTES;
  return Math.round(minutes * MINUTE_MS);
}

/** Defensive config read for the reminder kind. */
export function breakKind(config: { kind?: unknown }): BreakKind {
  return config.kind === 'stand' || config.kind === 'hydrate' || config.kind === 'both'
    ? config.kind
    : 'both';
}

export function breakKindLabel(kind: BreakKind): string {
  switch (kind) {
    case 'stand':
      return 'Stand up';
    case 'hydrate':
      return 'Drink water';
    default:
      return 'Stand up & drink water';
  }
}

export function defaultBreakState(
  now: number,
  intervalMs: number,
  date: string = toLocalDate(),
): BreakState {
  return {
    nextDueAt: now + intervalMs,
    paused: false,
    snoozedUntil: null,
    completed: 0,
    date,
    notified: false,
  };
}

/** The effective due time: a snooze postpones the current reminder. */
export function effectiveBreakDueAt(state: BreakState): number {
  return state.snoozedUntil ?? state.nextDueAt;
}

export function breakRemainingMs(state: BreakState, now: number): number {
  return Math.max(0, effectiveBreakDueAt(state) - now);
}

export function isBreakDue(state: BreakState, now: number): boolean {
  return !state.paused && now >= effectiveBreakDueAt(state);
}

/** Due within the chip window (includes due and snoozed reminders). */
export function isBreakDueSoon(
  state: BreakState,
  now: number,
  windowMs: number = BREAK_CHIP_WINDOW_MS,
): boolean {
  if (state.paused) return false;
  return effectiveBreakDueAt(state) - now <= windowMs;
}

export function shouldNotifyBreak(state: BreakState, now: number): boolean {
  return !state.notified && isBreakDue(state, now);
}

/** Zero the daily counter when the local calendar day changes. */
export function resetBreakDay(
  state: BreakState,
  now: number,
  intervalMs: number,
  date: string = toLocalDate(),
): BreakState {
  if (state.date === date) return state;
  return {
    ...state,
    completed: 0,
    date,
    nextDueAt: now + intervalMs,
    snoozedUntil: null,
    notified: false,
  };
}

export function snoozeBreak(
  state: BreakState,
  now: number,
  snoozeMs: number = BREAK_SNOOZE_MS,
): BreakState {
  return { ...state, snoozedUntil: now + snoozeMs, notified: false };
}

export function completeBreak(
  state: BreakState,
  now: number,
  intervalMs: number,
): BreakState {
  return {
    ...state,
    nextDueAt: now + intervalMs,
    snoozedUntil: null,
    completed: state.completed + 1,
    notified: false,
  };
}

export function pauseBreaks(state: BreakState): BreakState {
  return { ...state, paused: true };
}

/** Resuming always starts a fresh interval, never an immediate reminder. */
export function resumeBreaks(
  state: BreakState,
  now: number,
  intervalMs: number,
): BreakState {
  return {
    ...state,
    paused: false,
    nextDueAt: now + intervalMs,
    snoozedUntil: null,
    notified: false,
  };
}

export function normalizeBreakState(
  raw: unknown,
  now: number,
  intervalMs: number,
  date: string = toLocalDate(),
): BreakState {
  const fallback = defaultBreakState(now, intervalMs, date);
  if (!raw || typeof raw !== 'object') return fallback;
  const value = raw as Record<string, unknown>;
  const nextDueAt =
    typeof value['nextDueAt'] === 'number' && Number.isFinite(value['nextDueAt'])
      ? value['nextDueAt']
      : fallback.nextDueAt;
  const snoozedUntil =
    typeof value['snoozedUntil'] === 'number' && Number.isFinite(value['snoozedUntil'])
      ? value['snoozedUntil']
      : null;
  const completed =
    typeof value['completed'] === 'number' &&
    Number.isFinite(value['completed']) &&
    value['completed'] >= 0
      ? Math.floor(value['completed'])
      : 0;
  const storedDate =
    typeof value['date'] === 'string' && value['date'].length > 0
      ? value['date']
      : date;

  const state: BreakState = {
    nextDueAt,
    paused: value['paused'] === true,
    snoozedUntil,
    completed,
    date: storedDate,
    notified: value['notified'] === true,
  };
  return resetBreakDay(state, now, intervalMs, date);
}

/** `mm:ss` countdown used by the panel. */
export function formatBreakCountdown(ms: number): string {
  const totalSeconds = Math.ceil(Math.max(0, ms) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/** Compact chip label: `Now`, minutes, then seconds inside the last minute. */
export function compactBreakCountdown(ms: number, due: boolean): string {
  if (due) return 'Now';
  const totalSeconds = Math.ceil(Math.max(0, ms) / 1000);
  if (totalSeconds >= 60) return `${Math.ceil(totalSeconds / 60)}m`;
  return `${totalSeconds}s`;
}

/**
 * Breaks add-on runtime. Owns the interval, snooze/pause state, daily
 * completed count and the once-per-due-event notification.
 */
@Injectable({ providedIn: 'root' })
export class BreaksService {
  private registry = inject(DropletRegistryService);
  private ipc = inject(IpcService);
  private destroyRef = inject(DestroyRef);

  private readonly _state = signal<BreakState>(
    defaultBreakState(Date.now(), DEFAULT_BREAK_INTERVAL_MINUTES * MINUTE_MS),
  );
  private readonly now = signal(Date.now());
  private ticker: ReturnType<typeof setInterval> | null = null;
  private loaded = false;
  private interacted = false;
  private writeQueue: Promise<void> = Promise.resolve();

  /** Resolves once the persisted state has been read (used by tests). */
  readonly ready: Promise<void>;

  readonly state = this._state.asReadonly();
  readonly enabled = computed(() => this.registry.isEnabled('breaks'));

  readonly intervalMs = computed(() =>
    breakIntervalMs({ interval: this.registry.configValue('breaks', 'interval') }),
  );
  readonly intervalMinutes = computed(() =>
    Math.round(this.intervalMs() / MINUTE_MS),
  );
  readonly kind = computed<BreakKind>(() =>
    breakKind({ kind: this.registry.configValue('breaks', 'kind') }),
  );
  readonly kindLabel = computed(() => breakKindLabel(this.kind()));
  readonly notifyEnabled = computed(
    () => this.registry.configValue<boolean>('breaks', 'notify') === true,
  );

  readonly paused = computed(() => this._state().paused);
  readonly due = computed(() => isBreakDue(this._state(), this.now()));
  readonly dueSoon = computed(() => isBreakDueSoon(this._state(), this.now()));
  readonly remainingMs = computed(() => breakRemainingMs(this._state(), this.now()));
  readonly remainingLabel = computed(() =>
    formatBreakCountdown(this.remainingMs()),
  );
  readonly compactRemaining = computed(() =>
    compactBreakCountdown(this.remainingMs(), this.due()),
  );
  readonly snoozed = computed(() => this._state().snoozedUntil !== null);
  readonly completedToday = computed(() =>
    this._state().date === toLocalDate(new Date(this.now()))
      ? this._state().completed
      : 0,
  );

  /** A chip appears only when a reminder is due soon, due or snoozed. */
  readonly wantsChip = computed(
    () =>
      this.enabled() &&
      !this._state().paused &&
      (this.dueSoon() || this._state().snoozedUntil !== null),
  );
  readonly chipLabel = computed(() => this.compactRemaining());

  constructor() {
    this.ready = this.load();

    effect(() => {
      const on = this.enabled();
      untracked(() => this.setTicker(on ? 1000 : 0));
    });

    this.destroyRef.onDestroy(() => {
      this.setTicker(0);
      this.persist();
    });
  }

  snooze(): void {
    const now = Date.now();
    this.interacted = true;
    this.now.set(now);
    this.commit(snoozeBreak(this._state(), now));
  }

  /** Mark the current break as taken and schedule the next one. */
  complete(): void {
    const now = Date.now();
    this.interacted = true;
    this.now.set(now);
    this.commit(completeBreak(this._state(), now, this.intervalMs()));
  }

  pause(): void {
    this.interacted = true;
    this.now.set(Date.now());
    this.commit(pauseBreaks(this._state()));
  }

  resume(): void {
    const now = Date.now();
    this.interacted = true;
    this.now.set(now);
    this.commit(resumeBreaks(this._state(), now, this.intervalMs()));
  }

  togglePause(): void {
    if (this._state().paused) {
      this.resume();
    } else {
      this.pause();
    }
  }

  private tick(): void {
    const now = Date.now();
    this.now.set(now);

    let state = this._state();
    const dayReset = resetBreakDay(
      state,
      now,
      this.intervalMs(),
      toLocalDate(new Date(now)),
    );
    if (dayReset !== state) {
      state = dayReset;
      this.commit(state);
    }

    if (!shouldNotifyBreak(state, now)) return;

    // Mark the event handled before notifying, so a failed notification cannot
    // retry every second for the rest of the interval.
    this.commit({ ...state, notified: true });
    if (this.notifyEnabled()) {
      void this.ipc.notify({
        title: 'Time for a break',
        body: `${this.kindLabel()} — you have been at it for ${this.intervalMinutes()} minutes.`,
      });
    }
  }

  private async load(): Promise<void> {
    let raw: unknown = null;
    try {
      raw = await this.ipc.getSetting<unknown>(BREAK_STATE_KEY);
    } catch {
      // Keep working with the default state if the store is unavailable.
    }
    if (this.interacted) {
      this.loaded = true;
      return;
    }

    const now = Date.now();
    const intervalMs = this.intervalMs();
    let state = normalizeBreakState(raw, now, intervalMs);

    // An overdue reminder from before the app restarted should not pop a
    // notification at launch; it becomes due and waits for the user instead.
    if (shouldNotifyBreak(state, now)) {
      state = { ...state, notified: true };
    }

    this.now.set(now);
    this._state.set(state);
    this.loaded = true;
    this.persist();
  }

  private commit(state: BreakState): void {
    this._state.set(state);
    this.persist();
  }

  private persist(): void {
    if (!this.loaded) return;
    const snapshot = { ...this._state() };
    this.writeQueue = this.writeQueue
      .then(() => this.ipc.setSettings(BREAK_STATE_KEY, snapshot))
      .catch(() => undefined);
  }

  private setTicker(intervalMs: number): void {
    if (this.ticker !== null) {
      clearInterval(this.ticker);
      this.ticker = null;
    }
    if (intervalMs > 0) {
      this.ticker = setInterval(() => this.tick(), intervalMs);
    }
  }
}
