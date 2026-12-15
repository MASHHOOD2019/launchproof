import type { Finding, ScreenProps } from '../lib/types';
import { buildRoundDeltas } from '../lib/sample';
import { SEVERITY_META, fullDate, signed } from '../lib/format';
import { ScreenshotCard } from './ScreenshotCard';
import { EmptyState } from './EmptyState';
import { IconCheck, IconLoop, IconShield } from './Icons';

export function AgentLoopScreen(props: ScreenProps) {
  const { history, mode, capture, report } = props;
  const chrono = history;

  if (chrono.length < 2) {
    return (
      <div className="page">
        <EmptyState
          icon={<IconLoop />}
          title="The loop needs two runs"
          body="The agent loop compares consecutive audits of the same target: it lists the flaws found in each round, marks the single highest-severity fix applied, and shows before/after deltas. Run at least two audits to populate it."
        />
      </div>
    );
  }

  const rounds = buildRoundDeltas(chrono);
  const before = rounds[0];
  const after = rounds[rounds.length - 1];
  const fullBefore = before.report.category_scores.filter((c) => c.score === c.weight).length;
  const fullAfter = after.report.category_scores.filter((c) => c.score === c.weight).length;

  const metrics = [
    { label: 'Health score', a: before.report.health_score, b: after.report.health_score, unit: '/100', goodUp: true },
    { label: 'Open findings', a: before.report.findings.length, b: after.report.findings.length, unit: '', goodUp: false },
    { label: 'Categories at full weight', a: fullBefore, b: fullAfter, unit: '/6', goodUp: true },
    { label: 'Critical + high', a: before.report.findings.filter((f) => f.severity === 'critical' || f.severity === 'high').length, b: after.report.findings.filter((f) => f.severity === 'critical' || f.severity === 'high').length, unit: '', goodUp: false },
  ];

  const desktopSrc = capture ? `data:image/png;base64,${capture.desktop.png_base64}` : null;
  const mobileSrc = capture ? `data:image/png;base64,${capture.mobile.png_base64}` : null;

  return (
    <div className="page">
      <section className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-slate-500">Agent loop</p>
          <h2 className="text-2xl font-extrabold tracking-tight text-white">Before &amp; after fix comparison</h2>
          <p className="mt-0.5 text-[12px] text-slate-500">{rounds.length} rounds · derived from stored reports · fix-one discipline</p>
        </div>
        <span className="badge-mode">{mode === 'live' ? 'LIVE' : 'SAMPLE'}</span>
      </section>

      <section className="glass-panel p-4">
        <h2 className="section-title">Round timeline</h2>
        <p className="section-sub">Each round closes only on a proof pass</p>
        <ol className="mt-4 flex gap-2 overflow-x-auto pb-2">
          {rounds.map((r, i) => {
            const improved = r.scoreDelta > 0;
            const color = r.report.health_score >= 90 ? '#22C55E' : r.report.health_score >= 70 ? '#F59E0B' : '#EF4444';
            return (
              <li key={r.key} className="min-w-[150px] flex-1">
                <div className="flex items-center gap-2">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 text-[11px] font-bold" style={{ borderColor: color, color, background: `${color}1a` }}>{i + 1}</span>
                  <span className="h-0.5 flex-1 rounded" style={{ background: i === rounds.length - 1 ? 'transparent' : 'rgba(255,255,255,.12)' }} />
                </div>
                <p className="mt-2 text-[12px] font-semibold text-white">{r.report.health_score}/100</p>
                <p className="text-[10.5px] text-slate-500">{r.report.findings.length} findings</p>
                {i > 0 ? <p className={`text-[10.5px] font-semibold ${improved ? 'text-accent-green' : r.scoreDelta < 0 ? 'text-accent-red' : 'text-slate-500'}`}>{improved ? '↗' : r.scoreDelta < 0 ? '↘' : '→'} {signed(r.scoreDelta)}</p> : <p className="text-[10.5px] text-slate-600">baseline</p>}
                <p className="mt-0.5 text-[10px] text-slate-600">{fullDate(r.at)}</p>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="grid gap-3 xl:grid-cols-2">
        <RoundPanel title="Before fix" tag={`Round 1 · ${before.report.health_score}/100`} tone="#EF4444" findings={before.report.findings} />
        <RoundPanel title="After fix" tag={`Round ${rounds.length} · ${after.report.health_score}/100`} tone="#22C55E" findings={after.report.findings} />
      </section>

      <section className="glass-panel p-4">
        <h2 className="section-title">Flaw list per round · fix-one indicator</h2>
        <p className="section-sub">The starred item is the single highest-severity flaw resolved in that round</p>
        <div className="mt-3 space-y-3">
          {rounds.slice(1).map((r, i) => (
            <div key={r.key} className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-accent-violet/20 px-2 py-0.5 text-[10px] font-bold text-accent-violet">ROUND {i + 2}</span>
                <span className="text-[12px] text-slate-300">{r.resolved.length} resolved · {r.introduced.length} introduced</span>
                <span className={`ml-auto text-[12px] font-bold ${r.scoreDelta >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>{signed(r.scoreDelta)} pts</span>
              </div>
              {r.resolved.length === 0 ? (
                <p className="text-[12px] text-slate-500">No flaws closed in this round.</p>
              ) : (
                <ul className="space-y-1">
                  {r.resolved.map((f) => {
                    const m = SEVERITY_META[f.severity];
                    const primary = r.primaryFix?.id === f.id;
                    return (
                      <li key={f.id} className={`flex items-start gap-2 rounded-lg px-2.5 py-1.5 ${primary ? 'bg-accent-green/10 ring-1 ring-accent-green/30' : 'bg-white/[0.02]'}`}>
                        <IconCheck className={`mt-0.5 h-4 w-4 shrink-0 ${primary ? 'text-accent-green' : 'text-slate-600'}`} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12.5px] text-slate-200">{f.title}</span>
                          <span className="block truncate font-mono text-[10px] text-slate-500">{f.location}</span>
                        </span>
                        <span className="shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold" style={{ background: `${m.color}22`, color: m.color }}>{m.label}</span>
                        {primary ? <span className="shrink-0 rounded bg-accent-green/20 px-1.5 py-0.5 text-[9px] font-bold text-accent-green">★ FIX-ONE</span> : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="glass-panel p-4">
        <h2 className="section-title">Metrics comparison</h2>
        <p className="section-sub">Computed from the first and last stored reports</p>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {metrics.map((m) => {
            const d = m.b - m.a;
            const good = m.goodUp ? d >= 0 : d <= 0;
            return (
              <div key={m.label} className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                <p className="text-[10px] uppercase tracking-[0.14em] text-slate-500">{m.label}</p>
                <p className="mt-1.5 flex items-baseline gap-1.5 text-xl font-extrabold tabular-nums">
                  <span className="text-slate-400">{m.a}</span>
                  <span className="text-slate-600">→</span>
                  <span className="text-white">{m.b}</span>
                  <span className="text-[11px] font-medium text-slate-600">{m.unit}</span>
                </p>
                <p className={`mt-0.5 text-[11px] font-semibold ${d === 0 ? 'text-slate-500' : good ? 'text-accent-green' : 'text-accent-red'}`}>
                  {d > 0 ? '↗' : d < 0 ? '↘' : '→'} {signed(d)}{m.unit}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="section-title">Proof panels</h2>
        <p className="section-sub">
          {capture ? 'Captured from the current target in one CDP session.' : 'No captures attached to this comparison yet — frames below state exactly what is missing.'}
        </p>
        <div className="mt-3 grid gap-3 lg:grid-cols-[1.55fr_1fr]">
          <ScreenshotCard viewport="desktop" src={desktopSrc} width={capture?.desktop.width} height={capture?.desktop.height} caption={report?.url} />
          <ScreenshotCard viewport="mobile" src={mobileSrc} width={capture?.mobile.width} height={capture?.mobile.height} />
        </div>
        {!capture ? (
          <p className="mt-2 flex items-start gap-2 text-[11.5px] text-slate-500">
            <IconShield className="mt-0.5 h-4 w-4 shrink-0 text-slate-600" />
            LaunchProof never substitutes a mock screenshot. Run <span className="text-slate-400">Capture proof</span> on the Findings screen the app launches Chrome itself on Windows/Linux.
          </p>
        ) : null}
      </section>
    </div>
  );
}

function RoundPanel({ title, tag, tone, findings }: { title: string; tag: string; tone: string; findings: Finding[] }) {
  const actionable = findings.filter((f) => f.severity !== 'info');
  return (
    <div className="glass-panel p-4" style={{ borderLeft: `3px solid ${tone}` }}>
      <div className="mb-2 flex items-center gap-2">
        <span className="h-2 w-2 rounded-full" style={{ background: tone }} />
        <span className="text-[10px] font-bold uppercase tracking-[0.16em]" style={{ color: tone }}>{title}</span>
        <span className="ml-auto text-[11px] text-slate-500">{tag}</span>
      </div>
      {actionable.length === 0 ? (
        <p className="rounded-lg bg-accent-green/10 px-3 py-4 text-[12.5px] text-accent-green">No actionable flaws remain — only informational flow entries.</p>
      ) : (
        <ul className="space-y-1.5">
          {actionable.slice(0, 6).map((f) => (
            <li key={f.id} className="rounded-lg bg-white/[0.03] px-2.5 py-2" style={{ borderLeft: `2px solid ${SEVERITY_META[f.severity].color}` }}>
              <p className="text-[12.5px] font-semibold text-white">{f.title}</p>
              <p className="mt-0.5 truncate font-mono text-[10px] text-slate-500">{f.location}</p>
              <p className="mt-0.5 truncate font-mono text-[10px] text-slate-400">{f.evidence}</p>
            </li>
          ))}
          {actionable.length > 6 ? <li className="px-2.5 text-[11px] text-slate-500">+{actionable.length - 6} more in the Findings screen</li> : null}
        </ul>
      )}
    </div>
  );
}
