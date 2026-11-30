import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { DialogComponent } from '../../components/common/dialog.component';
import {
  DROPLET_CATEGORIES,
  DropletRegistryService,
  type DropletCategory,
  type DropletDef,
  type DropletSort,
} from '../../droplets/droplet-registry.service';
import { AddonDetailDialogComponent } from './addon-detail-dialog.component';
import { AddonPreviewComponent } from './addon-preview.component';
import { MarketplaceIconComponent } from './marketplace-icon.component';
import { MiniNotchComponent } from './mini-notch.component';
import {
  DROPLET_HUES,
  accentContrast,
  formatCount as padCount,
  notchRow,
  type NotchRow,
} from './marketplace.shared';

type MarketplaceTab = 'discover' | 'notch';
type CategoryFilter = DropletCategory | 'All' | 'Appearance';

const CATEGORY_FILTERS: readonly CategoryFilter[] = [
  'All',
  ...DROPLET_CATEGORIES,
  'Appearance',
];

const SORT_OPTIONS: readonly { value: DropletSort; label: string }[] = [
  { value: 'featured', label: 'Featured' },
  { value: 'name', label: 'Name A-Z' },
  { value: 'recent', label: 'Recently added' },
];

const EMPTY_SHORTCUTS: readonly CategoryFilter[] = [
  'Focus',
  'Planning',
  'Wellbeing',
  'Appearance',
];

@Component({
  selector: 'app-marketplace',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DialogComponent,
    AddonDetailDialogComponent,
    AddonPreviewComponent,
    MarketplaceIconComponent,
    MiniNotchComponent,
  ],
  host: {
    class: 'block w-full pb-4',
    '(document:keydown)': 'onDocumentKeydown($event)',
    '(document:click)': 'onDocumentClick()',
  },
  template: `
    @if (selectedDroplet(); as selected) {
      <app-addon-detail-dialog
        [droplet]="selected"
        (closed)="closeDetails()"
      />
    }

    <app-dialog
      [isOpen]="removeTarget() !== null"
      [title]="removeTitle()"
      cancelLabel="Keep it"
      confirmLabel="Remove"
      (confirm)="confirmRemove()"
      (close)="cancelRemove()"
    >
      <p class="text-sm leading-relaxed text-muted-foreground">
        This removes
        <strong class="font-semibold text-foreground">{{ removeTarget()?.name }}</strong>
        from your notch. It stops running, and you can install it again from the
        marketplace. Your saved settings stay on this device.
      </p>
    </app-dialog>

    <header class="mb-3.5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="min-w-0">
        <div
          class="mb-1.5 flex flex-wrap items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-muted-foreground"
        >
          <app-mp-icon name="store" class="size-3 text-primary" />
          <span>ChronoFlow marketplace</span>
          @if (tab() === 'discover' && category() === 'Appearance') {
            <span class="text-muted-foreground/50">·</span>
            <span>Discover</span>
          }
        </div>
        <h1 class="text-2xl font-bold tracking-tight text-foreground">{{ pageTitle() }}</h1>
        <p class="mt-1.5 max-w-2xl text-xs font-medium leading-relaxed text-muted-foreground">
          {{ pageSubtitle() }}
        </p>
      </div>

      <div
        class="inline-flex shrink-0 self-start rounded-xl border border-border/60 bg-secondary/45 p-1 sm:self-auto"
        role="tablist"
        aria-label="Marketplace view"
      >
        <button
          id="mp-tab-discover"
          type="button"
          role="tab"
          aria-controls="mp-marketplace-panel"
          class="inline-flex h-[30px] items-center rounded-lg px-3 text-[10.5px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          [class]="
            tab() === 'discover'
              ? 'bg-card text-foreground shadow-sm'
              : 'text-muted-foreground hover:bg-card/55 hover:text-foreground'
          "
          [attr.aria-selected]="tab() === 'discover'"
          [attr.tabindex]="tab() === 'discover' ? 0 : -1"
          (click)="selectTab('discover')"
          (keydown)="onTabKeydown($event, 'discover')"
        >
          Discover
        </button>
        <button
          id="mp-tab-notch"
          type="button"
          role="tab"
          aria-controls="mp-marketplace-panel"
          class="inline-flex h-[30px] items-center gap-1.5 rounded-lg px-3 text-[10.5px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          [class]="
            tab() === 'notch'
              ? 'bg-card text-foreground shadow-sm'
              : 'text-muted-foreground hover:bg-card/55 hover:text-foreground'
          "
          [attr.aria-selected]="tab() === 'notch'"
          [attr.tabindex]="tab() === 'notch' ? 0 : -1"
          (click)="selectTab('notch')"
          (keydown)="onTabKeydown($event, 'notch')"
        >
          Your notch
          <span
            class="inline-flex h-4 min-w-4 items-center justify-center rounded-[5px] bg-primary/10 px-1 font-mono text-[8px] font-semibold text-primary"
          >{{ registry.installedCount() }}</span>
        </button>
      </div>
    </header>

    <section
      id="mp-marketplace-panel"
      role="tabpanel"
      [attr.aria-labelledby]="tab() === 'discover' ? 'mp-tab-discover' : 'mp-tab-notch'"
    >
      @if (tab() === 'discover') {
        @if (showHero()) {
          @if (heroDroplet(); as hero) {
            <section
              class="relative grid min-h-[280px] grid-cols-1 overflow-hidden rounded-[22px] border border-border/60 bg-card/70 shadow-lg shadow-black/[0.04] min-[1024px]:min-h-[256px] min-[1024px]:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)] min-[2200px]:min-h-[280px]"
              aria-labelledby="mp-hero-title"
            >
              <div
                class="flex min-w-0 flex-col justify-center px-[30px] py-6 min-[2200px]:px-[44px] min-[2200px]:py-[28px]"
              >
                <div class="mb-2.5 flex flex-wrap items-center gap-2">
                  <span
                    class="inline-flex h-5.5 items-center gap-1 rounded-full bg-primary/12 px-2 text-[8px] font-bold uppercase tracking-[0.12em] text-primary"
                  >
                    <app-mp-icon name="spark" class="size-2.5" />
                    Featured
                  </span>
                  <span class="text-[8px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                    {{ hero.name }}
                  </span>
                  <span
                    class="inline-flex h-5 items-center rounded-full bg-emerald-500/12 px-1.5 text-[7px] font-bold uppercase tracking-[0.12em] text-emerald-600 dark:text-emerald-400"
                  >New</span>
                </div>
                <h2
                  id="mp-hero-title"
                  class="max-w-[530px] text-[31px] font-semibold leading-[1.08] tracking-[-0.035em] text-foreground min-[2200px]:max-w-[820px] min-[2200px]:text-[44px]"
                >
                  {{ hero.tagline }}
                </h2>
                <p
                  class="mt-2 max-w-[480px] text-[11.5px] leading-relaxed text-muted-foreground min-[2200px]:mt-2.5 min-[2200px]:max-w-[680px]"
                >
                  {{ hero.description }}
                </p>
                <div class="mt-4 flex flex-wrap items-center gap-2 min-[2200px]:mt-[18px]">
                  @if (registry.isInstalled(hero.id)) {
                    <button
                      type="button"
                      class="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-[10px] font-bold text-primary-foreground shadow-md shadow-primary/25 transition-all hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                      (click)="selectTab('notch')"
                    >
                      <app-mp-icon name="check" class="size-3" />
                      View in your notch
                    </button>
                  } @else {
                    <button
                      type="button"
                      class="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-[10px] font-bold text-primary-foreground shadow-md shadow-primary/25 transition-all hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                      (click)="installAddon(hero.id)"
                    >
                      <app-mp-icon name="download" class="size-3" />
                      Install {{ hero.name }}
                    </button>
                  }
                  <button
                    type="button"
                    class="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-border/50 bg-secondary/35 px-3.5 text-[10px] font-bold text-foreground/90 transition-colors hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    (click)="openDetails(hero.id)"
                  >
                    See details
                    <app-mp-icon name="arrow-right" class="size-3" />
                  </button>
                </div>
                <div
                  class="mt-3 flex flex-wrap items-center gap-1.5 text-[9px] text-muted-foreground min-[2200px]:mt-3.5"
                >
                  <span class="font-mono">v{{ hero.version }}</span>
                  <span class="size-0.75 rounded-full bg-muted-foreground/45"></span>
                  <span class="inline-flex items-center gap-1">
                    <app-mp-icon name="shield" class="size-2.5" />
                    {{ hero.permissions[0] }}
                  </span>
                  @if (heroHasNotifications(hero)) {
                    <span class="size-0.75 rounded-full bg-muted-foreground/45"></span>
                    <span>Notifications optional</span>
                  }
                </div>
              </div>

              <div
                class="relative flex items-center justify-center overflow-hidden border-t border-border/45 px-6 py-[18px] min-[1024px]:border-l min-[1024px]:border-t-0 min-[2200px]:px-[34px] min-[2200px]:py-5"
                [style.background]="heroStageBackground"
              >
                <div
                  class="pointer-events-none absolute inset-0 opacity-40"
                  [style.background-image]="dotPattern"
                  [style.background-size]="'16px 16px'"
                  [style.mask-image]="'linear-gradient(105deg, #000 0%, transparent 72%)'"
                ></div>
                <div
                  class="pointer-events-none absolute -right-20 -top-28 size-[430px] rounded-full border border-primary/15 min-[2200px]:size-[520px]"
                >
                  <div class="absolute inset-12 rounded-full border border-primary/10"></div>
                  <div class="absolute inset-24 rounded-full border border-primary/10"></div>
                </div>
                <div
                  class="absolute left-4 top-3.5 z-10 flex items-center gap-1.5 text-[7.5px] font-bold uppercase tracking-[0.15em] text-muted-foreground"
                >
                  <span class="size-1.5 rounded-full bg-primary shadow-[0_0_0_3px_hsl(var(--primary)/0.12)]"></span>
                  Live notch preview
                </div>
                <div class="relative z-10 w-full max-w-[372px] min-[2200px]:max-w-[480px]">
                  <app-mini-notch mode="focus" />
                </div>
              </div>
            </section>
          }
        }

        <div class="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div class="flex items-center gap-2">
            <span class="text-sm font-semibold tracking-[-0.01em] text-foreground">{{ catalogTitle() }}</span>
            <span
              class="inline-flex h-[18px] min-w-[22px] items-center justify-center rounded-[5px] border border-border/65 bg-card/45 px-[5px] font-mono text-[8px] font-semibold text-muted-foreground"
            >{{ catalogCount() }}</span>
          </div>

          @if (category() === 'Appearance') {
            <button
              type="button"
              class="inline-flex h-8 items-center gap-1.5 self-start rounded-lg border border-transparent px-2.5 text-[10px] font-bold text-muted-foreground transition-colors hover:bg-secondary/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:ml-auto"
              (click)="backToAddons()"
            >
              <app-mp-icon name="chevron-left" class="size-3" />
              Back to add-ons
            </button>
          } @else {
            <div
              class="relative flex h-[33px] items-center rounded-[9px] border bg-card/55 transition-colors sm:ml-auto min-[640px]:w-[242px] min-[2200px]:w-[282px]"
              [class]="query().trim() ? 'border-primary/35 ring-3 ring-primary/[0.06]' : 'border-border/55'"
            >
              <app-mp-icon name="search" class="ml-[9px] size-[13px] text-muted-foreground" />
              <input
                #searchInput
                type="text"
                inputmode="search"
                class="h-full min-w-0 flex-1 bg-transparent px-2 text-[10.5px] font-medium text-foreground placeholder:text-muted-foreground/85 focus:outline-none"
                placeholder="Search add-ons"
                aria-label="Search add-ons"
                [value]="query()"
                (input)="onSearchInput($event)"
                (keydown.escape)="clearSearch()"
              />
              @if (query().trim()) {
                <button
                  type="button"
                  class="mr-1.5 grid size-[17px] place-items-center rounded-full bg-secondary text-muted-foreground transition-colors hover:bg-secondary/70 hover:text-foreground"
                  aria-label="Clear search"
                  (click)="clearSearch()"
                >
                  <app-mp-icon name="x" class="size-2.5" />
                </button>
              } @else {
                <span
                  class="mr-2 hidden h-[18px] shrink-0 items-center rounded border border-border/50 bg-secondary/45 px-1.5 font-mono text-[7px] font-semibold text-muted-foreground sm:inline-flex"
                >Ctrl K</span>
              }
            </div>

            <div
              class="relative inline-flex h-[33px] shrink-0 items-center gap-1.5 rounded-[9px] border border-border/55 bg-card/55 pl-2.5 pr-7"
            >
              <span class="text-[7.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                Sort
              </span>
              <select
                class="appearance-none bg-transparent text-[9.5px] font-semibold text-foreground focus:outline-none"
                aria-label="Sort add-ons"
                [value]="sort()"
                (change)="onSortChange($event)"
              >
                @for (option of sortOptions; track option.value) {
                  <option [value]="option.value">{{ option.label }}</option>
                }
              </select>
              <app-mp-icon
                name="chevron-down"
                class="pointer-events-none absolute right-2 size-2.5 text-muted-foreground"
              />
            </div>
          }
        </div>

        <div class="mb-1.5 mt-2 flex flex-wrap items-center gap-1.5">
          @for (item of categoryFilters; track item) {
            <button
              type="button"
              class="inline-flex h-6.5 items-center rounded-lg border px-2.5 text-[10px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              [class]="
                category() === item
                  ? 'border-primary/35 bg-primary/12 text-primary'
                  : 'border-transparent bg-secondary/40 text-muted-foreground hover:bg-secondary/65 hover:text-foreground'
              "
              [attr.aria-pressed]="category() === item"
              (click)="selectCategory(item)"
            >
              {{ item }}
            </button>
          }
          <div
            class="ml-auto hidden items-center gap-1.5 text-[8.5px] text-muted-foreground lg:flex"
          >
            @if (query().trim()) {
              Searching names, taglines, features and categories
            } @else if (category() === 'Appearance') {
              <app-mp-icon name="check" class="size-2.5" />
              One accent active at a time
            } @else {
              <app-mp-icon name="check" class="size-2.5" />
              {{ registry.installedCount() }} installed · Timer built in
            }
          </div>
        </div>

        @if (category() === 'Appearance') {
          <section aria-labelledby="mp-appearance-heading">
            <h2 id="mp-appearance-heading" class="sr-only">Accent packs</h2>

            <div
              class="flex flex-col gap-3 rounded-xl border border-border/45 bg-card/55 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div class="flex min-w-0 items-center gap-2.5">
                <span
                  class="grid size-9 shrink-0 place-items-center rounded-xl border border-primary/20 bg-primary/10 text-primary"
                >
                  <app-mp-icon name="sun" class="size-4" />
                </span>
                <p class="text-[10.5px] leading-relaxed text-muted-foreground">
                  <strong class="font-semibold text-foreground">
                    Every pack ships with a light and a dark palette.
                  </strong>
                  Primary-button text meets AA contrast in both. Applying Indigo
                  restores the default.
                </p>
              </div>
              <span
                class="inline-flex shrink-0 items-center gap-1.5 text-[9px] font-semibold text-muted-foreground"
              >
                <span
                  class="size-2.5 rounded-[3px]"
                  [style.background]="registry.activeAccent().swatch.light"
                ></span>
                Active: {{ registry.activeAccent().name }}
              </span>
            </div>

            <div
              id="mp-accent-grid"
              class="mt-4 grid grid-cols-1 gap-4 min-[768px]:grid-cols-2 min-[1280px]:grid-cols-3 min-[2200px]:gap-[18px]"
            >
              @for (pack of registry.accents; track pack.id) {
                <article
                  class="overflow-hidden rounded-2xl border bg-card/65 shadow-md shadow-black/[0.03] min-[2200px]:grid min-[2200px]:grid-cols-[250px_minmax(0,1fr)]"
                  [style.border-color]="
                    registry.activeAccent().id === pack.id
                      ? 'hsl(var(--primary) / 0.36)'
                      : null
                  "
                >
                  <div
                    class="relative grid h-[122px] grid-cols-2 overflow-hidden border-b border-border/40 min-[2200px]:h-full min-[2200px]:min-h-[196px] min-[2200px]:border-b-0 min-[2200px]:border-r"
                  >
                    <div
                      class="absolute inset-x-0 top-0 z-10 h-1"
                      [style.background]="pack.swatch.light"
                    ></div>

                    <div
                      class="flex flex-col justify-center px-3 pb-2.5 pt-4"
                      style="background: hsl(228 30% 97%); color: hsl(228 28% 12%)"
                    >
                      <span class="text-[6px] font-bold tracking-[0.16em]" style="color: hsl(228 14% 46%)">
                        LIGHT
                      </span>
                      <div class="mt-2 flex items-center gap-2">
                        <span
                          class="size-8 shrink-0 rounded-full border-[5px]"
                          [style.border-color]="hslColor(pack.light.primary)"
                        ></span>
                        <span
                          class="rounded-md px-2 py-1 text-[8px] font-bold"
                          [style.background]="hslColor(pack.light.primary)"
                          [style.color]="hslColor(pack.light.primaryForeground)"
                        >Start</span>
                      </div>
                      <div class="mt-2 flex flex-col gap-1">
                        <span
                          class="block h-[3px] w-3/4 rounded-sm opacity-20"
                          style="background: currentColor"
                        ></span>
                        <span
                          class="block h-[3px] w-1/2 rounded-sm opacity-10"
                          style="background: currentColor"
                        ></span>
                      </div>
                    </div>

                    <div
                      class="flex flex-col justify-center px-3 pb-2.5 pt-4"
                      style="background: hsl(230 22% 9%); color: hsl(220 22% 96%)"
                    >
                      <span class="text-[6px] font-bold tracking-[0.16em]" style="color: hsl(225 12% 62%)">
                        DARK
                      </span>
                      <div class="mt-2 flex items-center gap-2">
                        <span
                          class="size-8 shrink-0 rounded-full border-[5px]"
                          [style.border-color]="hslColor(pack.dark.primary)"
                        ></span>
                        <span
                          class="rounded-md px-2 py-1 text-[8px] font-bold"
                          [style.background]="hslColor(pack.dark.primary)"
                          [style.color]="hslColor(pack.dark.primaryForeground)"
                        >Start</span>
                      </div>
                      <div class="mt-2 flex flex-col gap-1">
                        <span
                          class="block h-[3px] w-3/4 rounded-sm opacity-20"
                          style="background: currentColor"
                        ></span>
                        <span
                          class="block h-[3px] w-1/2 rounded-sm opacity-10"
                          style="background: currentColor"
                        ></span>
                      </div>
                    </div>
                  </div>

                  <div
                    class="p-3.5 min-[2200px]:flex min-[2200px]:flex-col min-[2200px]:justify-center min-[2200px]:px-[18px] min-[2200px]:py-4"
                  >
                    <div class="flex items-center gap-1.5">
                      <span class="size-2.5 rounded-[3px]" [style.background]="pack.swatch.light"></span>
                      <h3 class="text-sm font-semibold tracking-[-0.01em] text-foreground">{{ pack.name }}</h3>
                      @if (registry.activeAccent().id === pack.id) {
                        <span
                          class="ml-auto inline-flex items-center gap-0.5 rounded-full bg-primary/12 px-1.5 py-0.5 text-[7px] font-bold text-primary"
                        >
                          <app-mp-icon name="check" class="size-2" />
                          Applied
                        </span>
                      }
                    </div>
                    <p
                      class="mt-1.5 min-h-[30px] text-[10px] leading-relaxed text-muted-foreground min-[2200px]:text-[10.5px]"
                    >
                      {{ pack.description }}
                    </p>
                    <div
                      class="mt-2 inline-flex items-center gap-1.5 rounded-md border border-border/40 bg-secondary/30 px-1.5 py-1 font-mono text-[8px] font-semibold text-muted-foreground"
                      [title]="'Primary/foreground contrast, light / dark'"
                    >
                      <span class="text-primary">AA</span>
                      {{ contrastFor(pack.id).light.toFixed(2) }} /
                      {{ contrastFor(pack.id).dark.toFixed(2) }}
                      contrast
                    </div>
                    <div class="mt-2.5 flex items-center justify-between gap-2">
                      <span class="inline-flex items-center gap-1 text-[7.5px] text-muted-foreground">
                        <app-mp-icon name="moon" class="size-2.5" />
                        Light + dark
                      </span>
                      <button
                        type="button"
                        class="inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[9px] font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-default"
                        [class]="
                          registry.activeAccent().id === pack.id
                            ? 'border border-border/50 bg-secondary/40 text-muted-foreground'
                            : 'bg-primary text-primary-foreground shadow-sm shadow-primary/20 hover:brightness-110'
                        "
                        [disabled]="registry.activeAccent().id === pack.id"
                        [attr.aria-pressed]="registry.activeAccent().id === pack.id"
                        (click)="registry.applyAccent(pack.id)"
                      >
                        @if (registry.activeAccent().id === pack.id) {
                          <app-mp-icon name="check" class="size-2.5" />
                          Applied
                        } @else {
                          Apply
                        }
                      </button>
                    </div>
                  </div>
                </article>
              }
            </div>

            <div class="mt-3.5 flex items-center gap-1.5 text-[8.5px] text-muted-foreground">
              <app-mp-icon name="check" class="size-3" />
              Accents apply immediately in the main window, the notch and the
              draggable timer. No restart.
            </div>
          </section>
        } @else if (filteredDroplets().length > 0) {
          <div
            id="mp-catalog-grid"
            class="grid grid-cols-1 gap-4 min-[768px]:grid-cols-2 min-[1280px]:grid-cols-3 min-[2200px]:grid-cols-4 min-[2200px]:gap-[18px]"
          >
            @for (def of filteredDroplets(); track def.id) {
              <article
                class="group relative flex flex-col rounded-2xl border border-border/40 bg-card/65 shadow-md shadow-black/[0.03] transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-xl hover:shadow-black/[0.06] motion-reduce:transform-none motion-reduce:transition-none"
                [class.z-20]="menuId() === def.id"
                [style.border-color]="def.featured ? 'hsl(var(--primary) / 0.34)' : null"
              >
                <button
                  type="button"
                  class="block w-full rounded-t-2xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                  [attr.aria-label]="'View details for ' + def.name"
                  (click)="openDetails(def.id)"
                >
                  <app-addon-preview [preview]="def.preview" />
                  <div class="px-4 pb-0 pt-2">
                    <div class="flex items-center gap-1.5">
                      <h3 class="text-sm font-semibold tracking-[-0.01em] text-foreground">
                        {{ def.name }}
                      </h3>
                      @if (def.featured) {
                        <app-mp-icon name="spark" class="size-3 text-primary" />
                      }
                    </div>
                    <p class="mt-1 min-h-8 line-clamp-2 text-[10.5px] leading-relaxed text-muted-foreground">
                      {{ def.tagline }}
                    </p>
                  </div>
                </button>

                <div class="mt-auto flex items-center gap-2 px-4 pb-2.5 pt-2">
                  <span class="text-[8.5px] font-medium text-muted-foreground">{{ def.category }}</span>
                  <span class="font-mono text-[7.5px] text-muted-foreground/75">v{{ def.version }}</span>

                  <div class="ml-auto">
                    @if (def.builtin) {
                      <span
                        class="inline-flex h-6.5 items-center gap-1 rounded-md border border-border/45 bg-secondary/30 px-2 text-[8.5px] font-semibold text-muted-foreground"
                      >
                        <app-mp-icon name="lock" class="size-2.5" />
                        Built in
                      </span>
                    } @else if (registry.isInstalled(def.id)) {
                      <button
                        type="button"
                        class="inline-flex h-6.5 items-center gap-1 rounded-md border border-border/50 bg-transparent px-2 text-[8.5px] font-semibold text-muted-foreground transition-colors hover:bg-secondary/45 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        [attr.aria-label]="'Manage ' + def.name"
                        [attr.aria-expanded]="menuId() === def.id"
                        aria-haspopup="menu"
                        (click)="toggleCardMenu(def.id, $event)"
                      >
                        <app-mp-icon name="check" class="size-2.5 text-primary" />
                        Installed
                        <app-mp-icon name="chevron-down" class="size-2.5" />
                      </button>
                    } @else {
                      <button
                        type="button"
                        class="inline-flex h-6.5 items-center gap-1 rounded-md bg-primary/12 px-2 text-[8.5px] font-bold text-primary transition-colors hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        [attr.aria-label]="'Install ' + def.name"
                        (click)="installAddon(def.id)"
                      >
                        <app-mp-icon name="download" class="size-2.5" />
                        Install
                      </button>
                    }
                  </div>
                </div>

                @if (menuId() === def.id) {
                  <div
                    class="absolute bottom-12 right-3 z-30 w-44 overflow-hidden rounded-xl border border-border/50 bg-card p-1 shadow-2xl"
                    role="menu"
                    [attr.aria-label]="def.name + ' actions'"
                    (click)="$event.stopPropagation()"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      class="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[10px] font-semibold text-foreground/85 transition-colors hover:bg-secondary/55"
                      (click)="openDetails(def.id)"
                    >
                      <app-mp-icon name="window" class="size-3 text-muted-foreground" />
                      View details
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      class="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[10px] font-semibold text-destructive transition-colors hover:bg-destructive/10"
                      (click)="askRemove(def)"
                    >
                      <app-mp-icon name="trash" class="size-3" />
                      Remove add-on
                    </button>
                  </div>
                }
              </article>
            }

            <article
              class="hidden min-[2200px]:col-span-3 min-[2200px]:flex items-center gap-5 rounded-2xl border border-border/40 bg-card/55 p-5 shadow-md shadow-black/[0.03]"
            >
              <span
                class="grid size-11 shrink-0 place-items-center rounded-xl border border-primary/20 bg-primary/10 text-primary"
              >
                <app-mp-icon name="sun" class="size-5" />
              </span>
              <div class="min-w-0 flex-1">
                <div class="text-[7px] font-bold uppercase tracking-[0.14em] text-primary">
                  Appearance
                </div>
                <h3 class="mt-0.5 text-lg font-semibold tracking-[-0.02em] text-foreground">
                  Six accent packs
                </h3>
                <p class="mt-1 max-w-[390px] text-[10px] leading-relaxed text-muted-foreground">
                  Recolor primary actions, rings and the timer. Each pack ships
                  with a light and a dark palette; Indigo restores the default.
                </p>
              </div>
              <div class="flex shrink-0 items-center gap-1.5">
                @for (pack of registry.accents; track pack.id) {
                  <span
                    class="size-5 rounded-md border border-black/10"
                    [style.background]="pack.swatch.light"
                  ></span>
                }
              </div>
              <button
                type="button"
                class="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border/50 bg-secondary/35 px-3 text-[10px] font-bold text-foreground/90 transition-colors hover:bg-secondary/70"
                (click)="openAppearance()"
              >
                Browse accents
                <app-mp-icon name="arrow-right" class="size-3" />
              </button>
            </article>
          </div>
        } @else {
          <section
            class="relative flex min-h-[420px] items-center justify-center overflow-hidden rounded-[22px] border border-border/45 bg-card/40 px-6 py-14 text-center min-[1024px]:min-h-[600px]"
            aria-labelledby="mp-empty-title"
          >
            <div
              class="pointer-events-none absolute inset-0 opacity-45"
              [style.background-image]="dotPattern"
              [style.background-size]="'18px 18px'"
              [style.mask-image]="'radial-gradient(70% 70% at 50% 45%, #000, transparent)'"
            ></div>
            <div class="relative z-10 mx-auto w-full max-w-[430px]">
              <div class="relative mx-auto mb-4 h-[118px] w-[240px]">
                <div
                  class="absolute left-2.5 top-6 h-[78px] w-[96px] -rotate-6 rounded-xl border border-border/50 bg-card/65 shadow-md"
                >
                  <span class="absolute inset-x-2 top-2 h-5 rounded-md bg-primary/10"></span>
                  <span class="absolute left-2 right-9 top-9 h-1 rounded bg-foreground/10"></span>
                  <span class="absolute left-2 right-14 top-12 h-1 rounded bg-foreground/7"></span>
                </div>
                <div
                  class="absolute left-[70px] top-2 h-[82px] w-[100px] rotate-2 rounded-xl border border-border/50 bg-card/80 shadow-md"
                >
                  <span class="absolute inset-x-2 top-2 h-5 rounded-md bg-primary/10"></span>
                  <span class="absolute left-2 right-9 top-9 h-1 rounded bg-foreground/10"></span>
                  <span class="absolute left-2 right-14 top-12 h-1 rounded bg-foreground/7"></span>
                </div>
                <div
                  class="absolute right-2 top-8 h-[72px] w-[88px] rotate-6 rounded-xl border border-border/45 bg-card/55 opacity-65 shadow-md"
                >
                  <span class="absolute inset-x-2 top-2 h-5 rounded-md bg-primary/10"></span>
                  <span class="absolute left-2 right-8 top-9 h-1 rounded bg-foreground/10"></span>
                </div>
                <span
                  class="absolute left-1/2 top-1/2 grid size-[70px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-primary/20 bg-card/95 text-primary shadow-xl"
                >
                  <app-mp-icon name="search" class="size-7" />
                </span>
              </div>

              <h2 id="mp-empty-title" class="text-xl font-semibold tracking-[-0.02em] text-foreground">
                No add-ons match
                <span class="text-primary">“{{ query().trim() }}”</span>
              </h2>
              <p class="mx-auto mt-2 max-w-[380px] text-[11px] leading-relaxed text-muted-foreground">
                Search covers names, taglines, features and categories. Try a
                different word, or start from a category.
              </p>
              <div class="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  class="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-[10px] font-bold text-primary-foreground shadow-md shadow-primary/25 transition-all hover:brightness-110"
                  (click)="clearSearch()"
                >
                  <app-mp-icon name="x" class="size-3" />
                  Clear search
                </button>
                <button
                  type="button"
                  class="inline-flex h-8.5 items-center rounded-lg border border-border/50 bg-secondary/35 px-3.5 text-[10px] font-bold text-foreground/90 transition-colors hover:bg-secondary/70"
                  (click)="browseAll()"
                >
                  Browse all add-ons
                </button>
              </div>
              <div class="mt-5 flex flex-wrap items-center justify-center gap-1.5">
                <span class="mr-0.5 text-[7.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  Try a category
                </span>
                @for (shortcut of emptyShortcuts; track shortcut) {
                  <button
                    type="button"
                    class="inline-flex h-6 items-center rounded-lg border border-border/50 bg-card/55 px-2.5 text-[9px] font-semibold text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground"
                    (click)="selectCategory(shortcut)"
                  >
                    {{ shortcut }}
                  </button>
                }
              </div>
            </div>
          </section>
        }
      } @else {
        <!-- Your notch -->
        <div
          class="grid items-start gap-4 min-[1280px]:grid-cols-[minmax(0,1fr)_412px] min-[1280px]:gap-[22px] min-[2200px]:grid-cols-[minmax(0,1fr)_456px] min-[2200px]:gap-[26px]"
        >
          <section
            class="rounded-2xl border border-border/40 bg-card/65 shadow-md shadow-black/[0.03]"
            aria-labelledby="mp-order-heading"
          >
            <div class="flex items-start justify-between gap-4 border-b border-border/25 px-5 py-4">
              <div>
                <h2 id="mp-order-heading" class="text-sm font-semibold text-foreground/95">Notch order</h2>
                <p class="mt-0.5 text-[10px] leading-relaxed text-muted-foreground">
                  @if (isEmptyNotch()) {
                    Installed add-ons appear here in the order the shelf shows them.
                  } @else {
                    Reordering moves the add-on in the shelf. Chips follow this order too.
                  }
                </p>
              </div>
              <span
                class="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-md border border-border/50 bg-card/60 px-1 font-mono text-[8px] font-semibold text-muted-foreground"
              >{{ formatCount(registry.installedCount()) }}</span>
            </div>

            @if (orderedManageable().length > 0) {
              <div class="divide-y divide-border/25 px-5">
                @for (def of orderedManageable(); track def.id; let i = $index) {
                  <div class="relative flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
                    <span class="w-5 shrink-0 text-center font-mono text-[8px] font-medium text-muted-foreground/75">
                      {{ formatCount(i + 1) }}
                    </span>
                    <span
                      class="grid size-8 shrink-0 place-items-center rounded-lg"
                      [style.color]="'hsl(' + hueFor(def) + ' 78% 58%)'"
                      [style.background]="'hsl(' + hueFor(def) + ' / 0.15)'"
                    >
                      <app-mp-icon [name]="iconFor(def)" class="size-4" />
                    </span>
                    <div class="min-w-0 flex-1">
                      <div class="text-xs font-semibold text-foreground">{{ def.name }}</div>
                      <div class="mt-0.5 truncate text-[9.5px] text-muted-foreground">
                        @if (registry.isEnabled(def.id)) {
                          {{ def.tagline }}
                        } @else {
                          <span class="inline-flex items-center gap-1">
                            <app-mp-icon name="eye-off" class="size-2.5" />
                            Hidden from notch
                          </span>
                        }
                      </div>
                    </div>
                    <div class="flex items-center gap-1.5 self-start sm:self-auto">
                      <div class="flex items-center overflow-hidden rounded-md border border-border/50">
                        <button
                          type="button"
                          class="grid size-6 place-items-center text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
                          [disabled]="i === 0"
                          [attr.aria-label]="'Move ' + def.name + ' up'"
                          (click)="moveAddon(def.id, -1)"
                        >
                          <app-mp-icon name="chevron-up" class="size-2.5" />
                        </button>
                        <button
                          type="button"
                          class="grid size-6 place-items-center border-l border-border/50 text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
                          [disabled]="i === orderedManageable().length - 1"
                          [attr.aria-label]="'Move ' + def.name + ' down'"
                          (click)="moveAddon(def.id, 1)"
                        >
                          <app-mp-icon name="chevron-down" class="size-2.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        class="relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                        [class]="registry.isEnabled(def.id) ? 'bg-primary' : 'bg-border/60'"
                        [attr.aria-checked]="registry.isEnabled(def.id)"
                        [attr.aria-label]="
                          (registry.isEnabled(def.id) ? 'Hide ' : 'Show ') +
                          def.name +
                          ' in the notch'
                        "
                        (click)="toggleActive(def.id)"
                      >
                        <span
                          class="pointer-events-none inline-block size-3.5 rounded-full bg-white shadow transition-transform"
                          [class]="registry.isEnabled(def.id) ? 'translate-x-3' : 'translate-x-0'"
                        ></span>
                      </button>

                      <button
                        type="button"
                        class="grid size-6.5 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        [attr.aria-label]="def.name + ' add-on actions'"
                        [attr.aria-expanded]="rowMenuId() === def.id"
                        aria-haspopup="menu"
                        (click)="toggleRowMenu(def.id, $event)"
                      >
                        <app-mp-icon name="dots" class="size-3.5" />
                      </button>
                    </div>

                    @if (rowMenuId() === def.id) {
                      <div
                        class="absolute right-0 top-10 z-30 w-44 overflow-hidden rounded-xl border border-border/50 bg-card p-1 shadow-2xl"
                        role="menu"
                        [attr.aria-label]="def.name + ' actions'"
                        (click)="$event.stopPropagation()"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          class="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[10px] font-semibold text-foreground/85 transition-colors hover:bg-secondary/55"
                          (click)="openDetails(def.id)"
                        >
                          <app-mp-icon name="sliders" class="size-3 text-muted-foreground" />
                          Open settings
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          class="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[10px] font-semibold text-destructive transition-colors hover:bg-destructive/10"
                          (click)="askRemove(def)"
                        >
                          <app-mp-icon name="trash" class="size-3" />
                          Remove from notch
                        </button>
                      </div>
                    }
                  </div>
                }
              </div>
            } @else {
              <div class="px-3.5 pt-1">
                <div
                  class="flex min-h-[244px] flex-col items-center justify-center rounded-xl border border-dashed border-border/75 bg-secondary/[0.18] px-5 py-[22px] text-center"
                >
                  <span
                    class="relative grid size-11 place-items-center rounded-xl border border-primary/20 bg-primary/[0.07] text-primary"
                  >
                    <app-mp-icon name="grid" class="size-5" />
                    <span
                      class="absolute -bottom-1 -right-1 grid size-[17px] place-items-center rounded-full border-2 border-card bg-primary text-primary-foreground"
                    >
                      <app-mp-icon name="plus" class="size-2" />
                    </span>
                  </span>
                  <h3 class="mt-[11px] text-[15px] font-semibold tracking-[-0.01em] text-foreground">
                    No add-ons yet
                  </h3>
                  <p class="mt-1 max-w-[350px] text-[10px] leading-relaxed text-muted-foreground">
                    Install one from Discover and it will appear here, ready to reorder or turn off.
                  </p>
                  <button
                    type="button"
                    class="mt-3.5 inline-flex h-[25px] items-center gap-1 rounded-[7px] bg-primary px-2 text-[9px] font-bold text-primary-foreground shadow-sm shadow-primary/20 transition-all hover:brightness-110"
                    (click)="selectTab('discover')"
                  >
                    Browse add-ons
                    <app-mp-icon name="arrow-right" class="size-2.5" />
                  </button>
                </div>
              </div>
            }

            @if (builtinDroplet(); as timer) {
              <div class="mx-3.5 mb-3 rounded-xl border border-dashed border-border/70 bg-secondary/20 px-3 py-2.5">
                <div class="flex items-center gap-2.5">
                  <span
                    class="grid size-7.5 shrink-0 place-items-center rounded-lg"
                    [style.color]="'hsl(' + hueFor(timer) + ' 78% 58%)'"
                    [style.background]="'hsl(' + hueFor(timer) + ' / 0.15)'"
                  >
                    <app-mp-icon [name]="iconFor(timer)" class="size-3.5" />
                  </span>
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5 text-[10.5px] font-semibold text-foreground">
                      Timer
                      <span
                        class="inline-flex h-4 items-center rounded-md border border-border/50 bg-card/55 px-1.5 text-[6.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground"
                      >Core add-on</span>
                    </div>
                    <div class="mt-0.5 text-[8.5px] text-muted-foreground">
                      Search issues and start a timer from the top row.
                    </div>
                  </div>
                  <span
                    class="inline-flex shrink-0 items-center gap-1 text-[8px] font-semibold text-muted-foreground"
                  >
                    <app-mp-icon name="lock" class="size-2.5" />
                    Always on
                  </span>
                </div>
              </div>
            }

            <div
              class="flex items-center gap-1.5 border-t border-border/30 px-5 py-2.5 text-[8px] text-muted-foreground"
            >
              <app-mp-icon name="grid" class="size-2.5" />
              Chips show at most three live add-ons. Everything else stays in the shelf.
            </div>
          </section>

          <aside class="flex min-w-0 flex-col gap-4">
            <section
              class="rounded-2xl border border-border/40 bg-card/65 p-[13px] shadow-md shadow-black/[0.03]"
              aria-labelledby="mp-mini-notch-heading"
            >
              <div class="mb-2 flex items-center justify-between gap-3">
                <h2 id="mp-mini-notch-heading" class="text-[11px] font-semibold text-foreground">
                  Mini notch
                </h2>
                <span class="text-[7px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  Shelf open
                </span>
              </div>
              <div
                class="overflow-hidden rounded-xl pt-3"
                style="background:
                  radial-gradient(100% 100% at 50% 0%, hsl(var(--primary) / 0.14), transparent 70%),
                  #0b0b0e
                "
              >
                <div class="relative z-10 mx-auto w-full max-w-[384px]">
                  <app-mini-notch
                    mode="shelf"
                    [rows]="shelfRows()"
                    [emptyAction]="true"
                    (browse)="selectTab('discover')"
                  />
                </div>
              </div>
              <div class="flex items-center justify-between gap-3 px-1 pb-0.5 pt-2 text-[7.5px] text-muted-foreground">
                <span>
                  {{ isEmptyNotch() ? 'Timer is always in the notch' : 'Every installed add-on, in order' }}
                </span>
                <span class="font-mono">384 px</span>
              </div>
            </section>

            <section
              class="rounded-2xl border border-border/40 bg-card/65 px-4 py-4 shadow-md shadow-black/[0.03]"
              aria-labelledby="mp-how-heading"
            >
              <h2 id="mp-how-heading" class="text-[11px] font-semibold text-foreground">
                How the notch chooses
              </h2>
              <div class="mt-3 space-y-3">
                <div class="flex items-start gap-2.5">
                  <span class="font-mono text-[8px] font-medium text-muted-foreground/75">01</span>
                  <p class="text-[9.5px] leading-relaxed text-muted-foreground">
                    <strong class="font-semibold text-foreground/90">Chips are live only.</strong>
                    Media, Agents and Today appear when they have something current to show.
                  </p>
                </div>
                <div class="flex items-start gap-2.5">
                  <span class="font-mono text-[8px] font-medium text-muted-foreground/75">02</span>
                  <p class="text-[9.5px] leading-relaxed text-muted-foreground">
                    <strong class="font-semibold text-foreground/90">The shelf is always there.</strong>
                    Every active add-on stays reachable, even when it has no chip.
                  </p>
                </div>
                <div class="flex items-start gap-2.5">
                  <span class="font-mono text-[8px] font-medium text-muted-foreground/75">03</span>
                  <p class="text-[9.5px] leading-relaxed text-muted-foreground">
                    <strong class="font-semibold text-foreground/90">Timer stays core.</strong>
                    Search, start and stop live in the top row and cannot be removed.
                  </p>
                </div>
              </div>
            </section>
          </aside>
        </div>

        <section class="mt-6" aria-labelledby="mp-suggest-heading">
          <div class="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="mp-suggest-heading" class="text-xs font-semibold text-foreground">
              {{ isEmptyNotch() ? 'Start with one' : 'Not in your notch' }}
            </h2>
            <p class="text-[9px] text-muted-foreground">
              @if (isEmptyNotch()) {
                Three useful first add-ons for the shelf.
              } @else {
                {{ uninstalledDroplets().length }}
                {{ uninstalledDroplets().length === 1 ? 'add-on' : 'add-ons' }}
                you have not installed.
              }
            </p>
          </div>

          @if (suggestionDroplets().length > 0) {
            <div class="grid grid-cols-1 gap-3 min-[640px]:grid-cols-2 min-[1280px]:grid-cols-3">
              @for (def of suggestionDroplets(); track def.id) {
                <div
                  class="flex items-center gap-2.5 rounded-xl border border-border/40 bg-card/55 px-3 py-2.5 shadow-sm"
                >
                  <span
                    class="grid size-8 shrink-0 place-items-center rounded-lg"
                    [style.color]="'hsl(' + hueFor(def) + ' 78% 58%)'"
                    [style.background]="'hsl(' + hueFor(def) + ' / 0.15)'"
                  >
                    <app-mp-icon [name]="iconFor(def)" class="size-4" />
                  </span>
                  <div class="min-w-0 flex-1">
                    <div class="text-[10.5px] font-semibold text-foreground">{{ def.name }}</div>
                    <div class="truncate text-[8.5px] text-muted-foreground">{{ def.tagline }}</div>
                  </div>
                  <button
                    type="button"
                    class="inline-flex h-6.5 shrink-0 items-center rounded-md bg-primary/12 px-2 text-[8.5px] font-bold text-primary transition-colors hover:bg-primary/20"
                    [attr.aria-label]="'Install ' + def.name"
                    (click)="installAddon(def.id)"
                  >
                    Install
                  </button>
                </div>
              }
            </div>
          } @else {
            <div
              class="flex items-center gap-2.5 rounded-xl border border-border/40 bg-card/55 px-4 py-3 text-[10px] text-muted-foreground"
            >
              <app-mp-icon name="check" class="size-3.5 text-primary" />
              Every add-on is in your notch.
            </div>
          }
        </section>

        <div
          class="mt-4 flex flex-col gap-3 rounded-2xl border border-border/40 bg-card/55 px-4 py-3 shadow-sm sm:flex-row sm:items-center"
        >
          <div class="flex min-w-0 flex-1 items-center gap-2.5">
            <span
              class="grid size-8 shrink-0 place-items-center rounded-lg border border-primary/20 bg-primary/10 text-primary"
            >
              <app-mp-icon name="sun" class="size-4" />
            </span>
            <div class="min-w-0">
              <div class="text-[6.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                Appearance
              </div>
              <div class="mt-0.5 text-[9.5px] font-semibold text-foreground">
                Six accent packs, one active at a time
              </div>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            @for (pack of registry.accents; track pack.id) {
              <span
                class="size-3.5 rounded-[4px] border border-black/10"
                [style.background]="pack.swatch.light"
              ></span>
            }
          </div>
          <button
            type="button"
            class="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-border/50 bg-secondary/35 px-2.5 text-[9px] font-bold text-foreground/90 transition-colors hover:bg-secondary/70"
            (click)="openAppearance()"
          >
            Browse accents
            <app-mp-icon name="arrow-right" class="size-2.5" />
          </button>
        </div>
      }
    </section>
  `,
})
export class MarketplaceComponent {
  protected readonly registry = inject(DropletRegistryService);
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  protected readonly tab = signal<MarketplaceTab>('discover');
  protected readonly category = signal<CategoryFilter>('All');
  protected readonly query = signal('');
  protected readonly sort = signal<DropletSort>('featured');
  protected readonly selectedId = signal<string | null>(null);
  protected readonly menuId = signal<string | null>(null);
  protected readonly rowMenuId = signal<string | null>(null);
  protected readonly removeTarget = signal<DropletDef | null>(null);

  protected readonly categoryFilters = CATEGORY_FILTERS;
  protected readonly sortOptions = SORT_OPTIONS;
  protected readonly emptyShortcuts = EMPTY_SHORTCUTS;
  protected readonly dotPattern =
    'radial-gradient(circle at 1px 1px, hsl(var(--foreground) / 0.16) 1px, transparent 0)';
  protected readonly heroStageBackground =
    'radial-gradient(100% 110% at 72% 0%, hsl(var(--primary) / 0.18), transparent 64%), linear-gradient(180deg, hsl(var(--primary) / 0.05), transparent 62%)';

  protected readonly heroDroplet = computed(
    () => this.registry.all.find((def) => def.featured) ?? this.registry.all[0],
  );
  protected readonly selectedDroplet = computed(
    () => this.registry.all.find((def) => def.id === this.selectedId()) ?? null,
  );
  protected readonly isSearching = computed(() => this.query().trim().length > 0);
  protected readonly showHero = computed(
    () => this.category() === 'All' && !this.isSearching(),
  );
  protected readonly filteredDroplets = computed(() => {
    const filter = this.category();
    const category: DropletCategory | 'All' =
      filter === 'Appearance' ? 'All' : filter;
    return this.registry.filterDroplets({
      query: this.query().trim(),
      category,
      installedOnly: false,
      sort: this.sort(),
    });
  });
  protected readonly orderedManageable = computed(() => {
    const byId = new Map(this.registry.all.map((def) => [def.id, def]));
    return this.registry
      .installedOrder()
      .map((id) => byId.get(id))
      .filter((def): def is DropletDef => def !== undefined);
  });
  protected readonly uninstalledDroplets = computed(() =>
    this.registry.all.filter(
      (def) => !def.builtin && !this.registry.isInstalled(def.id),
    ),
  );
  protected readonly isEmptyNotch = computed(
    () => this.registry.installedCount() === 0,
  );
  protected readonly suggestionDroplets = computed(() => {
    if (!this.isEmptyNotch()) return this.uninstalledDroplets();
    const byId = new Map(this.registry.all.map((def) => [def.id, def]));
    return ['focus', 'breaks', 'pinned']
      .map((id) => byId.get(id))
      .filter((def): def is DropletDef => def !== undefined);
  });
  protected readonly builtinDroplet = computed(
    () => this.registry.all.find((def) => def.builtin) ?? null,
  );
  protected readonly shelfRows = computed<readonly NotchRow[]>(() => {
    const byId = new Map(this.registry.all.map((def) => [def.id, def]));
    return this.registry
      .order()
      .map((id) => byId.get(id))
      .filter((def): def is DropletDef => def !== undefined)
      .map((def) => notchRow(def));
  });

  protected readonly pageTitle = computed(() => {
    if (this.tab() === 'notch') return 'Your notch';
    if (this.category() === 'Appearance') return 'Appearance';
    return 'Marketplace';
  });

  protected readonly pageSubtitle = computed(() => {
    if (this.tab() === 'notch') {
      const count = this.registry.installedCount();
      if (count === 0) {
        return 'Timer is always on. Install add-ons to put them in the notch.';
      }
      return `${count} ${count === 1 ? 'add-on' : 'add-ons'} installed. The order below is the order the shelf shows them in.`;
    }
    if (this.category() === 'Appearance') {
      return 'Six accent packs that recolor primary actions, rings and the timer across every window.';
    }
    if (this.isSearching()) return 'Search the catalog.';
    return 'Add-ons and accents for the place you actually work: the notch.';
  });

  protected readonly catalogTitle = computed(() => {
    if (this.category() === 'Appearance') return 'Accent packs';
    if (this.isSearching()) return 'Results';
    if (this.category() === 'All') return 'All add-ons';
    return `${this.category()} add-ons`;
  });

  protected readonly catalogCount = computed(() =>
    padCount(
      this.category() === 'Appearance'
        ? this.registry.accents.length
        : this.filteredDroplets().length,
    ),
  );

  protected readonly removeTitle = computed(() => {
    const target = this.removeTarget();
    return target ? `Remove ${target.name}?` : 'Remove add-on?';
  });

  protected selectTab(tab: MarketplaceTab): void {
    this.menuId.set(null);
    this.rowMenuId.set(null);
    this.tab.set(tab);
    if (tab === 'discover') this.category.set('All');
    this.scrollPageTop();
  }

  protected onTabKeydown(event: KeyboardEvent, current: MarketplaceTab): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const next: MarketplaceTab = current === 'discover' ? 'notch' : 'discover';
    this.selectTab(next);
    setTimeout(() => {
      document.getElementById(`mp-tab-${next}`)?.focus();
    });
  }

  protected selectCategory(category: CategoryFilter): void {
    this.category.set(category);
    this.query.set('');
    this.menuId.set(null);
    this.rowMenuId.set(null);
  }

  protected backToAddons(): void {
    this.category.set('All');
    this.query.set('');
  }

  protected openAppearance(): void {
    this.tab.set('discover');
    this.category.set('Appearance');
    this.query.set('');
    this.menuId.set(null);
    this.rowMenuId.set(null);
    this.scrollPageTop();
  }

  protected onSearchInput(event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    this.query.set(input.value);
  }

  protected onSortChange(event: Event): void {
    const select = event.target;
    if (!(select instanceof HTMLSelectElement)) return;
    this.sort.set(select.value as DropletSort);
  }

  protected clearSearch(): void {
    this.query.set('');
    this.searchInput()?.nativeElement.focus();
  }

  protected browseAll(): void {
    this.tab.set('discover');
    this.category.set('All');
    this.query.set('');
    this.sort.set('featured');
    this.scrollPageTop();
    setTimeout(() => this.searchInput()?.nativeElement.focus());
  }

  protected openDetails(id: string): void {
    this.menuId.set(null);
    this.rowMenuId.set(null);
    this.selectedId.set(id);
  }

  protected closeDetails(): void {
    this.selectedId.set(null);
  }

  protected installAddon(id: string): void {
    this.registry.install(id);
    this.menuId.set(null);
    this.rowMenuId.set(null);
  }

  protected toggleActive(id: string): void {
    this.registry.setActive(id, !this.registry.isEnabled(id));
  }

  protected moveAddon(id: string, direction: -1 | 1): void {
    this.registry.move(id, direction);
  }

  protected toggleCardMenu(id: string, event: MouseEvent): void {
    event.stopPropagation();
    this.menuId.set(this.menuId() === id ? null : id);
  }

  protected toggleRowMenu(id: string, event: MouseEvent): void {
    event.stopPropagation();
    this.rowMenuId.set(this.rowMenuId() === id ? null : id);
  }

  protected askRemove(def: DropletDef): void {
    this.menuId.set(null);
    this.rowMenuId.set(null);
    this.removeTarget.set(def);
  }

  protected confirmRemove(): void {
    const target = this.removeTarget();
    if (!target) return;
    this.registry.uninstall(target.id);
    this.removeTarget.set(null);
  }

  protected cancelRemove(): void {
    this.removeTarget.set(null);
  }

  protected onDocumentClick(): void {
    this.menuId.set(null);
    this.rowMenuId.set(null);
  }

  protected onDocumentKeydown(event: KeyboardEvent): void {
    if (this.selectedId() !== null || this.removeTarget() !== null) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLocaleLowerCase() === 'k') {
      event.preventDefault();
      if (this.tab() !== 'discover') {
        this.tab.set('discover');
        this.category.set('All');
      } else if (this.category() === 'Appearance') {
        this.category.set('All');
      }
      setTimeout(() => this.searchInput()?.nativeElement.focus());
      return;
    }
    if (event.key === 'Escape') {
      this.menuId.set(null);
      this.rowMenuId.set(null);
    }
  }

  protected formatCount(value: number): string {
    return padCount(value);
  }

  protected hueFor(def: DropletDef): string {
    return DROPLET_HUES[def.preview];
  }

  protected iconFor(def: DropletDef): ReturnType<typeof notchRow>['icon'] {
    return notchRow(def).icon;
  }

  protected heroHasNotifications(def: DropletDef): boolean {
    return def.config.some(
      (field) => field.type === 'toggle' && field.key === 'notify',
    );
  }

  protected contrastFor(id: string): { light: number; dark: number } {
    return accentContrast(id);
  }

  protected hslColor(channels: string): string {
    return `hsl(${channels})`;
  }

  private scrollPageTop(): void {
    const main = document.querySelector('main');
    if (!main) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    main.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  }
}
