import {
  DestroyRef,
  Injectable,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DropletRegistryService } from '../droplet-registry.service';
import { IpcService } from '../../services/ipc.service';

export type ScratchpadSaveState = 'idle' | 'saving' | 'saved';

export const SCRATCHPAD_KEY = 'scratchpadNote';
export const SCRATCHPAD_DEBOUNCE_MS = 400;

export function normalizeScratchpadNote(raw: unknown): string {
  return typeof raw === 'string' ? raw : '';
}

/** First non-empty line, for the shelf status. */
export function scratchpadPreview(note: string): string {
  const line = note
    .split(/\r?\n/)
    .map((entry) => entry.trim())
    .find((entry) => entry.length > 0);
  return line ?? 'Empty note';
}

/**
 * Scratchpad add-on: one autosaving note under the `scratchpadNote` store key.
 * Saves are debounced while typing and flushed on destroy, so the note
 * survives restarts.
 */
@Injectable({ providedIn: 'root' })
export class ScratchpadService {
  private ipc = inject(IpcService);
  private registry = inject(DropletRegistryService);
  private destroyRef = inject(DestroyRef);

  private readonly _note = signal('');
  private readonly _saveState = signal<ScratchpadSaveState>('idle');
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private writeQueue: Promise<void> = Promise.resolve();
  private dirty = false;

  readonly ready: Promise<void>;
  readonly note = this._note.asReadonly();
  readonly saveState = this._saveState.asReadonly();
  readonly confirmClear = computed(
    () => this.registry.configValue<boolean>('scratchpad', 'confirmClear') !== false,
  );
  readonly hasNote = computed(() => this._note().trim().length > 0);
  readonly preview = computed(() => scratchpadPreview(this._note()));
  readonly saveLabel = computed(() =>
    this._saveState() === 'saving' ? 'Saving…' : 'Saved',
  );

  constructor() {
    this.ready = this.load();
    this.destroyRef.onDestroy(() => {
      if (this.saveTimer !== null) {
        clearTimeout(this.saveTimer);
        this.saveTimer = null;
        this.persist();
      }
    });
  }

  setNote(value: string): void {
    this.dirty = true;
    this._note.set(value);
    this._saveState.set('saving');
    if (this.saveTimer !== null) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.persist();
    }, SCRATCHPAD_DEBOUNCE_MS);
  }

  clear(): void {
    this.dirty = true;
    this._note.set('');
    if (this.saveTimer !== null) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this._saveState.set('saving');
    this.persist();
  }

  /** Write the current note immediately (used by tests and clear). */
  persist(): void {
    const snapshot = this._note();
    this.writeQueue = this.writeQueue
      .then(() => this.ipc.setSettings(SCRATCHPAD_KEY, snapshot))
      .then(() => {
        // Only report "Saved" when the latest edit is the one that was written.
        if (this._note() === snapshot) this._saveState.set('saved');
      })
      .catch(() => undefined);
  }

  private async load(): Promise<void> {
    let stored: unknown = null;
    try {
      stored = await this.ipc.getSetting<string>(SCRATCHPAD_KEY);
    } catch {
      // Keep an empty note when the store cannot be read.
    }
    if (!this.dirty) {
      this._note.set(normalizeScratchpadNote(stored));
    }
    this._saveState.set('saved');
  }
}
