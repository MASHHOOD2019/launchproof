import { useState } from 'react';
import type { Finding } from '../lib/types';
import { CATEGORY_META, SEVERITY_META, matchesQuery, relativeAge, severityRank } from '../lib/format';
import { IconCheck, IconChevron } from './Icons';
import { EmptyState } from './EmptyState';

interface Props { findings: Finding[]; query?: string; emptyTitle?: string; emptyBody?: string; max?: number }

export function FindingsTable({ findings, query = '', emptyTitle = 'No findings', emptyBody = 'Nothing matched the current filter.', max }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const rows = findings
    .filter((f) => matchesQuery([f.title, f.location, f.evidence, f.category, f.impact, f.recommendation], query))
    .sort((a, b) => severityRank(a.severity) - severityRank(b.severity));
  const shown = typeof max === 'number' ? rows.slice(0, max) : rows;

  if (!rows.length) return <EmptyState icon={<IconCheck />} title={emptyTitle} body={emptyBody} />;

  return (
    <ul className="space-y-1.5" role="list">
      {shown.map((f) => {
        const meta = SEVERITY_META[f.severity];
        const expanded = open === f.id;
        return (
          <li key={f.id} className={`finding-row ${meta.edge}`}>
            <button
              type="button"
              className="flex w-full items-start gap-3 px-3 py-2.5 text-left touch-target"
              aria-expanded={expanded}
              onClick={() => setOpen(expanded ? null : f.id)}
            >
              <span className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wider ${meta.chip}`}>{meta.label}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold text-white">{f.title}</span>
                <span className="mt-0.5 block truncate font-mono text-[10.5px] text-slate-500">{f.location}</span>
                <span className="mt-0.5 block truncate font-mono text-[10.5px] text-slate-400">{f.evidence}</span>
              </span>
              <span className="hidden shrink-0 items-center gap-2 sm:flex">
                <span className="rounded px-1.5 py-0.5 text-[9px] font-medium" style={{ background: `${CATEGORY_META[f.category].color}1f`, color: CATEGORY_META[f.category].color }}>
                  {CATEGORY_META[f.category].label}
                </span>
                <span className="w-14 text-right text-[10px] tabular-nums text-slate-500">{relativeAge(f.detected_at)}</span>
              </span>
              <IconChevron className={`mt-0.5 h-4 w-4 shrink-0 text-slate-500 transition-transform ${expanded ? 'rotate-90' : ''}`} />
            </button>
            {expanded ? (
              <div className="border-t border-white/10 px-3 py-2.5 pl-[4.2rem] text-[12px] leading-relaxed">
                <p className="text-slate-400"><span className="text-slate-500">Impact · </span>{f.impact}</p>
                <p className="mt-1 text-accent-cyan"><span className="text-slate-500">Fix · </span>{f.recommendation}</p>
                <p className="mt-1 font-mono text-[10.5px] text-slate-600">detected {f.detected_at}{f.screenshot_path ? ` · proof ${f.screenshot_path}` : ' · no screenshot attached'}</p>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
