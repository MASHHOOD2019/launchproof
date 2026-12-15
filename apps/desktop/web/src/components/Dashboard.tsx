import type { ReactElement } from 'react';
import type { ScreenProps } from '../lib/types';
import { CATEGORY_META, SEVERITIES, SEVERITY_META, fullDate, pct } from '../lib/format';
import { HealthRing } from './HealthRing';
import { SeverityDonut } from './SeverityDonut';
import { MetricsBar } from './MetricsBar';
import { AnimatedCounter } from './AnimatedCounter';
import { Sparkline } from './Sparkline';
import { FindingsTable } from './FindingsTable';
import { EmptyState } from './EmptyState';
import { AuditForm } from './AuditForm';
import { IconCheck, IconChip, IconDatabase, IconClock, IconImage, IconLink, IconShield, IconSpark } from './Icons';

const PIPELINE = ['Crawl & robots', 'Static checks', 'Link probe', 'Asset sizing', 'Claim verify', 'Score'];

export function Dashboard(props: ScreenProps) {
  const { report, mode, running, history, events, scheduler, query, onRun, error } = props;

  if (!report) {
    return (
      <div className="page">
        <EmptyState
          icon={<IconShield />}
          title="No audit yet"
          body="Run your first audit to populate the dashboard. In the desktop app this crawls the URL, probes links and assets, verifies claims and writes the report to local SQLite."
          action={<div className="mt-2 w-full max-w-xl"><AuditForm onRun={onRun} running={running} error={error} sampleMode={mode === 'sample'} /></div>}
        />
      </div>
    );
  }

  const counts = SEVERITIES.map((s) => ({ sev: s, n: report.findings.filter((f) => f.severity === s).length }));
  const donut = counts.map((c) => ({ label: SEVERITY_META[c.sev].label, value: c.n, color: SEVERITY_META[c.sev].color }));
  const critical = counts.find((c) => c.sev === 'critical')?.n ?? 0;
  const high = counts.find((c) => c.sev === 'high')?.n ?? 0;
  const full = report.category_scores.filter((c) => c.score === c.weight).length;
  const verified = report.claims.filter((c) => c.status === 'verified' || c.status === 'partial').length;
  const trend = history.map((h) => h.health_score);
  if (trend.length && trend[trend.length - 1] !== report.health_score) trend.push(report.health_score);

  const agents = [
    { name: 'Crawl engine', Icon: IconLink, ok: true, detail: mode === 'live' ? 'reqwest · robots respected' : 'SAMPLE fixture parser' },
    { name: 'CDP capture', Icon: IconImage, ok: report.screenshots.length > 0 || !!props.capture, detail: props.capture ? 'desktop 1440 + mobile 390 attached' : 'auto-launches Chrome on Windows/Linux' },
    { name: 'Local store', Icon: IconDatabase, ok: mode === 'live', detail: mode === 'live' ? `${history.length} report${history.length === 1 ? '' : 's'} in SQLite` : 'browser mode · nothing persisted' },
    { name: 'Scheduler', Icon: IconClock, ok: !!scheduler?.running, detail: scheduler?.running ? `every ${scheduler.interval_hours}h · ${scheduler.runs} run${scheduler.runs === 1 ? '' : 's'}` : 'stopped' },
  ];

  return (
    <div className="page">
      <section className="glass-panel px-4 py-3.5">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="section-title">Audit pipeline</h2>
          <span className="text-[11px] text-slate-500">{running ? 'Running — single blocking command' : `Completed ${fullDate(report.finished_at ?? report.started_at)}`}</span>
        </div>
        <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-2">
          {PIPELINE.map((step, i) => (
            <li key={step} className="flex items-center gap-1.5">
              <span className={`step-pill ${running ? 'step-running' : 'step-done'}`}>
                {running ? <span className="spinner-sm" aria-hidden="true" /> : <IconCheck className="h-3.5 w-3.5" />}
                {step}
              </span>
              {i < PIPELINE.length - 1 ? <span className="text-slate-700">→</span> : null}
            </li>
          ))}
        </ol>
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/[0.06]">
          <div className={running ? 'h-full w-1/3 shimmer-bar' : 'h-full w-full bg-gradient-to-r from-accent-cyan via-accent-violet to-accent-pink'} />
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="glass-panel flex flex-col items-center justify-center py-5">
          <HealthRing score={report.health_score} size={132} />
          <p className="mt-2 text-[11px] uppercase tracking-widest text-slate-400">Health score</p>
          <p className="text-[11px] text-slate-500">{full}/6 categories at full weight</p>
        </div>
        <Kpi label="Findings" value={report.findings.length} color="#00E5FF" sub={`${report.findings.filter((f) => f.severity === 'info').length} informational`} Icon={IconChip} />
        <Kpi label="Critical / High" value={critical + high} color="#EF4444" sub={`${critical} critical · ${high} high`} Icon={IconShield} />
        <Kpi label="Claims checked" value={report.claims.length} color="#22C55E" sub={`${verified} supported by content`} Icon={IconSpark} />
      </section>

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {agents.map((a) => (
          <div key={a.name} className="glass-panel flex items-start gap-3 p-3.5">
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${a.ok ? 'bg-accent-green/15 text-accent-green' : 'bg-white/[0.05] text-slate-500'}`}><a.Icon className="h-[18px] w-[18px]" /></span>
            <span className="min-w-0">
              <span className="flex items-center gap-1.5">
                <span className={`h-1.5 w-1.5 rounded-full ${a.ok ? 'bg-accent-green' : 'bg-slate-600'}`} />
                <span className="truncate text-[12.5px] font-semibold text-white">{a.name}</span>
              </span>
              <span className="mt-0.5 block text-[10.5px] leading-snug text-slate-500">{a.detail}</span>
            </span>
          </div>
        ))}
      </section>

      <section className="grid gap-3 xl:grid-cols-2">
        <div className="glass-panel p-4">
          <h2 className="section-title">Severity breakdown</h2>
          <p className="section-sub">Distribution of detected findings</p>
          <div className="mt-3 flex flex-col items-center gap-5 sm:flex-row">
            <SeverityDonut data={donut} centerLabel="Findings" />
            <ul className="grid w-full flex-1 grid-cols-2 gap-2">
              {donut.map((d) => (
                <li key={d.label} className="flex items-center gap-2 text-[11.5px]">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: d.color }} />
                  <span className="text-slate-300">{d.label}</span>
                  <span className="ml-auto tabular-nums text-slate-400">{d.value} · {pct(d.value, donut.reduce((s, x) => s + x.value, 0))}%</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="glass-panel p-4">
          <h2 className="section-title">Category scores</h2>
          <p className="section-sub">Weighted formula · deductions clamped per category</p>
          <div className="mt-3">
            {report.category_scores.map((c) => (
              <MetricsBar key={c.category} label={CATEGORY_META[c.category].label} value={c.score} max={c.weight} color={CATEGORY_META[c.category].color} />
            ))}
          </div>
          <div className="mt-3 border-t border-white/10 pt-3">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-[11px] uppercase tracking-widest text-slate-500">Score trend</span>
              <span className="text-[11px] text-slate-500">{trend.length} run{trend.length === 1 ? '' : 's'}</span>
            </div>
            <Sparkline values={trend} label="Health score across stored runs" />
          </div>
        </div>
      </section>

      <section className="glass-panel p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="section-title">Findings — live</h2>
            <p className="section-sub">Severity edge · exact location · quoted evidence · age</p>
          </div>
          <span className="badge-mode">{mode === 'live' ? 'LIVE' : 'SAMPLE'}</span>
        </div>
        <FindingsTable findings={report.findings} query={query} emptyTitle="No matching findings" emptyBody="Adjust the filter in the header to see more rows." />
      </section>

      <section className="glass-panel p-4">
        <h2 className="section-title">Live activity feed</h2>
        <p className="section-sub">Real events from this session</p>
        {events.length === 0 ? (
          <p className="mt-3 text-[12px] text-slate-500">No events recorded yet.</p>
        ) : (
          <ul className="mt-3 space-y-1.5 font-mono text-[11.5px]">
            {events.slice(0, 8).map((e) => (
              <li key={e.id} className="flex gap-2">
                <span className="shrink-0 text-slate-600">{new Date(e.at).toLocaleTimeString(undefined, { hour12: false })}</span>
                <span className={e.kind === 'error' ? 'text-accent-red' : e.kind === 'success' ? 'text-accent-green' : e.kind === 'warn' ? 'text-accent-gold' : 'text-slate-300'}>{e.text}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Kpi({ label, value, color, sub, Icon }: { label: string; value: number; color: string; sub: string; Icon: (p: { className?: string }) => ReactElement }) {
  return (
    <div className="glass-panel flex flex-col justify-center p-4">
      <div className="flex items-center justify-between">
        <span className="text-[10px] uppercase tracking-[0.16em] text-slate-500">{label}</span>
        <span className="grid h-7 w-7 place-items-center rounded-lg" style={{ background: `${color}1f`, color }}><Icon className="h-4 w-4" /></span>
      </div>
      <span className="mt-1.5 text-4xl font-extrabold tabular-nums" style={{ color }}><AnimatedCounter end={value} /></span>
      <span className="mt-0.5 text-[11px] text-slate-500">{sub}</span>
    </div>
  );
}
