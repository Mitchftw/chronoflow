import {
  Component,
  ChangeDetectionStrategy,
  inject,
  signal,
  computed,
  effect,
} from "@angular/core";
import {
  SettingsService,
  type TimerMode,
} from "../../services/settings.service";
import { JiraService } from "../../services/jira.service";
import { UpdateService } from "../../services/update.service";
import { IdleDetectionService } from "../../services/idle-detection.service";
import { IpcService } from "../../services/ipc.service";
import { DropletRegistryService } from "../../droplets/droplet-registry.service";
import { PageHeaderComponent } from "../../components/common/page-header.component";
import { DialogComponent } from "../../components/common/dialog.component";
import { RouterLink } from "@angular/router";
import { MarketplaceIconComponent } from "../marketplace/marketplace-icon.component";
import type { JiraConnection, DisplayInfo } from "../../../types";

@Component({
  selector: "app-settings",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeaderComponent, DialogComponent, RouterLink, MarketplaceIconComponent],
  host: { class: "block w-full" },
  template: `
    <app-page-header title="Settings" subtitle="Configure your application preferences" />

    @if (settingsService.saveError(); as saveError) {
      <div class="mb-6 flex items-center justify-between gap-4 rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive shadow-sm">
        <div class="flex items-center gap-2">
          <svg class="size-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
          </svg>
          <span>{{ saveError }}</span>
        </div>
        <button
          class="text-destructive/60 hover:text-destructive transition-all cursor-pointer"
          (click)="settingsService.saveError.set(null)"
          aria-label="Dismiss settings error"
        >
          <svg class="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
    }

    <div class="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div class="flex min-w-0 flex-col gap-6">
      <!-- Compact marketplace entry point -->
      <section
        class="relative overflow-hidden rounded-2xl border border-primary/25 bg-card/70 p-4 shadow-md transition-all duration-300"
      >
        <div
          class="pointer-events-none absolute inset-0"
          style="background:
            radial-gradient(90% 140% at 100% 0%, hsl(var(--primary) / 0.10), transparent 62%)
          "
        ></div>

        <div class="relative flex flex-col gap-4 sm:flex-row sm:items-start">
          <span
            class="grid size-10 shrink-0 place-items-center rounded-xl border border-primary/20 bg-primary/10 text-primary"
          >
            <app-mp-icon name="store" class="size-5" />
          </span>
          <div class="min-w-0 flex-1">
            <div class="text-[8px] font-bold uppercase tracking-[0.14em] text-primary">
              Marketplace
            </div>
            <h2 class="mt-0.5 text-base font-semibold tracking-[-0.015em] text-foreground">
              Make the notch yours
            </h2>
            <p class="mt-1 text-[10px] leading-relaxed text-muted-foreground">
              Add-ons and accents for the notch. Install what you want, keep the rest out of the way.
            </p>
          </div>
          <a
            routerLink="/marketplace"
            class="inline-flex h-8 shrink-0 items-center gap-1.5 self-start rounded-lg bg-primary px-3 text-[10px] font-bold text-primary-foreground shadow-md shadow-primary/25 transition-all hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card"
          >
            Open marketplace
            <app-mp-icon name="arrow-up-right" class="size-2.5" />
          </a>
        </div>

        <div class="relative my-2.5 h-px bg-border/40"></div>

        <div class="relative flex flex-col gap-3 sm:flex-row sm:items-center">
          <span
            class="relative grid size-8 shrink-0 place-items-center rounded-full"
            [style.background]="
              'conic-gradient(from -90deg, hsl(var(--primary)) 0 51%, hsl(var(--border) / 0.55) 51% 100%)'
            "
          >
            <span class="absolute inset-1 rounded-full bg-card"></span>
            <span class="relative z-10 font-mono text-[6.5px] font-semibold text-foreground">12:42</span>
          </span>
          <div class="min-w-0">
            <div class="text-[6.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
              Featured add-on
            </div>
            <div class="mt-0.5 text-[11px] font-semibold text-foreground">
              {{ featuredDroplet().name }}
            </div>
            <div class="truncate text-[9px] text-muted-foreground">
              {{ featuredDroplet().tagline }}
            </div>
          </div>
          <div
            class="flex flex-wrap items-center gap-1.5 text-[8.5px] text-muted-foreground sm:ml-auto sm:flex-nowrap"
          >
            <span
              class="inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-border/65 bg-card/50 px-1 font-mono text-[8px] font-semibold text-foreground"
            >{{ registry.installedCount() }}</span>
            <span>add-ons installed</span>
            <span class="size-0.75 rounded-full bg-muted-foreground/40"></span>
            <span class="whitespace-nowrap">Timer built in</span>
          </div>
        </div>
      </section>

      <section
        class="rounded-2xl border border-border/40 bg-card/65 p-6 shadow-md transition-all duration-300"
      >
        <header class="mb-5 border-b border-border/20 pb-4">
          <h2 class="text-sm font-bold text-foreground/90">Appearance</h2>
          <p class="mt-1 text-xs leading-relaxed text-muted-foreground">
            Theme, timer display and notch behaviour.
          </p>
        </header>

        <div class="space-y-5">
          <!-- Theme toggle -->
          <div
            class="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div>
              <p class="text-sm font-semibold text-foreground/95">Theme</p>
              <p class="text-xs text-muted-foreground mt-0.5">
                Current selection: {{ settings().themePreference }}
              </p>
            </div>
            <div
              class="flex items-center gap-1 rounded-xl border border-border/40 bg-background/50 p-1 self-start sm:self-auto select-none"
            >
              @for (opt of themeOptions; track opt.value) {
                <button
                  class="rounded-lg px-3 py-1.5 text-xs font-bold transition-all duration-300 cursor-pointer"
                  [class]="
                    settings().themePreference === opt.value
                      ? 'bg-primary text-primary-foreground shadow-md shadow-primary/25'
                      : 'text-muted-foreground hover:text-foreground hover:bg-secondary/40'
                  "
                  (click)="setTheme(opt.value)"
                >
                  {{ opt.label }}
                </button>
              }
            </div>
          </div>          <!-- Timer mode -->
          <div
            class="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div>
              <p class="text-sm font-semibold text-foreground/95">Timer Mode</p>
              <p class="text-xs text-muted-foreground mt-0.5">
                Choose the display style of the active timer
              </p>
            </div>
            <div
              class="flex items-center gap-1 rounded-xl border border-border/40 bg-background/50 p-1 self-start sm:self-auto select-none"
            >
              @for (mode of timerModeOptions; track mode.value) {
                <button
                  class="rounded-lg px-3 py-1.5 text-xs font-bold transition-all duration-300 cursor-pointer"
                  [class]="settings().timerMode === mode.value
                    ? 'bg-primary text-primary-foreground shadow-md shadow-primary/25'
                    : 'text-muted-foreground hover:text-foreground hover:bg-secondary/40'"
                  (click)="setTimerMode(mode.value)"
                >
                  {{ mode.label }}
                </button>
              }
            </div>
          </div>

          <!-- Notch auto-hide -->
          <div
            class="flex items-center justify-between gap-3 transition-opacity"
            [class.opacity-60]="!isNotchMode()"
          >
            <div>
              <p class="text-sm font-semibold text-foreground/95">
                Auto-hide Notch
                <span class="ml-2 inline-flex items-center rounded-md bg-primary/10 px-2 py-0.5 text-[9px] font-bold text-primary border border-primary/20">Notch only</span>
              </p>
              <p class="text-xs text-muted-foreground mt-0.5">
                Tuck the notch out of the way; it slides down when your mouse approaches the top of the screen.
              </p>
            </div>
            <button
              role="switch"
              [attr.aria-checked]="settings().autoHideNotch"
              [disabled]="!isNotchMode()"
              (click)="toggleAutoHideNotch()"
              class="relative inline-flex h-6.5 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-300 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-background disabled:cursor-not-allowed"
              [class]="settings().autoHideNotch ? 'bg-primary' : 'bg-border/60'"
              [class.opacity-50]="!isNotchMode()"
              [title]="isNotchMode() ? 'Toggle auto-hide for the notch' : 'Switch Timer Mode to Notch to use this'"
            >
              <span
                class="pointer-events-none inline-block size-5.5 rounded-full bg-white shadow-md ring-0 transition-transform duration-300"
                [class]="settings().autoHideNotch ? 'translate-x-4.5' : 'translate-x-0'"
              ></span>
            </button>
          </div>

          <!-- Notch display screen -->
          <div
            class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-opacity"
            [class.opacity-60]="!isNotchMode()"
          >
            <div>
              <p class="text-sm font-semibold text-foreground/95">
                Notch screen
                <span class="ml-2 inline-flex items-center rounded-md bg-primary/10 px-2 py-0.5 text-[9px] font-bold text-primary border border-primary/20">Notch only</span>
              </p>
              <p class="text-xs text-muted-foreground mt-0.5">
                Choose which monitor the notch appears on when using multiple screens.
              </p>
            </div>
            <select
              [value]="notchDisplayValue()"
              [disabled]="!isNotchMode()"
              (change)="setNotchDisplay($any($event.target).value)"
              class="w-full sm:w-56 rounded-xl border border-border/40 bg-background/50 px-3 py-2 text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all duration-300 shadow-inner cursor-pointer self-start sm:self-auto disabled:cursor-not-allowed disabled:opacity-50"
              [title]="isNotchMode() ? 'Choose the notch display' : 'Switch Timer Mode to Notch to use this'"
            >
              <option value="">Auto (current screen)</option>
              @for (display of displays(); track display.id) {
                <option [value]="display.id">
                  {{ display.label }}{{ display.isPrimary ? " (primary)" : "" }} · {{ display.bounds.width }}×{{ display.bounds.height }}
                </option>
              }
            </select>
          </div>
        </div>
      </section>

      <section
        class="rounded-2xl border border-border/40 bg-card/65 p-6 shadow-md transition-all duration-300"
      >
        <header class="mb-5 border-b border-border/20 pb-4">
          <h2 class="text-sm font-bold text-foreground/90">Tracking</h2>
          <p class="mt-1 text-xs leading-relaxed text-muted-foreground">
            How time is rounded, how much you aim to log, and when idle time is caught.
          </p>
        </header>

        <div class="space-y-5">
          <!-- Daily goal -->
          <div
            class="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div>
              <p class="text-sm font-semibold text-foreground/95">
                Daily goal
              </p>
              <p class="text-xs text-muted-foreground mt-0.5">
                Target tracked hours per workday. Drives the dashboard progress
                and week bars.
              </p>
            </div>
            <div class="flex items-center gap-2 self-start sm:self-auto">
              <input
                type="number"
                min="1"
                max="24"
                step="0.5"
                [value]="settings().dailyGoalHours"
                (input)="
                  setDailyGoalHours($any($event.target).valueAsNumber ?? 8)
                "
                class="w-20 rounded-xl border border-border/40 bg-background/50 px-3 py-2 text-sm font-bold text-foreground text-center focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all duration-300 shadow-inner"
              />
              <span class="text-xs font-semibold text-muted-foreground">h</span>
            </div>
          </div>

          <!-- Round to 15m -->
          <div
            class="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div>
              <p class="text-sm font-semibold text-foreground/95">
                Round to 15 minutes
              </p>
              <p class="text-xs text-muted-foreground mt-0.5">
                Round time entries up to the nearest 15-minute interval
              </p>
            </div>
            <button
              role="switch"
              [attr.aria-checked]="settings().roundTo15Min"
              (click)="toggleRounding()"
              class="relative inline-flex h-6.5 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-300 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-background"
              [class]="settings().roundTo15Min ? 'bg-primary' : 'bg-border/60'"
            >
              <span
                class="pointer-events-none inline-block size-5.5 rounded-full bg-white shadow-md ring-0 transition-transform duration-300"
                [class]="
                  settings().roundTo15Min ? 'translate-x-4.5' : 'translate-x-0'
                "
              ></span>
            </button>
          </div>

          <!-- Idle threshold -->
          <div>
            <div class="flex items-center justify-between gap-3">
              <div>
                <p class="text-sm font-semibold text-foreground/95">
                  Idle threshold
                </p>
                <p class="text-xs text-muted-foreground mt-0.5">
                  After this much inactivity you're asked to keep or discard the idle time.
                </p>
              </div>
              <span
                class="shrink-0 rounded-lg border border-border/20 bg-secondary/80 px-2 py-0.5 text-xs font-bold text-foreground tabular-nums"
              >
                {{ settings().idleThresholdMinutes < 1 ? "Off" : settings().idleThresholdMinutes + " min" }}
              </span>
            </div>
            <div class="mt-3 space-y-1.5">
              <input
                type="range"
                min="0"
                max="30"
                step="1"
                [value]="settings().idleThresholdMinutes"
                (input)="setIdleThreshold($any($event.target).valueAsNumber ?? 0)"
                class="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-secondary/80 accent-primary"
                aria-label="Idle threshold in minutes"
              />
              <div class="flex justify-between text-[10px] font-bold text-muted-foreground">
                <span>Off</span>
                <span>30 min</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        class="rounded-2xl border border-border/40 bg-card/65 p-6 shadow-md transition-all duration-300"
      >
        <header
          class="mb-5 flex flex-col gap-3 border-b border-border/20 pb-4 sm:flex-row sm:items-start sm:justify-between"
        >
          <div>
            <h2 class="text-sm font-bold text-foreground/90">Jira Integration</h2>
            <p class="mt-1 text-xs leading-relaxed text-muted-foreground">
              Manage connections to Atlassian Jira Cloud
            </p>
          </div>
          <button
            class="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground transition-all duration-300 hover:bg-primary/95 shadow-md shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] cursor-pointer self-start sm:self-auto"
            (click)="toggleConnectionForm()"
          >
            @if (showConnectionForm()) {
              Cancel
            } @else {
              <svg
                class="size-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                stroke-width="2.5"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M12 4v16m8-8H4"
                />
              </svg>
              Connect Jira
            }
          </button>
        </header>

        <!-- Connection form -->
        @if (showConnectionForm()) {
          <div
            class="mb-5 rounded-2xl border border-border/60 bg-muted/20 p-5 space-y-4 shadow-inner"
          >
            <h3 class="text-sm font-bold text-foreground/95">
              {{ editingConnectionId() ? "Edit Connection" : "New Connection" }}
            </h3>

            <!-- Auth Type Select -->
            <div>
              <label
                class="mb-2 block text-xs font-bold text-muted-foreground"
                >Authentication Method</label
              >
              <div
                class="grid grid-cols-2 gap-1 rounded-xl bg-secondary/50 border border-border/20 p-1 select-none"
              >
                <button
                  type="button"
                  class="rounded-lg py-2 text-xs font-bold transition-all duration-300 cursor-pointer"
                  [class]="
                    formAuthType() === 'api-key'
                      ? 'bg-card text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  "
                  (click)="formAuthType.set('api-key')"
                >
                  API Key
                </button>
                <button
                  type="button"
                  class="rounded-lg py-2 text-xs font-bold transition-all duration-300 cursor-pointer"
                  [class]="
                    formAuthType() === 'oauth'
                      ? 'bg-card text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  "
                  (click)="formAuthType.set('oauth')"
                >
                  OAuth 2.0 (PKCE)
                </button>
              </div>
            </div>

            <!-- Common Fields -->
            <div>
              <label
                class="mb-2 block text-xs font-bold text-muted-foreground"
                >Connection Name</label
              >
              <input
                type="text"
                [value]="formName()"
                (input)="formName.set($any($event.target).value)"
                placeholder="My Company Jira"
                class="w-full rounded-xl border border-border/40 bg-background/50 px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all duration-300 shadow-inner"
              />
            </div>

            <!-- API Key Fields -->
            @if (formAuthType() === "api-key") {
              <div>
                <label
                  class="mb-2 block text-xs font-bold text-muted-foreground"
                  >Domain *</label
                >
                <input
                  type="text"
                  [value]="formDomain()"
                  (input)="formDomain.set($any($event.target).value)"
                  placeholder="your-domain.atlassian.net"
                  class="w-full rounded-xl border border-border/40 bg-background/50 px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all duration-300 shadow-inner"
                />
              </div>

              <div>
                <label
                  class="mb-2 block text-xs font-bold text-muted-foreground"
                  >Email</label
                >
                <input
                  type="email"
                  [value]="formEmail()"
                  (input)="formEmail.set($any($event.target).value)"
                  placeholder="you@example.com"
                  class="w-full rounded-xl border border-border/40 bg-background/50 px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all duration-300 shadow-inner"
                />
              </div>

              <div>
                <label
                  class="mb-2 block text-xs font-bold text-muted-foreground"
                  >API Token</label
                >
                <input
                  type="password"
                  [value]="formApiToken()"
                  (input)="formApiToken.set($any($event.target).value)"
                  placeholder="Your Jira API token"
                  class="w-full rounded-xl border border-border/40 bg-background/50 px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all duration-300 shadow-inner"
                />
                <p
                  class="mt-1.5 text-[10px] font-semibold text-muted-foreground"
                >
                  Generate from
                  <a
                    href="https://id.atlassian.com/manage-profile/security/api-tokens"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="text-primary hover:underline"
                  >
                    Atlassian API Tokens
                  </a>
                </p>
              </div>
            } @else {
              <!-- OAuth Fields -->
              <div class="space-y-4">
                <div class="flex items-center gap-3">
                  <button
                    type="button"
                    class="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground transition-all duration-300 hover:bg-primary/95 disabled:opacity-40 shadow-md shadow-primary/10 active:scale-[0.98] cursor-pointer"
                    [disabled]="testingConnection()"
                    (click)="startJiraOAuth()"
                  >
                    @if (testingConnection() && oauthResources().length === 0) {
                      <div
                        class="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
                        role="status"
                      ></div>
                    }
                    Authorize with Jira
                  </button>
                  @if (oauthAccessToken()) {
                    <span
                      class="text-xs text-green-600 font-bold flex items-center gap-1"
                    >
                      <svg
                        class="size-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        stroke-width="2.5"
                      >
                        <path
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                        />
                      </svg>
                      Authorized
                    </span>
                  }
                </div>

                @if (oauthResources().length > 0) {
                  <div>
                    <label
                      class="mb-2 block text-xs font-bold text-muted-foreground"
                      >Select Jira Site *</label
                    >
                    <select
                      [value]="selectedOauthResourceId()"
                      (change)="
                        onOauthResourceChange($any($event.target).value)
                      "
                      class="w-full rounded-xl border border-border/40 bg-background/50 px-4 py-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all duration-300 shadow-inner cursor-pointer"
                    >
                      <option value="" disabled>-- Select a site --</option>
                      @for (res of oauthResources(); track res.id) {
                        <option [value]="res.id">
                          {{ res.name }} ({{ res.url }})
                        </option>
                      }
                    </select>
                  </div>
                }
              </div>
            }

            <div class="flex items-center gap-2">
              <label
                class="flex items-center gap-2.5 cursor-pointer select-none"
              >
                <input
                  type="checkbox"
                  [checked]="formIsDefault()"
                  (change)="formIsDefault.set(!formIsDefault())"
                  class="size-4 rounded-md border-border/50 bg-background/50 text-primary focus:ring-primary cursor-pointer"
                />
                <span class="text-xs font-bold text-foreground/80"
                  >Set as default connection</span
                >
              </label>
            </div>

            <div class="flex items-center gap-2.5 pt-2">
              <button
                class="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-primary-foreground transition-all duration-300 hover:bg-primary/95 disabled:opacity-40 shadow-md shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                [disabled]="!isFormValid() || savingConnection()"
                (click)="saveConnection()"
              >
                @if (savingConnection()) {
                  <div
                    class="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
                    role="status"
                  ></div>
                }
                {{ editingConnectionId() ? "Update" : "Save Connection" }}
              </button>

              @if (formAuthType() === "api-key" && formDomain().trim()) {
                <button
                  class="inline-flex items-center justify-center gap-2 rounded-xl border border-border/50 bg-secondary/35 px-5 py-2.5 text-xs font-bold text-foreground/90 transition-all duration-200 hover:bg-secondary/75 disabled:opacity-40 cursor-pointer"
                  [disabled]="testingConnection()"
                  (click)="testConnection()"
                >
                  @if (testingConnection()) {
                    <div
                      class="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
                      role="status"
                    ></div>
                  }
                  Test Connection
                </button>
              }
            </div>

            @if (connectionTestResult()) {
              <div
                [class]="
                  connectionTestResult()?.success
                    ? 'rounded-xl p-3.5 text-xs font-semibold bg-green-500/10 text-green-600 border border-green-500/25'
                    : 'rounded-xl p-3.5 text-xs font-semibold bg-destructive/10 text-destructive border border-destructive/25'
                "
              >
                {{
                  connectionTestResult()?.message ??
                    connectionTestResult()?.error
                }}
              </div>
            }
          </div>
        }

        <!-- Connections list -->
        @if (connections().length === 0) {
          <div
            class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/40 py-10 text-center select-none"
          >
            <svg
              class="mb-3 size-10 text-muted-foreground"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="1.5"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
              />
            </svg>
            <p class="text-sm font-bold text-foreground/90">
              No Jira connections yet
            </p>
            <p
              class="text-xs text-muted-foreground mt-1 px-6 max-w-sm leading-relaxed"
            >
              Add a connection above to sync your issues and time tracking
              worklogs
            </p>
          </div>
        } @else {
          <div class="space-y-2.5">
            @for (conn of connections(); track conn.id) {
              <div
                class="flex items-center gap-3 rounded-2xl border border-border/30 bg-muted/10 px-4.5 py-4 transition-all duration-300 hover:bg-muted/20"
              >
                <div class="flex-1 min-w-0">
                  <div class="flex items-center gap-2">
                    <span
                      class="text-sm font-bold text-foreground/95 truncate"
                      >{{ conn.name || conn.domain }}</span
                    >
                    @if (conn.isDefault) {
                      <span
                        class="rounded-md bg-primary/10 px-2 py-0.5 text-[9px] font-bold text-primary border border-primary/20"
                        >Default</span
                      >
                    }
                  </div>
                  <p class="text-xs text-muted-foreground truncate mt-1">
                    @if (conn.authType === "oauth") {
                      OAuth 2.0 · Site ID: {{ conn.domain }}
                    } @else {
                      API Key · {{ conn.domain }}
                    }
                  </p>
                </div>
                <div class="flex items-center gap-1.5 select-none z-10">
                  <button
                    class="flex size-8 items-center justify-center rounded-xl text-muted-foreground transition-all duration-200 hover:bg-secondary hover:text-foreground active:scale-90 cursor-pointer"
                    title="Edit"
                    (click)="editConnection(conn)"
                  >
                    <svg
                      class="size-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      stroke-width="2"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                      />
                    </svg>
                  </button>
                  <button
                    class="flex size-8 items-center justify-center rounded-xl text-muted-foreground transition-all duration-200 hover:bg-red-500/20 hover:text-red-500 active:scale-90 cursor-pointer"
                    title="Delete"
                    (click)="requestDeleteConnection(conn.id)"
                  >
                    <svg
                      class="size-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      stroke-width="2"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                      />
                    </svg>
                  </button>
                </div>
              </div>
            }
          </div>
        }
      </section>

      </div>

      <div class="flex min-w-0 flex-col gap-6">
      <section class="rounded-2xl border border-border/40 bg-card/65 p-6 shadow-md">
        <header class="mb-5 border-b border-border/20 pb-4">
          <h2 class="text-sm font-bold text-foreground/90">Agent MCP</h2>
          <p class="mt-1 text-xs leading-relaxed text-muted-foreground">
            Your agent can manage projects and tasks, move or split tracked time, merge entries, control the timer and search Jira. ChronoFlow must be running when the agent connects.
          </p>
        </header>
        <div class="flex flex-wrap items-end gap-3">
          <label class="flex flex-col gap-1 text-xs font-semibold text-foreground">
            Agent
            <select class="rounded-lg border border-border/60 bg-background px-3 py-2 text-sm" [value]="mcpAgent()" (change)="mcpAgent.set($any($event.target).value); mcpMessage.set('')">
              <option value="codex">Codex</option>
              <option value="claude">Claude</option>
              <option value="agy">AGY (Antigravity)</option>
              <option value="opencode">OpenCode</option>
            </select>
          </label>
          <button class="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50" [disabled]="mcpInstalling() || !ipcAvailable()" (click)="installMcp()">
            {{ mcpInstalling() ? 'Installing…' : 'Install MCP' }}
          </button>
        </div>
        @if (mcpMessage()) {
          <p class="mt-3 text-xs text-muted-foreground" role="status">{{ mcpMessage() }}</p>
        }
      </section>

      <section
        class="rounded-2xl border border-border/40 bg-card/65 p-6 shadow-md transition-all duration-300"
      >
        <header class="mb-5 border-b border-border/20 pb-4">
          <h2 class="text-sm font-bold text-foreground/90">Vacation</h2>
          <p class="mt-1 text-xs leading-relaxed text-muted-foreground">
            Defaults applied when logging vacation on a Jira verlof ticket from
            <span class="text-foreground/80 font-semibold">/vacation</span>.
          </p>
        </header>

        <div class="space-y-5">
          <!-- Default hours per workday -->
          <div class="space-y-2.5">
            <div>
              <p class="text-sm font-semibold text-foreground/95">
                Hours per workday
              </p>
              <p class="text-xs text-muted-foreground mt-0.5">
                Standard is 8h. Use 0.5 increments for part-time schedules.
              </p>
            </div>
            <div class="flex items-center gap-2">
              <input
                type="number"
                min="0"
                max="24"
                step="0.5"
                [value]="settings().defaultVacationHours"
                (input)="
                  setDefaultVacationHours(
                    $any($event.target).valueAsNumber ?? 0
                  )
                "
                class="w-20 rounded-xl border border-border/40 bg-background/50 px-3 py-2 text-sm font-bold text-foreground text-center focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all duration-300 shadow-inner"
              />
              <span class="text-xs font-semibold text-muted-foreground">h</span>
            </div>
          </div>

          <!-- Default verlof issue key -->
          <div class="space-y-2.5 border-t border-border/20 pt-4">
            <div>
              <p class="text-sm font-semibold text-foreground/95">
                Default verlof ticket
              </p>
              <p class="text-xs text-muted-foreground mt-0.5">
                Jira key to pre-select on <span class="font-semibold">/vacation</span>&mdash;e.g.
                <span class="font-mono text-primary/90">VERL-12</span>. Leave blank to pick each time.
              </p>
            </div>
            <input
              type="text"
              [value]="settings().defaultVacationIssueKey ?? ''"
              (input)="setDefaultVacationIssueKey($any($event.target).value)"
              placeholder="e.g. VERL-12"
              class="w-full max-w-40 rounded-xl border border-border/40 bg-background/50 px-3 py-2 text-sm font-mono font-bold text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all duration-300 shadow-inner"
            />
          </div>
        </div>
      </section>

      <section
        class="rounded-2xl border border-border/40 bg-card/65 p-6 shadow-md transition-all duration-300"
      >
        <header class="mb-5 border-b border-border/20 pb-4">
          <h2 class="text-sm font-bold text-foreground/90">Updates</h2>
          <p class="mt-1 text-xs leading-relaxed text-muted-foreground">
            Keep ChronoFlow up to date.
          </p>
        </header>

        <div class="space-y-4">
          <!-- Auto-update toggle -->
          <div class="flex items-center justify-between">
            <div>
              <p class="text-sm font-semibold text-foreground/95">
                Auto-check for updates
              </p>
              <p class="text-xs text-muted-foreground mt-0.5">
                Automatically check for new versions on startup
              </p>
            </div>
            <button
              role="switch"
              [attr.aria-checked]="settings().autoUpdate"
              (click)="toggleAutoUpdate()"
              class="relative inline-flex h-6.5 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-300 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-background"
              [class]="settings().autoUpdate ? 'bg-primary' : 'bg-border/60'"
            >
              <span
                class="pointer-events-none inline-block size-5.5 rounded-full bg-white shadow-md ring-0 transition-transform duration-300"
                [class]="
                  settings().autoUpdate ? 'translate-x-4.5' : 'translate-x-0'
                "
              ></span>
            </button>
          </div>

          <!-- Manual update check -->
          <div
            class="flex flex-col gap-3 border-t border-border/20 pt-4"
          >
            <div>
              <p class="text-sm font-semibold text-foreground/95">
                Check for updates
              </p>
              <p class="text-xs text-muted-foreground mt-0.5">
                Look for a new version right now instead of waiting for the next
                startup check.
              </p>
            </div>
            <button
              class="inline-flex items-center justify-center gap-2 self-start whitespace-nowrap rounded-xl border border-border/50 bg-secondary/35 px-4 py-2.5 text-xs font-bold text-foreground/90 transition-all duration-200 hover:bg-secondary/75 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
              [disabled]="checkingForUpdates() || !ipcAvailable()"
              (click)="checkForUpdates()"
            >
              @if (checkingForUpdates()) {
                <div
                  class="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
                  role="status"
                ></div>
              }
              {{ checkingForUpdates() ? "Checking..." : "Check for updates" }}
            </button>
          </div>

          @if (updateCheckStatus(); as status) {
            <div
              class="rounded-xl border px-4 py-3 text-xs font-semibold"
              [class]="
                status.tone === 'success'
                  ? 'border-green-500/25 bg-green-500/10 text-green-700 dark:text-green-300'
                  : status.tone === 'error'
                    ? 'border-destructive/25 bg-destructive/10 text-destructive'
                    : 'border-border/40 bg-secondary/35 text-muted-foreground'
              "
            >
              {{ status.message }}
            </div>
          }

          <!-- Update status -->
          @if (updateService.updateAvailable(); as update) {
            <div class="rounded-xl bg-primary/10 p-4 border border-primary/20">
              <p class="text-sm font-bold text-foreground/95">
                Update available: v{{ update.version }}
              </p>
              @if (update.releaseNotes) {
                <p
                  class="mt-1 text-xs text-muted-foreground leading-relaxed"
                >
                  {{ update.releaseNotes }}
                </p>
              }
            </div>
          }

          @if (updateService.updateDownloaded(); as update) {
            <div
              class="rounded-xl bg-green-500/10 p-4 border border-green-500/20"
            >
              <p class="text-sm font-bold text-green-700 dark:text-green-300">
                Update v{{ update.version }} downloaded
              </p>
              <button
                class="mt-2.5 text-xs font-bold text-primary transition-colors hover:text-primary/80 cursor-pointer"
                (click)="updateService.quitAndInstall()"
              >
                Restart & Install
              </button>
            </div>
          }
        </div>
      </section>

      <section
        class="rounded-2xl border border-border/40 bg-card/65 p-6 shadow-md transition-all duration-300"
      >
        <header class="mb-5 border-b border-border/20 pb-4">
          <h2 class="text-sm font-bold text-foreground/90">About</h2>
          <p class="mt-1 text-xs leading-relaxed text-muted-foreground">
            Build and runtime details.
          </p>
        </header>

        <div class="space-y-3.5 text-sm select-none">
          <div
            class="flex items-center justify-between border-b border-border/20 pb-2"
          >
            <span class="text-xs font-semibold text-muted-foreground"
              >Version</span
            >
            <span class="text-xs font-bold text-foreground/95">{{
              appVersion() || "-"
            }}</span>
          </div>
          <div
            class="flex items-center justify-between border-b border-border/20 pb-2"
          >
            <span class="text-xs font-semibold text-muted-foreground"
              >Runtime</span
            >
            <span class="text-xs font-bold text-foreground/95">
              {{ ipcAvailable() ? "Electron" : "Browser" }}
            </span>
          </div>
          @if (jiraService.isConnected()) {
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold text-muted-foreground"
                >Jira Connections</span
              >
              <span class="text-xs font-bold text-foreground/95">{{
                connections().length
              }}</span>
            </div>
          }
        </div>
      </section>

      </div>
    </div>

    <app-dialog
      [isOpen]="pendingConnectionId() !== null"
      title="Delete Jira connection?"
      cancelLabel="Cancel"
      confirmLabel="Delete connection"
      (close)="cancelDeleteConnection()"
      (confirm)="confirmDeleteConnection()"
    >
      <div class="space-y-3">
        <p class="leading-relaxed text-foreground/90">
          This removes
          <span class="font-bold text-foreground">{{ pendingConnectionName() }}</span>
          from ChronoFlow and stops syncing with that Jira site. Existing local
          time entries are kept.
        </p>
        <div
          class="rounded-xl border border-destructive/25 bg-destructive/10 px-3.5 py-3 text-xs font-semibold text-destructive"
        >
          This action cannot be undone.
        </div>
      </div>
    </app-dialog>
  `,
})
export class SettingsComponent {
  readonly mcpAgent = signal('codex');
  readonly mcpInstalling = signal(false);
  readonly mcpMessage = signal('');

  async installMcp(): Promise<void> {
    this.mcpInstalling.set(true);
    this.mcpMessage.set('');
    try {
      const result = await window.electronAPI!.mcp.install(this.mcpAgent());
      this.mcpMessage.set(result.success
        ? `Installed in ${result.path}. Restart your agent to connect.`
        : `Installation failed: ${result.error}`);
    } catch (error) {
      this.mcpMessage.set(`Installation failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      this.mcpInstalling.set(false);
    }
  }

  readonly settingsService = inject(SettingsService);
  readonly jiraService = inject(JiraService);
  readonly updateService = inject(UpdateService);
  readonly ipcService = inject(IpcService);
  readonly registry = inject(DropletRegistryService);

  /** Curated highlight shown on the compact marketplace card. */
  readonly featuredDroplet = computed(
    () => this.registry.all.find((droplet) => droplet.featured) ?? this.registry.all[0],
  );

  // Connected displays, used by the "Notch screen" picker.
  readonly displays = signal<DisplayInfo[]>([]);
  readonly notchDisplayValue = computed(() => {
    const id = this.settings().notchDisplayId;
    if (id !== null && this.displays().some((d) => d.id === id)) return id;
    return "";
  });

  // Installed app version, loaded from the main process (About section).
  readonly appVersion = signal("");

  constructor() {
    void this.loadDisplays();
    void this.loadAppVersion();
  }

  readonly settings = this.settingsService.settings;
  readonly connections = this.jiraService.connections;

  readonly isNotchMode = computed(() => this.settings().timerMode === "notch");

  // Delete-connection confirmation dialog.
  readonly pendingConnectionId = signal<string | null>(null);
  readonly pendingConnectionName = computed(() => {
    const id = this.pendingConnectionId();
    const conn = id ? this.connections().find((c) => c.id === id) : null;
    return conn?.name || conn?.domain || "this connection";
  });

  // Manual update check status (the update banner is driven by UpdateService).
  readonly checkingForUpdates = signal(false);
  readonly updateCheckStatus = signal<{
    message: string;
    tone: "info" | "success" | "error";
  } | null>(null);

  readonly ipcAvailable = computed(() => !!(window as any).electronAPI);

  readonly themeOptions = [
    { value: "light" as const, label: "Light" },
    { value: "dark" as const, label: "Dark" },
    { value: "system" as const, label: "System" },
  ];

  readonly timerModeOptions = [
    { value: "draggable" as const, label: "Draggable" },
    { value: "notch" as const, label: "Notch" },
  ];

  // ── Connection Form State ──

  showConnectionForm = signal(false);
  editingConnectionId = signal<string | null>(null);
  formAuthType = signal<"api-key" | "oauth">("api-key");
  formName = signal("");
  formDomain = signal("");
  formEmail = signal("");
  formApiToken = signal("");
  formIsDefault = signal(false);
  savingConnection = signal(false);
  testingConnection = signal(false);
  connectionTestResult = signal<{
    success: boolean;
    message?: string;
    error?: string;
  } | null>(null);

  // OAuth Site State
  oauthResources = signal<any[]>([]);
  selectedOauthResourceId = signal<string>("");
  oauthAccessToken = signal("");
  oauthRefreshToken = signal("");
  oauthExpiresAt = signal<number | null>(null);

  // ── Theme ──

  setTheme(value: "light" | "dark" | "system"): void {
    this.settingsService.update({ themePreference: value });
  }

  setTimerMode(value: TimerMode): void {
    this.settingsService.update({ timerMode: value });
  }


  toggleAutoHideNotch(): void {
    if (!this.isNotchMode()) return;
    this.settingsService.update({ autoHideNotch: !this.settings().autoHideNotch });
  }

  async loadDisplays(): Promise<void> {
    try {
      this.displays.set(await this.ipcService.getDisplays());
    } catch (err) {
      console.error("Failed to load displays", err);
    }
  }

  async loadAppVersion(): Promise<void> {
    try {
      this.appVersion.set(await this.ipcService.getAppVersion());
    } catch (err) {
      console.error("Failed to load app version", err);
    }
  }

  setNotchDisplay(value: string): void {
    if (!this.isNotchMode()) return;
    const parsed = value === "" ? null : Number(value);
    this.settingsService.update({
      notchDisplayId:
        parsed === null || Number.isNaN(parsed) ? null : parsed,
    });
  }

  setIdleThreshold(minutes: number): void {
    this.settingsService.update({ idleThresholdMinutes: minutes });
  }

  toggleRounding(): void {
    this.settingsService.update({ roundTo15Min: !this.settings().roundTo15Min });
  }

  toggleAutoUpdate(): void {
    this.settingsService.update({ autoUpdate: !this.settings().autoUpdate });
  }

  async checkForUpdates(): Promise<void> {
    if (!this.ipcAvailable() || this.checkingForUpdates()) return;
    this.checkingForUpdates.set(true);
    this.updateCheckStatus.set({
      message: "Checking for updates...",
      tone: "info",
    });
    try {
      await this.updateService.checkForUpdates();
      const available =
        this.updateService.updateAvailable() ??
        this.updateService.updateDownloaded();
      this.updateCheckStatus.set(
        available
          ? {
              message: `Update available: v${available.version}.`,
              tone: "success",
            }
          : {
              message: "No updates available — you're on the latest version.",
              tone: "success",
            },
      );
    } catch (err) {
      console.error("Failed to check for updates", err);
      this.updateCheckStatus.set({
        message: "Could not check for updates. Try again later.",
        tone: "error",
      });
    } finally {
      this.checkingForUpdates.set(false);
    }
  }

  setDailyGoalHours(hours: number): void {
    if (!Number.isFinite(hours)) return;
    this.settingsService.update({
      dailyGoalHours: Math.min(24, Math.max(1, Math.round(hours * 2) / 2)),
    });
  }

  setDefaultVacationHours(hours: number): void {
    if (!Number.isFinite(hours) || hours < 0) return;
    this.settingsService.update({
      defaultVacationHours: Math.min(24, Math.round(hours * 2) / 2),
    });
  }

  setDefaultVacationIssueKey(value: string): void {
    const trimmed = value.trim().toUpperCase();
    this.settingsService.update({
      defaultVacationIssueKey: trimmed ? trimmed : null,
    });
  }

  // ── Connection Form Control ──

  toggleConnectionForm(): void {
    if (this.showConnectionForm()) {
      this.resetConnectionForm();
    } else {
      this.showConnectionForm.set(true);
    }
  }

  isFormValid(): boolean {
    if (this.formAuthType() === "api-key") {
      return !!this.formDomain().trim();
    } else {
      // For OAuth, must have verified resources and selected site ID
      return !!this.oauthAccessToken() && !!this.selectedOauthResourceId();
    }
  }

  // ── Jira Connections ──

  async startJiraOAuth(): Promise<void> {
    const { clientId } = await this.jiraService.getConfig();
    const redirectUri = "chronoflow://oauth-callback";

    this.testingConnection.set(true);
    this.connectionTestResult.set(null);
    this.oauthResources.set([]);
    this.selectedOauthResourceId.set("");

    try {
      // 1. Start OAuth Flow
      const oauthResult = await this.jiraService.startOAuthFlow(
        clientId,
        redirectUri,
      );

      // 2. Exchange Code
      const tokenResult = await this.jiraService.exchangeCode(
        oauthResult.code,
        oauthResult.redirectUri,
        oauthResult.codeVerifier,
        clientId,
        undefined,
      );

      if (!tokenResult.success || !tokenResult.data) {
        throw new Error(
          tokenResult.error || "Failed to exchange authorization code",
        );
      }

      const tokenData = tokenResult.data;
      const accessToken = tokenData.access_token;
      const refreshToken = tokenData.refresh_token;
      const expiresAt = Date.now() + tokenData.expires_in * 1000;

      // 3. Retrieve Sites
      const resourceResult =
        await this.jiraService.getAccessibleResources(accessToken);
      if (
        !resourceResult.success ||
        !resourceResult.resources ||
        resourceResult.resources.length === 0
      ) {
        throw new Error(
          resourceResult.error ||
            "No accessible Jira resources found for this account.",
        );
      }

      this.oauthAccessToken.set(accessToken);
      this.oauthRefreshToken.set(refreshToken);
      this.oauthExpiresAt.set(expiresAt);
      this.oauthResources.set(resourceResult.resources);

      // Auto-select first site
      if (resourceResult.resources.length === 1) {
        this.onOauthResourceChange(resourceResult.resources[0].id);
      }

      // With a single accessible site the connection is fully authorized at
      // this point — save it right away. Requiring an extra "Save Connection"
      // click is a step users routinely miss, leaving them with a connection
      // that seems to "disappear" when they navigate away.
      if (resourceResult.resources.length === 1) {
        const saved = await this.saveConnection();
        if (saved) {
          this.connectionTestResult.set({
            success: true,
            message: "Jira connection added successfully.",
          });
        }
      } else {
        this.connectionTestResult.set({
          success: true,
          message: "Successfully authorized! Select your site and click Save.",
        });
      }
    } catch (err: any) {
      console.error(err);
      this.connectionTestResult.set({
        success: false,
        error: err.message || "OAuth flow failed or timed out",
      });
    } finally {
      this.testingConnection.set(false);
    }
  }

  onOauthResourceChange(resourceId: string): void {
    const resource = this.oauthResources().find((r) => r.id === resourceId);
    if (resource) {
      this.selectedOauthResourceId.set(resourceId);
      this.formDomain.set(resource.id);
      this.formName.set(resource.name);
    }
  }

  async saveConnection(): Promise<boolean> {
    const authType = this.formAuthType();
    const domain = this.formDomain().trim();
    if (!domain) return false;

    this.savingConnection.set(true);
    try {
      const editId = this.editingConnectionId();
      if (editId) {
        await this.jiraService.updateConnection(editId, {
          name: this.formName().trim() || undefined,
          domain,
          authType,
          email:
            authType === "api-key"
              ? this.formEmail().trim() || undefined
              : undefined,
          apiToken:
            authType === "api-key"
              ? this.formApiToken().trim() || undefined
              : undefined,
          accessToken:
            authType === "oauth"
              ? this.oauthAccessToken() || undefined
              : undefined,
          refreshToken:
            authType === "oauth"
              ? this.oauthRefreshToken() || undefined
              : undefined,
          expiresAt: authType === "oauth" ? this.oauthExpiresAt() : null,
          cloudId: authType === "oauth" ? domain : undefined,
          isDefault: this.formIsDefault(),
        });
      } else {
        await this.jiraService.createConnection({
          name: this.formName().trim() || undefined,
          domain,
          authType,
          email:
            authType === "api-key"
              ? this.formEmail().trim() || undefined
              : undefined,
          apiToken:
            authType === "api-key"
              ? this.formApiToken().trim() || undefined
              : undefined,
          accessToken:
            authType === "oauth"
              ? this.oauthAccessToken() || undefined
              : undefined,
          refreshToken:
            authType === "oauth"
              ? this.oauthRefreshToken() || undefined
              : undefined,
          expiresAt: authType === "oauth" ? this.oauthExpiresAt() : null,
          cloudId: authType === "oauth" ? domain : undefined,
          isDefault: this.formIsDefault(),
        });
      }

      this.resetConnectionForm();
      await this.jiraService.loadConnections();
      return true;
    } catch (err) {
      // Surface the real error in the form instead of failing silently —
      // a swallowed failure used to look like the connection "disappeared".
      console.error("Failed to save connection", err);
      this.connectionTestResult.set({
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "Failed to save connection. Check the app logs for details.",
      });
      return false;
    } finally {
      this.savingConnection.set(false);
    }
  }

  async testConnection(): Promise<void> {
    const authType = this.formAuthType();
    const domain = this.formDomain().trim();
    const email = this.formEmail().trim();
    const apiToken = this.formApiToken().trim();
    const accessToken = this.oauthAccessToken();
    const connectionId = this.editingConnectionId() ?? undefined;

    if (!domain) return;

    this.testingConnection.set(true);
    this.connectionTestResult.set(null);

    try {
      const result = await this.jiraService.testConnection({
        connectionId,
        authType,
        domain,
        email,
        apiToken,
        accessToken,
      });
      if (result.success) {
        this.connectionTestResult.set({
          success: true,
          message: `Connection successful for ${result.user?.displayName || "user"} (${result.user?.emailAddress || "no email"})`,
        });
      } else {
        this.connectionTestResult.set(result);
      }
    } catch (err) {
      this.connectionTestResult.set({
        success: false,
        error: "Connection test failed",
      });
    } finally {
      this.testingConnection.set(false);
    }
  }

  editConnection(conn: JiraConnection): void {
    this.editingConnectionId.set(conn.id);
    this.formName.set(conn.name ?? "");
    this.formDomain.set(conn.domain);
    this.formAuthType.set((conn.authType as "api-key" | "oauth") ?? "api-key");
    this.formEmail.set(conn.email ?? "");
    this.formApiToken.set(conn.apiToken ?? "");
    this.oauthAccessToken.set(conn.accessToken ?? "");
    this.oauthRefreshToken.set(conn.refreshToken ?? "");
    this.oauthExpiresAt.set(conn.expiresAt ?? null);
    this.formIsDefault.set(conn.isDefault);

    if (conn.authType === "oauth") {
      // Mock site resource listing if editing an existing connection
      this.oauthResources.set([
        {
          id: conn.domain,
          name: conn.name || "Jira Cloud Site",
          url: "OAuth Connected",
        },
      ]);
      this.selectedOauthResourceId.set(conn.domain);
    }

    this.showConnectionForm.set(true);
  }

  requestDeleteConnection(id: string): void {
    this.pendingConnectionId.set(id);
  }

  cancelDeleteConnection(): void {
    this.pendingConnectionId.set(null);
  }

  async confirmDeleteConnection(): Promise<void> {
    const id = this.pendingConnectionId();
    if (!id) return;
    this.pendingConnectionId.set(null);
    try {
      const deleted = await this.jiraService.deleteConnection(id);
      if (!deleted) {
        console.error("Failed to delete Jira connection");
      }
    } catch (err) {
      console.error("Failed to delete Jira connection", err);
    }
  }

  private resetConnectionForm(): void {
    this.showConnectionForm.set(false);
    this.editingConnectionId.set(null);
    this.formAuthType.set("api-key");
    this.formName.set("");
    this.formDomain.set("");
    this.formEmail.set("");
    this.formApiToken.set("");
    this.formIsDefault.set(false);
    this.connectionTestResult.set(null);
    this.oauthResources.set([]);
    this.selectedOauthResourceId.set("");
    this.oauthAccessToken.set("");
    this.oauthRefreshToken.set("");
    this.oauthExpiresAt.set(null);
  }
}
