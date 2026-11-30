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
import { DatabaseService } from '../../services/database.service';
import { SettingsService } from '../../services/settings.service';
import { TimerService } from '../../services/timer.service';
import { entryDurationMs, formatDurationMs, toLocalDate } from '../../utils/time';
import type { TimeEntry } from '../../models/time-entry';

export const TODAY_REFRESH_MS = 30_000;
export const DEFAULT_DAILY_GOAL_HOURS = 8;

export interface TodaySummary {
  date: string;
  totalMs: number;
  goalMs: number;
  /** Never negative; see `overMs` for time past the goal. */
  remainingMs: number;
  overMs: number;
  entryCount: number;
  /** 0..1 for the progress ring. */
  progress: number;
}

export function dailyGoalHours(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : DEFAULT_DAILY_GOAL_HOURS;
}

export function buildTodaySummary(
  entries: readonly TimeEntry[],
  goalHours: number,
  now: Date,
): TodaySummary {
  const goalMs = goalHours * 3_600_000;
  const totalMs = entries.reduce(
    (total, entry) => total + entryDurationMs(entry, now),
    0,
  );
  return {
    date: toLocalDate(now),
    totalMs,
    goalMs,
    remainingMs: Math.max(0, goalMs - totalMs),
    overMs: Math.max(0, totalMs - goalMs),
    entryCount: entries.length,
    progress: goalMs > 0 ? Math.min(1, Math.max(0, totalMs / goalMs)) : 0,
  };
}

/**
 * Today add-on data: tracked time against the daily goal. Recomputes from the
 * local database every 30 s and whenever the timer starts or stops, so a
 * running timer is included in the total.
 */
@Injectable({ providedIn: 'root' })
export class TodayService {
  private registry = inject(DropletRegistryService);
  private db = inject(DatabaseService);
  private settings = inject(SettingsService);
  private timer = inject(TimerService);
  private destroyRef = inject(DestroyRef);

  private readonly now = signal(Date.now());
  private ticker: ReturnType<typeof setInterval> | null = null;
  private lastTimerKey = '';

  readonly enabled = computed(() => this.registry.isEnabled('today'));
  readonly goalHours = computed(() =>
    dailyGoalHours(this.settings.settings().dailyGoalHours),
  );

  readonly entries = computed<TimeEntry[]>(() =>
    this.db.getTimeEntriesForDate(toLocalDate(new Date(this.now()))),
  );

  readonly summary = computed<TodaySummary>(() =>
    buildTodaySummary(this.entries(), this.goalHours(), new Date(this.now())),
  );

  readonly totalMs = computed(() => this.summary().totalMs);
  readonly goalMs = computed(() => this.summary().goalMs);
  readonly remainingMs = computed(() => this.summary().remainingMs);
  readonly overMs = computed(() => this.summary().overMs);
  readonly entryCount = computed(() => this.summary().entryCount);
  readonly progress = computed(() => this.summary().progress);
  readonly totalLabel = computed(() => formatDurationMs(this.totalMs()));
  readonly goalLabel = computed(() => `${this.goalHours()}h`);
  readonly remainingLabel = computed(() =>
    formatDurationMs(this.remainingMs()),
  );
  readonly overLabel = computed(() => formatDurationMs(this.overMs()));

  /** One-line status for the notch shelf. */
  readonly shelfStatus = computed(() =>
    `${this.totalLabel()} of ${this.goalLabel()}`,
  );

  constructor() {
    effect(() => {
      const on = this.enabled();
      untracked(() => this.setTicker(on ? TODAY_REFRESH_MS : 0));
    });

    // Timer state changes are the moments a time entry is created or closed.
    effect(() => {
      const key = `${this.timer.isRunning()}:${this.timer.issueId() ?? ''}`;
      if (key === this.lastTimerKey) return;
      this.lastTimerKey = key;
      untracked(() => this.refresh());
    });

    this.destroyRef.onDestroy(() => this.setTicker(0));
  }

  /** Refresh the clock and re-read entries (also used after an add-on edit). */
  refresh(): void {
    this.now.set(Date.now());
    void this.db.reloadTimeEntries();
  }

  private setTicker(intervalMs: number): void {
    if (this.ticker !== null) {
      clearInterval(this.ticker);
      this.ticker = null;
    }
    if (intervalMs > 0) {
      this.ticker = setInterval(() => this.refresh(), intervalMs);
    }
  }
}
