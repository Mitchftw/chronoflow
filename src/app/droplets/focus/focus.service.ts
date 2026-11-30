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

export type FocusStatus = 'idle' | 'focus' | 'break' | 'paused';

/** Persisted under the `focusState` store key (see the droplet contract). */
export interface FocusState {
  status: FocusStatus;
  endsAt: number | null;
  remainingMs: number;
  completed: number;
  date: string;
}

export interface FocusDurations {
  focusMs: number;
  breakMs: number;
}

export interface FocusTickResult {
  state: FocusState;
  /** A focus block ended on this tick (count it and notify once). */
  completedFocus: boolean;
  /** A break ended on this tick. */
  completedBreak: boolean;
}

export const FOCUS_STATE_KEY = 'focusState';
export const DEFAULT_FOCUS_MINUTES = 25;
export const DEFAULT_BREAK_MINUTES = 5;
const MIN_FOCUS_MINUTES = 5;
const MAX_FOCUS_MINUTES = 120;
const MIN_BREAK_MINUTES = 1;
const MAX_BREAK_MINUTES = 30;
const MINUTE_MS = 60_000;

export function defaultFocusState(date: string = toLocalDate()): FocusState {
  return { status: 'idle', endsAt: null, remainingMs: 0, completed: 0, date };
}

function minutesInRange(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  return typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
    ? value
    : fallback;
}

/** Defensive config read: bad or missing values fall back to the defaults. */
export function focusDurations(config: {
  focusLength?: unknown;
  breakLength?: unknown;
}): FocusDurations {
  const focusMinutes = minutesInRange(
    config.focusLength,
    DEFAULT_FOCUS_MINUTES,
    MIN_FOCUS_MINUTES,
    MAX_FOCUS_MINUTES,
  );
  const breakMinutes = minutesInRange(
    config.breakLength,
    DEFAULT_BREAK_MINUTES,
    MIN_BREAK_MINUTES,
    MAX_BREAK_MINUTES,
  );
  return {
    focusMs: Math.round(focusMinutes * MINUTE_MS),
    breakMs: Math.round(breakMinutes * MINUTE_MS),
  };
}

/** Time left in the current focus/break block, frozen at `remainingMs` when paused. */
export function remainingFocusMs(state: FocusState, now: number): number {
  if (state.status === 'idle') return 0;
  if (state.endsAt !== null) return Math.max(0, state.endsAt - now);
  return Math.max(0, state.remainingMs);
}

/** Zero the daily counter when the local calendar day changes. */
export function resetFocusDay(
  state: FocusState,
  date: string = toLocalDate(),
): FocusState {
  return state.date === date ? state : { ...state, completed: 0, date };
}

/**
 * Advance a running focus or break block. A finished focus block immediately
 * starts a break; a finished break returns to idle. Missed transitions (app
 * closed) resolve in one call using the stored `endsAt`, so a long gap does
 * not start a fresh break when the window reopens.
 */
export function tickFocus(
  state: FocusState,
  now: number,
  durations: FocusDurations,
): FocusTickResult {
  let next = state;
  let completedFocus = false;
  let completedBreak = false;

  if (next.status === 'focus' && next.endsAt !== null && now >= next.endsAt) {
    completedFocus = true;
    next = {
      ...next,
      status: 'break',
      endsAt: next.endsAt + durations.breakMs,
      remainingMs: durations.breakMs,
    };
  }

  if (next.status === 'break' && next.endsAt !== null && now >= next.endsAt) {
    completedBreak = true;
    next = { ...next, status: 'idle', endsAt: null, remainingMs: 0 };
  }

  return { state: next, completedFocus, completedBreak };
}

/** `mm:ss` countdown used by the panel. */
export function formatFocusCountdown(ms: number): string {
  const totalSeconds = Math.ceil(Math.max(0, ms) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/** Compact chip label: minutes while more than a minute remains, then seconds. */
export function compactFocusCountdown(ms: number): string {
  const totalSeconds = Math.ceil(Math.max(0, ms) / 1000);
  if (totalSeconds >= 60) return `${Math.ceil(totalSeconds / 60)}m`;
  return `${totalSeconds}s`;
}

/** Validate persisted state; anything malformed becomes a clean idle state. */
export function normalizeFocusState(
  raw: unknown,
  date: string = toLocalDate(),
): FocusState {
  if (!raw || typeof raw !== 'object') return defaultFocusState(date);
  const value = raw as Record<string, unknown>;
  const rawStatus = value['status'];
  const status: FocusStatus =
    rawStatus === 'focus' ||
    rawStatus === 'break' ||
    rawStatus === 'paused' ||
    rawStatus === 'idle'
      ? rawStatus
      : 'idle';
  const endsAt =
    typeof value['endsAt'] === 'number' && Number.isFinite(value['endsAt'])
      ? value['endsAt']
      : null;
  const remainingMs =
    typeof value['remainingMs'] === 'number' &&
    Number.isFinite(value['remainingMs']) &&
    value['remainingMs'] >= 0
      ? value['remainingMs']
      : 0;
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

  let state: FocusState = {
    status,
    endsAt,
    remainingMs,
    completed,
    date: storedDate,
  };

  if ((status === 'focus' || status === 'break') && endsAt === null) {
    state = { ...state, status: 'idle', remainingMs: 0 };
  }
  if (status === 'paused' && remainingMs <= 0) {
    state = { ...state, status: 'idle' };
  }
  if (state.status === 'idle') {
    state = { ...state, endsAt: null, remainingMs: 0 };
  }

  return resetFocusDay(state, date);
}

/**
 * Focus add-on runtime. Owns the countdown, the daily completed count and the
 * optional completion notification. State is persisted under `focusState`.
 */
@Injectable({ providedIn: 'root' })
export class FocusService {
  private registry = inject(DropletRegistryService);
  private ipc = inject(IpcService);
  private destroyRef = inject(DestroyRef);

  private readonly _state = signal<FocusState>(defaultFocusState());
  private readonly now = signal(Date.now());
  private ticker: ReturnType<typeof setInterval> | null = null;
  private loaded = false;
  private interacted = false;
  private writeQueue: Promise<void> = Promise.resolve();

  /** Resolves once the persisted state has been read (used by tests). */
  readonly ready: Promise<void>;

  readonly state = this._state.asReadonly();
  readonly enabled = computed(() => this.registry.isEnabled('focus'));

  readonly durations = computed<FocusDurations>(() =>
    focusDurations({
      focusLength: this.registry.configValue('focus', 'focusLength'),
      breakLength: this.registry.configValue('focus', 'breakLength'),
    }),
  );
  readonly notifyEnabled = computed(
    () => this.registry.configValue<boolean>('focus', 'notify') === true,
  );
  readonly focusMinutes = computed(() =>
    Math.round(this.durations().focusMs / MINUTE_MS),
  );
  readonly breakMinutes = computed(() =>
    Math.round(this.durations().breakMs / MINUTE_MS),
  );

  readonly status = computed(() => this._state().status);
  readonly isIdle = computed(() => this.status() === 'idle');
  readonly isFocusing = computed(() => this.status() === 'focus');
  readonly isOnBreak = computed(() => this.status() === 'break');
  readonly isPaused = computed(() => this.status() === 'paused');

  /** Daily counter, hidden when the persisted day is stale. */
  readonly completedToday = computed(() =>
    this._state().date === toLocalDate(new Date(this.now()))
      ? this._state().completed
      : 0,
  );
  readonly remainingMs = computed(() =>
    remainingFocusMs(this._state(), this.now()),
  );
  readonly remainingLabel = computed(() =>
    formatFocusCountdown(this.remainingMs()),
  );
  readonly compactRemaining = computed(() =>
    compactFocusCountdown(this.remainingMs()),
  );
  /** A chip is useful while a focus block runs or is paused. */
  readonly wantsChip = computed(
    () =>
      this.enabled() &&
      (this._state().status === 'focus' || this._state().status === 'paused'),
  );
  readonly chipLabel = computed(() => this.compactRemaining());

  constructor() {
    this.ready = this.load();

    effect(() => {
      const on = this.enabled();
      const active =
        this._state().status === 'focus' || this._state().status === 'break';
      // Countdown at 1 s only while a block runs; a slow date-rollover tick
      // while idle keeps the daily counter honest across midnight.
      const interval = !on ? 0 : active ? 1000 : 30_000;
      untracked(() => this.setTicker(interval));
    });

    this.destroyRef.onDestroy(() => {
      this.setTicker(0);
      this.persist();
    });
  }

  start(): void {
    this.interacted = true;
    const now = Date.now();
    const durations = this.durations();
    const state = resetFocusDay(this._state(), toLocalDate(new Date(now)));
    this.now.set(now);
    this.commit({
      ...state,
      status: 'focus',
      endsAt: now + durations.focusMs,
      remainingMs: durations.focusMs,
    });
  }

  pause(): void {
    const state = this._state();
    if (state.status !== 'focus') return;
    const now = Date.now();
    const remaining = remainingFocusMs(state, now);
    if (remaining <= 0) {
      // Reaching zero completes the block exactly once. Reuse the normal tick
      // transition so a pause at the deadline behaves like a natural finish
      // instead of silently resetting without counting the session.
      this.tick();
      return;
    }
    this.interacted = true;
    this.now.set(now);
    this.commit({
      ...state,
      status: 'paused',
      endsAt: null,
      remainingMs: remaining,
    });
  }

  resume(): void {
    const state = this._state();
    if (state.status !== 'paused') return;
    const remaining = Math.max(1000, state.remainingMs);
    const now = Date.now();
    this.interacted = true;
    this.now.set(now);
    this.commit({
      ...state,
      status: 'focus',
      endsAt: now + remaining,
      remainingMs: remaining,
    });
  }

  reset(): void {
    const state = resetFocusDay(this._state());
    this.interacted = true;
    this.now.set(Date.now());
    this.commit({ ...state, status: 'idle', endsAt: null, remainingMs: 0 });
  }

  /** Skip the current break and return to idle. */
  skipBreak(): void {
    if (this._state().status !== 'break') return;
    this.reset();
  }

  private tick(): void {
    const now = Date.now();
    this.now.set(now);

    const today = toLocalDate(new Date(now));
    let state = this._state();
    const dayReset = resetFocusDay(state, today);
    if (dayReset !== state) {
      state = dayReset;
      this.commit(state);
    }

    if (state.status !== 'focus' && state.status !== 'break') return;

    const result = tickFocus(state, now, this.durations());
    if (!result.completedFocus && !result.completedBreak) return;

    let next = result.state;
    if (result.completedFocus) {
      next = { ...next, completed: next.completed + 1 };
      this.notifyFocusComplete();
    }
    this.commit(next);
  }

  private notifyFocusComplete(): void {
    if (!this.notifyEnabled()) return;
    const minutes = this.breakMinutes();
    const length = minutes === 1 ? '1 minute' : `${minutes} minutes`;
    void this.ipc.notify({
      title: 'Focus session complete',
      body: `Nice work. Take a ${length} break.`,
    });
  }

  private async load(): Promise<void> {
    let raw: unknown = null;
    try {
      raw = await this.ipc.getSetting<unknown>(FOCUS_STATE_KEY);
    } catch {
      // A missing/broken store should not stop the add-on from working.
    }
    if (this.interacted) {
      this.loaded = true;
      return;
    }

    const today = toLocalDate();
    const now = Date.now();
    let state = normalizeFocusState(raw, today);
    const result = tickFocus(state, now, this.durations());
    if (result.completedFocus) {
      state = { ...result.state, completed: result.state.completed + 1 };
    } else {
      state = result.state;
    }

    this.now.set(now);
    this._state.set(state);
    this.loaded = true;
    this.persist();
  }

  private commit(state: FocusState): void {
    this._state.set(state);
    this.persist();
  }

  private persist(): void {
    if (!this.loaded) return;
    const snapshot = { ...this._state() };
    this.writeQueue = this.writeQueue
      .then(() => this.ipc.setSettings(FOCUS_STATE_KEY, snapshot))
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
