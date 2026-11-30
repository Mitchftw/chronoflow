import { Component, ChangeDetectionStrategy, DestroyRef, inject, signal } from '@angular/core';
import { ScratchpadService } from './scratchpad.service';

/** Expanded page of the Scratchpad droplet: one autosaving note. */
@Component({
  selector: 'app-scratchpad-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block no-drag' },
  template: `
    <div class="flex flex-col gap-2">
      <div class="flex items-center justify-between gap-2">
        <span class="flex items-center gap-1.5 text-[9px] font-semibold text-zinc-500">
          @if (scratch.saveState() === 'saving') {
            <span class="size-1.5 rounded-full bg-amber-400 animate-pulse"></span>
          } @else {
            <svg class="size-2.5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
              <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          }
          {{ scratch.saveLabel() }}
        </span>
        <div class="flex items-center gap-1">
          <button
            class="rounded-md border border-white/15 bg-white/5 px-2 py-1 text-[9px] font-bold text-zinc-300 transition-colors hover:bg-white/10 cursor-pointer disabled:opacity-40 disabled:cursor-default"
            [disabled]="!scratch.hasNote()"
            (click)="copy()"
          >
            {{ copied() ? 'Copied' : 'Copy' }}
          </button>
          <button
            class="rounded-md border border-white/15 bg-white/5 px-2 py-1 text-[9px] font-bold text-zinc-400 transition-colors hover:bg-red-500/20 hover:text-red-300 cursor-pointer disabled:opacity-40 disabled:cursor-default"
            [disabled]="!scratch.hasNote()"
            (click)="requestClear()"
          >
            Clear
          </button>
        </div>
      </div>

      <textarea
        #noteInput
        [value]="scratch.note()"
        (input)="onInput($event)"
        placeholder="Jot down the thought you need to keep…"
        aria-label="Scratchpad note"
        spellcheck="false"
        class="h-24 w-full resize-none rounded-lg border border-white/10 bg-zinc-900/50 p-2 text-[11px] leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:border-primary/50 focus:outline-none"
      ></textarea>

      @if (confirmOpen()) {
        <div class="flex items-center justify-between gap-2 rounded-lg border border-red-400/30 bg-red-500/10 px-2 py-1.5">
          <span class="text-[9px] font-semibold text-red-200">Clear this note?</span>
          <div class="flex items-center gap-1">
            <button
              class="rounded-md px-2 py-1 text-[9px] font-bold text-zinc-300 transition-colors hover:bg-white/10 cursor-pointer"
              (click)="confirmOpen.set(false)"
            >
              Cancel
            </button>
            <button
              class="rounded-md bg-red-500 px-2 py-1 text-[9px] font-bold text-white transition-colors hover:bg-red-400 cursor-pointer"
              (click)="confirmClear()"
            >
              Clear
            </button>
          </div>
        </div>
      }
    </div>
  `,
})
export class ScratchpadPanelComponent {
  protected scratch = inject(ScratchpadService);
  protected readonly copied = signal(false);
  protected readonly confirmOpen = signal(false);

  private copiedTimeout: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.copiedTimeout !== null) clearTimeout(this.copiedTimeout);
    });
  }

  protected onInput(event: Event): void {
    const target = event.target as HTMLTextAreaElement;
    this.scratch.setNote(target.value);
  }

  protected async copy(): Promise<void> {
    if (!this.scratch.hasNote()) return;
    try {
      await navigator.clipboard.writeText(this.scratch.note());
      this.copied.set(true);
      if (this.copiedTimeout !== null) clearTimeout(this.copiedTimeout);
      this.copiedTimeout = setTimeout(() => this.copied.set(false), 1500);
    } catch {
      // Clipboard access can be unavailable in the overlay window; nothing
      // sensible to show for it in a 300 px panel.
    }
  }

  protected requestClear(): void {
    if (!this.scratch.hasNote()) return;
    if (this.scratch.confirmClear()) {
      this.confirmOpen.set(true);
      return;
    }
    this.scratch.clear();
  }

  protected confirmClear(): void {
    this.scratch.clear();
    this.confirmOpen.set(false);
  }
}
