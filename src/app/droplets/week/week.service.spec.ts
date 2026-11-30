import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WORKDAYS,
  buildWeekSummary,
  startOfWeekMonday,
  weekDates,
  weekWorkdays,
} from './week.service';
import type { TimeEntry } from '../../models/time-entry';

const NOW = new Date(2026, 10, 26, 18, 0, 0);
const HOUR = 3_600_000;

function entry(date: string, startTime: string, endTime: string | null): TimeEntry {
  return {
    id: crypto.randomUUID(),
    issueId: 'issue-1',
    startTime,
    endTime,
    date,
    note: '',
    jiraWorklogId: null,
  };
}

describe('week dates', () => {
  it('starts the week on Monday', () => {
    const monday = startOfWeekMonday(NOW);
    expect(monday.getDay()).toBe(1);
    expect(monday.getDate()).toBe(23);
    expect(monday.getMonth()).toBe(10);
  });

  it('returns seven consecutive local dates with today marked', () => {
    const days = weekDates(NOW);
    expect(days).toHaveLength(7);
    expect(days[0]!.date).toBe('2026-11-23');
    expect(days[6]!.date).toBe('2026-11-29');
    expect(days.map((day) => day.shortLabel)).toEqual([
      'Mo',
      'Tu',
      'We',
      'Th',
      'Fr',
      'Sa',
      'Su',
    ]);
    expect(days.filter((day) => day.isToday).map((day) => day.date)).toEqual([
      '2026-11-26',
    ]);
  });
});

describe('week totals', () => {
  it('sums the seven days against dailyGoalHours * workdays', () => {
    const summary = buildWeekSummary(
      [
        entry('2026-11-23', '09:00', '12:00'),
        entry('2026-11-24', '09:00', '17:00'),
        entry('2026-11-26', '09:00', '10:30'),
      ],
      NOW,
      8,
      5,
    );

    expect(summary.totalMs).toBe(12.5 * HOUR);
    expect(summary.targetMs).toBe(40 * HOUR);
    expect(summary.remainingMs).toBe(27.5 * HOUR);
    expect(summary.overMs).toBe(0);
    expect(summary.progress).toBeCloseTo(12.5 / 40, 5);

    expect(summary.days.map((day) => day.totalMs)).toEqual([
      3 * HOUR,
      8 * HOUR,
      0,
      1.5 * HOUR,
      0,
      0,
      0,
    ]);
    expect(summary.days[0]!.percentOfGoal).toBeCloseTo(3 / 8, 5);
    expect(summary.days[1]!.percentOfGoal).toBe(1);
    expect(summary.days[3]!.isToday).toBe(true);
  });

  it('counts an open entry on the current day up to now', () => {
    const summary = buildWeekSummary(
      [entry('2026-11-26', '09:00', null)],
      NOW,
      8,
      5,
    );
    expect(summary.days[3]!.totalMs).toBe(9 * HOUR);
    expect(summary.totalMs).toBe(9 * HOUR);
  });

  it('reports hours over the weekly target', () => {
    const summary = buildWeekSummary(
      [entry('2026-11-23', '09:00', '17:00'), entry('2026-11-24', '09:00', '13:30')],
      NOW,
      8,
      1,
    );
    expect(summary.targetMs).toBe(8 * HOUR);
    expect(summary.remainingMs).toBe(0);
    expect(summary.overMs).toBe(4.5 * HOUR);
    expect(summary.progress).toBe(1);
  });
});

describe('week workdays fallback', () => {
  it('uses five workdays for missing or invalid values', () => {
    expect(weekWorkdays(undefined)).toBe(DEFAULT_WORKDAYS);
    expect(weekWorkdays(0)).toBe(DEFAULT_WORKDAYS);
    expect(weekWorkdays(8)).toBe(DEFAULT_WORKDAYS);
    expect(weekWorkdays(Number.NaN)).toBe(DEFAULT_WORKDAYS);
    expect(weekWorkdays('5')).toBe(DEFAULT_WORKDAYS);
  });

  it('honors values inside the contract bounds', () => {
    expect(weekWorkdays(7)).toBe(7);
    expect(weekWorkdays(3)).toBe(3);
  });
});
