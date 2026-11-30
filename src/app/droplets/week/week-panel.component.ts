import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { WeekService, type WeekDaySummary } from './week.service';
import { formatDurationMs } from '../../utils/time';

/** Expanded page of the Week droplet: seven day bars and the weekly target. */
@Component({
  selector: 'app-week-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block no-drag' },
  template: `
    <div class="flex flex-col gap-2.5">
      <div class="flex items-end justify-between gap-3">
        <div class="min-w-0">
          <p class="text-[8px] font-bold uppercase tracking-wider text-zinc-500">This week</p>
          <p class="truncate text-xl font-black leading-tight text-zinc-100">{{ week.totalLabel() }}</p>
          <p class="text-[10px] leading-tight text-zinc-400">of {{ week.targetLabel() }} target</p>
        </div>
        <div class="shrink-0 text-right">
          <p class="text-[8px] font-bold uppercase tracking-wider text-zinc-500">
            {{ week.overMs() > 0 ? 'Over target' : 'Left to log' }}
          </p>
          <p class="text-[13px] font-black leading-tight text-zinc-100">
            {{ week.overMs() > 0 ? week.overLabel() : week.remainingLabel() }}
          </p>
          <p class="text-[8px] leading-tight text-zinc-500">{{ week.workdays() }} workdays</p>
        </div>
      </div>

      <div class="flex items-end gap-1.5">
        @for (day of week.days(); track day.date) {
          <div class="flex min-w-0 flex-1 flex-col items-center gap-1">
            <div
              class="flex h-12 w-full items-end overflow-hidden rounded-md bg-white/5"
              [title]="dayTitle(day)"
            >
              <div
                class="w-full rounded-md transition-[height] duration-500"
                [class]="day.isToday ? 'bg-primary' : 'bg-primary/60'"
                [style.height.%]="day.percentOfGoal * 100"
              ></div>
            </div>
            <span
              class="text-[8px] font-bold uppercase tracking-wide"
              [class]="day.isToday ? 'text-primary' : 'text-zinc-500'"
            >{{ day.shortLabel }}</span>
          </div>
        }
      </div>

      <div class="h-1 w-full overflow-hidden rounded-full bg-white/10">
        <div
          class="h-full rounded-full bg-primary transition-[width] duration-500"
          [style.width.%]="week.progress() * 100"
        ></div>
      </div>
    </div>
  `,
})
export class WeekPanelComponent {
  protected week = inject(WeekService);

  protected dayTitle(day: WeekDaySummary): string {
    return `${day.label}: ${formatDurationMs(day.totalMs)}`;
  }
}
