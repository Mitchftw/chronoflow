import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { MarketplaceIconComponent } from './marketplace-icon.component';
import type { NotchRow } from './marketplace.shared';

export type MiniNotchMode = 'focus' | 'shelf';

@Component({
  selector: 'app-mini-notch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MarketplaceIconComponent],
  host: { class: 'block w-full' },
  template: `
    <div
      class="relative overflow-hidden rounded-b-[18px] border border-t-0 border-white/[0.13] text-zinc-100 shadow-[0_30px_60px_-26px_rgba(0,0,0,0.65)]"
      style="background: linear-gradient(180deg, rgba(24, 24, 27, 0.985), rgba(17, 17, 20, 0.995))"
    >
      <div class="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/[0.045] to-transparent"></div>

      <div class="relative flex h-[38px] items-center gap-1.5 px-3">
        <div
          class="flex h-[23px] min-w-0 flex-1 items-center gap-1 rounded-full border border-white/[0.09] bg-white/[0.055] px-2 text-[9px] whitespace-nowrap text-white/40"
        >
          <app-mp-icon name="search" class="size-2.5 text-white/50" />
          <span class="truncate">Search to start...</span>
        </div>
        @if (!timerOnly()) {
          <span
            class="size-[22px] shrink-0 rounded-full border border-white/20"
            aria-hidden="true"
            style="background:
              radial-gradient(circle at 34% 30%, rgba(255, 255, 255, 0.55) 0 7%, transparent 8%),
              radial-gradient(circle at 65% 68%, rgba(255, 255, 255, 0.28) 0 12%, transparent 13%),
              linear-gradient(135deg, #f472b6, #a855f7 52%, #4338ca)"
          ></span>
        }
        <span
          class="inline-flex h-[22px] shrink-0 items-center justify-center rounded-full border px-1.5 font-mono text-[8.5px] font-semibold"
          [class]="
            chipActive()
              ? 'border-primary/70 bg-primary/20 text-white'
              : 'border-white/[0.13] bg-white/[0.05] text-white/75'
          "
        >
          {{ chipText() }}
        </span>
        <span
          class="grid size-[22px] shrink-0 place-items-center rounded-full border"
          [class]="
            mode() === 'shelf'
              ? 'border-primary/70 bg-primary/20 text-white'
              : 'border-white/[0.13] bg-white/[0.05] text-white/70'
          "
          aria-hidden="true"
        >
          <app-mp-icon name="grid" class="size-2.5" />
        </span>
        <span
          class="grid size-[22px] shrink-0 place-items-center rounded-full border border-white/[0.13] bg-white/[0.05] text-white/70"
          aria-hidden="true"
        >
          <app-mp-icon name="external" class="size-2.5" />
        </span>
        <span
          class="grid size-[22px] shrink-0 place-items-center rounded-full border border-white/[0.13] bg-white/[0.05] text-white/70"
          aria-hidden="true"
        >
          <app-mp-icon name="x" class="size-2.5" />
        </span>
      </div>

      <div class="relative border-t border-white/[0.06] px-3 pb-3 pt-2.5">
        @if (mode() === 'focus') {
          <div class="flex h-[19px] items-center gap-1.5">
            <span
              class="grid size-[18px] shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.045] text-white/60"
              aria-hidden="true"
            >
              <app-mp-icon name="chevron-left" class="size-2" />
            </span>
            <span class="inline-flex items-center gap-1 text-[10px] font-bold text-zinc-100">
              <app-mp-icon name="target" class="size-2.5 text-primary" />
              Focus
            </span>
            <span class="ml-auto font-mono text-[8px] text-white/40">2 today</span>
          </div>

          <div class="mt-2 flex items-center gap-3.5">
            <div class="relative size-[92px] shrink-0">
              <svg viewBox="0 0 100 100" class="size-full -rotate-90">
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  fill="none"
                  stroke="rgba(255,255,255,0.09)"
                  stroke-width="5"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  fill="none"
                  stroke="hsl(var(--primary))"
                  stroke-width="5"
                  stroke-linecap="round"
                  pathLength="100"
                  stroke-dasharray="51 100"
                />
              </svg>
              <div class="absolute inset-0 grid place-content-center text-center">
                <div class="font-mono text-[13px] font-semibold leading-none tracking-tight">12:42</div>
                <div class="mt-1 text-[6px] font-bold uppercase tracking-[0.14em] text-white/45">
                  Focus
                </div>
              </div>
            </div>
            <div class="min-w-0 flex-1">
              <div class="text-[6.5px] font-bold uppercase tracking-[0.14em] text-white/35">
                Deep work
              </div>
              <div class="mt-0.5 text-[11px] font-semibold text-zinc-100">Session 2</div>
              <p class="mt-0.5 text-[8px] leading-snug text-white/45">
                Protect a block of deep work
              </p>
              <div class="mt-1.5 flex flex-wrap items-center gap-1">
                <span
                  class="inline-flex h-4 items-center rounded-full border border-white/10 bg-white/[0.055] px-1.5 text-[7px] text-white/60"
                >25 / 5 min</span>
                <span
                  class="inline-flex h-4 items-center rounded-full border border-white/10 bg-white/[0.055] px-1.5 text-[7px] text-white/60"
                >2 today</span>
              </div>
              <div class="mt-2 flex items-center gap-1.5">
                <span
                  class="inline-flex h-6 items-center gap-1 rounded-md bg-primary px-2 text-[8px] font-bold text-primary-foreground"
                >
                  <app-mp-icon name="pause" class="size-2" />
                  Pause
                </span>
                <span
                  class="grid size-6 place-items-center rounded-md border border-white/10 bg-white/[0.045] text-white/55"
                >
                  <app-mp-icon name="reset" class="size-2.5" />
                </span>
              </div>
            </div>
          </div>
        } @else {
          <div class="flex h-[19px] items-center gap-1.5">
            <span class="inline-flex items-center gap-1 text-[10px] font-bold text-zinc-100">
              <app-mp-icon name="grid" class="size-2.5 text-primary" />
              Shelf
            </span>
            <span class="ml-auto font-mono text-[8px] text-white/40">{{ rows().length }} add-ons</span>
            <span class="grid size-[18px] place-items-center text-white/35" aria-hidden="true">
              <app-mp-icon name="x" class="size-2.5" />
            </span>
          </div>

          <div class="mt-1">
            @for (row of rows(); track row.id) {
              <div
                class="flex h-[34px] items-center gap-2 border-t border-white/[0.045] first:border-t-0"
                [style.background]="
                  row.id === highlightId() ? 'rgba(255, 255, 255, 0.055)' : null
                "
              >
                <span
                  class="grid size-6 shrink-0 place-items-center rounded-md"
                  [style.color]="'hsl(' + row.hue + ' 78% 68%)'"
                  [style.background]="'hsl(' + row.hue + ' / 0.16)'"
                >
                  <app-mp-icon [name]="row.icon" class="size-3" />
                </span>
                <span class="text-[9px] font-semibold text-zinc-100">{{ row.name }}</span>
                <span class="ml-auto truncate text-[7.5px] text-white/35">{{ row.status }}</span>
                <app-mp-icon name="chevron-right" class="size-2.5 text-white/30" />
              </div>
            } @empty {
              <div class="flex flex-col items-center px-3 pb-[13px] pt-4 text-center">
                <span
                  class="grid size-[30px] place-items-center rounded-lg border border-dashed border-white/[0.18] bg-white/[0.045] text-white/45"
                >
                  <app-mp-icon name="grid" class="size-3.5" />
                </span>
                <p class="mt-2 text-[9px] font-semibold text-zinc-100">No add-ons yet</p>
                <p class="mt-0.5 max-w-[190px] text-[7.5px] leading-relaxed text-white/40">
                  Timer is always here. Add another from the marketplace.
                </p>
                @if (emptyAction()) {
                  <button
                    type="button"
                    class="mt-2.5 inline-flex h-6 items-center gap-1 rounded-[7px] border border-white/[0.14] bg-white/[0.07] px-2.5 text-[8px] font-semibold text-zinc-200"
                    (click)="browse.emit()"
                  >
                    Browse add-ons
                    <app-mp-icon name="arrow-right" class="size-2" />
                  </button>
                }
              </div>
            }
          </div>
        }
      </div>
    </div>
  `,
})
export class MiniNotchComponent {
  readonly mode = input<MiniNotchMode>('shelf');
  readonly rows = input<readonly NotchRow[]>([]);
  readonly highlightId = input<string | null>(null);
  readonly emptyAction = input(false);
  readonly browse = output<void>();

  /** With no add-ons installed, the shelf is just the always-on Timer. */
  readonly timerOnly = computed(
    () => this.mode() === 'shelf' && this.rows().length === 0,
  );
  readonly chipActive = computed(
    () => this.mode() === 'focus' || this.timerOnly(),
  );
  readonly chipText = computed(() => (this.chipActive() ? '12:42' : '34%'));
}
