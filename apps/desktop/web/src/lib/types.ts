export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export type Category = 'claims' | 'layout' | 'links' | 'flows' | 'performance' | 'accessibility';
export type Viewport = 'Desktop' | 'Mobile';
export type ClaimKind = 'price' | 'percent' | 'count' | 'guarantee' | 'duration';
export type ClaimStatus = 'verified' | 'partial' | 'unverified' | 'mismatch';
export type ExportFormat = 'html' | 'pdf' | 'json';
export type Mode = 'live' | 'sample';

export interface Finding {
  id: string;
  severity: Severity;
  category: Category;
  title: string;
  location: string;
  evidence: string;
  impact: string;
  recommendation: string;
  screenshot_path: string | null;
  detected_at: string;
}

export interface CategoryScore { category: Category; score: number; weight: number }
export interface Screenshot { url: string; viewport: Viewport; path: string }

export interface Claim {
  id: string;
  kind: ClaimKind;
  raw: string;
  value: string;
  location: string;
  status: ClaimStatus;
  evidence: string;
}

export interface AuditReport {
  id: string;
  url: string;
  started_at: string;
  finished_at: string | null;
  findings: Finding[];
  category_scores: CategoryScore[];
  health_score: number;
  screenshots: Screenshot[];
  claims: Claim[];
}

export interface Settings {
  severity_threshold: string;
  crawl_depth: number;
  schedule_hours: number;
  export_format: string;
  watch_url: string;
}

export interface SchedulerStatus {
  running: boolean;
  target_url: string;
  interval_hours: number;
  runs: number;
  last_run: string | null;
  last_result: string | null;
  last_score: number | null;
}

export interface ScreenshotData { viewport: Viewport; width: number; height: number; png_base64: string }
export interface CaptureResult { desktop: ScreenshotData; mobile: ScreenshotData; desktop_path: string; mobile_path: string }
export interface AppInfo { name: string; version: string; founder: string; linkedin: string; github: string; license: string }

export type EventKind = 'info' | 'success' | 'warn' | 'error';
export interface AppEvent { id: string; kind: EventKind; text: string; at: string }

export type ScreenId = 'landing' | 'dashboard' | 'report' | 'loop' | 'history' | 'settings';

export interface ScreenProps {
  report: AuditReport | null;
  mode: Mode;
  running: boolean;
  error: string | null;
  query: string;
  history: AuditReport[];
  events: AppEvent[];
  scheduler: SchedulerStatus | null;
  capture: CaptureResult | null;
  captureBusy: boolean;
  settings: Settings;
  exportBusy: ExportFormat | null;
  lastExport: string | null;
  onRun: (url: string) => void;
  onCapture: () => void;
  onExport: (format: ExportFormat) => void;
  onSaveSettings: (s: Settings) => void;
  onStartScheduler: (url: string, hours: number) => void;
  onStopScheduler: () => void;
}
