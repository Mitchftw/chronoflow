import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DAILY_GOAL_HOURS,
  buildTodaySummary,
  dailyGoalHours,
} from './today.service';
import type { TimeEntry } from '../../models/time-entry';

const NOW = new Date(2026, 10, 26, 12, 0, 0);
const HOUR = 3_600_000;

function entry(overrides: Partial<TimeEntry> = {}): TimeEntry {
  return {
    id: crypto.randomUUID(),
    issueId: 'issue-1',
    startTime: '09:00',
    endTime: '10:30',
    date: '2026-11-26',
    note: '',
    jiraWorklogId: null,
    ...overrides,
  };
}

describe('today summary', () => {
  it('adds closed entries and the open running entry up to now', () => {
    const summary = buildTodaySummary(
      [
        entry({ startTime: '09:00', endTime: '10:30' }),
        entry({ startTime: '11:00', endTime: null }),
      ],
      8,
      NOW,
    );

    expect(summary.totalMs).toBe(2.5 * HOUR);
    expect(summary.goalMs).toBe(8 * HOUR);
    expect(summary.remainingMs).toBe(5.5 * HOUR);
    expect(summary.overMs).toBe(0);
    expect(summary.entryCount).toBe(2);
    expect(summary.progress).toBeCloseTo(2.5 / 8, 5);
    expect(summary.date).toBe('2026-11-26');
  });

  it('caps progress at one and reports time over the goal', () => {
    const summary = buildTodaySummary(
      [entry({ startTime: '09:00', endTime: '12:00' })],
      2,
      NOW,
    );

    expect(summary.totalMs).toBe(3 * HOUR);
    expect(summary.remainingMs).toBe(0);
    expect(summary.overMs).toBe(1 * HOUR);
    expect(summary.progress).toBe(1);
  });

  it('returns an empty zero summary when nothing is tracked', () => {
    const summary = buildTodaySummary([], 8, NOW);
    expect(summary.totalMs).toBe(0);
    expect(summary.entryCount).toBe(0);
    expect(summary.progress).toBe(0);
  });

  it('ignores open entries from another day', () => {
    const summary = buildTodaySummary(
      [entry({ date: '2026-11-25', startTime: '09:00', endTime: null })],
      8,
      NOW,
    );
    expect(summary.totalMs).toBe(0);
  });
});

describe('daily goal fallback', () => {
  it('uses eight hours for missing or invalid values', () => {
    expect(dailyGoalHours(undefined)).toBe(DEFAULT_DAILY_GOAL_HOURS);
    expect(dailyGoalHours(0)).toBe(DEFAULT_DAILY_GOAL_HOURS);
    expect(dailyGoalHours(-4)).toBe(DEFAULT_DAILY_GOAL_HOURS);
    expect(dailyGoalHours(Number.NaN)).toBe(DEFAULT_DAILY_GOAL_HOURS);
    expect(dailyGoalHours('7')).toBe(DEFAULT_DAILY_GOAL_HOURS);
  });

  it('honors a valid goal, including half hours', () => {
    expect(dailyGoalHours(7.5)).toBe(7.5);
  });
});
