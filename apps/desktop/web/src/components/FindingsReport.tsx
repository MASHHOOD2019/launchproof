import type { ExportFormat, ScreenProps } from '../lib/types';
import { CLAIM_META, SEVERITIES, SEVERITY_META, fullDate, matchesQuery } from '../lib/format';
import { ScreenshotCard } from './ScreenshotCard';
import { FindingsTable } from './FindingsTable';
import { EmptyState } from './EmptyState';
import { IconDownload, IconExport, IconImage, IconShield } from './Icons';

const FORMATS: ExportFormat[] = ['html', 'pdf', 'json'];

export function FindingsReport(props: ScreenProps) {
  const { report, mode, capture, captureBusy, onCapture, onExport, exportBusy, lastExport, query } = props;

  if (!report) {
    return <div className="page"><EmptyState icon={<IconShield />} title="No report to show" body="Run an audit first. The findings report is generated from a real report object — never from mock rows." /></div>;
  }

  const desktopSrc = capture ? `data:image/png;base64,${capture.desktop.png_base64}` : null;
  const mobileSrc = capture ? `data:image/png;base64,${capture.mobile.png_base64}` : null;
  const counts = SEVERITIES.map((s) => ({ sev: s, n: report.findings.filter((f) => f.severity === s).length }));
  const claims = report.claims.filter((c) => matchesQuery([c.raw, c.value, c.evidence, c.status], query));

  return (
    <div className="page">
      <section className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-[0.18em] text-slate-500">Report</p>
          <h2 className="truncate text-2xl font-extrabold tracking-tight text-white">{report.url}</h2>
          <p className="mt-0.5 text-[12px] text-slate-500">Scanned {fullDate(report.finished_at ?? report.started_at)} · health {report.health_score}/100 · <span className="badge-mode">{mode === 'live' ? 'LIVE' : 'SAMPLE'}</span></p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-ghost touch-target" onClick={onCapture} disabled={captureBusy || mode !== 'live'}>
            {captureBusy ? <><span className="spinner" aria-hidden="true" /> Capturing…</> : <><IconImage className="h-4 w-4" /> Capture proof</>}
          </button>
          {FORMATS.map((f) => (
            <button key={f} type="button" className="btn-primary touch-target px-3.5 py-2 text-[13px]" onClick={() => onExport(f)} disabled={exportBusy !== null}>
              {exportBusy === f ? <span className="spinner" aria-hidden="true" /> : <IconExport className="h-4 w-4" />} {f.toUpperCase()}
            </button>
          ))}
        </div>
      </section>

      {mode !== 'live' ? (
        <p className="rounded-xl border border-accent-gold/25 bg-accent-gold/10 px-3.5 py-2.5 text-[12px] text-accent-gold">
          Browser mode: exports download locally and CDP capture is unavailable. Desktop mode writes files through the Rust <span className="font-mono">export_report</span> command and returns the saved path.
        </p>
      ) : null}
      {lastExport ? (
        <p className="flex items-center gap-2 rounded-xl border border-accent-green/25 bg-accent-green/10 px-3.5 py-2.5 text-[12px] text-accent-green">
          <IconDownload className="h-4 w-4 shrink-0" /> Saved: <span className="font-mono break-all">{lastExport}</span>
        </p>
      ) : null}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {counts.filter((c) => c.sev !== 'info').map(({ sev, n }) => {
          const m = SEVERITY_META[sev];
          return (
            <div key={sev} className="glass-panel p-4 text-center" style={{ borderTop: `3px solid ${m.color}` }}>
              <p className="text-[10px] uppercase tracking-[0.16em]" style={{ color: m.color }}>{m.label}</p>
              <p className="mt-1 text-4xl font-extrabold tabular-nums" style={{ color: m.color }}>{n}</p>
              <p className="mt-0.5 text-[10.5px] text-slate-500">{sev === 'critical' ? 'Immediate action' : sev === 'high' ? 'Fix before launch' : sev === 'medium' ? 'Plan this sprint' : 'Monitor'}</p>
            </div>
          );
        })}
      </section>

      <section>
        <h2 className="section-title">Screenshot proof — desktop &amp; mobile</h2>
        <p className="section-sub">Real captures only. Empty frames state exactly why no image is attached.</p>
        <div className="mt-3 grid gap-3 lg:grid-cols-[1.55fr_1fr]">
          <ScreenshotCard viewport="desktop" src={desktopSrc} width={capture?.desktop.width} height={capture?.desktop.height} caption={report.url} status={capture ? `Saved to ${capture.desktop_path}` : undefined} />
          <ScreenshotCard viewport="mobile" src={mobileSrc} width={capture?.mobile.width} height={capture?.mobile.height} status={capture ? `Saved to ${capture.mobile_path}` : undefined} />
        </div>
      </section>

      <section className="grid gap-3 xl:grid-cols-[1.4fr_1fr]">
        <div className="glass-panel p-4">
          <h2 className="section-title">Findings grouped by severity</h2>
          <p className="section-sub">Expand a row for impact and the concrete fix</p>
          <div className="mt-3 space-y-4">
            {SEVERITIES.map((sev) => {
              const rows = report.findings.filter((f) => f.severity === sev);
              if (!rows.length) return null;
              const m = SEVERITY_META[sev];
              return (
                <div key={sev}>
                  <h3 className="mb-1.5 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em]" style={{ color: m.color }}>
                    <span className="h-2 w-2 rounded-sm" style={{ background: m.color }} />{m.label} · {rows.length}
                  </h3>
                  <FindingsTable findings={rows} query={query} />
                </div>
              );
            })}
          </div>
        </div>

        <div className="glass-panel p-4">
          <h2 className="section-title">Claim verification</h2>
          <p className="section-sub">Quoted evidence from the crawled document</p>
          {claims.length === 0 ? (
            <p className="mt-3 text-[12px] text-slate-500">No numeric claims matched the current filter.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-[12px]">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] uppercase tracking-wider text-slate-500">
                    <th className="py-2 pr-2">Claim</th><th className="py-2 pr-2">Status</th><th className="py-2">Quoted evidence</th>
                  </tr>
                </thead>
                <tbody>
                  {claims.map((c) => {
                    const m = CLAIM_META[c.status];
                    return (
                      <tr key={c.id} className="border-b border-white/10 align-top">
                        <td className="py-2.5 pr-2"><span className="font-mono text-white">{c.raw}</span><span className="mt-0.5 block text-[10px] uppercase text-slate-600">{c.kind}</span></td>
                        <td className="py-2.5 pr-2"><span className="rounded px-1.5 py-0.5 text-[9px] font-bold" style={{ background: `${m.color}22`, color: m.color }}>{m.label}</span></td>
                        <td className="py-2.5 font-mono text-[10.5px] leading-relaxed text-slate-400">“{c.evidence}”</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-3 border-t border-white/10 pt-3 text-[10.5px] leading-relaxed text-slate-500">
            Known limit: verification compares a claim against the same document it was extracted from, so it can confirm presence but cannot yet detect a contradiction against a second source. Mismatch detection needs a pricing table or structured data feed.
          </p>
        </div>
      </section>
    </div>
  );
}
