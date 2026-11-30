import { Component, ChangeDetectionStrategy, ChangeDetectorRef, input, output, inject, signal, computed, effect, DestroyRef, ElementRef, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { IpcService } from '../../services/ipc.service';
import { SearchBarComponent, type SearchResult } from '../common/search-bar.component';
import type { Issue } from '../../models/issue';
import { SettingsService } from '../../services/settings.service';
import { MediaService } from '../../droplets/media.service';
import { MediaPanelComponent } from '../../droplets/media-panel.component';
import { AgentsService } from '../../droplets/agents.service';
import { AgentsPanelComponent } from '../../droplets/agents-panel.component';
import { DropletRegistryService } from '../../droplets/droplet-registry.service';
import { FocusService } from '../../droplets/focus/focus.service';
import { FocusPanelComponent } from '../../droplets/focus/focus-panel.component';
import { TodayService } from '../../droplets/today/today.service';
import { TodayPanelComponent } from '../../droplets/today/today-panel.component';
import { ScratchpadService } from '../../droplets/scratchpad/scratchpad.service';
import { ScratchpadPanelComponent } from '../../droplets/scratchpad/scratchpad-panel.component';
import { BreaksService } from '../../droplets/breaks/breaks.service';
import { BreaksPanelComponent } from '../../droplets/breaks/breaks-panel.component';
import { WeekService } from '../../droplets/week/week.service';
import { WeekPanelComponent } from '../../droplets/week/week-panel.component';
import { PinnedService } from '../../droplets/pinned/pinned.service';
import { PinnedPanelComponent } from '../../droplets/pinned/pinned-panel.component';

import { NOTCH_WIDTH, NOTCH_BAR_HEIGHT } from '../../../../electron/utils/notch-dimensions';

type PanelId =
  | 'media'
  | 'agents'
  | 'focus'
  | 'today'
  | 'scratchpad'
  | 'breaks'
  | 'week'
  | 'pinned'
  | 'shelf'
  | null;

type AddonPanelId = Exclude<PanelId, null>;
type ChipId = 'media' | 'agents' | 'focus' | 'breaks';

interface ShelfRow {
  id: AddonPanelId;
  name: string;
  status: string;
}

@Component({
  selector: 'app-notch-timer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    SearchBarComponent,
    FormsModule,
    NgTemplateOutlet,
    DecimalPipe,
    MediaPanelComponent,
    AgentsPanelComponent,
    FocusPanelComponent,
    TodayPanelComponent,
    ScratchpadPanelComponent,
    BreaksPanelComponent,
    WeekPanelComponent,
    PinnedPanelComponent,
  ],
  host: {
    class: 'block transition-[height] duration-300 ease-out motion-reduce:transition-none',
    '[style.width.px]': 'width()',
    '[style.height.px]': 'height()',
  },
  template: `
    <div
      class="flex flex-col h-full w-full overflow-hidden rounded-b-2xl border-x border-b border-white/15 bg-zinc-900/95 backdrop-blur-xl px-4 select-none relative group/notch shadow-2xl shadow-black/40"
      (mouseenter)="onMouseEnter()"
      (mouseleave)="onMouseLeave()"
    >
      <!-- Resize Handle (Left) -->
      <div
        class="absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-primary/20 transition-colors z-50 no-drag"
        (mousedown)="onResizeStart($event, 'left')"
      ></div>

      <!-- Resize Handle (Right) -->
      <div
        class="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-primary/20 transition-colors z-50 no-drag"
        (mousedown)="onResizeStart($event, 'right')"
      ></div>

      <!-- Droplet icons, shared by the shelf and the compact chips -->
      <ng-template #dropletIcon let-id>
        @switch (id) {
          @case ('media') {
            <svg class="size-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9 19V6l12-3v13M9 19a3 3 0 11-6 0 3 3 0 016 0zm12-3a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          }
          @case ('agents') {
            <svg class="size-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M8 9l3 3-3 3M13 15h3M4 5h16v14H4z" />
            </svg>
          }
          @case ('focus') {
            <svg class="size-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2">
              <circle cx="12" cy="12" r="8.5" />
              <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
            </svg>
          }
          @case ('today') {
            <svg class="size-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2">
              <circle cx="12" cy="12" r="8.5" />
              <path stroke-linecap="round" stroke-linejoin="round" d="M8.5 12.2l2.4 2.4 4.6-4.8" />
            </svg>
          }
          @case ('scratchpad') {
            <svg class="size-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 4h12v16H6zM9 8h6M9 12h6M9 16h4" />
            </svg>
          }
          @case ('breaks') {
            <svg class="size-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 3h9v3a5 5 0 01-1.4 3.5L12 11l-1.6-1.5A5 5 0 019 6V3M6 3v2a4 4 0 004 4h1M15 3v2a4 4 0 01-4 4M4 21h13a3 3 0 003-3v-2H7a3 3 0 00-3 3v2z" />
            </svg>
          }
          @case ('week') {
            <svg class="size-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M5 20V10M12 20V4M19 20v-6" />
            </svg>
          }
          @case ('pinned') {
            <svg class="size-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9 3h6l-1 6 3 3H7l3-3-1-6zM12 12v9" />
            </svg>
          }
          @default {
            <svg class="size-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2">
              <rect x="4" y="4" width="6" height="6" rx="1.2" />
              <rect x="14" y="4" width="6" height="6" rx="1.2" />
              <rect x="4" y="14" width="6" height="6" rx="1.2" />
              <rect x="14" y="14" width="6" height="6" rx="1.2" />
            </svg>
          }
        }
      </ng-template>

      <!-- Droplet chips (shared by the running and idle rows). At most three,
           ordered by the marketplace order; the shelf holds the rest. -->
      <ng-template #dropletChips>
        @for (chip of chips(); track chip) {
          @switch (chip) {
            @case ('media') {
              <button
                class="relative flex size-5.5 items-center justify-center overflow-hidden rounded-full border transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer"
                [class]="panel() === 'media' ? 'border-primary/60 bg-primary/20' : 'border-white/15 bg-white/5'"
                (click)="togglePanel('media')"
                [title]="media.title()"
                [attr.aria-expanded]="panel() === 'media'"
                aria-label="Toggle now playing"
              >
                @if (media.coverUrl(); as cover) {
                  <img [src]="cover" alt="" class="size-full object-cover" [class.opacity-60]="!media.isPlaying()" />
                } @else {
                  <svg class="size-3 text-white/70" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M9 19V6l12-3v13M9 19a3 3 0 11-6 0 3 3 0 016 0zm12-3a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                }
              </button>
            }
            @case ('agents') {
              <button
                class="flex h-5.5 min-w-5.5 items-center justify-center rounded-full border px-1.5 text-[9px] font-bold tabular-nums transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer"
                [class]="panel() === 'agents' ? 'border-primary/60 bg-primary/20 text-white' : 'border-white/15 bg-white/5 text-white/80'"
                (click)="togglePanel('agents')"
                title="Agent usage (Codex / Claude)"
                [attr.aria-expanded]="panel() === 'agents'"
                aria-label="Toggle agent usage"
              >
                @if (agents.anyWorking()) {
                  <span class="mr-1 size-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                }
                @if (agents.peak() > 0 || !agents.anyWorking()) {
                  {{ agents.peak() | number: '1.0-0' }}%
                }
              </button>
            }
            @case ('focus') {
              <button
                class="flex h-5.5 min-w-5.5 items-center justify-center gap-1 rounded-full border px-1.5 text-[9px] font-bold tabular-nums transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer"
                [class]="panel() === 'focus'
                  ? 'border-primary/60 bg-primary/20 text-white'
                  : focus.isPaused()
                    ? 'border-amber-400/30 bg-amber-400/10 text-amber-200'
                    : 'border-white/15 bg-white/5 text-white/80'"
                (click)="togglePanel('focus')"
                [title]="focus.isPaused() ? 'Focus paused' : 'Focus countdown'"
                [attr.aria-expanded]="panel() === 'focus'"
                aria-label="Toggle focus timer"
              >
                <ng-container *ngTemplateOutlet="dropletIcon; context: { $implicit: 'focus' }" />
                {{ focus.chipLabel() }}
              </button>
            }
            @case ('breaks') {
              <button
                class="flex h-5.5 min-w-5.5 items-center justify-center gap-1 rounded-full border px-1.5 text-[9px] font-bold tabular-nums transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer"
                [class]="panel() === 'breaks'
                  ? 'border-primary/60 bg-primary/20 text-white'
                  : breaks.due()
                    ? 'border-primary/50 bg-primary/15 text-primary animate-pulse'
                    : 'border-amber-400/30 bg-amber-400/10 text-amber-200'"
                (click)="togglePanel('breaks')"
                [title]="breaks.due() ? 'Break due' : 'Next break in ' + breaks.remainingLabel()"
                [attr.aria-expanded]="panel() === 'breaks'"
                aria-label="Toggle break reminder"
              >
                <ng-container *ngTemplateOutlet="dropletIcon; context: { $implicit: 'breaks' }" />
                {{ breaks.chipLabel() }}
              </button>
            }
          }
        }
      </ng-template>

      <!-- Shelf button: reachable whenever any add-on is active in the notch -->
      <ng-template #shelfButton>
        @if (registry.order().length > 0) {
          <button
            class="flex size-5.5 items-center justify-center rounded-full border transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer"
            [class]="panel() !== null
              ? 'border-primary/60 bg-primary/20 text-white'
              : 'border-white/15 bg-white/5 text-white/70 hover:bg-white/15 hover:text-white'"
            (click)="openShelf()"
            [attr.aria-expanded]="panel() === 'shelf'"
            aria-label="Add-on shelf"
            title="All add-ons"
          >
            <svg class="size-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2">
              <rect x="4" y="4" width="6" height="6" rx="1.2" />
              <rect x="14" y="4" width="6" height="6" rx="1.2" />
              <rect x="4" y="14" width="6" height="6" rx="1.2" />
              <rect x="14" y="14" width="6" height="6" rx="1.2" />
            </svg>
          </button>
        }
      </ng-template>

      <!-- Top Row: Active Timer or Search Bar -->
      <div class="flex h-[38px] w-full items-center justify-between gap-3 shrink-0">
        @if (isRunning()) {
          <!-- Left: Indicator / Issue key -->
          <div class="flex items-center gap-2 min-w-0">
            <div class="flex size-5.5 shrink-0 items-center justify-center rounded-full bg-primary/15 border border-primary/30 relative">
              <span class="absolute inset-0 rounded-full bg-primary/35 animate-ping"></span>
              <svg 
                class="size-3 text-primary relative z-10 animate-pulse" 
                fill="none" 
                viewBox="0 0 24 24" 
                stroke="currentColor" 
                stroke-width="3"
              >
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            @if (issueName()) {
              <span class="max-w-28 truncate text-[10px] font-bold text-zinc-300">{{ issueName() }}</span>
            } @else {
              <span class="text-[10px] font-bold text-zinc-400">Tracking</span>
            }
          </div>

          <!-- Center: Time -->
          <div
            class="font-mono text-[13px] font-bold text-emerald-400 drop-shadow-[0_0_8px_rgba(52,211,153,0.45)]"
            aria-live="polite"
            [attr.aria-label]="'Elapsed time ' + formattedTime()"
          >
            {{ formattedTime() }}
          </div>

          <!-- Right: Action Controls -->
          <div class="flex items-center gap-1.5 no-drag">
            <ng-container *ngTemplateOutlet="dropletChips" />
            <ng-container *ngTemplateOutlet="shelfButton" />
            <button
              class="flex size-5.5 items-center justify-center rounded-full bg-red-500/90 text-white transition-all duration-200 hover:scale-105 active:scale-95 shadow-md shadow-red-500/20 hover:bg-red-500 cursor-pointer"
              (click)="handleStop()"
              [disabled]="isStopping()"
              [class.opacity-50]="isStopping()"
              title="Stop timer"
              aria-label="Stop timer"
            >
              <svg class="size-2" fill="currentColor" viewBox="0 0 24 24">
                <rect x="6" y="6" width="12" height="12" rx="1.5" />
              </svg>
            </button>
            <button
              class="flex size-5.5 items-center justify-center rounded-full bg-white/5 text-white/70 transition-all duration-200 hover:scale-105 active:scale-95 hover:bg-white/15 hover:text-white cursor-pointer"
              (click)="expand.emit()"
              title="Open Main Window"
              aria-label="Expand"
            >
              <svg class="size-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
                <path stroke-linecap="round" stroke-linejoin="round" d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
              </svg>
            </button>
            <button
              class="flex size-5.5 items-center justify-center rounded-full bg-white/5 text-white/70 transition-all duration-200 hover:scale-105 active:scale-95 hover:bg-red-500/20 hover:text-red-400 cursor-pointer"
              (click)="close.emit()"
              title="Stop & Close"
              aria-label="Close timer"
            >
              <svg class="size-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        } @else {
          <!-- Stopped: search to start a task -->
          <div class="flex-1 w-full flex items-center justify-between gap-2">
            <div class="flex-1 min-w-0">
              <app-search-bar
                [localIssues]="localIssues()"
                [createActionLabel]="'Create & start local task'"
                [placeholder]="'Search to start...'"
                [variant]="'notch'"
                (resultSelected)="resultSelected.emit($event)"
                (dropdownVisible)="onDropdownVisible($event)"
              />
            </div>
            <!-- Action Controls -->
            <div class="flex items-center gap-1.5 no-drag shrink-0">
            <ng-container *ngTemplateOutlet="dropletChips" />
            <ng-container *ngTemplateOutlet="shelfButton" />
              <button
                class="flex size-5.5 items-center justify-center rounded-full bg-white/5 text-white/70 transition-all duration-200 hover:scale-105 active:scale-95 hover:bg-white/15 hover:text-white cursor-pointer"
                (click)="expand.emit()"
                title="Open Main Window"
                aria-label="Expand"
              >
                <svg class="size-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
                </svg>
              </button>
              <button
                class="flex size-5.5 items-center justify-center rounded-full bg-white/5 text-white/70 transition-all duration-200 hover:scale-105 active:scale-95 hover:bg-red-500/20 hover:text-red-400 cursor-pointer"
                (click)="close.emit()"
                title="Close"
                aria-label="Close timer"
              >
                <svg class="size-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>
        }
      </div>

      <!-- Droplet panels -->
      @if (renderedPanel() && !isStopping() && !dropdownOpen()) {
        <div #panelBody class="mt-1 max-h-[300px] w-full shrink-0 overflow-y-auto overscroll-contain border-t border-white/5 pt-3 pb-3" [attr.inert]="panel() ? null : ''">
          @if (panelTitle(renderedPanel()); as title) {
            <div class="mb-2 flex items-center gap-1.5">
              <button
                class="flex size-5 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
                (click)="openShelf()"
                aria-label="Back to all add-ons"
                title="All add-ons"
              >
                <svg class="size-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <span class="text-[9px] font-bold uppercase tracking-wider text-zinc-500">{{ title }}</span>
            </div>
          }

          @switch (renderedPanel()) {
            @case ('media') { <app-media-panel /> }
            @case ('agents') { <app-agents-panel /> }
            @case ('focus') { <app-focus-panel /> }
            @case ('today') { <app-today-panel /> }
            @case ('scratchpad') { <app-scratchpad-panel /> }
            @case ('breaks') { <app-breaks-panel /> }
            @case ('week') { <app-week-panel /> }
            @case ('pinned') { <app-pinned-panel /> }
            @case ('shelf') {
              <div class="flex flex-col gap-1">
                @for (row of shelfRows(); track row.id) {
                  <button
                    class="flex w-full items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-left transition-colors hover:bg-white/10 cursor-pointer"
                    (click)="openPanel(row.id)"
                    [attr.aria-label]="row.name + ' add-on'"
                  >
                    <span class="flex size-6 shrink-0 items-center justify-center rounded-md border border-white/10 bg-white/5 text-zinc-300">
                      <ng-container *ngTemplateOutlet="dropletIcon; context: { $implicit: row.id }" />
                    </span>
                    <span class="min-w-0 flex-1">
                      <span class="block truncate text-[10px] font-bold leading-tight text-zinc-100">{{ row.name }}</span>
                      <span class="block truncate text-[9px] leading-tight text-zinc-500">{{ row.status }}</span>
                    </span>
                    <svg class="size-3 shrink-0 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                } @empty {
                  <p class="px-1 py-4 text-center text-[10px] leading-snug text-zinc-500">
                    No add-ons active yet. Open the Marketplace to turn some on.
                  </p>
                }
              </div>
            }
          }
        </div>
      }

      <!-- Bottom Row: Note Entry Section (Expanded) -->
      @if (isStopping()) {
        <div class="mt-1 flex-1 w-full flex flex-col gap-2 py-1 no-drag border-t border-white/5 pt-2">
          <textarea
            #noteArea
            [(ngModel)]="stopNote"
            placeholder="Add a note about what you did..."
            class="w-full bg-zinc-900/50 border border-white/10 rounded-lg p-2 text-[11px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-primary/50 resize-none h-20"
            (keydown.enter)="$event.preventDefault(); confirmStop()"
            (keydown.escape)="cancelStop()"
          ></textarea>
          <div class="flex items-center justify-between pb-1">
             <span class="text-[9px] text-zinc-500 font-bold px-1">Timesheet Note</span>
             <div class="flex items-center gap-1.5">
               <button
                  class="text-[9px] font-bold text-zinc-400 hover:text-white transition-colors cursor-pointer px-2"
                  (click)="cancelStop()"
                >
                  Cancel
                </button>
                <button
                  class="rounded-lg bg-primary px-3 py-1 text-[9px] font-bold text-primary-foreground shadow-md shadow-primary/20 hover:scale-105 active:scale-95 transition-all cursor-pointer"
                  (click)="confirmStop()"
                >
                  Save & Stop
                </button>
             </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class NotchTimerComponent {
  private ipc = inject(IpcService);
  private changeDetector = inject(ChangeDetectorRef);
  protected media = inject(MediaService);
  protected agents = inject(AgentsService);
  protected registry = inject(DropletRegistryService);
  protected focus = inject(FocusService);
  protected today = inject(TodayService);
  protected scratchpad = inject(ScratchpadService);
  protected breaks = inject(BreaksService);
  protected week = inject(WeekService);
  protected pinned = inject(PinnedService);
  private settings = inject(SettingsService);
  private lastSettingsSync = 0;

  constructor() {
    // The main window installs/removes droplets; pick that up without needing a hover.
    const poll = setInterval(() => void this.settings.load(), 3000);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(poll);
      if (this.shrinkTimeout !== null) clearTimeout(this.shrinkTimeout);
      document.removeEventListener('mousemove', this.onResizing);
      document.removeEventListener('mouseup', this.onResizeEnd);
    });

    effect((onCleanup) => {
      const body = this.panelBody()?.nativeElement;
      if (!body) return;

      const observer = new ResizeObserver(() => {
        if (this.panel()) {
          this.syncWindow();
          this.changeDetector.markForCheck();
        }
      });
      observer.observe(body);
      onCleanup(() => observer.disconnect());
    });

    // Hiding or uninstalling the add-on behind an open panel closes the panel.
    effect(() => {
      const active = this.registry.order();
      const current = this.panel();
      if (current === null) return;
      if (current === 'shelf') {
        if (active.length === 0) this.closePanel();
        return;
      }
      if (this.isAddonPanelId(current) && !active.includes(current)) {
        this.closePanel();
      }
    });
  }

  private panelBody = viewChild<ElementRef<HTMLElement>>('panelBody');

  private noteArea = viewChild<ElementRef<HTMLTextAreaElement>>('noteArea');

  isRunning = input(false);
  issueName = input<string | null>(null);
  formattedTime = input('00:00:00');
  localIssues = input<Issue[]>([]);

  start = output<void>();
  stop = output<string>();
  expand = output<void>();
  close = output<void>();
  resultSelected = output<SearchResult>();

  width = signal(NOTCH_WIDTH);
  height = signal(NOTCH_BAR_HEIGHT);
  isStopping = signal(false);
  /** Droplet page expanded under the top row. */
  panel = signal<PanelId>(null);
  protected renderedPanel = signal<PanelId>(null);
  dropdownOpen = signal(false);
  stopNote = '';

  /**
   * Chips follow the marketplace order and are capped at three. Only add-ons
   * with something live (Media session, Agents data, a running/paused Focus
   * block, a due-soon/due/snoozed break) get one; the shelf holds the rest.
   */
  protected readonly chips = computed<ChipId[]>(() => {
    const wanted: Record<ChipId, boolean> = {
      media: this.media.enabled() && this.media.hasSession(),
      agents: this.agents.enabled() && this.agents.hasData(),
      focus: this.focus.wantsChip(),
      breaks: this.breaks.wantsChip(),
    };
    const result: ChipId[] = [];
    for (const id of this.registry.order()) {
      if (!this.isChipId(id) || !wanted[id]) continue;
      result.push(id);
      if (result.length === 3) break;
    }
    return result;
  });

  /** Every active manageable add-on, in marketplace order. */
  protected readonly shelfRows = computed<ShelfRow[]>(() => {
    const defs = new Map(this.registry.all.map((def) => [def.id, def]));
    const rows: ShelfRow[] = [];
    for (const id of this.registry.order()) {
      if (!this.isAddonPanelId(id)) continue;
      const def = defs.get(id);
      if (!def) continue;
      rows.push({ id, name: def.name, status: this.addonStatus(id) });
    }
    return rows;
  });

  private isResizing = false;
  private startX = 0;
  private startWidth = 0;
  private resizeSide: 'left' | 'right' = 'right';

  onMouseEnter() {
    // The main window may have changed settings (e.g. a droplet toggle) since
    // this window loaded; refresh cheaply, at most every 5s.
    if (Date.now() - this.lastSettingsSync > 5000) {
      this.lastSettingsSync = Date.now();
      void this.settings.load();
    }
    this.ipc.setIgnoreMouse(false);
  }

  onMouseLeave() {
    if (!this.isResizing) {
      this.ipc.setIgnoreMouse(true);
    }
  }

  onResizeStart(event: MouseEvent, side: 'left' | 'right') {
    event.preventDefault();
    event.stopPropagation();
    
    this.isResizing = true;
    this.resizeSide = side;
    this.startX = event.screenX;
    this.startWidth = this.width();
    
    document.addEventListener('mousemove', this.onResizing);
    document.addEventListener('mouseup', this.onResizeEnd);
    
    // Ensure window doesn't ignore mouse during resize
    this.ipc.setIgnoreMouse(false);
  }

  private onResizing = (event: MouseEvent) => {
    if (!this.isResizing) return;
    
    const deltaX = event.screenX - this.startX;
    let newWidth = this.startWidth;

    if (this.resizeSide === 'right') {
      newWidth = this.startWidth + (deltaX * 2); // Double for center alignment
    } else {
      newWidth = this.startWidth - (deltaX * 2); // Double for center alignment
    }

    // Constraints
    newWidth = Math.max(280, Math.min(800, newWidth));
    
    if (newWidth !== this.width()) {
      this.width.set(newWidth);
      this.ipc.resizeTimerWindow(newWidth, this.windowHeight);
    }
  };

  private onResizeEnd = () => {
    this.isResizing = false;
    document.removeEventListener('mousemove', this.onResizing);
    document.removeEventListener('mouseup', this.onResizeEnd);
    this.ipc.setIgnoreMouse(true);
  };

  private static readonly DROPDOWN_HEIGHT = 350;
  private static readonly STOP_HEIGHT = 200;

  // Last height requested from the main process. Growing happens immediately;
  // shrinking waits for the CSS transition so the window doesn't clip it.
  private windowHeight = NOTCH_BAR_HEIGHT;

  private targetHeight(): number {
    if (this.isStopping()) return NotchTimerComponent.STOP_HEIGHT;
    if (this.dropdownOpen()) return NotchTimerComponent.DROPDOWN_HEIGHT;
    const body = this.panel() ? this.panelBody()?.nativeElement : undefined;
    // The panel starts below the bar with a 4px gap and a 1px outer border.
    if (body) return NOTCH_BAR_HEIGHT + 5 + body.offsetHeight;
    return NOTCH_BAR_HEIGHT;
  }

  /**
   * Single place that reconciles the visible state (search dropdown, stop note,
   * droplet panel) with the notch height and the auto-hide pin.
   */
  private syncWindow(): void {
    this.ipc.setTimerWindowPinned(this.isStopping() || this.dropdownOpen() || this.panel() !== null);
    if (this.panel() && !this.panelBody() && !this.isStopping() && !this.dropdownOpen()) return;

    const target = this.targetHeight();
    if (target === this.height() && this.shrinkTimeout !== null) return;
    this.height.set(target);

    if (this.shrinkTimeout !== null) {
      clearTimeout(this.shrinkTimeout);
      this.shrinkTimeout = null;
    }

    if (target >= this.windowHeight) {
      if (!this.panel()) this.renderedPanel.set(null);
      if (target !== this.windowHeight) {
        this.windowHeight = target;
        this.ipc.resizeTimerWindow(this.width(), target);
      }
    } else {
      // Keep the native window and the clipped panel around while the shell shrinks.
      this.shrinkTimeout = setTimeout(() => {
        this.shrinkTimeout = null;
        if (!this.panel()) this.renderedPanel.set(null);
        this.windowHeight = target;
        this.ipc.resizeTimerWindow(this.width(), target);
      }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300);
    }
  }

  private shrinkTimeout: ReturnType<typeof setTimeout> | null = null;

  togglePanel(which: AddonPanelId) {
    const next = this.panel() === which ? null : which;
    this.panel.set(next);
    if (next) this.renderedPanel.set(next);
    this.syncWindow();
  }

  /** Open a droplet panel directly (used by the shelf rows). */
  openPanel(which: AddonPanelId) {
    this.panel.set(which);
    this.renderedPanel.set(which);
    this.syncWindow();
  }

  /**
   * Shelf button behavior: open the shelf, return to it from any droplet
   * panel, and close it when it is already open.
   */
  openShelf() {
    const current = this.panel();
    const next: PanelId =
      current === null ? 'shelf' : current === 'shelf' ? null : 'shelf';
    this.panel.set(next);
    if (next) this.renderedPanel.set(next);
    this.syncWindow();
  }

  /** Close the droplet panel and let the notch shrink back to the bar. */
  private closePanel() {
    this.panel.set(null);
    this.syncWindow();
  }

  /** Compact header title for the new add-on panels; Media/Agents keep theirs. */
  protected panelTitle(panel: PanelId): string | null {
    switch (panel) {
      case 'focus':
        return 'Focus';
      case 'today':
        return 'Today';
      case 'scratchpad':
        return 'Scratchpad';
      case 'breaks':
        return 'Breaks';
      case 'week':
        return 'Week';
      case 'pinned':
        return 'Pinned Issues';
      default:
        return null;
    }
  }

  private addonStatus(id: AddonPanelId): string {
    switch (id) {
      case 'media':
        return this.media.hasSession() ? this.media.title() : 'Nothing playing';
      case 'agents': {
        const sessions = this.agents.sessions().length;
        if (sessions > 0) {
          return `${sessions} live session${sessions === 1 ? '' : 's'}`;
        }
        if (this.agents.hasData()) {
          return `Peak usage ${Math.round(this.agents.peak())}%`;
        }
        return 'No live sessions';
      }
      case 'focus':
        switch (this.focus.status()) {
          case 'focus':
            return `Focus · ${this.focus.remainingLabel()} left`;
          case 'break':
            return `Break · ${this.focus.remainingLabel()} left`;
          case 'paused':
            return `Paused · ${this.focus.remainingLabel()} left`;
          default:
            return 'Ready to focus';
        }
      case 'today':
        return this.today.shelfStatus();
      case 'scratchpad':
        return this.scratchpad.preview();
      case 'breaks':
        if (this.breaks.paused()) return 'Paused';
        if (this.breaks.due()) return `Break due · ${this.breaks.kindLabel()}`;
        if (this.breaks.snoozed()) return `Snoozed · ${this.breaks.remainingLabel()}`;
        return `Next break in ${this.breaks.remainingLabel()}`;
      case 'week':
        return this.week.shelfStatus();
      case 'pinned':
        return this.pinned.shelfStatus();
      default:
        return '';
    }
  }

  private isChipId(id: string): id is ChipId {
    return id === 'media' || id === 'agents' || id === 'focus' || id === 'breaks';
  }

  private isAddonPanelId(id: string): id is AddonPanelId {
    return (
      id === 'media' ||
      id === 'agents' ||
      id === 'focus' ||
      id === 'today' ||
      id === 'scratchpad' ||
      id === 'breaks' ||
      id === 'week' ||
      id === 'pinned'
    );
  }

  onDropdownVisible(visible: boolean) {
    this.dropdownOpen.set(visible);
    // The search dropdown and the droplet panel share the space under the row.
    if (visible) {
      this.panel.set(null);
      this.renderedPanel.set(null);
    }
    this.syncWindow();
  }

  handleStop() {
    this.stopNote = '';
    this.isStopping.set(true);
    this.syncWindow();

    // Use timeout to allow angular to render the textarea before focusing
    setTimeout(() => {
      this.noteArea()?.nativeElement.focus();
    }, 100);
  }

  cancelStop() {
    this.isStopping.set(false);
    this.syncWindow();
  }

  async confirmStop() {
    // Release the pin BEFORE emitting the parent stop, so by the time the
    // parent's handler runs (which may call `hideTimerWindow`), the main
    // process already sees the pin released.
    this.isStopping.set(false);
    this.syncWindow();
    this.stop.emit(this.stopNote); // Pass the stop note to parent
  }
}
