import {
  Component,
  ChangeDetectionStrategy,
  inject,
  signal,
  computed,
} from '@angular/core';
import { format } from 'date-fns';
import { DatabaseService } from '../../services/database.service';
import { SettingsService } from '../../services/settings.service';
import {
  RecurringWorklogService,
  nextRecurringDate,
} from '../../services/recurring-worklog.service';
import {
  normalizeTimeString,
  type RecurringWorklogRule,
} from '../../models/recurring-worklog';
import type { Issue } from '../../models/issue';
import {
  SearchBarComponent,
  type SearchResult,
} from '../../components/common/search-bar.component';
import { PageHeaderComponent } from '../../components/common/page-header.component';
import { DialogComponent } from '../../components/common/dialog.component';
import {
  formatTimeHm,
  pad2,
  parseLocalDate,
  parseTimeToSeconds,
  toLocalDate,
} from '../../utils/time';

const WEEKDAY_OPTIONS = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 7, label: 'Sun' },
] as const;

@Component({
  selector: 'app-recurring',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SearchBarComponent, PageHeaderComponent, DialogComponent],
  host: { class: 'block' },
  template: `
    <app-page-header
      title="Recurring worklogs"
      subtitle="Weekly templates that fill themselves in — e.g. parental leave every Friday"
    >
      <button
        (click)="openAdd()"
        class="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground transition-all duration-300 hover:bg-primary/95 shadow-md shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
      >
        <svg class="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4" />
        </svg>
        Add recurring worklog
      </button>
    </app-page-header>

    @if (rules().length === 0) {
      <div
        class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/40 bg-card/40 py-14 text-center"
      >
        <svg
          class="mb-3 size-10 text-muted-foreground"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          stroke-width="1.5"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99"
          />
        </svg>
        <p class="text-sm font-bold text-foreground/90">No recurring worklogs yet</p>
        <p class="text-xs text-muted-foreground mt-1 max-w-sm px-4">
          Add a rule like "Ouderschapsverlof, every Friday, 8 hours" and ChronoFlow fills in
          this week's entry as soon as the app starts.
        </p>
        <button
          (click)="openAdd()"
          class="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground transition-all duration-300 hover:bg-primary/95 shadow-md shadow-primary/20 cursor-pointer"
        >
          Add your first rule
        </button>
      </div>
    } @else {
      <ul class="space-y-2.5">
        @for (rule of rules(); track rule.id) {
          <li
            class="flex items-center gap-4 rounded-2xl border border-border/40 bg-card/65 px-4.5 py-4 shadow-sm transition-all duration-300 hover:bg-card/80"
            [class.opacity-60]="!rule.enabled"
          >
            <div
              class="flex size-11 shrink-0 flex-col items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary"
            >
              <span class="text-[11px] font-black leading-none">{{ weekdayLabel(rule.weekday) }}</span>
              <span class="mt-0.5 text-[9px] font-bold text-primary/70">weekly</span>
            </div>

            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-sm font-bold text-foreground/95 truncate">{{ issueTitle(rule.issueId) }}</span>
                @if (issueFor(rule); as issue) {
                  @if (issue.jiraIssueKey) {
                    <span class="rounded-md bg-primary/10 px-1.5 py-0.5 text-[9px] font-bold text-primary border border-primary/20">
                      {{ issue.jiraIssueKey }}
                    </span>
                  }
                } @else {
                  <span class="rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-bold text-amber-600 dark:text-amber-400 border border-amber-500/25">
                    Missing issue
                  </span>
                }
              </div>
              <p class="mt-0.5 text-xs text-muted-foreground">
                {{ formatTimeHm(rule.startTime) }}&ndash;{{ endTimeLabel(rule) }} · {{ rule.durationHours }}h
                @if (rule.note) {
                  · <span class="italic">{{ rule.note }}</span>
                }
              </p>
              <p class="mt-0.5 text-[11px] text-muted-foreground">
                Next: <span class="font-semibold text-foreground/80">{{ nextLabel(rule) }}</span>
                @if (rule.activeFrom) {
                  · From {{ rule.activeFrom }}
                }
                @if (rule.activeUntil) {
                  · Until {{ rule.activeUntil }}
                }
              </p>
            </div>

            <div class="flex shrink-0 items-center gap-1.5 select-none">
              <button
                role="switch"
                [attr.aria-checked]="rule.enabled"
                [title]="rule.enabled ? 'Pause this rule' : 'Resume this rule'"
                (click)="toggleRule(rule)"
                class="relative inline-flex h-6.5 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-300 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-background mr-1"
                [class]="rule.enabled ? 'bg-primary' : 'bg-border/60'"
              >
                <span
                  class="pointer-events-none inline-block size-5.5 rounded-full bg-white shadow-md ring-0 transition-transform duration-300"
                  [class]="rule.enabled ? 'translate-x-4.5' : 'translate-x-0'"
                ></span>
              </button>
              <button
                class="flex size-8 items-center justify-center rounded-xl text-muted-foreground transition-all duration-200 hover:bg-secondary hover:text-foreground active:scale-90 cursor-pointer"
                title="Edit"
                aria-label="Edit recurring worklog"
                (click)="openEdit(rule)"
              >
                <svg class="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
              </button>
              <button
                class="flex size-8 items-center justify-center rounded-xl text-muted-foreground transition-all duration-200 hover:bg-red-500/20 hover:text-red-500 active:scale-90 cursor-pointer"
                title="Delete"
                aria-label="Delete recurring worklog"
                (click)="requestDelete(rule)"
              >
                <svg class="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </button>
            </div>
          </li>
        }
      </ul>

      <p class="mt-3 text-[11px] text-muted-foreground">
        Entries are created locally for the current week when ChronoFlow starts and sync to
        Jira with the usual per-day sync — nothing is pushed ahead of time.
      </p>
    }

    <!-- Add / edit form -->
    <app-dialog
      [(isOpen)]="formOpen"
      [title]="editingRuleId() ? 'Edit recurring worklog' : 'Add recurring worklog'"
      confirmLabel="Save"
      [confirmDisabled]="!canSave() || saving()"
      (confirm)="saveRule()"
    >
      <div class="space-y-5">
        <div>
          <span class="block text-[10px] font-bold text-muted-foreground mb-1.5">Every</span>
          <div class="flex flex-wrap gap-1.5">
            @for (opt of weekdayOptions; track opt.value) {
              <button
                type="button"
                (click)="weekday.set(opt.value)"
                class="rounded-lg px-3 py-1.5 text-xs font-bold transition-all duration-200 cursor-pointer"
                [class]="
                  weekday() === opt.value
                    ? 'bg-primary text-primary-foreground shadow-md shadow-primary/25'
                    : 'bg-secondary/60 text-muted-foreground hover:bg-secondary hover:text-foreground'
                "
              >
                {{ opt.label }}
              </button>
            }
          </div>
        </div>

        <div>
          <span class="block text-[10px] font-bold text-muted-foreground mb-1.5">Log on issue</span>
          <div class="relative z-20">
            <app-search-bar
              [placeholder]="'Search issue or Jira ticket...'"
              [localIssues]="db.issues()"
              [(query)]="issueQuery"
              (resultSelected)="onIssueSelected($event)"
            />
          </div>
          @if (selectedIssue(); as issue) {
            <div class="mt-2 flex items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/10 px-3.5 py-2.5">
              <div class="min-w-0">
                <span class="text-xs font-bold text-foreground truncate">
                  @if (issue.jiraIssueKey) {
                    {{ issue.jiraIssueKey }} ·
                  }
                  {{ issue.title }}
                </span>
              </div>
              <button
                type="button"
                (click)="clearIssue()"
                class="shrink-0 text-[10px] font-bold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                Clear
              </button>
            </div>
          }
        </div>

        <div class="grid grid-cols-2 gap-3">
          <label class="block">
            <span class="block text-[10px] font-bold text-muted-foreground mb-1.5">Start time</span>
            <input
              type="time"
              [value]="startTime()"
              (input)="startTime.set($any($event.target).value)"
              class="w-full rounded-xl border border-border/40 bg-background/50 px-3 py-2.5 text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all duration-300 shadow-inner"
            />
          </label>
          <label class="block">
            <span class="block text-[10px] font-bold text-muted-foreground mb-1.5">Hours</span>
            <div class="flex items-center gap-2">
              <input
                type="number"
                min="0.5"
                max="24"
                step="0.5"
                [value]="durationHours()"
                (input)="durationHours.set(clampDuration($any($event.target).valueAsNumber))"
                class="w-20 rounded-xl border border-border/40 bg-background/50 px-3 py-2.5 text-sm font-bold text-foreground text-center focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all duration-300 shadow-inner"
              />
              <span class="text-xs font-semibold text-muted-foreground">h</span>
            </div>
          </label>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <label class="block">
            <span class="block text-[10px] font-bold text-muted-foreground mb-1.5">From</span>
            <input
              type="date"
              [value]="activeFrom()"
              (input)="activeFrom.set($any($event.target).value)"
              class="w-full rounded-xl border border-border/40 bg-background/50 px-3 py-2.5 text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all duration-300 shadow-inner"
            />
          </label>
          <label class="block">
            <span class="block text-[10px] font-bold text-muted-foreground mb-1.5">Until</span>
            <input
              type="date"
              [value]="activeUntil()"
              (input)="activeUntil.set($any($event.target).value)"
              class="w-full rounded-xl border border-border/40 bg-background/50 px-3 py-2.5 text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all duration-300 shadow-inner"
            />
            <span class="block text-[10px] text-muted-foreground mt-1">Leave empty for no end date</span>
          </label>
        </div>

        <label class="block">
          <span class="block text-[10px] font-bold text-muted-foreground mb-1.5">Comment</span>
          <input
            type="text"
            [value]="note()"
            (input)="note.set($any($event.target).value)"
            placeholder="Ouderschapsverlof"
            class="w-full rounded-xl border border-border/40 bg-background/50 px-3 py-2.5 text-sm font-semibold text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all duration-300 shadow-inner"
          />
        </label>
      </div>
    </app-dialog>

    <!-- Delete confirmation -->
    <app-dialog
      [(isOpen)]="deleteOpen"
      title="Delete recurring worklog?"
      confirmLabel="Delete"
      (confirm)="confirmDelete()"
      (close)="pendingDelete.set(null)"
    >
      @if (pendingDelete(); as rule) {
        <div class="space-y-3">
          <p class="text-sm text-muted-foreground">
            This stops the rule from generating new entries. Entries already created are kept.
          </p>
          <div class="rounded-xl border border-border/40 bg-muted/20 px-4 py-3">
            <p class="font-semibold text-foreground/90">
              {{ weekdayLabel(rule.weekday) }} · {{ issueTitle(rule.issueId) }}
            </p>
            <p class="mt-1 text-xs text-muted-foreground">
              {{ formatTimeHm(rule.startTime) }}&ndash;{{ endTimeLabel(rule) }} · {{ rule.durationHours }}h
              @if (rule.note) {
                · {{ rule.note }}
              }
            </p>
          </div>
        </div>
      }
    </app-dialog>
  `,
})
export class RecurringComponent {
  protected readonly db = inject(DatabaseService);
  private readonly settingsService = inject(SettingsService);
  private readonly recurring = inject(RecurringWorklogService);

  protected readonly rules = computed(
    () => this.settingsService.settings().recurringWorklogs,
  );

  protected readonly weekdayOptions = WEEKDAY_OPTIONS;

  /** Template-exposed alias for the shared time formatter (dashboard pattern). */
  protected readonly formatTimeHm = formatTimeHm;

  // ── Form state ──

  protected readonly formOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly editingRuleId = signal<string | null>(null);

  protected readonly weekday = signal(5); // Friday, the common case
  protected readonly selectedIssue = signal<Issue | null>(null);
  protected readonly issueQuery = signal('');
  protected readonly startTime = signal('09:00');
  protected readonly durationHours = signal(8);
  protected readonly note = signal('Ouderschapsverlof');
  protected readonly activeFrom = signal(toLocalDate());
  protected readonly activeUntil = signal('');

  protected readonly canSave = computed(
    () => !!this.selectedIssue() && this.durationHours() > 0,
  );

  // ── Delete state ──

  protected readonly deleteOpen = signal(false);
  protected readonly pendingDelete = signal<RecurringWorklogRule | null>(null);

  constructor() {
    this.db.loadAll();
    // Self-heal in case app-start materialisation ran before the rules were
    // loaded (or a rule was enabled elsewhere): guarded and idempotent.
    void this.recurring.ensureCurrentWeek().catch((err) => {
      console.error('Failed to materialise recurring worklogs', err);
    });
  }

  // ── Display helpers ──

  protected weekdayLabel(weekday: number): string {
    return WEEKDAY_OPTIONS.find((opt) => opt.value === weekday)?.label ?? '–';
  }

  protected issueFor(rule: RecurringWorklogRule): Issue | undefined {
    return this.db.getIssueById(rule.issueId);
  }

  protected issueTitle(issueId: string): string {
    return this.db.getIssueById(issueId)?.title ?? 'Missing issue';
  }

  protected endTimeLabel(rule: RecurringWorklogRule): string {
    const endSeconds = Math.min(
      86_399,
      parseTimeToSeconds(rule.startTime) + Math.round(rule.durationHours * 3600),
    );
    const h = Math.floor(endSeconds / 3600);
    const m = Math.floor((endSeconds % 3600) / 60);
    return `${pad2(h)}:${pad2(m)}`;
  }

  protected nextLabel(rule: RecurringWorklogRule): string {
    if (!rule.enabled) return 'Paused';
    const date = nextRecurringDate(rule);
    if (!date) return 'Ended';
    const parsed = parseLocalDate(date);
    return parsed ? format(parsed, 'EEE d MMM yyyy') : date;
  }

  protected clampDuration(value: number | null | undefined): number {
    if (value == null || !Number.isFinite(value) || value <= 0) return 0;
    return Math.min(24, Math.round(value * 2) / 2);
  }

  // ── Form actions ──

  protected openAdd(): void {
    this.editingRuleId.set(null);
    this.selectedIssue.set(null);
    this.issueQuery.set('');
    this.weekday.set(5);
    this.startTime.set('09:00');
    this.durationHours.set(8);
    this.note.set('Ouderschapsverlof');
    this.activeFrom.set(toLocalDate());
    this.activeUntil.set('');
    this.formOpen.set(true);
  }

  protected openEdit(rule: RecurringWorklogRule): void {
    this.editingRuleId.set(rule.id);
    const issue = this.db.getIssueById(rule.issueId) ?? null;
    this.selectedIssue.set(issue);
    this.issueQuery.set(
      issue
        ? issue.jiraIssueKey
          ? `[${issue.jiraIssueKey}] ${issue.title}`
          : issue.title
        : '',
    );
    this.weekday.set(rule.weekday);
    this.startTime.set(formatTimeHm(rule.startTime) || '09:00');
    this.durationHours.set(rule.durationHours);
    this.note.set(rule.note);
    this.activeFrom.set(rule.activeFrom ?? '');
    this.activeUntil.set(rule.activeUntil ?? '');
    this.formOpen.set(true);
  }

  protected clearIssue(): void {
    this.selectedIssue.set(null);
    this.issueQuery.set('');
  }

  /** Resolve a search pick to a local issue, creating one when needed —
   *  same pattern as the dashboard timer start. */
  protected async onIssueSelected(result: SearchResult): Promise<void> {
    let issue: Issue | undefined;
    if (result.type === 'create') {
      issue = await this.db.createIssue({ title: result.issue.title });
    } else if (result.type === 'jira') {
      issue =
        this.db.issues().find((candidate) => candidate.jiraIssueKey === result.key) ??
        (await this.db.createIssue({
          title: result.summary,
          jiraIssueKey: result.key,
        }));
    } else {
      issue = this.db.getIssueById(result.id);
    }
    if (issue) this.selectedIssue.set(issue);
  }

  protected async saveRule(): Promise<void> {
    const issue = this.selectedIssue();
    if (!issue || this.saving()) return;
    this.saving.set(true);
    try {
      const editingId = this.editingRuleId();
      const existing = editingId
        ? this.rules().find((rule) => rule.id === editingId)
        : undefined;
      const rule: RecurringWorklogRule = {
        id: editingId ?? crypto.randomUUID(),
        issueId: issue.id,
        weekday: this.weekday(),
        startTime: normalizeTimeString(this.startTime()) ?? '09:00:00',
        durationHours: this.clampDuration(this.durationHours()),
        note: this.note().trim(),
        enabled: existing?.enabled ?? true,
        activeFrom: this.activeFrom() || null,
        activeUntil: this.activeUntil() || null,
        // Keep the materialised history when editing so changing e.g. the
        // hours does not resurrect deleted entries for the same dates. A
        // different ticket starts fresh, otherwise this week's entry would
        // stay blocked under the old issue.
        materializedDates:
          existing && existing.issueId === issue.id ? existing.materializedDates : [],
      };
      const next = editingId
        ? this.rules().map((candidate) => (candidate.id === rule.id ? rule : candidate))
        : [...this.rules(), rule];
      await this.settingsService.update({ recurringWorklogs: next });
      this.formOpen.set(false);

      // Fill this week right away (e.g. a Friday rule created on Monday
      // logs this Friday immediately, without waiting for a restart).
      void this.recurring.ensureCurrentWeek().catch((err) => {
        console.error('Failed to materialise recurring worklogs', err);
      });
    } finally {
      this.saving.set(false);
    }
  }

  protected async toggleRule(rule: RecurringWorklogRule): Promise<void> {
    const enabled = !rule.enabled;
    await this.settingsService.update({
      recurringWorklogs: this.rules().map((candidate) =>
        candidate.id === rule.id ? { ...candidate, enabled } : candidate,
      ),
    });
    if (enabled) {
      void this.recurring.ensureCurrentWeek().catch((err) => {
        console.error('Failed to materialise recurring worklogs', err);
      });
    }
  }

  // ── Delete ──

  protected requestDelete(rule: RecurringWorklogRule): void {
    this.pendingDelete.set(rule);
    this.deleteOpen.set(true);
  }

  protected async confirmDelete(): Promise<void> {
    const rule = this.pendingDelete();
    if (!rule) return;
    await this.settingsService.update({
      recurringWorklogs: this.rules().filter((candidate) => candidate.id !== rule.id),
    });
    this.pendingDelete.set(null);
    this.deleteOpen.set(false);
  }
}
