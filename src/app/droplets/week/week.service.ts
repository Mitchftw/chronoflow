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
import {
  entryDurationMs,
  formatDurationMs,
  toLocalDate,
} from '../../utils/time';
import type { TimeEntry } from '../../models/time-entry';
import { dailyGoalHours } from '../today/today.service';

export const WEEK_REFRESH_MS = 60_000;
export const DEFAULT_WORKDAYS = 5;

const DAY_LABELS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;
const DAY_SHORT_LABELS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] as const;

export interface WeekDaySummary {
  date: string;
  label: string;
  shortLabel: string;
  isToday: boolean;
  totalMs: number;
  /** 0..1 against the daily goal, for the bar height. */
  percentOfGoal: number;
}

export interface WeekSummary {
  days: WeekDaySummary[];
  totalMs: number;
  targetMs: number;
  remainingMs: number;
  overMs: number;
  /** 0..1 against the weekly target. */
  progress: number;
}

export function weekWorkdays(value: unknown): number {
  return typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 1 &&
    value <= 7
    ? Math.round(value)
    : DEFAULT_WORKDAYS;
}

/** Monday 00:00 local for the week containing `date`. */
export function startOfWeekMonday(date: Date): Date {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offset = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - offset);
  return start;
}

export function weekDates(now: Date): {
  date: string;
  label: string;
  shortLabel: string;
  isToday: boolean;
}[] {
  const start = startOfWeekMonday(now);
  const today = toLocalDate(now);
  return DAY_LABELS.map((label, index) => {
    const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
    const date = toLocalDate(day);
    return {
      date,
      label,
      shortLabel: DAY_SHORT_LABELS[index]!,
      isToday: date === today,
    };
  });
}

/** Seven day totals plus the weekly target for the week containing `now`. */
export function buildWeekSummary(
  entries: readonly TimeEntry[],
  now: Date,
  goalHours: number,
  workdays: number,
): WeekSummary {
  const goalMs = goalHours * 3_600_000;
  const days = weekDates(now).map((day) => {
    const totalMs = entries
      .filter((entry) => entry.date === day.date)
      .reduce((total, entry) => total + entryDurationMs(entry, now), 0);
    return {
      ...day,
      totalMs,
      percentOfGoal:
        goalMs > 0 ? Math.min(1, Math.max(0, totalMs / goalMs)) : 0,
    };
  });
  const totalMs = days.reduce((total, day) => total + day.totalMs, 0);
  const targetMs = goalMs * workdays;
  return {
    days,
    totalMs,
    targetMs,
    remainingMs: Math.max(0, targetMs - totalMs),
    overMs: Math.max(0, totalMs - targetMs),
    progress: targetMs > 0 ? Math.min(1, Math.max(0, totalMs / targetMs)) : 0,
  };
}

/**
 * Week add-on data: the current week's seven day totals against
 * `dailyGoalHours * workdays`. Refreshes every 60 s and on timer changes.
 */
@Injectable({ providedIn: 'root' })
export class WeekService {
  private registry = inject(DropletRegistryService);
  private db = inject(DatabaseService);
  private settings = inject(SettingsService);
  private timer = inject(TimerService);
  private destroyRef = inject(DestroyRef);

  private readonly now = signal(Date.now());
  private ticker: ReturnType<typeof setInterval> | null = null;
  private lastTimerKey = '';

  readonly enabled = computed(() => this.registry.isEnabled('week'));
  readonly goalHours = computed(() =>
    dailyGoalHours(this.settings.settings().dailyGoalHours),
  );
  readonly workdays = computed(() =>
    weekWorkdays(this.registry.configValue('week', 'workdays')),
  );

  readonly summary = computed<WeekSummary>(() =>
    buildWeekSummary(
      this.db.timeEntries(),
      new Date(this.now()),
      this.goalHours(),
      this.workdays(),
    ),
  );

  readonly days = computed(() => this.summary().days);
  readonly totalMs = computed(() => this.summary().totalMs);
  readonly targetMs = computed(() => this.summary().targetMs);
  readonly remainingMs = computed(() => this.summary().remainingMs);
  readonly overMs = computed(() => this.summary().overMs);
  readonly progress = computed(() => this.summary().progress);

  readonly totalLabel = computed(() => formatDurationMs(this.totalMs()));
  readonly targetLabel = computed(() => formatDurationMs(this.targetMs()));
  readonly remainingLabel = computed(() =>
    formatDurationMs(this.remainingMs()),
  );
  readonly overLabel = computed(() => formatDurationMs(this.overMs()));

  /** One-line status for the notch shelf. */
  readonly shelfStatus = computed(() =>
    `${this.totalLabel()} of ${this.targetLabel()}`,
  );

  constructor() {
    effect(() => {
      const on = this.enabled();
      untracked(() => this.setTicker(on ? WEEK_REFRESH_MS : 0));
    });

    effect(() => {
      const key = `${this.timer.isRunning()}:${this.timer.issueId() ?? ''}`;
      if (key === this.lastTimerKey) return;
      this.lastTimerKey = key;
      untracked(() => this.refresh());
    });

    this.destroyRef.onDestroy(() => this.setTicker(0));
  }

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
