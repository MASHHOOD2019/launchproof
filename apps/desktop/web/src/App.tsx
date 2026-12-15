import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppEvent, AuditReport, CaptureResult, ExportFormat, Mode, SchedulerStatus, ScreenId, Settings } from './lib/types';
import { cmd, errorText, isTauri } from './lib/runtime';
import { SAMPLE_HISTORY, SAMPLE_LATEST, SAMPLE_URL_LABEL } from './lib/sample';
import { downloadBrowser } from './lib/exporters';
import { Nav } from './components/Nav';
import { LandingPage } from './components/LandingPage';
import { Dashboard } from './components/Dashboard';
import { FindingsReport } from './components/FindingsReport';
import { HistoryScreen } from './components/HistoryScreen';
import { AgentLoopScreen } from './components/AgentLoopScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { IconCheck, IconClose } from './components/Icons';

const DEFAULT_SETTINGS: Settings = {
  severity_threshold: 'medium', crawl_depth: 2, schedule_hours: 24, export_format: 'html', watch_url: '',
};

const SCREENS: ScreenId[] = ['landing', 'dashboard', 'report', 'loop', 'history', 'settings'];

function readHash(): ScreenId {
  const h = window.location.hash.replace('#/', '').replace('#', '') as ScreenId;
  return SCREENS.includes(h) ? h : 'landing';
}

export default function App() {
  const live = useMemo(() => isTauri(), []);
  const mode: Mode = live ? 'live' : 'sample';

  const [screen, setScreen] = useState<ScreenId>(readHash);
  const [report, setReport] = useState<AuditReport | null>(live ? null : SAMPLE_LATEST);
  // History is always chronological (oldest first); get_history returns newest first.
  const [history, setHistory] = useState<AuditReport[]>(live ? [] : SAMPLE_HISTORY);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [scheduler, setScheduler] = useState<SchedulerStatus | null>(null);
  const [capture, setCapture] = useState<CaptureResult | null>(null);
  const [captureBusy, setCaptureBusy] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [events, setEvents] = useState<AppEvent[]>([]);
  const [exportBusy, setExportBusy] = useState<ExportFormat | null>(null);
  const [lastExport, setLastExport] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const seq = useRef(0);

  const push = useCallback((kind: AppEvent['kind'], text: string) => {
    seq.current += 1;
    const e: AppEvent = { id: `ev-${seq.current}`, kind, text, at: new Date().toISOString() };
    setEvents((prev) => [e, ...prev].slice(0, 60));
  }, []);

  const notify = useCallback((kind: 'success' | 'error', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast((t) => (t && t.text === text ? null : t)), 4200);
  }, []);

  const go = useCallback((s: ScreenId) => {
    setScreen(s);
    window.location.hash = s === 'landing' ? '' : `/${s}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onHash = () => setScreen(readHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (!live) { push('info', 'Browser preview — SAMPLE fixture loaded, no network calls made.'); return; }
    let cancelled = false;
    (async () => {
      try {
        const [s, h, st] = await Promise.all([cmd.getSettings(), cmd.getHistory(50), cmd.schedulerStatus()]);
        if (cancelled) return;
        setSettings(s);
        setHistory([...h].reverse());
        setScheduler(st);
        if (h.length) setReport(h[0]);
        push('success', `Desktop engine connected · ${h.length} stored report${h.length === 1 ? '' : 's'}.`);
      } catch (e) {
        if (cancelled) return;
        const msg = errorText(e);
        setError(msg);
        push('error', `Startup: ${msg}`);
      }
    })();
    return () => { cancelled = true; };
  }, [live, push]);

  useEffect(() => {
    if (!live || !scheduler?.running) return;
    const id = window.setInterval(async () => {
      try {
        const st = await cmd.schedulerStatus();
        setScheduler(st);
        const h = await cmd.getHistory(50);
        setHistory([...h].reverse());
      } catch { /* status polling is best-effort */ }
    }, 15000);
    return () => window.clearInterval(id);
  }, [live, scheduler?.running]);

  const onRun = useCallback(async (url: string) => {
    setRunning(true);
    setError(null);
    setCapture(null);
    push('info', `Audit started for ${url}`);
    try {
      if (live) {
        const r = await cmd.auditUrl(url);
        setReport(r);
        const h = await cmd.getHistory(50);
        setHistory([...h].reverse());
        push('success', `Audit complete — health ${r.health_score}/100, ${r.findings.length} findings.`);
        notify('success', `Audit complete · ${r.health_score}/100`);
      } else {
        const r = SAMPLE_HISTORY[SAMPLE_HISTORY.length - 1];
        setReport(r);
        setHistory(SAMPLE_HISTORY);
        push('success', `SAMPLE fixture audited — health ${r.health_score}/100, ${r.findings.length} findings.`);
        notify('success', 'SAMPLE audit complete');
      }
      go('dashboard');
    } catch (e) {
      const msg = errorText(e);
      setError(msg);
      push('error', `Audit failed: ${msg}`);
      notify('error', msg);
    } finally {
      setRunning(false);
    }
  }, [live, push, notify, go]);

  const onCapture = useCallback(async () => {
    if (!report) return;
    if (!live) { notify('error', 'Screenshot capture needs the Windows/Linux app (it launches Chrome itself). Android capture is not available yet.'); return; }
    setCaptureBusy(true);
    push('info', 'CDP capture requested — desktop 1440 + mobile 390.');
    try {
      const c = await cmd.captureScreenshots(report.url);
      setCapture(c);
      push('success', `Captured ${c.desktop.width}×${c.desktop.height} and ${c.mobile.width}×${c.mobile.height}.`);
      notify('success', 'Screenshot proof captured');
    } catch (e) {
      const msg = errorText(e);
      push('error', `Capture failed: ${msg}`);
      notify('error', msg);
    } finally {
      setCaptureBusy(false);
    }
  }, [report, live, push, notify]);

  const onExport = useCallback(async (format: ExportFormat) => {
    if (!report) { notify('error', 'Run an audit before exporting.'); return; }
    setExportBusy(format);
    try {
      const path = live ? await cmd.exportReport(report, format) : downloadBrowser(report, format);
      setLastExport(path);
      push('success', `Exported ${format.toUpperCase()} → ${path}`);
      notify('success', `${format.toUpperCase()} exported`);
    } catch (e) {
      const msg = errorText(e);
      push('error', `Export failed: ${msg}`);
      notify('error', msg);
    } finally {
      setExportBusy(null);
    }
  }, [report, live, push, notify]);

  const onSaveSettings = useCallback(async (s: Settings) => {
    setSettings(s);
    if (!live) { push('info', 'Settings updated in memory (browser mode).'); notify('success', 'Settings updated'); return; }
    try {
      await cmd.saveSettings(s);
      push('success', 'Settings persisted to SQLite.');
      notify('success', 'Settings saved');
    } catch (e) {
      const msg = errorText(e);
      push('error', `Save settings failed: ${msg}`);
      notify('error', msg);
    }
  }, [live, push, notify]);

  const onStartScheduler = useCallback(async (url: string, hours: number) => {
    if (!live) { notify('error', 'The scheduler runs in the Rust backend — open the desktop app.'); return; }
    try {
      const st = await cmd.startScheduler(url, hours);
      setScheduler(st);
      push('success', `Scheduler started for ${url} every ${st.interval_hours}h.`);
      notify('success', 'Scheduled watch started');
    } catch (e) {
      const msg = errorText(e);
      push('error', `Scheduler start failed: ${msg}`);
      notify('error', msg);
    }
  }, [live, push, notify]);

  const onStopScheduler = useCallback(async () => {
    if (!live) return;
    try {
      const st = await cmd.stopScheduler();
      setScheduler(st);
      push('warn', 'Scheduler stopped.');
      notify('success', 'Scheduled watch stopped');
    } catch (e) {
      const msg = errorText(e);
      push('error', `Scheduler stop failed: ${msg}`);
      notify('error', msg);
    }
  }, [live, push, notify]);

  const screenProps = {
    report, mode, running, error, query, history, events, scheduler, capture, captureBusy,
    settings, exportBusy, lastExport, onRun, onCapture, onExport, onSaveSettings, onStartScheduler, onStopScheduler,
  };

  const findingCount = report?.findings.filter((f) => f.severity !== 'info').length ?? 0;

  return (
    <div className="app-root">
      <div className="aurora aurora-fixed" aria-hidden="true"><span className="blob blob-a" /><span className="blob blob-b" /><span className="blob blob-c" /><span className="grain" /></div>

      <Nav
        screen={screen} go={go} mode={mode} findingCount={findingCount}
        query={query} setQuery={setQuery} events={events} onRun={onRun}
        running={running} error={error} initialUrl={report?.url ?? (live ? '' : SAMPLE_URL_LABEL)}
      >
        {screen === 'landing' ? <LandingPage {...screenProps} go={go} /> : null}
        {screen === 'dashboard' ? <Dashboard {...screenProps} /> : null}
        {screen === 'report' ? <FindingsReport {...screenProps} /> : null}
        {screen === 'loop' ? <AgentLoopScreen {...screenProps} /> : null}
        {screen === 'history' ? <HistoryScreen {...screenProps} /> : null}
        {screen === 'settings' ? <SettingsScreen {...screenProps} /> : null}
      </Nav>

      {toast ? (
        <div role="status" aria-live="polite" className={`toast ${toast.kind === 'error' ? 'toast-error' : 'toast-success'}`}>
          {toast.kind === 'success' ? <IconCheck className="h-4 w-4 shrink-0" /> : <IconClose className="h-4 w-4 shrink-0" />}
          <span className="min-w-0 flex-1 break-words">{toast.text}</span>
          <button type="button" className="icon-btn h-7 w-7 shrink-0" onClick={() => setToast(null)} aria-label="Dismiss"><IconClose className="h-3.5 w-3.5" /></button>
        </div>
      ) : null}
    </div>
  );
}
