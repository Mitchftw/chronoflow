import { Injectable, inject } from '@angular/core';
import { DatabaseService } from './database.service';
import { SettingsService } from './settings.service';
import type { RecurringWorklogRule } from '../models/recurring-worklog';
import type { TimeEntry, TimeEntryCreate } from '../models/time-entry';
import { pad2, parseLocalDate, parseTimeToSeconds, toLocalDate } from '../utils/time';

/** One concrete entry a rule wants created for the current week. */
export interface DueRecurringEntry {
  ruleId: string;
  issueId: string;
  date: string;
  startTime: string;
  endTime: string;
  note: string;
}

export interface RecurringPlan {
  /** Entries that do not exist yet and should be created. */
  toCreate: DueRecurringEntry[];
  /** Rule dates that already have a matching entry; callers should record
   *  them as materialised so the check is not repeated every startup. */
  satisfied: { ruleId: string; date: string }[];
}

/** Monday 00:00 local for the week containing `date` (same convention as WeekService). */
export function startOfWeekMonday(date: Date): Date {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offset = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - offset);
  return start;
}

function endTimeFor(startTime: string, durationHours: number): string {
  const startSeconds = parseTimeToSeconds(startTime);
  // Entries live on a single local date, so clamp instead of spilling past
  // midnight into a wrong (next-day) duration.
  const endSeconds = Math.min(86_399, startSeconds + Math.round(durationHours * 3600));
  const h = Math.floor(endSeconds / 3600);
  const m = Math.floor((endSeconds % 3600) / 60);
  const s = endSeconds % 60;
  return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
}

function withinActiveRange(rule: RecurringWorklogRule, date: string): boolean {
  if (rule.activeFrom && date < rule.activeFrom) return false;
  if (rule.activeUntil && date > rule.activeUntil) return false;
  return true;
}

/**
 * Plan materialisation for the week containing `now`. Pure: the caller
 * creates `toCreate` entries and records `satisfied` dates on the rules.
 * Only the current week is considered — opening the app on Monday fills in
 * the coming Friday, opening it on Saturday backfills the missed Friday of
 * the same week, and no future weeks are created ahead of time. The lower
 * bound is the rule's `activeFrom`, so a rule created mid-week does not
 * retroactively fill earlier days of that week.
 */
export function planRecurringEntries(
  rules: readonly RecurringWorklogRule[],
  entries: readonly TimeEntry[],
  now: Date = new Date(),
): RecurringPlan {
  const toCreate: DueRecurringEntry[] = [];
  const satisfied: { ruleId: string; date: string }[] = [];
  const monday = startOfWeekMonday(now);

  for (const rule of rules) {
    if (!rule.enabled) continue;
    const day = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + (rule.weekday - 1));
    const date = toLocalDate(day);
    if (!withinActiveRange(rule, date)) continue;
    if (rule.materializedDates.includes(date)) continue;

    const alreadyLogged = entries.some(
      (entry) => entry.date === date && entry.issueId === rule.issueId,
    );
    if (alreadyLogged) {
      satisfied.push({ ruleId: rule.id, date });
      continue;
    }

    toCreate.push({
      ruleId: rule.id,
      issueId: rule.issueId,
      date,
      startTime: rule.startTime,
      endTime: endTimeFor(rule.startTime, rule.durationHours),
      note: rule.note,
    });
  }

  return { toCreate, satisfied };
}

/**
 * The next date (`yyyy-MM-dd`) this rule will materialise, for previews:
 * the first matching weekday on/after today and after `activeFrom` that is
 * neither past `activeUntil` nor already materialised. Null when the rule
 * can never fire again (e.g. `activeUntil` has passed).
 */
export function nextRecurringDate(
  rule: RecurringWorklogRule,
  now: Date = new Date(),
): string | null {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const from = rule.activeFrom ? parseLocalDate(rule.activeFrom) : null;
  const start = from && from.getTime() > today.getTime() ? from : today;
  if (rule.activeUntil && toLocalDate(start) > rule.activeUntil) return null;

  // Two weekly cycles from the start bounds any hit (incl. skipping one
  // already-materialised occurrence) without scanning unboundedly.
  for (let i = 0; i < 15; i++) {
    const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const isoWeekday = ((day.getDay() + 6) % 7) + 1;
    if (isoWeekday !== rule.weekday) continue;
    const date = toLocalDate(day);
    if (rule.activeUntil && date > rule.activeUntil) return null;
    if (rule.materializedDates.includes(date)) continue;
    return date;
  }
  return null;
}

/**
 * Creates the current week's recurring entries. Called on app start (from
 * AppComponent) and after a rule is saved from the /recurring page, so a new
 * Friday rule fills this Friday immediately instead of next launch.
 *
 * Generated rows are ordinary time entries with an explicit end time and
 * `jiraWorklogId: null`, so the normal per-day Jira sync picks them up when
 * the user syncs that day — nothing is pushed to Jira ahead of time.
 */
@Injectable({ providedIn: 'root' })
export class RecurringWorklogService {
  private db = inject(DatabaseService);
  private settings = inject(SettingsService);

  private inFlight: Promise<number> | null = null;

  /** Materialise the current week; resolves with the number of entries created. */
  async ensureCurrentWeek(): Promise<number> {
    if (this.inFlight) return this.inFlight;
    this.inFlight = this.materialise();
    try {
      return await this.inFlight;
    } finally {
      this.inFlight = null;
    }
  }

  private async materialise(): Promise<number> {
    // SettingsService.load() also runs from its constructor; calling it
    // again is an idempotent refetch that guarantees the stored rules (and
    // issues/entries) are present before planning.
    await this.settings.load();
    await this.db.loadAll();

    const rules = this.settings.settings().recurringWorklogs;
    if (rules.length === 0) return 0;

    const plan = planRecurringEntries(rules, this.db.timeEntries());

    const updated = rules.map((rule) => ({
      ...rule,
      materializedDates: [...rule.materializedDates],
    }));
    const byId = new Map(updated.map((rule) => [rule.id, rule]));
    const mark = (ruleId: string, date: string): void => {
      const rule = byId.get(ruleId);
      if (rule && !rule.materializedDates.includes(date)) {
        rule.materializedDates.push(date);
        rule.materializedDates.sort();
      }
    };

    for (const hit of plan.satisfied) mark(hit.ruleId, hit.date);

    let created = 0;
    for (const due of plan.toCreate) {
      // A rule pointing at a deleted issue can never succeed; leave the
      // date unmarked so fixing the rule later still generates it.
      if (!this.db.getIssueById(due.issueId)) continue;
      const data: TimeEntryCreate = {
        issueId: due.issueId,
        date: due.date,
        startTime: due.startTime,
        endTime: due.endTime,
        note: due.note,
      };
      try {
        await this.db.createTimeEntry(data);
        mark(due.ruleId, due.date);
        created++;
      } catch (err) {
        console.error('Failed to create recurring time entry', due, err);
      }
    }

    const changed = updated.some(
      (rule, i) =>
        rule.materializedDates.length !== (rules[i]?.materializedDates.length ?? 0),
    );
    if (changed) {
      await this.settings.update({ recurringWorklogs: updated });
    }
    return created;
  }
}
