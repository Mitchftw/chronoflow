import { Component, ChangeDetectionStrategy, computed, inject } from '@angular/core';
import { TodayService } from './today.service';
import { TimerService } from '../../services/timer.service';

const RING_RADIUS = 26;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/** Expanded page of the Today droplet: progress ring, remaining time, entries. */
@Component({
  selector: 'app-today-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block no-drag' },
  template: `
    <div class="flex flex-col gap-2.5">
      <div class="flex items-center gap-3">
        <div class="relative size-20 shrink-0">
          <svg class="size-full -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
            <circle
              cx="32"
              cy="32"
              [attr.r]="radius"
              fill="none"
              stroke="currentColor"
              class="text-white/10"
              stroke-width="6"
            />
            <circle
              cx="32"
              cy="32"
              [attr.r]="radius"
              fill="none"
              stroke="currentColor"
              class="text-primary transition-[stroke-dashoffset] duration-500"
              stroke-width="6"
              stroke-linecap="round"
              [attr.stroke-dasharray]="circumference"
              [attr.stroke-dashoffset]="dashOffset()"
            />
          </svg>
          <div class="absolute inset-0 flex flex-col items-center justify-center">
            <span class="text-sm font-black leading-none text-zinc-100">{{ percent() }}%</span>
            <span class="mt-0.5 text-[7px] font-bold uppercase tracking-wider text-zinc-500">of goal</span>
          </div>
        </div>

        <div class="min-w-0 flex-1">
          <p class="text-[8px] font-bold uppercase tracking-wider text-zinc-500">Today</p>
          <p class="truncate text-xl font-black leading-tight text-zinc-100">{{ today.totalLabel() }}</p>
          <p class="text-[10px] leading-tight text-zinc-400">Goal {{ today.goalLabel() }}</p>
          @if (timer.isRunning()) {
            <p class="mt-0.5 flex items-center gap-1 text-[8px] font-semibold text-emerald-300">
              <span class="size-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
              Includes running timer
            </p>
          }
        </div>
      </div>

      <div class="grid grid-cols-2 gap-2">
        <div class="min-w-0 rounded-xl border border-white/10 bg-white/5 px-2.5 py-2">
          <p class="text-[8px] font-bold uppercase tracking-wider text-zinc-500">
            {{ today.overMs() > 0 ? 'Over goal' : 'Left today' }}
          </p>
          <p class="mt-0.5 truncate text-[13px] font-black text-zinc-100">
            {{ today.overMs() > 0 ? today.overLabel() : today.remainingLabel() }}
          </p>
        </div>
        <div class="min-w-0 rounded-xl border border-white/10 bg-white/5 px-2.5 py-2">
          <p class="text-[8px] font-bold uppercase tracking-wider text-zinc-500">Entries</p>
          <p class="mt-0.5 text-[13px] font-black text-zinc-100">{{ today.entryCount() }}</p>
        </div>
      </div>
    </div>
  `,
})
export class TodayPanelComponent {
  protected today = inject(TodayService);
  protected timer = inject(TimerService);

  protected readonly radius = RING_RADIUS;
  protected readonly circumference = RING_CIRCUMFERENCE;
  protected readonly percent = computed(() =>
    Math.round(this.today.progress() * 100),
  );
  protected readonly dashOffset = computed(
    () => RING_CIRCUMFERENCE * (1 - this.today.progress()),
  );
}
