import { Component, ChangeDetectionStrategy, computed, inject } from '@angular/core';
import { BreaksService } from './breaks.service';

/** Expanded page of the Breaks droplet: next reminder, snooze and pause. */
@Component({
  selector: 'app-breaks-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block no-drag' },
  template: `
    <div class="flex flex-col gap-2.5">
      <div class="flex items-center gap-3">
        <div
          class="flex size-14 shrink-0 items-center justify-center rounded-full border"
          [class]="ringClass()"
        >
          <svg class="size-6" [class]="iconClass()" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8">
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 3h9v3a5 5 0 01-1.4 3.5L12 11l-1.6-1.5A5 5 0 019 6V3M6 3v2a4 4 0 004 4h1M15 3v2a4 4 0 01-4 4M4 21h13a3 3 0 003-3v-2H7a3 3 0 00-3 3v2z" />
          </svg>
        </div>

        <div class="min-w-0 flex-1">
          <p class="text-[8px] font-bold uppercase tracking-wider text-zinc-500">{{ statusLabel() }}</p>
          <p class="font-mono text-2xl font-black leading-tight tracking-tight" [class]="timeClass()">{{ display() }}</p>
          <p class="truncate text-[9px] leading-tight text-zinc-500">{{ hint() }}</p>
        </div>

        <div class="shrink-0 text-right">
          <p class="text-[8px] font-bold uppercase tracking-wider text-zinc-500">Done today</p>
          <p class="text-lg font-black leading-tight text-zinc-100">{{ breaks.completedToday() }}</p>
        </div>
      </div>

      <div class="flex items-center gap-1.5">
        @if (breaks.due()) {
          <button
            class="flex-1 rounded-lg bg-primary px-3 py-1.5 text-[10px] font-bold text-primary-foreground shadow-md shadow-primary/20 transition-all hover:scale-[1.02] active:scale-95 cursor-pointer"
            (click)="breaks.complete()"
          >
            Done
          </button>
        }
        <button
          class="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[10px] font-bold text-zinc-200 transition-colors hover:bg-white/10 cursor-pointer disabled:opacity-40 disabled:cursor-default"
          [class.flex-1]="!breaks.due()"
          [disabled]="breaks.paused()"
          (click)="breaks.snooze()"
        >
          Snooze 5m
        </button>
        <button
          class="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[10px] font-bold text-zinc-400 transition-colors hover:bg-white/10 cursor-pointer"
          (click)="breaks.togglePause()"
        >
          {{ breaks.paused() ? 'Resume' : 'Pause' }}
        </button>
      </div>

      <p class="text-[9px] text-zinc-500">
        Every {{ breaks.intervalMinutes() }} min · {{ breaks.kindLabel() }}
        <span class="text-zinc-600">· {{ breaks.notifyEnabled() ? 'Notifications on' : 'Notifications off' }}</span>
      </p>
    </div>
  `,
})
export class BreaksPanelComponent {
  protected breaks = inject(BreaksService);

  protected readonly statusLabel = computed(() => {
    if (this.breaks.paused()) return 'Paused';
    if (this.breaks.due()) return 'Break due';
    if (this.breaks.snoozed()) return 'Snoozed';
    return 'Next break';
  });

  protected readonly display = computed(() => {
    if (this.breaks.paused()) return 'Paused';
    if (this.breaks.due()) return 'Now';
    return this.breaks.remainingLabel();
  });

  protected readonly hint = computed(() => {
    if (this.breaks.paused()) return 'Resume when you are back';
    if (this.breaks.due()) return this.breaks.kindLabel();
    if (this.breaks.snoozed()) return 'Snoozed — back in a few minutes';
    return `Then: ${this.breaks.kindLabel().toLowerCase()}`;
  });

  protected readonly ringClass = computed(() => {
    if (this.breaks.due()) return 'border-primary/40 bg-primary/15';
    if (this.breaks.paused()) return 'border-white/15 bg-white/5';
    return 'border-amber-400/25 bg-amber-400/10';
  });

  protected readonly iconClass = computed(() => {
    if (this.breaks.due()) return 'text-primary';
    if (this.breaks.paused()) return 'text-zinc-500';
    return 'text-amber-300';
  });

  protected readonly timeClass = computed(() => {
    if (this.breaks.due()) return 'text-primary';
    if (this.breaks.paused()) return 'text-zinc-500';
    return 'text-amber-300';
  });
}
