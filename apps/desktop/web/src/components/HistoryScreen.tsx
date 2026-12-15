import { useId } from 'react';
import type { ScreenProps } from '../lib/types';
import { fullDate, shortDate, signed } from '../lib/format';
import { EmptyState } from './EmptyState';
import { IconHistory } from './Icons';

export function HistoryScreen(props: ScreenProps) {
  const { history, mode, report } = props;
  const gid = useId().replace(/:/g, '');
  const chrono = history;
  const rows = [...history].reverse();

  if (!rows.length) {
    return (
      <div className="page">
        <EmptyState
          icon={<IconHistory />}
          title="No history yet"
          body={mode === 'live'
            ? 'Every audit is appended to local SQLite. Run two or more audits on the same URL to unlock the trend line and regression deltas.'
            : 'Browser mode does not persist runs. Open the desktop app to build real history, or run the SAMPLE audit to see the fixture timeline.'}
        />
      </div>
    );
  }

  const scores = chrono.map((r) => r.health_score);
  const min = Math.min(...scores, 0);
  const max = 100;
  const span = max - min || 1;
  const W = 720;
  const H = 240;
  const padL = 34;
  const padB = 26;
  const padT = 22;
  const padR = 12;
  const pts = chrono.map((r, i) => {
    const x = padL + (chrono.length === 1 ? 0.5 : i / (chrono.length - 1)) * (W - padL - padR);
    const y = padT + (1 - (r.health_score - min) / span) * (H - padT - padB);
    return { x, y, r };
  });
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const area = `${line} L${pts[pts.length - 1].x.toFixed(1)} ${H - padB} L${pts[0].x.toFixed(1)} ${H - padB} Z`;
  const ticks = [0, 25, 50, 75, 100].filter((t) => t >= min);
  const best = Math.max(...scores);
  const delta = scores[scores.length - 1] - scores[0];

  return (
    <div className="page">
      <section className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-slate-500">History</p>
          <h2 className="text-2xl font-extrabold tracking-tight text-white">{rows.length} stored run{rows.length === 1 ? '' : 's'}</h2>
          <p className="mt-0.5 text-[12px] text-slate-500">{mode === 'live' ? 'Read from SQLite via get_history' : 'SAMPLE fixture revisions — not measurements of a live site'}</p>
        </div>
        <span className="badge-mode">{mode === 'live' ? 'LIVE' : 'SAMPLE'}</span>
      </section>

      <section className="glass-panel p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="section-title">Score trend</h2>
            <p className="section-sub">Health score per stored run</p>
          </div>
          <p className="text-[12px]">
            <span className={delta >= 0 ? 'text-accent-green' : 'text-accent-red'}>{delta >= 0 ? '↗' : '↘'} {signed(delta)} overall</span>
            <span className="text-slate-500"> · best {best}/100</span>
          </p>
        </div>
        <div className="overflow-x-auto">
          <svg viewBox={`0 0 ${W} ${H}`} className="h-[240px] w-full min-w-[520px]" role="img" aria-label="Health score trend across runs">
            <defs>
              <linearGradient id={`hg-${gid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#00E5FF" stopOpacity="0.34" />
                <stop offset="55%" stopColor="#8B5CF6" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0" />
              </linearGradient>
              <linearGradient id={`hl-${gid}`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#00E5FF" /><stop offset="60%" stopColor="#8B5CF6" /><stop offset="100%" stopColor="#EC4899" />
              </linearGradient>
            </defs>
            {ticks.map((t) => {
              const y = padT + (1 - (t - min) / span) * (H - padT - padB);
              return (
                <g key={t}>
                  <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="rgba(255,255,255,0.07)" strokeWidth="1" />
                  <text x={padL - 8} y={y + 3.5} textAnchor="end" fontSize="10" fill="#64748b">{t}</text>
                </g>
              );
            })}
            <path d={area} fill={`url(#hg-${gid})`} />
            <path d={line} fill="none" stroke={`url(#hl-${gid})`} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            {pts.map((p, i) => (
              <g key={p.r.id}>
                <circle cx={p.x} cy={p.y} r="4.5" fill="#050816" stroke="#8B5CF6" strokeWidth="2" />
                <text x={p.x} y={p.y - 10} textAnchor="middle" fontSize="10" fontWeight="700" fill="#e2e8f0">{p.r.health_score}</text>
                <text x={p.x} y={H - 8} textAnchor="middle" fontSize="10" fill="#64748b">{shortDate(p.r.finished_at ?? p.r.started_at)}</text>
                {i === pts.length - 1 ? <circle cx={p.x} cy={p.y} r="8" fill="none" stroke="#EC4899" strokeWidth="1.5" opacity="0.55" /> : null}
              </g>
            ))}
          </svg>
        </div>
      </section>

      <section className="glass-panel p-4">
        <h2 className="section-title">Audit table</h2>
        <p className="section-sub">Newest first · delta versus the previous stored run</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-white/10 text-[10px] uppercase tracking-wider text-slate-500">
                <th className="py-2 pr-3">Date</th><th className="py-2 pr-3">URL</th><th className="py-2 pr-3">Findings</th><th className="py-2 pr-3">Score</th><th className="py-2">Change</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const prev = rows[i + 1];
                const d = prev ? r.health_score - prev.health_score : 0;
                const color = r.health_score >= 90 ? '#22C55E' : r.health_score >= 70 ? '#F59E0B' : '#EF4444';
                const isCurrent = report?.id === r.id;
                return (
                  <tr key={r.id} className={`border-b border-white/10 ${isCurrent ? 'bg-accent-violet/10' : ''}`}>
                    <td className="py-2.5 pr-3 text-slate-400">{fullDate(r.finished_at ?? r.started_at)}</td>
                    <td className="max-w-[240px] truncate py-2.5 pr-3 font-mono text-[11px] text-slate-300">{r.url}</td>
                    <td className="py-2.5 pr-3 tabular-nums text-slate-300">{r.findings.length}</td>
                    <td className="py-2.5 pr-3">
                      <span className="rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums" style={{ background: `${color}22`, color }}>{r.health_score}</span>
                    </td>
                    <td className="py-2.5">
                      {prev ? <span className={`text-[11.5px] font-semibold ${d > 0 ? 'text-accent-green' : d < 0 ? 'text-accent-red' : 'text-slate-500'}`}>{d > 0 ? '↗' : d < 0 ? '↘' : '→'} {signed(d)}</span> : <span className="text-[11px] text-slate-600">baseline</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
