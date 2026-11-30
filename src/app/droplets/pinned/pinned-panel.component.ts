import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { PinnedService } from './pinned.service';
import type { Issue } from '../../models/issue';

/** Expanded page of the Pinned Issues droplet: three tasks with timer controls. */
@Component({
  selector: 'app-pinned-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block no-drag' },
  template: `
    <div class="flex flex-col gap-1.5">
      @for (issue of pinned.issues(); track issue.id) {
        <div class="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2 py-1.5">
          <span
            class="size-2 shrink-0 rounded-full"
            [style.background-color]="pinned.projectColor(issue)"
            aria-hidden="true"
          ></span>
          <div class="min-w-0 flex-1">
            <p class="truncate text-[10px] font-bold leading-tight text-zinc-100">{{ pinned.issueKey(issue) }}</p>
            <p class="truncate text-[9px] leading-tight text-zinc-500">{{ issue.title }}</p>
          </div>

          @if (pinned.isActive(issue.id)) {
            <button
              class="flex size-6 shrink-0 items-center justify-center rounded-md bg-red-500/20 text-red-300 transition-colors hover:bg-red-500 hover:text-white cursor-pointer"
              (click)="pinned.stop()"
              [attr.aria-label]="'Stop timer for ' + issue.title"
              title="Stop timer"
            >
              <svg class="size-2.5" fill="currentColor" viewBox="0 0 24 24">
                <rect x="6" y="6" width="12" height="12" rx="1.5" />
              </svg>
            </button>
          } @else {
            <button
              class="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary transition-colors hover:bg-primary hover:text-primary-foreground cursor-pointer disabled:opacity-30 disabled:cursor-default disabled:hover:bg-primary/15 disabled:hover:text-primary"
              [disabled]="pinned.activeElsewhere(issue.id)"
              (click)="pinned.start(issue.id)"
              [attr.aria-label]="'Start timer for ' + issue.title"
              [title]="pinned.activeElsewhere(issue.id) ? 'Stop the running timer first' : 'Start timer'"
            >
              <svg class="size-2.5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M8 5v14l11-7z" />
              </svg>
            </button>
          }

          <button
            class="flex size-5 shrink-0 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-white/10 hover:text-zinc-200 cursor-pointer"
            (click)="pinned.unpin(issue.id)"
            [attr.aria-label]="'Unpin ' + issue.title"
            title="Unpin"
          >
            <svg class="size-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      } @empty {
        <p class="px-1 py-3 text-center text-[10px] leading-snug text-zinc-500">
          Pin up to three local issues to start and stop them from the notch.
        </p>
      }

      @if (pinned.canAddMore()) {
        <button
          class="flex items-center justify-center gap-1 rounded-lg border border-dashed border-white/15 px-2 py-1.5 text-[9px] font-bold text-zinc-400 transition-colors hover:border-primary/40 hover:text-primary cursor-pointer"
          (click)="adding.set(!adding())"
          [attr.aria-expanded]="adding()"
        >
          <svg class="size-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 5v14M5 12h14" />
          </svg>
          {{ adding() ? 'Close list' : 'Pin an issue' }}
        </button>
      }

      @if (adding()) {
        <div class="max-h-32 overflow-y-auto overscroll-contain rounded-lg border border-white/10 bg-zinc-900/60 p-1">
          @for (issue of pinned.availableIssues(); track issue.id) {
            <button
              class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-white/10 cursor-pointer"
              (click)="pin(issue)"
            >
              <span
                class="size-2 shrink-0 rounded-full"
                [style.background-color]="pinned.projectColor(issue)"
                aria-hidden="true"
              ></span>
              <span class="min-w-0 flex-1 truncate text-[10px] font-semibold text-zinc-200">{{ issue.title }}</span>
              <span class="shrink-0 text-[8px] font-bold uppercase tracking-wide text-zinc-500">{{ pinned.issueKey(issue) }}</span>
            </button>
          } @empty {
            <p class="px-2 py-3 text-center text-[9px] text-zinc-500">Every local issue is already pinned.</p>
          }
        </div>
      }
    </div>
  `,
})
export class PinnedPanelComponent {
  protected pinned = inject(PinnedService);
  protected readonly adding = signal(false);

  protected pin(issue: Issue): void {
    this.pinned.pin(issue.id);
    this.adding.set(false);
  }
}
