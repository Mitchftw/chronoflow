import { Component, ChangeDetectionStrategy, inject, computed, OnInit, OnDestroy } from '@angular/core';
import { TimerService } from '../../services/timer.service';
import { SettingsService } from '../../services/settings.service';
import { DatabaseService } from '../../services/database.service';
import { IpcService } from '../../services/ipc.service';
import { DraggableTimerComponent } from './draggable-timer.component';
import { NotchTimerComponent } from './notch-timer.component';
import { AccentService } from '../../droplets/accent.service';
import { type SearchResult } from '../common/search-bar.component';

@Component({
  selector: 'app-timer-window',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DraggableTimerComponent, NotchTimerComponent],
  host: {
    class: 'flex items-start justify-center w-screen h-screen',
    '[style.background]': '"transparent"',
  },
  template: `
    @if (timerMode() === 'notch') {
      <app-notch-timer
        [isRunning]="timer.isRunning()"
        [issueName]="timer.activeIssue()?.title ?? null"
        [formattedTime]="timer.formattedElapsed()"
        [localIssues]="db.issues()"
        (resultSelected)="handleResultSelected($event)"
        (stop)="handleStop($event)"
        (expand)="handleExpand()"
        (close)="handleClose()"
      />
    } @else {
      <app-draggable-timer
        [isRunning]="timer.isRunning()"
        [issueName]="timer.activeIssue()?.title ?? null"
        [formattedTime]="timer.formattedElapsed()"
        [localIssues]="db.issues()"
        (resultSelected)="handleResultSelected($event)"
        (stop)="handleStop()"
        (close)="handleClose()"
      />
    }
  `,
})
export class TimerWindowComponent implements OnInit, OnDestroy {
  protected timer = inject(TimerService);
  protected db = inject(DatabaseService);
  private settings = inject(SettingsService);
  private ipc = inject(IpcService);
  /** Instantiating the accent service here applies the active pack to both
   *  timer windows (notch and draggable). */
  private accent = inject(AccentService);

  private cleanup: (() => void) | null = null;
  private settingsPoll: ReturnType<typeof setInterval> | null = null;

  timerMode = computed(() => {
    const urlMode = new URLSearchParams(window.location.search).get('mode') as 'draggable' | 'notch' | null;
    if (urlMode === 'notch' || urlMode === 'draggable') {
      return urlMode;
    }
    return this.settings.settings().timerMode;
  });

  ngOnInit(): void {
    // Load local database issues and settings
    this.db.loadAll();

    // Settings are loaded per window. Poll so accent and install changes made
    // in the main window reach the draggable timer and notch without a hover.
    this.settingsPoll = setInterval(() => void this.settings.load(), 3000);

    // Listen for timer state updates pushed from main process
    this.cleanup = this.ipc.onTimerWindowStateUpdate((state) => {
      // State updates are handled by timer.service.ts polling, but we stay synced
    });
  }

  ngOnDestroy(): void {
    this.cleanup?.();
    if (this.settingsPoll !== null) {
      clearInterval(this.settingsPoll);
      this.settingsPoll = null;
    }
  }

  async handleResultSelected(result: SearchResult): Promise<void> {
    let targetIssueId: string | undefined;

    if (result.type === 'create') {
      const issue = await this.db.createIssue({ title: result.issue.title });
      targetIssueId = issue.id;
    } else if (result.type === 'jira') {
      const existing = this.db.issues().find((i) => i.jiraIssueKey === result.key);
      if (existing) {
        targetIssueId = existing.id;
      } else {
        const issue = await this.db.createIssue({
          title: result.summary,
          jiraIssueKey: result.key,
        });
        targetIssueId = issue.id;
      }
    } else if (result.type === 'local') {
      targetIssueId = result.id;
    }

    if (targetIssueId) {
      await this.timer.start(targetIssueId);
      await this.db.reloadTimeEntries();
    }
  }

  async handleStop(note?: string): Promise<void> {
    await this.timer.stop(note || '');
  }

  handleExpand(): void {
    // Restore main window and close the timer overlay
    this.ipc.restoreMainWindow();
  }

  async handleClose(): Promise<void> {
    // While running the overlay's X reads "Stop timer and close overlay" (see
    // draggable timer) and matches the notch copy. When nothing is running
    // (the stopped search state) it is just a close, so skip the stop IPC.
    if (this.timer.isRunning()) {
      await this.timer.stop();
    }
    await this.ipc.hideTimerWindow();
  }
}
