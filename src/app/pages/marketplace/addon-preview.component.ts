import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { DropletPreview } from '../../droplets/droplet-registry.service';
import { DROPLET_HUES } from './marketplace.shared';
import { MarketplaceIconComponent } from './marketplace-icon.component';

interface WeekBar {
  label: string;
  height: number;
  weekend: boolean;
}

interface PinRow {
  key: string;
  title: string;
  color: string;
}

@Component({
  selector: 'app-addon-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MarketplaceIconComponent],
  host: { class: 'block' },
  template: `
    <div
      class="relative flex h-[100px] items-center overflow-hidden rounded-t-2xl border-b border-border/30 px-4 min-[2200px]:px-6"
      [style.background]="background()"
      [style.color]="accent()"
    >
      <div
        class="pointer-events-none absolute inset-0 opacity-40"
        [style.background-image]="dotPattern"
        [style.background-size]="'16px 16px'"
        [style.mask-image]="'linear-gradient(105deg, #000 0%, transparent 78%)'"
      ></div>
      <div
        class="pointer-events-none absolute -right-12 -top-16 size-44 rounded-full border"
        [style.border-color]="softBorder()"
      ></div>
      <div
        class="pointer-events-none absolute -right-2 -top-8 size-28 rounded-full border"
        [style.border-color]="softBorder()"
      ></div>

      <div class="relative z-10 flex w-full min-w-0 items-center gap-4">
        @switch (preview()) {
          @case ('timer') {
            <div
              class="relative grid size-14 shrink-0 place-items-center rounded-full"
              [style.background]="
                'conic-gradient(currentColor 0 72%, hsl(var(--border) / .55) 72% 100%)'
              "
            >
              <div class="absolute inset-[5px] rounded-full bg-card"></div>
              <div class="relative text-center">
                <div class="font-mono text-[10px] font-semibold leading-none text-foreground">00:42</div>
                <div class="mt-1 text-[5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  Tracking
                </div>
              </div>
            </div>
            <div class="min-w-0 flex-1">
              <div class="text-[7px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                Now tracking
              </div>
              <div class="mt-1.5 flex min-w-0 items-center gap-1.5">
                <span class="size-1.5 shrink-0 rounded-[2px] bg-amber-500"></span>
                <span class="font-mono text-[9px] font-bold">CF-142</span>
                <span class="truncate text-[9px] text-muted-foreground">Marketplace mockup</span>
              </div>
              <div class="mt-3 flex items-center gap-1.5">
                <span
                  class="inline-flex h-5 items-center gap-1 rounded-md bg-primary px-2 text-[7px] font-bold text-primary-foreground"
                >
                  <span class="size-1.5 rounded-[1px] bg-current"></span>
                  Stop
                </span>
                <span
                  class="inline-flex h-5 items-center rounded-md border border-border/50 bg-card/60 px-2 text-[7px] font-semibold text-muted-foreground"
                >
                  + note
                </span>
              </div>
            </div>
          }

          @case ('media') {
            <div
              class="relative size-14 shrink-0 overflow-hidden rounded-lg border border-white/20 shadow-md"
              style="background:
                radial-gradient(circle at 32% 28%, rgba(255, 255, 255, 0.6) 0 8%, transparent 9%),
                radial-gradient(circle at 66% 70%, rgba(255, 255, 255, 0.28) 0 13%, transparent 14%),
                linear-gradient(135deg, #f472b6, #a855f7 52%, #4338ca)"
            ></div>
            <div class="min-w-0 flex-1">
              <div class="text-[7px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                Now playing
              </div>
              <div class="mt-1 truncate text-[11px] font-semibold text-foreground">Your player</div>
              <div class="truncate text-[8px] text-muted-foreground">Windows media session</div>
              <div class="mt-1.5 flex h-4 items-end gap-[2.5px]">
                @for (height of equalizer; track $index) {
                  <span
                    class="w-[2.5px] rounded-sm opacity-85"
                    [style.height]="height + '%'"
                    style="background: currentColor"
                  ></span>
                }
              </div>
              <div class="mt-1 flex items-center gap-1.5 text-foreground/60">
                <app-mp-icon name="chevron-left" class="size-2.5" />
                <span class="grid size-4 place-items-center rounded-full bg-foreground text-background">
                  <app-mp-icon name="pause" class="size-2" />
                </span>
                <app-mp-icon name="chevron-right" class="size-2.5" />
              </div>
            </div>
          }

          @case ('agents') {
            <div class="min-w-0 flex-1 overflow-hidden rounded-lg border border-border/45 bg-background/70">
              <div class="flex h-5 items-center gap-1 border-b border-border/40 px-2">
                <span class="size-1 rounded-full bg-rose-400"></span>
                <span class="size-1 rounded-full bg-amber-400"></span>
                <span class="size-1 rounded-full bg-emerald-400"></span>
                <span class="ml-1 font-mono text-[6px] text-muted-foreground">claude-code</span>
              </div>
              <div class="overflow-hidden px-2 py-1.5 font-mono text-[6.5px] leading-[1.65] whitespace-nowrap">
                <div>
                  <span class="font-bold" style="color: currentColor">&rsaquo;</span>
                  Edit <span class="text-emerald-500">src/marketplace.ts</span>
                </div>
                <div><span class="text-amber-500">+128</span> <span class="text-muted-foreground">-24 lines</span></div>
                <div class="text-muted-foreground">running tests...</div>
              </div>
            </div>
            <div class="flex shrink-0 gap-2">
              @for (value of [34, 61]; track value) {
                <div class="text-center">
                  <div class="relative size-9">
                    <svg viewBox="0 0 36 36" class="size-full -rotate-90">
                      <circle
                        cx="18"
                        cy="18"
                        r="15"
                        fill="none"
                        stroke="currentColor"
                        stroke-opacity="0.16"
                        stroke-width="3"
                      />
                      <circle
                        cx="18"
                        cy="18"
                        r="15"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="3"
                        stroke-linecap="round"
                        pathLength="100"
                        [attr.stroke-dasharray]="value + ' 100'"
                      />
                    </svg>
                    <span
                      class="absolute inset-0 grid place-items-center font-mono text-[7px] font-semibold text-foreground"
                    >{{ value }}%</span>
                  </div>
                  <div class="mt-0.5 text-[6px] font-semibold text-muted-foreground">
                    {{ value === 34 ? '5h' : 'Week' }}
                  </div>
                </div>
              }
            </div>
          }

          @case ('focus') {
            <div class="relative size-14 shrink-0">
              <svg viewBox="0 0 56 56" class="size-full -rotate-90">
                <circle
                  cx="28"
                  cy="28"
                  r="24"
                  fill="none"
                  stroke="currentColor"
                  stroke-opacity="0.16"
                  stroke-width="4"
                />
                <circle
                  cx="28"
                  cy="28"
                  r="24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="4"
                  stroke-linecap="round"
                  pathLength="100"
                  stroke-dasharray="51 100"
                />
              </svg>
              <div class="absolute inset-0 grid place-content-center text-center">
                <span class="font-mono text-[10px] font-semibold leading-none text-foreground">12:42</span>
                <span class="mt-1 text-[5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                  Focus
                </span>
              </div>
            </div>
            <div class="min-w-0 flex-1">
              <div class="text-[7px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                Deep work
              </div>
              <div class="mt-0.5 text-[10px] font-semibold text-foreground">Session 2</div>
              <div class="text-[8px] text-muted-foreground">2 blocks today</div>
              <div class="mt-2 flex items-center gap-1.5">
                <span
                  class="inline-flex h-5 items-center gap-1 rounded-md bg-primary px-2 text-[7px] font-bold text-primary-foreground"
                >
                  <app-mp-icon name="pause" class="size-1.5" />
                  Pause
                </span>
                <span
                  class="grid size-5 place-items-center rounded-md border border-border/50 bg-card/60 text-muted-foreground"
                >
                  <app-mp-icon name="reset" class="size-2" />
                </span>
              </div>
            </div>
          }

          @case ('today') {
            <div class="relative size-14 shrink-0">
              <svg viewBox="0 0 56 56" class="size-full -rotate-90">
                <circle
                  cx="28"
                  cy="28"
                  r="24"
                  fill="none"
                  stroke="currentColor"
                  stroke-opacity="0.16"
                  stroke-width="4"
                />
                <circle
                  cx="28"
                  cy="28"
                  r="24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="4"
                  stroke-linecap="round"
                  pathLength="100"
                  stroke-dasharray="65 100"
                />
              </svg>
              <div class="absolute inset-0 grid place-content-center text-center">
                <span class="font-mono text-[10px] font-semibold leading-none text-foreground">5h12</span>
                <span class="mt-0.5 text-[5px] font-bold uppercase tracking-[0.08em] text-muted-foreground">
                  of 8h
                </span>
              </div>
            </div>
            <div class="min-w-0 flex-1">
              <div class="text-[7px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Today</div>
              <div class="mt-0.5 text-[10px] font-semibold text-foreground">5h 12m tracked</div>
              <div class="mt-1.5 h-1 overflow-hidden rounded-full bg-border/60">
                <div class="h-full w-[65%] rounded-full" style="background: currentColor"></div>
              </div>
              <div class="mt-1 flex items-center justify-between text-[6.5px] text-muted-foreground">
                <span>2h 48m left</span>
                <span class="font-mono font-semibold text-foreground/70">Goal 8h</span>
              </div>
            </div>
          }

          @case ('scratchpad') {
            <div
              class="w-full max-w-[230px] rotate-[-1deg] rounded-md border border-[#d8c9a8] bg-[#f6f0df] px-2.5 py-2 shadow-md"
            >
              <div class="flex items-center justify-between">
                <span class="text-[6px] font-bold uppercase tracking-[0.14em] text-[#7a6a4b]">Scratchpad</span>
                <span class="inline-flex items-center gap-0.5 text-[6px] font-semibold text-[#537a52]">
                  <app-mp-icon name="check" class="size-1.5" />Saved
                </span>
              </div>
              <div class="mt-1.5 truncate text-[8px] text-[#3a3020]">
                Focus block at 14:00<span class="ml-px inline-block h-2 w-px bg-[#5a4a30] align-[-1px]"></span>
              </div>
              <div class="mt-0.5 truncate text-[8px] text-[#6b5c40]">Review the notch shelf</div>
            </div>
          }

          @case ('breaks') {
            <app-mp-icon name="cup" class="size-14 shrink-0" />
            <div class="min-w-0 flex-1">
              <div class="text-[7px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                Next break
              </div>
              <div class="mt-0.5 font-mono text-base font-semibold leading-none tracking-tight text-foreground">
                12:00
              </div>
              <div class="mt-1 text-[8px] text-muted-foreground">Stand &amp; hydrate</div>
              <span
                class="mt-1.5 inline-flex h-5 items-center gap-1 rounded-md border border-border/50 bg-card/60 px-1.5 text-[7px] font-semibold text-muted-foreground"
              >
                <app-mp-icon name="clock" class="size-2" />Snooze 5 min
              </span>
            </div>
          }

          @case ('week') {
            <div class="w-full rounded-lg border border-border/40 bg-background/55 px-3 py-2">
              <div class="flex items-baseline gap-1.5">
                <span class="text-[6px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  This week
                </span>
                <span class="ml-auto font-mono text-[9px] font-semibold text-foreground">32h 15m</span>
                <span class="text-[6px] text-muted-foreground">/ 40h</span>
              </div>
              <div class="mt-1.5 flex h-9 items-end gap-1.5">
                @for (bar of weekBars; track bar.label + $index) {
                  <div class="flex h-full flex-1 flex-col items-center justify-end gap-0.5">
                    <i
                      class="w-full rounded-sm"
                      [class.opacity-30]="bar.weekend"
                      [style.height]="bar.height + 'px'"
                      style="background: currentColor"
                    ></i>
                    <span class="text-[5px] font-semibold text-muted-foreground">{{ bar.label }}</span>
                  </div>
                }
              </div>
            </div>
          }

          @case ('pinned') {
            <div class="flex w-full max-w-[280px] flex-col gap-1">
              @for (pin of pins; track pin.key) {
                <div
                  class="flex h-6 items-center gap-1.5 rounded-md border border-border/35 bg-background/60 px-2"
                >
                  <span class="size-1.5 shrink-0 rounded-[2px]" [style.background]="pin.color"></span>
                  <span class="font-mono text-[6.5px] font-bold" style="color: currentColor">{{ pin.key }}</span>
                  <span class="min-w-0 flex-1 truncate text-[7px] text-foreground/75">{{ pin.title }}</span>
                  <span class="grid size-3.5 place-items-center rounded-full bg-primary/12 text-primary">
                    <app-mp-icon name="play" class="size-1.5" />
                  </span>
                </div>
              }
            </div>
          }
        }
      </div>
    </div>
  `,
})
export class AddonPreviewComponent {
  readonly preview = input.required<DropletPreview>();

  protected readonly dotPattern =
    'radial-gradient(circle at 1px 1px, hsl(var(--foreground) / 0.16) 1px, transparent 0)';
  protected readonly equalizer = [42, 74, 54, 92, 62, 36, 68];
  protected readonly weekBars: readonly WeekBar[] = [
    { label: 'M', height: 26, weekend: false },
    { label: 'T', height: 34, weekend: false },
    { label: 'W', height: 22, weekend: false },
    { label: 'T', height: 38, weekend: false },
    { label: 'F', height: 30, weekend: false },
    { label: 'S', height: 7, weekend: true },
    { label: 'S', height: 4, weekend: true },
  ];
  protected readonly pins: readonly PinRow[] = [
    { key: 'CF-142', title: 'Marketplace mockup', color: 'hsl(243 75% 59%)' },
    { key: 'CF-138', title: 'Notch shelf review', color: 'hsl(199 89% 42%)' },
    { key: 'CF-131', title: 'Accent contrast checks', color: 'hsl(160 60% 40%)' },
  ];

  private readonly hue = computed(() => DROPLET_HUES[this.preview()]);
  protected readonly accent = computed(() => `hsl(${this.hue()} 72% 56%)`);
  protected readonly softBorder = computed(() => `hsl(${this.hue()} / 0.22)`);
  protected readonly background = computed(
    () =>
      `linear-gradient(135deg, hsl(${this.hue()} / 0.17), hsl(var(--card) / 0.42))`,
  );
}
