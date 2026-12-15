import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { ExportFormat, ScreenProps, Settings } from '../lib/types';
import { fullDate } from '../lib/format';
import { IconCalendar, IconCheck, IconExport, IconGithub, IconLinkedin, IconPlay, IconShield, IconStop } from './Icons';

export function SettingsScreen(props: ScreenProps) {
  const { settings, onSaveSettings, scheduler, onStartScheduler, onStopScheduler, mode, onExport, exportBusy, lastExport, report } = props;
  const [draft, setDraft] = useState<Settings>(settings);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [watchUrl, setWatchUrl] = useState(settings.watch_url);
  const [hours, setHours] = useState(settings.schedule_hours || 24);
  const [urlError, setUrlError] = useState<string | null>(null);

  useEffect(() => { setDraft(settings); setWatchUrl(settings.watch_url); setHours(settings.schedule_hours || 24); }, [settings]);

  const update = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setSavedAt(null);
  };

  const save = () => {
    const clean: Settings = {
      ...draft,
      crawl_depth: Math.max(1, Math.min(10, Number(draft.crawl_depth) || 1)),
      schedule_hours: Math.max(1, Math.min(168, Number(draft.schedule_hours) || 24)),
      watch_url: watchUrl.trim(),
    };
    setDraft(clean);
    onSaveSettings(clean);
    setSavedAt(new Date().toISOString());
  };

  const start = () => {
    const value = watchUrl.trim();
    try {
      const p = new URL(value);
      if (p.protocol !== 'http:' && p.protocol !== 'https:') throw new Error('scheme');
    } catch {
      setUrlError('Enter a valid http or https URL to watch.');
      return;
    }
    setUrlError(null);
    onStartScheduler(value, Math.max(1, Number(hours) || 24));
  };

  return (
    <div className="page max-w-4xl">
      <section className="glass-panel p-4">
        <h2 className="section-title">Audit defaults</h2>
        <p className="section-sub">{mode === 'live' ? 'Persisted to SQLite through save_settings' : 'Browser mode keeps these in memory only'}</p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Severity threshold" hint="Lowest severity shown in the dashboard feed">
            <select className="input touch-target" value={draft.severity_threshold} onChange={(e) => update('severity_threshold', e.target.value)}>
              <option value="critical">Critical only</option><option value="high">High and above</option><option value="medium">Medium and above</option><option value="low">Low and above</option><option value="info">Everything</option>
            </select>
          </Field>
          <Field label="Crawl depth" hint="Link hops from the entry URL (1–10)">
            <input type="number" min={1} max={10} className="input touch-target" value={draft.crawl_depth} onChange={(e) => update('crawl_depth', Number(e.target.value))} />
          </Field>
          <Field label="Default export format" hint="Used by the report export buttons">
            <select className="input touch-target" value={draft.export_format} onChange={(e) => update('export_format', e.target.value)}>
              <option value="html">HTML</option><option value="pdf">PDF</option><option value="json">JSON</option>
            </select>
          </Field>
          <Field label="Watch interval (hours)" hint="Scheduler cadence (1–168)">
            <input type="number" min={1} max={168} className="input touch-target" value={hours} onChange={(e) => { setHours(Number(e.target.value)); update('schedule_hours', Number(e.target.value)); }} />
          </Field>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" className="btn-primary touch-target" onClick={save}>Save settings</button>
          {savedAt ? <span className="flex items-center gap-1.5 text-[12px] text-accent-green"><IconCheck className="h-4 w-4" /> Saved {fullDate(savedAt)}</span> : null}
        </div>
      </section>

      <section className="glass-panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="section-title">Scheduled watch</h2>
            <p className="section-sub">Re-audits the target on an interval and records every run</p>
          </div>
          <span className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${scheduler?.running ? 'bg-accent-green/15 text-accent-green' : 'bg-white/[0.05] text-slate-400'}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${scheduler?.running ? 'bg-accent-green pulse-dot' : 'bg-slate-600'}`} />
            {scheduler?.running ? 'Running' : 'Stopped'}
          </span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
          <Field label="Target URL" hint="Audited read-only; no forms are ever submitted">
            <input type="url" className="input touch-target" value={watchUrl} placeholder="https://example.com" onChange={(e) => { setWatchUrl(e.target.value); setUrlError(null); }} />
          </Field>
          <div className="flex items-end gap-2">
            {scheduler?.running ? (
              <button type="button" className="btn-danger touch-target" onClick={onStopScheduler}><IconStop className="h-4 w-4" /> Stop</button>
            ) : (
              <button type="button" className="btn-primary touch-target" onClick={start} disabled={mode !== 'live'}><IconPlay className="h-4 w-4" /> Start</button>
            )}
          </div>
        </div>
        {urlError ? <p role="alert" className="mt-2 text-[12px] text-accent-red">{urlError}</p> : null}
        {mode !== 'live' ? <p className="mt-2 text-[11.5px] text-accent-gold">The scheduler runs in the Rust backend. Open the desktop app to start a real watch.</p> : null}

        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Runs" value={scheduler ? String(scheduler.runs) : '0'} />
          <Stat label="Interval" value={`${scheduler?.interval_hours ?? hours}h`} />
          <Stat label="Last run" value={scheduler?.last_run ? fullDate(scheduler.last_run) : 'never'} />
          <Stat label="Last score" value={scheduler?.last_score != null ? `${scheduler.last_score}/100` : '—'} />
        </dl>
        {scheduler?.last_result ? (
          <p className={`mt-3 flex items-start gap-2 rounded-lg px-3 py-2 text-[12px] ${scheduler.last_result.startsWith('Failed') ? 'bg-accent-red/10 text-accent-red' : 'bg-accent-green/10 text-accent-green'}`}>
            <IconCalendar className="mt-0.5 h-4 w-4 shrink-0" /> {scheduler.last_result}
          </p>
        ) : null}
        {scheduler?.target_url ? <p className="mt-2 font-mono text-[11px] text-slate-500">watching {scheduler.target_url}</p> : null}
      </section>

      <section className="glass-panel p-4">
        <h2 className="section-title">Export current report</h2>
        <p className="section-sub">{mode === 'live' ? 'Writes through the Rust export_report command and returns the saved path' : 'Downloads generated in-browser from the same report object'}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {(['html', 'pdf', 'json'] as ExportFormat[]).map((f) => (
            <button key={f} type="button" className="btn-ghost touch-target" onClick={() => onExport(f)} disabled={!report || exportBusy !== null}>
              {exportBusy === f ? <span className="spinner" aria-hidden="true" /> : <IconExport className="h-4 w-4" />} {f.toUpperCase()}
            </button>
          ))}
        </div>
        {!report ? <p className="mt-2 text-[12px] text-slate-500">Run an audit first — there is no report to export.</p> : null}
        {lastExport ? <p className="mt-2 break-all font-mono text-[11.5px] text-accent-green">{lastExport}</p> : null}
      </section>

      <section className="glass-panel p-4">
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-accent-cyan/25 to-accent-pink/25 text-accent-cyan"><IconShield className="h-6 w-6" /></span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold text-white">Mashhood Ali</h2>
            <p className="text-[12px] text-slate-400">Founder · independent AI evaluation and QA specialist</p>
            <p className="mt-2 max-w-[62ch] text-[12px] leading-relaxed text-slate-500">
              LaunchProof is built on one rule: every claim needs proof. Audits are read-only, findings carry quoted evidence, and screenshots are real captures or an explicit empty state — never a mock.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a className="btn-ghost touch-target" href="https://www.linkedin.com/in/mashhood-ali-514862296" target="_blank" rel="noreferrer noopener"><IconLinkedin className="h-4 w-4" /> LinkedIn</a>
              <a className="btn-ghost touch-target" href="https://github.com/MASHHOOD2019" target="_blank" rel="noreferrer noopener"><IconGithub className="h-4 w-4" /> GitHub</a>
            </div>
          </div>
        </div>
        <ul className="mt-4 grid gap-2 border-t border-white/10 pt-3 text-[11.5px] text-slate-500 sm:grid-cols-2">
          <li>MIT License · local-first storage</li>
          <li>Read-only: no accounts, no form submission</li>
          <li>Screenshot capture auto-launches Chrome/Edge on Windows/Linux; not available on Android yet</li>
          <li>Claim mismatch needs a second data source</li>
        </ul>
      </section>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[12px] font-semibold text-slate-200">{label}</span>
      {children}
      <span className="mt-1 block text-[10.5px] leading-snug text-slate-500">{hint}</span>
    </label>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
      <dt className="text-[10px] uppercase tracking-wider text-slate-500">{label}</dt>
      <dd className="mt-0.5 truncate text-[13px] font-semibold text-white">{value}</dd>
    </div>
  );
}
