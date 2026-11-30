import {
  Injectable,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { DropletRegistryService } from '../droplet-registry.service';
import { DatabaseService } from '../../services/database.service';
import { IpcService } from '../../services/ipc.service';
import { TimerService } from '../../services/timer.service';
import type { Issue } from '../../models/issue';

export const PINNED_KEY = 'pinnedIssueIds';
export const MAX_PINNED_ISSUES = 3;

export function normalizePinnedIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of raw) {
    if (typeof value !== 'string' || value.length === 0 || seen.has(value)) continue;
    seen.add(value);
    result.push(value);
    if (result.length === MAX_PINNED_ISSUES) break;
  }
  return result;
}

/** Pin an issue id unless it is already pinned or the limit is reached. */
export function addPinnedId(ids: readonly string[], id: string): string[] {
  if (!id || ids.includes(id) || ids.length >= MAX_PINNED_ISSUES) return [...ids];
  return [...ids, id];
}

export function removePinnedId(ids: readonly string[], id: string): string[] {
  return ids.filter((entry) => entry !== id);
}

/** Drop ids whose issue no longer exists. */
export function prunePinnedIds(
  ids: readonly string[],
  existingIds: ReadonlySet<string>,
): string[] {
  return ids.filter((id) => existingIds.has(id));
}

/**
 * Pinned Issues add-on: up to three local issues under the `pinnedIssueIds`
 * store key, with start/stop controls. Ids for deleted issues are pruned.
 */
@Injectable({ providedIn: 'root' })
export class PinnedService {
  private registry = inject(DropletRegistryService);
  private db = inject(DatabaseService);
  private timer = inject(TimerService);
  private ipc = inject(IpcService);

  private readonly _ids = signal<string[]>([]);
  private readonly loaded = signal(false);
  private sawIssueList = false;
  private interacted = false;
  private writeQueue: Promise<void> = Promise.resolve();

  /** Resolves once the persisted pin list has been read (used by tests). */
  readonly ready: Promise<void>;

  readonly ids = this._ids.asReadonly();
  readonly enabled = computed(() => this.registry.isEnabled('pinned'));

  readonly issues = computed<Issue[]>(() =>
    this._ids()
      .map((id) => this.db.getIssueById(id))
      .filter((issue): issue is Issue => issue !== undefined),
  );
  readonly count = computed(() => this._ids().length);
  readonly canAddMore = computed(() => this._ids().length < MAX_PINNED_ISSUES);
  readonly availableIssues = computed<Issue[]>(() => {
    const pinned = new Set(this._ids());
    return this.db
      .issues()
      .filter((issue) => !pinned.has(issue.id))
      .slice()
      .sort((a, b) => b.createdAt - a.createdAt);
  });

  /** One-line status for the notch shelf. */
  readonly shelfStatus = computed(() => {
    const count = this.issues().length;
    if (count === 0) return 'No pins yet';
    return `${count} pinned issue${count === 1 ? '' : 's'}`;
  });

  constructor() {
    this.ready = this.load();

    // Once the local issue list is known, drop ids for deleted issues. The
    // initial empty list (before loadAll finishes) must not wipe the pins.
    effect(() => {
      const loading = this.db.loading();
      const issues = this.db.issues();
      const ready = this.loaded();
      if (!ready || loading) return;
      if (issues.length === 0 && !this.sawIssueList) return;
      this.sawIssueList = true;
      const existing = new Set(issues.map((issue) => issue.id));
      const pruned = prunePinnedIds(this._ids(), existing);
      if (pruned.length !== this._ids().length) {
        untracked(() => this.commit(pruned));
      }
    });
  }

  isPinned(id: string): boolean {
    return this._ids().includes(id);
  }

  pin(id: string): void {
    const next = addPinnedId(this._ids(), id);
    if (next.length === this._ids().length) return;
    this.interacted = true;
    this.commit(next);
  }

  unpin(id: string): void {
    const next = removePinnedId(this._ids(), id);
    if (next.length === this._ids().length) return;
    this.interacted = true;
    this.commit(next);
  }

  toggle(id: string): void {
    if (this.isPinned(id)) {
      this.unpin(id);
    } else {
      this.pin(id);
    }
  }

  isActive(id: string): boolean {
    return this.timer.isRunning() && this.timer.issueId() === id;
  }

  activeElsewhere(id: string): boolean {
    return this.timer.isRunning() && this.timer.issueId() !== id;
  }

  async start(id: string): Promise<void> {
    if (this.timer.isRunning()) return;
    const started = await this.timer.start(id);
    if (started) await this.db.reloadTimeEntries();
  }

  async stop(): Promise<void> {
    await this.timer.stop();
    await this.db.reloadTimeEntries();
  }

  projectColor(issue: Issue): string {
    return this.db.getProjectById(issue.projectId)?.color || 'var(--color-primary)';
  }

  issueKey(issue: Issue): string {
    if (issue.jiraIssueKey) return issue.jiraIssueKey;
    const project = this.db.getProjectById(issue.projectId);
    return project?.name || 'Local';
  }

  private commit(ids: readonly string[]): void {
    const normalized = normalizePinnedIds(ids);
    this._ids.set(normalized);
    if (!this.loaded()) return;
    this.writeQueue = this.writeQueue
      .then(() => this.ipc.setSettings(PINNED_KEY, normalized))
      .catch(() => undefined);
  }

  private async load(): Promise<void> {
    let raw: unknown = null;
    try {
      raw = await this.ipc.getSetting<unknown>(PINNED_KEY);
    } catch {
      // An unreadable store simply means no pins yet.
    }
    if (this.interacted) {
      // A pin made before the store answered wins over the stored list.
      this.loaded.set(true);
      this.commit(this._ids());
      return;
    }
    const normalized = normalizePinnedIds(raw);
    this._ids.set(normalized);
    this.loaded.set(true);
    if (Array.isArray(raw) && normalized.length !== raw.length) {
      this.commit(normalized);
    }
  }
}
