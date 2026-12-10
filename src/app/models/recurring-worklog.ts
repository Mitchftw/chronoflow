/**
 * A weekly template for a worklog. The rule itself is only a template:
 * `RecurringWorklogService` materialises it into ordinary `TimeEntry`
 * rows for the current week, so generated entries behave exactly like
 * manually logged ones (dashboard, timesheets, Jira sync).
 */
export interface RecurringWorklogRule {
  id: string;
  /** Local issue the generated entries are logged on. */
  issueId: string;
  /** ISO weekday: 1 = Monday … 7 = Sunday. */
  weekday: number;
  /** Wall-clock start, `HH:mm:ss`. */
  startTime: string;
  /** Length of the generated entry in hours (0.5 increments). */
  durationHours: number;
  /** Note/comment carried by every generated entry. */
  note: string;
  enabled: boolean;
  /** First date (`yyyy-MM-dd`) the rule may generate for, or null = unbounded. */
  activeFrom: string | null;
  /** Last date (`yyyy-MM-dd`) the rule may generate for, or null = unbounded. */
  activeUntil: string | null;
  /**
   * Dates already materialised (or found to exist) for this rule. Kept on
   * the rule so an entry the user deliberately deletes is not recreated on
   * the next app start, and so re-running materialisation is idempotent.
   */
  materializedDates: string[];
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validDateString(value: unknown): string | null {
  return typeof value === 'string' && DATE_RE.test(value) ? value : null;
}

/** Normalise a stored wall-clock time to `HH:mm:ss`, or null when invalid. */
export function normalizeTimeString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const match = TIME_RE.exec(value.trim());
  if (!match) return null;
  return `${match[1]}:${match[2]}:${match[3] ?? '00'}`;
}

/**
 * Validate one untrusted stored rule. Returns null for rules that can never
 * produce a sane entry (no issue, weekday out of range, bad time/duration);
 * cosmetic fields fall back to defaults instead of dropping the rule.
 */
export function normalizeRecurringWorklogRule(
  value: unknown,
): RecurringWorklogRule | null {
  if (!isPlainObject(value)) return null;

  const issueId = typeof value['issueId'] === 'string' ? value['issueId'].trim() : '';
  if (!issueId) return null;

  const weekdayRaw = value['weekday'];
  const weekday =
    typeof weekdayRaw === 'number' && Number.isFinite(weekdayRaw)
      ? Math.round(weekdayRaw)
      : NaN;
  if (weekday < 1 || weekday > 7) return null;

  const startTime = normalizeTimeString(value['startTime']) ?? '09:00:00';

  const durationRaw = value['durationHours'];
  const durationHours =
    typeof durationRaw === 'number' && Number.isFinite(durationRaw) && durationRaw > 0
      ? Math.min(24, Math.round(durationRaw * 2) / 2)
      : NaN;
  if (!(durationHours > 0)) return null;

  const id =
    typeof value['id'] === 'string' && value['id'].trim()
      ? value['id']
      : typeof globalThis.crypto?.randomUUID === 'function'
        ? globalThis.crypto.randomUUID()
        : `recurring-${Date.now()}`;

  const materializedDates: string[] = [];
  if (Array.isArray(value['materializedDates'])) {
    const seen = new Set<string>();
    for (const entry of value['materializedDates']) {
      const date = validDateString(entry);
      if (date && !seen.has(date)) {
        seen.add(date);
        materializedDates.push(date);
      }
    }
  }

  return {
    id,
    issueId,
    weekday,
    startTime,
    durationHours,
    note: typeof value['note'] === 'string' ? value['note'] : '',
    enabled: typeof value['enabled'] === 'boolean' ? value['enabled'] : true,
    activeFrom: validDateString(value['activeFrom']),
    activeUntil: validDateString(value['activeUntil']),
    materializedDates,
  };
}

/** Validate a stored `recurringWorklogs` value; anything odd becomes []. */
export function normalizeRecurringWorklogs(value: unknown): RecurringWorklogRule[] {
  if (!Array.isArray(value)) return [];
  const rules: RecurringWorklogRule[] = [];
  const seenIds = new Set<string>();
  for (const entry of value) {
    const rule = normalizeRecurringWorklogRule(entry);
    if (rule && !seenIds.has(rule.id)) {
      seenIds.add(rule.id);
      rules.push(rule);
    }
  }
  return rules;
}
