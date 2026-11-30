import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type {
  ConfigField,
  DropletDef,
} from '../../droplets/droplet-registry.service';
import { DropletRegistryService } from '../../droplets/droplet-registry.service';
import { MiniNotchComponent, type MiniNotchMode } from './mini-notch.component';
import { MarketplaceIconComponent } from './marketplace-icon.component';
import {
  formatAddedDate,
  notchRow,
  type NotchRow,
} from './marketplace.shared';

interface Fact {
  label: string;
  value: string;
}

@Component({
  selector: 'app-addon-detail-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MarketplaceIconComponent, MiniNotchComponent],
  host: {
    class: 'block',
    '(document:keydown.escape)': 'onEscape($event)',
  },
  template: `
    <div
      class="mp-dialog-overlay fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
      (click)="onBackdropClick($event)"
    >
      <div class="pointer-events-none absolute inset-0 bg-black/55 backdrop-blur-md"></div>

      <div
        #panel
        tabindex="-1"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mp-addon-dialog-title"
        class="mp-dialog relative z-10 flex max-h-[calc(100vh-1.5rem)] w-full max-w-[980px] flex-col overflow-hidden rounded-[22px] border border-border/80 bg-card shadow-2xl outline-none lg:h-[780px]"
        (keydown)="onPanelKeydown($event)"
      >
        <button
          #closeButton
          type="button"
          class="absolute right-3.5 top-3.5 z-30 grid size-7 place-items-center rounded-lg border border-border/70 bg-card/80 text-muted-foreground backdrop-blur transition-colors hover:bg-secondary/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          aria-label="Close details"
          (click)="requestClose()"
        >
          <app-mp-icon name="x" class="size-3" />
        </button>

        <div
          class="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[392px_minmax(0,1fr)] lg:overflow-hidden"
        >
          <!-- Live preview column -->
          <div
            class="relative flex flex-col overflow-hidden border-b border-border/50 lg:border-b-0 lg:border-r"
            style="background:
              radial-gradient(100% 100% at 50% 0%, hsl(var(--primary) / 0.22), transparent 64%),
              linear-gradient(180deg, hsl(var(--primary) / 0.07), hsl(var(--background) / 0.5))
            "
          >
            <div
              class="pointer-events-none absolute inset-0 opacity-35"
              [style.background-image]="dotPattern"
              [style.background-size]="'17px 17px'"
              [style.mask-image]="'linear-gradient(160deg, #000, transparent 76%)'"
            ></div>
            <div
              class="pointer-events-none absolute -right-24 -top-24 size-[360px] rounded-full border border-primary/15"
            >
              <div class="absolute inset-12 rounded-full border border-primary/10"></div>
              <div class="absolute inset-24 rounded-full border border-primary/10"></div>
            </div>

            <div class="relative z-10 flex items-center justify-between gap-3 px-5 pt-5">
              <div
                class="flex items-center gap-1.5 text-[8px] font-bold uppercase tracking-[0.16em] text-muted-foreground"
              >
                <app-mp-icon name="window" class="size-3 text-primary" />
                Live notch preview
              </div>
              @if (droplet().featured) {
                <span
                  class="inline-flex h-5 items-center gap-1 rounded-full bg-primary/12 px-2 text-[8px] font-bold text-primary"
                >
                  <app-mp-icon name="spark" class="size-2.5" />
                  Featured
                </span>
              }
            </div>

            <div class="relative z-10 flex flex-1 flex-col items-center justify-center px-6 py-6">
              <div class="w-full max-w-[338px]">
                <app-mini-notch
                  [mode]="previewMode()"
                  [rows]="previewRows()"
                  [highlightId]="droplet().id"
                />
                <div class="mt-2 flex items-center justify-between gap-3 text-[7px] text-muted-foreground">
                  <span class="truncate">{{ previewCaption() }}</span>
                  <span class="shrink-0 font-mono">384 px</span>
                </div>
              </div>
            </div>

            <div class="relative z-10 mt-auto grid grid-cols-3 gap-2 border-t border-border/35 px-5 py-3.5">
              @for (fact of facts(); track fact.label) {
                <div class="min-w-0">
                  <div class="text-[6.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                    {{ fact.label }}
                  </div>
                  <div class="mt-1 truncate font-mono text-[10px] font-semibold text-foreground">
                    {{ fact.value }}
                  </div>
                </div>
              }
            </div>
          </div>

          <!-- Scrollable details -->
          <div class="min-w-0 lg:overflow-y-auto">
            <div class="px-6 pb-6 pt-7 pr-14 sm:px-7">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-[7.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  {{ droplet().category }}
                </span>
                @if (droplet().featured) {
                  <span
                    class="inline-flex h-4.5 items-center rounded-full bg-primary/12 px-1.5 text-[7px] font-bold text-primary"
                  >Featured</span>
                  <span
                    class="inline-flex h-4.5 items-center rounded-full bg-emerald-500/12 px-1.5 text-[7px] font-bold text-emerald-600 dark:text-emerald-400"
                  >New</span>
                }
              </div>

              <div class="mt-1 flex flex-wrap items-baseline gap-2">
                <h2
                  id="mp-addon-dialog-title"
                  class="text-[27px] font-semibold leading-none tracking-[-0.03em] text-foreground"
                >
                  {{ droplet().name }}
                </h2>
                <span class="font-mono text-[8px] text-muted-foreground">v{{ droplet().version }}</span>
              </div>
              <p class="mt-1.5 text-xs font-medium text-primary">{{ droplet().tagline }}</p>
              <p class="mt-2.5 text-xs leading-relaxed text-muted-foreground">
                {{ droplet().description }}
              </p>

              <section class="mt-5">
                <h3
                  class="mb-2 text-[8px] font-bold uppercase tracking-[0.14em] text-muted-foreground"
                >
                  Features
                </h3>
                <ul class="space-y-1.5">
                  @for (feature of droplet().features; track feature) {
                    <li class="flex items-start gap-2 text-[11px] leading-snug text-foreground/85">
                      <span
                        class="mt-px grid size-4 shrink-0 place-items-center rounded-full bg-primary/12 text-primary"
                      >
                        <app-mp-icon name="check" class="size-2.5" />
                      </span>
                      <span>{{ feature }}</span>
                    </li>
                  }
                </ul>
              </section>

              @if (droplet().config.length > 0) {
                <section class="mt-5">
                  <h3
                    class="mb-2 flex items-center gap-2 text-[8px] font-bold uppercase tracking-[0.14em] text-muted-foreground"
                  >
                    Settings
                    <span class="font-mono text-[6.5px] font-medium normal-case tracking-normal">
                      Saved per add-on
                    </span>
                  </h3>
                  <div class="divide-y divide-border/30 rounded-xl border border-border/45 bg-background/35">
                    @for (field of droplet().config; track field.key) {
                      <div class="flex flex-col gap-2 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
                        <div class="min-w-0">
                          <p class="text-[11px] font-semibold text-foreground/90">{{ field.label }}</p>
                          @if (field.help) {
                            <p class="mt-0.5 text-[9.5px] leading-snug text-muted-foreground">{{ field.help }}</p>
                          }
                        </div>

                        @switch (field.type) {
                          @case ('number') {
                            <div
                              class="inline-flex shrink-0 items-center overflow-hidden rounded-lg border border-border/60 bg-card/50 self-start sm:self-auto"
                            >
                              <button
                                type="button"
                                class="grid size-6.5 place-items-center text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
                                [disabled]="!canDecrease(field)"
                                [attr.aria-label]="'Decrease ' + field.label"
                                (click)="stepNumber(field, -1)"
                              >
                                <app-mp-icon name="minus" class="size-2.5" />
                              </button>
                              <span
                                class="min-w-12 border-x border-border/50 px-1.5 py-1.5 text-center font-mono text-[8.5px] font-semibold text-foreground"
                                aria-live="polite"
                              >{{ numberValue(field) }} {{ numberUnit(field) }}</span>
                              <button
                                type="button"
                                class="grid size-6.5 place-items-center text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
                                [disabled]="!canIncrease(field)"
                                [attr.aria-label]="'Increase ' + field.label"
                                (click)="stepNumber(field, 1)"
                              >
                                <app-mp-icon name="plus" class="size-2.5" />
                              </button>
                            </div>
                          }
                          @case ('toggle') {
                            <button
                              type="button"
                              role="switch"
                              class="relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                              [class]="toggleValue(field) ? 'bg-primary' : 'bg-border/60'"
                              [attr.aria-checked]="toggleValue(field)"
                              [attr.aria-label]="field.label"
                              (click)="toggleSetting(field)"
                            >
                              <span
                                class="pointer-events-none inline-block size-3.5 rounded-full bg-white shadow transition-transform"
                                [class]="toggleValue(field) ? 'translate-x-3.5' : 'translate-x-0'"
                              ></span>
                            </button>
                          }
                          @case ('select') {
                            <select
                              class="h-7 shrink-0 rounded-lg border border-border/60 bg-card/50 px-2 text-[9.5px] font-medium text-foreground focus:border-transparent focus:outline-none focus:ring-2 focus:ring-primary"
                              [value]="selectValue(field)"
                              [attr.aria-label]="field.label"
                              (change)="changeSelect(field, $event)"
                            >
                              @for (option of selectOptions(field); track option.value) {
                                <option [value]="option.value">{{ option.label }}</option>
                              }
                            </select>
                          }
                        }
                      </div>
                    }
                  </div>
                </section>
              }

              <section class="mt-5">
                <h3
                  class="mb-2 text-[8px] font-bold uppercase tracking-[0.14em] text-muted-foreground"
                >
                  Privacy &amp; permissions
                </h3>
                <ul class="space-y-1.5">
                  @for (permission of droplet().permissions; track permission) {
                    <li class="flex items-start gap-2 text-[10px] leading-snug text-muted-foreground">
                      <span
                        class="mt-px grid size-4 shrink-0 place-items-center rounded-full bg-secondary/70 text-foreground/65"
                      >
                        <app-mp-icon [name]="permissionIcon(permission)" class="size-2.5" />
                      </span>
                      <span>{{ permission }}</span>
                    </li>
                  }
                </ul>
              </section>

              <section class="mt-5">
                <h3
                  class="mb-2 text-[8px] font-bold uppercase tracking-[0.14em] text-muted-foreground"
                >
                  Version
                </h3>
                <div
                  class="flex flex-wrap items-center gap-2 rounded-xl border border-border/45 bg-background/35 px-3.5 py-3"
                >
                  <span
                    class="rounded-md border border-border/50 bg-card/60 px-1.5 py-0.5 font-mono text-[8px] font-semibold text-foreground"
                  >{{ droplet().version }}</span>
                  <div class="min-w-0 flex-1">
                    <div class="text-[10px] font-semibold text-foreground/90">What's new</div>
                    <div class="mt-0.5 text-[9.5px] text-muted-foreground">{{ droplet().releaseNote }}</div>
                  </div>
                  <span class="shrink-0 font-mono text-[7.5px] text-muted-foreground">
                    Added {{ addedDate() }}
                  </span>
                </div>
              </section>
            </div>
          </div>
        </div>

        <!-- Sticky footer -->
        <div
          class="flex shrink-0 flex-col gap-3 border-t border-border/45 bg-card/95 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div class="flex min-w-0 items-center gap-2">
            <span class="grid size-6.5 shrink-0 place-items-center rounded-lg bg-primary/12 text-primary">
              <app-mp-icon [name]="dropletIcon()" class="size-3.5" />
            </span>
            <span class="text-[10.5px] font-semibold text-foreground">{{ droplet().name }}</span>
            <span class="font-mono text-[8px] text-muted-foreground">v{{ droplet().version }}</span>
            <span class="size-0.75 shrink-0 rounded-full bg-muted-foreground/45"></span>
            <span class="truncate text-[8.5px] text-muted-foreground">{{ footerNote() }}</span>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            @if (confirmRemove()) {
              <span class="mr-1 text-[10px] text-muted-foreground">
                Remove {{ droplet().name }}? You can reinstall it anytime.
              </span>
              <button
                type="button"
                class="inline-flex h-8 items-center rounded-lg border border-border/50 bg-secondary/35 px-3 text-[10px] font-bold text-foreground/90 transition-colors hover:bg-secondary/70"
                (click)="confirmRemove.set(false)"
              >
                Keep it
              </button>
              <button
                type="button"
                class="inline-flex h-8 items-center rounded-lg bg-destructive px-3 text-[10px] font-bold text-white transition-opacity hover:opacity-90"
                (click)="removeAddon()"
              >
                Remove
              </button>
            } @else if (installed()) {
              <span
                class="inline-flex h-8 items-center gap-1 rounded-lg border border-border/45 bg-secondary/30 px-2.5 text-[10px] font-semibold text-muted-foreground"
              >
                <app-mp-icon name="check" class="size-2.5" />
                Installed
              </span>
              @if (!droplet().builtin) {
                @if (!enabled()) {
                  <button
                    type="button"
                    class="inline-flex h-8 items-center rounded-lg border border-border/50 bg-secondary/35 px-3 text-[10px] font-bold text-foreground/90 transition-colors hover:bg-secondary/70"
                    (click)="showInNotch()"
                  >
                    Show in notch
                  </button>
                }
                <button
                  type="button"
                  class="inline-flex h-8 items-center gap-1 rounded-lg border border-destructive/25 bg-destructive/5 px-2.5 text-[10px] font-bold text-destructive transition-colors hover:bg-destructive/10"
                  (click)="confirmRemove.set(true)"
                >
                  <app-mp-icon name="trash" class="size-2.5" />
                  Remove
                </button>
              }
              <button
                type="button"
                class="inline-flex h-8 items-center rounded-lg bg-primary px-3.5 text-[10px] font-bold text-primary-foreground transition-all hover:brightness-110"
                (click)="requestClose()"
              >
                Done
              </button>
            } @else {
              <button
                type="button"
                class="inline-flex h-8 items-center rounded-lg border border-transparent px-3 text-[10px] font-bold text-muted-foreground transition-colors hover:bg-secondary/45 hover:text-foreground"
                (click)="requestClose()"
              >
                Not now
              </button>
              <button
                type="button"
                class="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-[10px] font-bold text-primary-foreground shadow-md shadow-primary/25 transition-all hover:brightness-110"
                (click)="installAddon()"
              >
                <app-mp-icon name="download" class="size-2.5" />
                Install {{ droplet().name }}
              </button>
            }
          </div>
        </div>
      </div>
    </div>

    <style>
      @keyframes mpDialogIn {
        from { opacity: 0; transform: translateY(8px) scale(0.985); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }
      @keyframes mpOverlayIn {
        from { opacity: 0; }
        to { opacity: 1; }
      }
      @media (prefers-reduced-motion: no-preference) {
        .mp-dialog { animation: mpDialogIn 0.18s cubic-bezier(0.16, 1, 0.3, 1) both; }
        .mp-dialog-overlay { animation: mpOverlayIn 0.15s ease-out both; }
      }
    </style>
  `,
})
export class AddonDetailDialogComponent {
  readonly droplet = input.required<DropletDef>();
  readonly closed = output<void>();

  protected readonly registry = inject(DropletRegistryService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');

  protected readonly confirmRemove = signal(false);
  protected readonly dotPattern =
    'radial-gradient(circle at 1px 1px, hsl(var(--foreground) / 0.16) 1px, transparent 0)';

  private readonly previouslyFocused =
    document.activeElement instanceof HTMLElement ? document.activeElement : null;
  private focusTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly installed = computed(() => this.registry.isInstalled(this.droplet().id));
  protected readonly enabled = computed(() => this.registry.isEnabled(this.droplet().id));
  protected readonly addedDate = computed(() => formatAddedDate(this.droplet().addedAt));
  protected readonly dropletIcon = computed(() => notchRow(this.droplet()).icon);
  protected readonly previewMode = computed<MiniNotchMode>(() =>
    this.droplet().id === 'focus' ? 'focus' : 'shelf',
  );
  protected readonly previewRows = computed<readonly NotchRow[]>(() => {
    const selected = this.droplet();
    const byId = new Map(this.registry.all.map((def) => [def.id, def]));
    const others = this.registry
      .order()
      .map((id) => byId.get(id))
      .filter((def): def is DropletDef => def !== undefined && def.id !== selected.id);
    return [selected, ...others].slice(0, 5).map((def) => notchRow(def));
  });
  protected readonly previewCaption = computed(() =>
    this.previewMode() === 'focus'
      ? 'Focus panel · shelf button and chips stay in the top row'
      : 'Shelf · every active add-on in order',
  );
  protected readonly footerNote = computed(() => {
    if (this.droplet().builtin) return 'Core add-on · Always on';
    if (!this.installed()) return 'Included with ChronoFlow';
    return this.enabled() ? 'Installed · In your notch' : 'Installed · Hidden from notch';
  });
  protected readonly facts = computed<readonly Fact[]>(() => {
    const def = this.droplet();
    if (def.id === 'focus') {
      return [
        { label: 'Sessions today', value: '2' },
        {
          label: 'Focus / break',
          value: `${this.numberValueForKey('focus', 'focusLength')} / ${this.numberValueForKey('focus', 'breakLength')} min`,
        },
        { label: 'State', value: 'Local only' },
      ];
    }
    return [
      { label: 'Category', value: def.category },
      { label: 'Permissions', value: `${def.permissions.length} local` },
      { label: 'State', value: 'Local only' },
    ];
  });

  constructor() {
    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    this.focusTimer = setTimeout(() => {
      this.focusTimer = null;
      this.closeButton()?.nativeElement.focus();
    }, 0);

    this.destroyRef.onDestroy(() => {
      document.body.style.overflow = previousBodyOverflow;
      if (this.focusTimer) {
        clearTimeout(this.focusTimer);
        this.focusTimer = null;
      }
      if (this.previouslyFocused?.isConnected) this.previouslyFocused.focus();
    });
  }

  protected requestClose(): void {
    this.closed.emit();
  }

  protected onEscape(event: KeyboardEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.confirmRemove()) {
      this.confirmRemove.set(false);
      return;
    }
    this.requestClose();
  }

  protected onBackdropClick(event: MouseEvent): void {
    if (event.target !== event.currentTarget) return;
    this.requestClose();
  }

  protected onPanelKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Tab') return;
    const panel = this.panel()?.nativeElement;
    if (!panel) return;

    const focusable = Array.from(
      panel.querySelectorAll<HTMLElement>(
        [
          'a[href]',
          'button:not([disabled])',
          'input:not([disabled]):not([type="hidden"])',
          'select:not([disabled])',
          'textarea:not([disabled])',
          '[tabindex]:not([tabindex="-1"])',
        ].join(', '),
      ),
    ).filter(
      (element) =>
        element.tabIndex >= 0 &&
        element.getClientRects().length > 0 &&
        element.getAttribute('aria-hidden') !== 'true',
    );

    if (focusable.length === 0) {
      event.preventDefault();
      panel.focus();
      return;
    }

    const first = focusable[0]!;
    const last = focusable[focusable.length - 1]!;
    const active = document.activeElement;

    if (!(active instanceof HTMLElement) || !panel.contains(active)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
      return;
    }
    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  protected installAddon(): void {
    this.registry.install(this.droplet().id);
  }

  protected showInNotch(): void {
    this.registry.setActive(this.droplet().id, true);
  }

  protected removeAddon(): void {
    this.registry.uninstall(this.droplet().id);
    this.confirmRemove.set(false);
  }

  protected numberValue(field: ConfigField): number {
    if (field.type !== 'number') return 0;
    return this.registry.configValue<number>(this.droplet().id, field.key);
  }

  protected numberUnit(field: ConfigField): string {
    return field.type === 'number' ? field.unit : '';
  }

  protected canDecrease(field: ConfigField): boolean {
    return field.type === 'number' && this.numberValue(field) > field.min;
  }

  protected canIncrease(field: ConfigField): boolean {
    return field.type === 'number' && this.numberValue(field) < field.max;
  }

  protected stepNumber(field: ConfigField, direction: -1 | 1): void {
    if (field.type !== 'number') return;
    const current = this.numberValue(field);
    const next = Math.min(
      field.max,
      Math.max(field.min, current + field.step * direction),
    );
    this.registry.setConfig(this.droplet().id, field.key, next);
  }

  protected toggleValue(field: ConfigField): boolean {
    if (field.type !== 'toggle') return false;
    return this.registry.configValue<boolean>(this.droplet().id, field.key);
  }

  protected toggleSetting(field: ConfigField): void {
    if (field.type !== 'toggle') return;
    this.registry.setConfig(this.droplet().id, field.key, !this.toggleValue(field));
  }

  protected selectValue(field: ConfigField): string {
    if (field.type !== 'select') return '';
    return this.registry.configValue<string>(this.droplet().id, field.key);
  }

  protected selectOptions(
    field: ConfigField,
  ): readonly { value: string; label: string }[] {
    return field.type === 'select' ? field.options : [];
  }

  protected changeSelect(field: ConfigField, event: Event): void {
    if (field.type !== 'select') return;
    const select = event.target;
    if (!(select instanceof HTMLSelectElement)) return;
    this.registry.setConfig(this.droplet().id, field.key, select.value);
  }

  protected permissionIcon(
    permission: string,
  ): 'bell' | 'shield' {
    return permission.toLocaleLowerCase().includes('notification')
      ? 'bell'
      : 'shield';
  }

  private numberValueForKey(id: string, key: string): number {
    return this.registry.configValue<number>(id, key);
  }
}
