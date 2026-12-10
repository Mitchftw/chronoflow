import { describe, expect, it } from 'vitest';
import {
  nextRecurringDate,
  planRecurringEntries,
} from './recurring-worklog.service';
import {
  normalizeRecurringWorklogs,
  type RecurringWorklogRule,
} from '../models/recurring-worklog';
import type { TimeEntry } from '../models/time-entry';

// Monday 2026-12-07; Friday of that week is 2026-12-11.
const MONDAY = new Date(2026, 11, 7, 9, 0, 0);
const SATURDAY = new Date(2026, 11, 12, 9, 0, 0);
const NEXT_MONDAY = new Date(2026, 11, 14, 9, 0, 0);

function rule(overrides: Partial<RecurringWorklogRule> = {}): RecurringWorklogRule {
  return {
    id: 'rule-1',
    issueId: 'issue-1',
    weekday: 5,
    startTime: '09:00:00',
    durationHours: 8,
    note: 'Ouderschapsverlof',
    enabled: true,
    activeFrom: null,
    activeUntil: null,
    materializedDates: [],
    ...overrides,
  };
}

function entry(overrides: Partial<TimeEntry> = {}): TimeEntry {
  return {
    id: 'entry-1',
    issueId: 'issue-1',
    startTime: '09:00:00',
    endTime: '17:00:00',
    date: '2026-12-11',
    note: '',
    jiraWorklogId: null,
    ...overrides,
  };
}

describe('planRecurringEntries', () => {
  it('fills the coming Friday when the app opens on Monday', () => {
    const plan = planRecurringEntries([rule()], [], MONDAY);
    expect(plan.satisfied).toEqual([]);
    expect(plan.toCreate).toEqual([
      {
        ruleId: 'rule-1',
        issueId: 'issue-1',
        date: '2026-12-11',
        startTime: '09:00:00',
        endTime: '17:00:00',
        note: 'Ouderschapsverlof',
      },
    ]);
  });

  it('backfills the missed Friday of the current week on Saturday', () => {
    const plan = planRecurringEntries([rule()], [], SATURDAY);
    expect(plan.toCreate.map((due) => due.date)).toEqual(['2026-12-11']);
  });

  it('creates the next Friday in a new week', () => {
    const plan = planRecurringEntries(
      [rule({ materializedDates: ['2026-12-11'] })],
      [],
      NEXT_MONDAY,
    );
    expect(plan.toCreate.map((due) => due.date)).toEqual(['2026-12-18']);
  });

  it('skips disabled rules', () => {
    const plan = planRecurringEntries([rule({ enabled: false })], [], MONDAY);
    expect(plan.toCreate).toEqual([]);
    expect(plan.satisfied).toEqual([]);
  });

  it('does not recreate already materialised dates', () => {
    const plan = planRecurringEntries(
      [rule({ materializedDates: ['2026-12-11'] })],
      [],
      MONDAY,
    );
    expect(plan.toCreate).toEqual([]);
  });

  it('reports an existing entry for the same date and issue as satisfied', () => {
    const plan = planRecurringEntries([rule()], [entry()], MONDAY);
    expect(plan.toCreate).toEqual([]);
    expect(plan.satisfied).toEqual([{ ruleId: 'rule-1', date: '2026-12-11' }]);
  });

  it('still creates when an entry exists on another issue that day', () => {
    const plan = planRecurringEntries(
      [rule()],
      [entry({ id: 'entry-2', issueId: 'issue-2' })],
      MONDAY,
    );
    expect(plan.toCreate).toHaveLength(1);
  });

  it('honours activeFrom so a mid-week rule does not fill earlier days', () => {
    const plan = planRecurringEntries(
      [rule({ activeFrom: '2026-12-12' })],
      [],
      MONDAY,
    );
    expect(plan.toCreate).toEqual([]);
  });

  it('honours activeUntil', () => {
    const plan = planRecurringEntries(
      [rule({ activeUntil: '2026-12-10' })],
      [],
      MONDAY,
    );
    expect(plan.toCreate).toEqual([]);
  });

  it('clamps the end time at the end of the day', () => {
    const plan = planRecurringEntries(
      [rule({ startTime: '20:00:00', durationHours: 8 })],
      [],
      MONDAY,
    );
    expect(plan.toCreate[0]?.endTime).toBe('23:59:59');
  });
});

describe('nextRecurringDate', () => {
  it('points at this Friday from Monday', () => {
    expect(nextRecurringDate(rule(), MONDAY)).toBe('2026-12-11');
  });

  it('skips a materialised occurrence to next week', () => {
    expect(
      nextRecurringDate(rule({ materializedDates: ['2026-12-11'] }), MONDAY),
    ).toBe('2026-12-18');
  });

  it('waits for activeFrom when it is in the future', () => {
    expect(
      nextRecurringDate(rule({ activeFrom: '2026-12-20' }), MONDAY),
    ).toBe('2026-12-25');
  });

  it('returns null once activeUntil has passed', () => {
    expect(
      nextRecurringDate(rule({ activeUntil: '2026-12-10' }), MONDAY),
    ).toBeNull();
  });
});

describe('normalizeRecurringWorklogs', () => {
  it('returns [] for missing or non-array stored values', () => {
    expect(normalizeRecurringWorklogs(undefined)).toEqual([]);
    expect(normalizeRecurringWorklogs({})).toEqual([]);
    expect(normalizeRecurringWorklogs('nope')).toEqual([]);
  });

  it('drops rules without an issue, valid weekday, or positive duration', () => {
    const rules = normalizeRecurringWorklogs([
      { issueId: '', weekday: 5, durationHours: 8 },
      { issueId: 'issue-1', weekday: 9, durationHours: 8 },
      { issueId: 'issue-1', weekday: 5, durationHours: 0 },
      { issueId: 'issue-1', weekday: 5, durationHours: 8 },
    ]);
    expect(rules).toHaveLength(1);
    expect(rules[0]).toMatchObject({
      issueId: 'issue-1',
      weekday: 5,
      startTime: '09:00:00',
      durationHours: 8,
      enabled: true,
      activeFrom: null,
      activeUntil: null,
      materializedDates: [],
    });
    expect(rules[0]?.id).toBeTruthy();
  });

  it('normalises times, dedupes materialised dates, and clamps duration', () => {
    const rules = normalizeRecurringWorklogs([
      {
        id: 'rule-9',
        issueId: 'issue-1',
        weekday: 1,
        startTime: '08:30',
        durationHours: 30,
        note: 'Standup',
        enabled: false,
        activeFrom: '2026-12-01',
        activeUntil: 'garbage',
        materializedDates: ['2026-12-07', '2026-12-07', 'nope'],
      },
    ]);
    expect(rules[0]).toMatchObject({
      id: 'rule-9',
      startTime: '08:30:00',
      durationHours: 24,
      enabled: false,
      activeFrom: '2026-12-01',
      activeUntil: null,
      materializedDates: ['2026-12-07'],
    });
  });
});
