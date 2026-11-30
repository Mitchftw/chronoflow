import { Component, ChangeDetectionStrategy, computed, inject } from '@angular/core';
import { FocusService } from './focus.service';

/** Expanded page of the Focus droplet: countdown, controls and today's total. */
@Component({
  selector: 'app-focus-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block no-drag' },
  template: `
    <div class="flex flex-col gap-2.5">
      <div class="flex items-center gap-3">
        <div
          class="flex size-14 shrink-0 items-center justify-center rounded-full border"
          [class]="ringClass()"
        >
          @if (focus.isOnBreak()) {
            <svg class="size-6 text-sky-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8">
              <path stroke-linecap="round" stroke-linejoin="round" d="M8 3h8M9 3v3.2a5 5 0 001.2 3.2L12 11l1.8-1.6A5 5 0 0015 6.2V3M7 21h10M9 21v-3.2a5 5 0 011.2-3.2L12 13l1.8 1.6a5 5 0 011.2 3.2V21" />
            </svg>
          } @else {
            <svg class="size-6" [class]="iconClass()" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9">
              <circle cx="12" cy="12" r="8.5" />
              <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
            </svg>
          }
        </div>

        <div class="min-w-0 flex-1">
          <p class="text-[8px] font-bold uppercase tracking-wider text-zinc-500">{{ statusLabel() }}</p>
          <p class="font-mono text-2xl font-black leading-tight tracking-tight" [class]="timeClass()">{{ display() }}</p>
          <p class="truncate text-[9px] leading-tight text-zinc-500">{{ hint() }}</p>
        </div>

        <div class="shrink-0 text-right">
          <p class="text-[8px] font-bold uppercase tracking-wider text-zinc-500">Done today</p>
          <p class="text-lg font-black leading-tight text-zinc-100">{{ focus.completedToday() }}</p>
        </div>
      </div>

      <div class="h-1 w-full overflow-hidden rounded-full bg-white/10">
        <div
          class="h-full rounded-full transition-[width] duration-500"
          [class]="barClass()"
          [style.width.%]="progress() * 100"
        ></div>
      </div>

      <div class="flex items-center gap-1.5">
        @if (focus.isIdle()) {
          <button
            class="flex-1 rounded-lg bg-primary px-3 py-1.5 text-[10px] font-bold text-primary-foreground shadow-md shadow-primary/20 transition-all hover:scale-[1.02] active:scale-95 cursor-pointer"
            (click)="focus.start()"
          >
            Start focus
          </button>
        } @else if (focus.isPaused()) {
          <button
            class="flex-1 rounded-lg bg-primary px-3 py-1.5 text-[10px] font-bold text-primary-foreground shadow-md shadow-primary/20 transition-all hover:scale-[1.02] active:scale-95 cursor-pointer"
            (click)="focus.resume()"
          >
            Resume
          </button>
          <button
            class="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[10px] font-bold text-zinc-300 transition-colors hover:bg-white/10 cursor-pointer"
            (click)="focus.reset()"
          >
            Reset
          </button>
        } @else if (focus.isFocusing()) {
          <button
            class="flex-1 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[10px] font-bold text-zinc-200 transition-colors hover:bg-white/10 cursor-pointer"
            (click)="focus.pause()"
          >
            Pause
          </button>
          <button
            class="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[10px] font-bold text-zinc-400 transition-colors hover:bg-white/10 cursor-pointer"
            (click)="focus.reset()"
          >
            Reset
          </button>
        } @else {
          <button
            class="flex-1 rounded-lg border border-sky-400/30 bg-sky-400/10 px-3 py-1.5 text-[10px] font-bold text-sky-200 transition-colors hover:bg-sky-400/20 cursor-pointer"
            (click)="focus.skipBreak()"
          >
            Skip break
          </button>
        }
      </div>

      <p class="text-[9px] text-zinc-500">
        Focus {{ focus.focusMinutes() }} min · Break {{ focus.breakMinutes() }} min
        <span class="text-zinc-600">· {{ focus.notifyEnabled() ? 'Notifications on' : 'Notifications off' }}</span>
      </p>
    </div>
  `,
})
export class FocusPanelComponent {
  protected focus = inject(FocusService);

  protected readonly statusLabel = computed(() => {
    switch (this.focus.status()) {
      case 'focus':
        return 'Focusing';
      case 'break':
        return 'On a break';
      case 'paused':
        return 'Paused';
      default:
        return 'Ready';
    }
  });

  protected readonly display = computed(() => {
    if (this.focus.isIdle()) {
      return `${this.focus.focusMinutes()}:00`;
    }
    return this.focus.remainingLabel();
  });

  protected readonly hint = computed(() => {
    switch (this.focus.status()) {
      case 'focus':
        return 'Deep work in progress';
      case 'break':
        return 'Back to focus when this ends';
      case 'paused':
        return 'Resume when you are ready';
      default:
        return `Start a ${this.focus.focusMinutes()} minute block`;
    }
  });

  protected readonly progress = computed(() => {
    const state = this.focus.state();
    const durations = this.focus.durations();
    if (state.status === 'focus') {
      return this.clamp(1 - this.focus.remainingMs() / durations.focusMs);
    }
    if (state.status === 'paused') {
      return this.clamp(1 - this.focus.remainingMs() / durations.focusMs);
    }
    if (state.status === 'break') {
      return this.clamp(1 - this.focus.remainingMs() / durations.breakMs);
    }
    return 0;
  });

  protected timeClass(): string {
    switch (this.focus.status()) {
      case 'break':
        return 'text-sky-300';
      case 'paused':
        return 'text-amber-300';
      default:
        return 'text-primary';
    }
  }

  protected ringClass(): string {
    switch (this.focus.status()) {
      case 'break':
        return 'border-sky-400/30 bg-sky-400/10';
      case 'paused':
        return 'border-amber-400/30 bg-amber-400/10';
      default:
        return 'border-primary/30 bg-primary/10';
    }
  }

  protected iconClass(): string {
    switch (this.focus.status()) {
      case 'paused':
        return 'text-amber-300';
      default:
        return 'text-primary';
    }
  }

  protected barClass(): string {
    switch (this.focus.status()) {
      case 'break':
        return 'bg-sky-400';
      case 'paused':
        return 'bg-amber-400';
      default:
        return 'bg-primary';
    }
  }

  private clamp(value: number): number {
    return Math.min(1, Math.max(0, value));
  }
}
