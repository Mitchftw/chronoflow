import { Injectable, signal } from '@angular/core';
import type { Project } from '../models/project';
import type { Issue } from '../models/issue';
import type { TimeEntry } from '../models/time-entry';
import type { JiraConnection } from '../models/jira-connection';
import type { TimerState, IpcResponse, JiraIssue, DisplayInfo } from '../../types';
import type { IssueCreate } from '../models/issue';
import { toLocalDate } from '../utils/time';

@Injectable({ providedIn: 'root' })
export class IpcService {
  readonly isElectron = signal(!!window.electronAPI);

  // ── Namespace accessors ──

  private get app() {
    return window.electronAPI?.app;
  }

  private get store() {
    return window.electronAPI?.store;
  }

  private get jira() {
    return window.electronAPI?.jira;
  }

  private get timer() {
    return window.electronAPI?.timer;
  }

  private get idle() {
    return window.electronAPI?.idle;
  }

  private get win() {
    return window.electronAPI?.window;
  }

  private get timerWindow() {
    return window.electronAPI?.timerWindow;
  }

  private get notifications() {
    return window.electronAPI?.notifications;
  }

  // ── App info ──

  /** Installed app version (e.g. "0.1.7"). Empty string when not in Electron. */
  async getAppVersion(): Promise<string> {
    const v = await this.app?.getVersion();
    return typeof v === 'string' ? v : '';
  }

  /** Whether this is a dev build (running from source). */
  async getIsDev(): Promise<boolean> {
    const d = await this.app?.isDev();
    return d === true;
  }

  // ── Settings (store namespace) ──

  async getSettings(): Promise<Record<string, unknown>> {
    const val = await this.store?.get('app');
    if (val && typeof val === 'object') return val as Record<string, unknown>;
    const legacy = await this.store?.get('settings');
    return (legacy && typeof legacy === 'object') ? legacy as Record<string, unknown> : {};
  }

  async setSettings(key: string, value: unknown): Promise<void> {
    await this.store?.set(key, value);
  }

  /** Read a single value from the store namespace (runtime add-on state). */
  async getSetting<T>(key: string): Promise<T | null> {
    const value = await this.store?.get(key);
    return (value ?? null) as T | null;
  }

  // ── Notifications (main process) ──

  /** Show a native desktop notification. No-op outside Electron. */
  async notify(options: { title: string; body: string }): Promise<void> {
    try {
      await this.notifications?.show(options);
    } catch {
      // Notifications are best-effort; a failed toast must not break a timer.
    }
  }

  // ── Projects (store namespace) ──

  async getProjects(): Promise<Project[]> {
    return (await this.store?.get('projects')) ?? [];
  }

  async createProject(data: { name: string; description?: string; color?: string }): Promise<Project> {
    const project: Project = {
      id: crypto.randomUUID(),
      name: data.name,
      description: data.description ?? '',
      color: data.color ?? '#3b82f6',
      createdAt: Date.now(),
    };
    await this.store?.createProject(project);
    return project;
  }

  async updateProject(id: string, data: Partial<Project>): Promise<Project> {
    const updated = await this.store?.updateProject(id, data);
    if (!updated) throw new Error('Project not found');
    return updated;
  }

  async deleteProject(id: string): Promise<void> {
    await this.store?.deleteProject(id);
  }

  // ── Issues (store namespace) ──

  async getIssues(): Promise<Issue[]> {
    return (await this.store?.get('issues')) ?? [];
  }

  async createIssue(data: { title: string; description?: string; projectId?: string; status?: string; jiraIssueKey?: string | null; jiraConnectionId?: string | null; estimate?: number; color?: string | null }): Promise<Issue> {
    const issue: Issue = {
      id: crypto.randomUUID(),
      title: data.title,
      description: data.description ?? '',
      projectId: data.projectId ?? '',
      status: (data.status as Issue['status']) ?? 'todo',
      jiraIssueKey: data.jiraIssueKey ?? null,
      jiraConnectionId: data.jiraConnectionId ?? null,
      estimate: data.estimate ?? 0,
      timeSpent: 0,
      isRunning: false,
      startTime: null,
      createdAt: Date.now(),
      date: toLocalDate(),
      color: data.color ?? null,
    };
    await this.store?.createIssue(issue);
    return issue;
  }

  async updateIssue(id: string, data: Partial<Issue>): Promise<Issue> {
    const updated = await this.store?.updateIssue(id, data);
    if (!updated) throw new Error('Issue not found');
    return updated;
  }

  async deleteIssue(id: string): Promise<void> {
    await this.store?.deleteIssue(id);
  }

  // ── Time Entries (database-backed) ──

  async getTimeEntries(issueId?: string): Promise<TimeEntry[]> {
    const res: any = await this.timer?.getEntries(issueId ? { issueId } : undefined);
    return res?.success ? (res.data ?? []) : [];
  }

  async createTimeEntry(data: { issueId: string; startTime?: string; endTime?: string | null; date?: string; note?: string }): Promise<TimeEntry> {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const entry: TimeEntry = {
      id: crypto.randomUUID(),
      issueId: data.issueId,
      startTime: data.startTime ?? `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`,
      endTime: data.endTime ?? null,
      date: data.date ?? `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
      note: data.note ?? '',
      jiraWorklogId: null,
      isDirty: true,
    };
    const res: any = await this.timer?.createEntry(entry);
    if (!res?.success) throw new Error(res?.error ?? 'Failed to create time entry');
    return res.data || entry;
  }

  async updateTimeEntry(id: string, data: Partial<TimeEntry>): Promise<TimeEntry> {
    const res: any = await this.timer?.updateEntry(id, data);
    if (!res?.success) throw new Error(res?.error ?? 'Failed to update time entry');
    const entries = await this.getTimeEntries();
    return entries.find((e) => e.id === id)!;
  }

  async deleteTimeEntry(id: string): Promise<void> {
    const res: any = await this.timer?.deleteEntry(id);
    if (!res?.success) throw new Error(res?.error ?? 'Failed to delete time entry');
  }

  async splitTimeEntry(id: string, splitTime: string, newIssueId?: string, newNote?: string): Promise<IpcResponse> {
    return (await this.timer?.splitEntry(id, splitTime, newIssueId, newNote)) ?? { success: false, error: 'Timer API not available' };
  }

  async splitOutTimeEntry(id: string, fromTime: string, toTime: string, newIssueId?: string, newNote?: string): Promise<IpcResponse> {
    return (await this.timer?.splitOutEntry(id, fromTime, toTime, newIssueId, newNote)) ?? { success: false, error: 'Timer API not available' };
  }

  // ── Jira ──

  async jiraSearch(query: string): Promise<JiraIssue[]> {
    const defaultConn = await this.jiraGetDefaultConnection();
    if (!defaultConn) return [];
    const res: any = await this.jira?.search({
      ...defaultConn,
      connectionId: defaultConn.id,
      query,
    });
    return res?.success ? (res.issues ?? []) : [];
  }

  private async worklogConnection(id?: string | null) {
    return id ? (await this.jiraGetConnections()).find(connection => connection.id === id) : this.jiraGetDefaultConnection();
  }

  async jiraSyncWorklog(params: {
    connectionId?: string | null;
    issueKey: string;
    timeSpentSeconds: number;
    started: string;
    comment?: string;
  }): Promise<IpcResponse> {
    const connection = await this.worklogConnection(params.connectionId);
    if (!connection) return { success: false, error: 'Jira connection not found' };
    return (await this.jira?.addWorklog({
      ...connection,
      ...params,
      connectionId: connection.id,
    })) ?? { success: false, error: 'Jira API not available' };
  }

  async jiraUpdateWorklog(params: {
    connectionId?: string | null;
    issueKey: string;
    worklogId: string;
    timeSpentSeconds: number;
    started: string;
    comment?: string;
  }): Promise<IpcResponse> {
    const connection = await this.worklogConnection(params.connectionId);
    if (!connection) return { success: false, error: 'Jira connection not found' };
    return (await this.jira?.updateWorklog({
      ...connection,
      ...params,
      connectionId: connection.id,
    })) ?? { success: false, error: 'Jira API not available' };
  }

  async jiraDeleteWorklog(params: {
    connectionId?: string | null;
    issueKey: string;
    worklogId: string;
  }): Promise<IpcResponse> {
    const connection = await this.worklogConnection(params.connectionId);
    if (!connection) return { success: false, error: 'Jira connection not found' };
    return (await this.jira?.deleteWorklog({
      ...connection,
      ...params,
      connectionId: connection.id,
    })) ?? { success: false, error: 'Jira API not available' };
  }

  async jiraLoadIssues(): Promise<any[]> {
    const defaultConn = await this.jiraGetDefaultConnection();
    if (!defaultConn) return [];
    const res: any = await this.jira?.loadIssues(defaultConn);
    return res?.success ? (res.issues ?? []) : [];
  }

  async timerGetDeletedWorklogs(): Promise<any[]> {
    const res: any = await this.timer?.getDeletedWorklogs();
    return res?.success ? (res.worklogs ?? []) : [];
  }

  async timerClearDeletedWorklog(id: string): Promise<boolean> {
    const res: any = await this.timer?.clearDeletedWorklog(id);
    return res?.success ?? false;
  }

  async jiraGetConnections(): Promise<JiraConnection[]> {
    const res: any = await this.jira?.getConnections();
    return res?.success ? (res.connections ?? []) : [];
  }

  async jiraGetDefaultConnection(): Promise<JiraConnection | null> {
    const res: any = await this.jira?.getDefaultConnection();
    return res ?? null;
  }

  async jiraGetWorklogsForDate(date: string): Promise<{
    success: boolean;
    worklogs: any[];
    complete: boolean;
    error?: string;
  }> {
    const defaultConn = await this.jiraGetDefaultConnection();
    if (!defaultConn) {
      return {
        success: false,
        worklogs: [],
        complete: false,
        error: 'No Jira connection configured',
      };
    }

    const res: any = await this.jira?.getWorklogsForDate({
      ...defaultConn,
      date,
    });
    if (!res) {
      return {
        success: false,
        worklogs: [],
        complete: false,
        error: 'Jira API not available',
      };
    }

    const success = res.success === true;
    return {
      success,
      worklogs: success && Array.isArray(res.worklogs) ? res.worklogs : [],
      // Treat an older main process that did not report completeness as
      // incomplete; it is safer to skip deletions than to remove local data.
      complete: success && res.complete === true,
      error: typeof res.error === 'string' ? res.error : undefined,
    };
  }

  async jiraCreateConnection(data: any): Promise<JiraConnection> {
    const res: any = await this.jira?.createConnection(data);
    if (!res?.success) throw new Error(res?.error ?? 'Failed to create connection');
    return res.connection;
  }

  // ── Timer ──

  async startTimer(issueId: string): Promise<IpcResponse> {
    return (await this.timer?.start(issueId)) ?? { success: false, error: 'Timer API not available' };
  }

  async stopTimer(note?: string, stopTime?: number): Promise<IpcResponse> {
    return (await this.timer?.stop(note, stopTime)) ?? { success: false, error: 'Timer API not available' };
  }

  async pauseTimer(): Promise<IpcResponse> {
    return (await this.timer?.pause()) ?? { success: false, error: 'Timer API not available' };
  }

  async resumeTimer(): Promise<IpcResponse> {
    return (await this.timer?.resume()) ?? { success: false, error: 'Timer API not available' };
  }

  async resumeTimeEntry(entryId: string): Promise<IpcResponse> {
    return (await this.timer?.resumeEntry(entryId)) ?? { success: false, error: 'Timer API not available' };
  }

  async getTimerState(): Promise<TimerState | null> {
    const res = await this.timer?.getState();
    return res?.success ? (res.data ?? null) : null;
  }

  async getTimerElapsed(): Promise<number> {
    const res = await this.timer?.getElapsed();
    return res?.success ? (res.data ?? 0) : 0;
  }

  // ── Idle / Power ──

  async getIdleTime(): Promise<number> {
    return (await this.idle?.getTime()) ?? 0;
  }

  onPowerSuspend(callback: () => void): () => void {
    return this.idle?.onPowerSuspend(callback) ?? (() => {});
  }

  onPowerResume(callback: () => void): () => void {
    return this.idle?.onPowerResume(callback) ?? (() => {});
  }

  onPowerLock(callback: () => void): () => void {
    return this.idle?.onPowerLock(callback) ?? (() => {});
  }

  onPowerUnlock(callback: () => void): () => void {
    return this.idle?.onPowerUnlock(callback) ?? (() => {});
  }

  // ── Timer Window ──

  async createTimerWindow(mode: 'draggable' | 'notch'): Promise<IpcResponse> {
    return (await this.timerWindow?.create(mode)) ?? { success: false, error: 'Timer window API not available' };
  }

  /**
   * Apply a timer-mode change to the currently open timer window.
   * No-op if no timer window is open — toggling the setting in
   * /settings won't pop the overlay unexpectedly.
   */
  async applyTimerMode(mode: 'draggable' | 'notch'): Promise<IpcResponse> {
    return (await this.timerWindow?.applyMode(mode)) ?? { success: false, error: 'Timer window API not available' };
  }

  /**
   * Tell the main process whether the notch should auto-hide (remote-desktop
   * taskbar style). Safe to call when the notch window isn't open — main
   * process stores the flag for the next time it creates the notch.
   */
  async applyNotchAutoHide(enabled: boolean): Promise<IpcResponse> {
    return (await this.timerWindow?.applyNotchAutoHide(enabled)) ?? { success: false, error: 'Timer window API not available' };
  }

  /**
   * Choose which display the notch appears on when multiple monitors are
   * connected. Pass null for auto (follow the main window / primary).
   */
  async applyNotchDisplay(displayId: number | null): Promise<IpcResponse> {
    return (await this.timerWindow?.applyNotchDisplay(displayId)) ?? { success: false, error: 'Timer window API not available' };
  }

  /** List connected displays so the renderer can offer a screen picker. */
  async getDisplays(): Promise<DisplayInfo[]> {
    const res: any = await window.electronAPI?.display?.getDisplays();
    return res?.success ? (res.displays ?? []) : [];
  }

  /**
   * Pin the notch window open (use during user-initiated interactions:
   * dropdown open, stop-note entry, etc.), preventing auto-hide from
   * collapsing it.
   */
  setTimerWindowPinned(pinned: boolean): void {
    this.timerWindow?.setPinned(pinned);
  }

  async hideTimerWindow(): Promise<void> {
    await this.timerWindow?.hide();
  }

  restoreMainWindow(): void {
    this.timerWindow?.expand();
  }

  onTimerWindowStateUpdate(callback: (state: TimerState) => void): () => void {
    return this.timerWindow?.onStateUpdate(callback) ?? (() => {});
  }

  setIgnoreMouse(ignore: boolean): void {
    this.timerWindow?.setIgnoreMouse(ignore);
  }

  async resizeTimerWindow(width: number, height: number): Promise<void> {
    await this.timerWindow?.resize(width, height);
  }

  // ── Window Controls ──

  minimize(): void {
    this.win?.minimize();
  }

  maximize(): void {
    this.win?.maximize();
  }

  close(): void {
    this.win?.close();
  }

  // ── Deep Links ──

  onDeepLink(callback: (url: string) => void): () => void {
    return window.electronAPI?.onDeepLink(callback) ?? (() => {});
  }
}
