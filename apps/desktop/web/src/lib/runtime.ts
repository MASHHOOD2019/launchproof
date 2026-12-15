import { invoke } from '@tauri-apps/api/core';
import type { AuditReport, CaptureResult, ExportFormat, SchedulerStatus, Settings } from './types';

export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function guard(): void {
  if (!isTauri()) throw new Error('This action needs the LaunchProof desktop app. Browser mode runs the SAMPLE fixture only.');
}

export const cmd = {
  async auditUrl(url: string): Promise<AuditReport> {
    guard();
    return invoke<AuditReport>('audit_url', { url });
  },
  async captureScreenshots(url: string, cdpHttp?: string): Promise<CaptureResult> {
    guard();
    return invoke<CaptureResult>('capture_screenshots', { url, cdpHttp: cdpHttp ?? null });
  },
  async exportReport(report: AuditReport, format: ExportFormat): Promise<string> {
    guard();
    return invoke<string>('export_report', { report, format, path: null });
  },
  async getHistory(limit = 50): Promise<AuditReport[]> {
    guard();
    return invoke<AuditReport[]>('get_history', { limit });
  },
  async getSettings(): Promise<Settings> {
    guard();
    return invoke<Settings>('get_settings');
  },
  async saveSettings(settings: Settings): Promise<void> {
    guard();
    return invoke<void>('save_settings', { settings });
  },
  async startScheduler(targetUrl: string, intervalHours: number): Promise<SchedulerStatus> {
    guard();
    return invoke<SchedulerStatus>('start_scheduler', { targetUrl, intervalHours });
  },
  async stopScheduler(): Promise<SchedulerStatus> {
    guard();
    return invoke<SchedulerStatus>('stop_scheduler');
  },
  async schedulerStatus(): Promise<SchedulerStatus> {
    guard();
    return invoke<SchedulerStatus>('get_scheduler_status');
  },
};

export function errorText(e: unknown): string {
  if (typeof e === 'string') return e;
  if (e instanceof Error) return e.message;
  try { return JSON.stringify(e); } catch { return String(e); }
}
