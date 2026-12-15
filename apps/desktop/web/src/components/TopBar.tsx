import { useEffect, useRef, useState } from 'react';
import type { AppEvent, Mode, ScreenId } from '../lib/types';
import { relativeAge } from '../lib/format';
import { IconBell, IconClose, IconPlay, IconSearch, IconShield } from './Icons';
import { AuditForm } from './AuditForm';

interface Props {
  screen: ScreenId;
  go: (s: ScreenId) => void;
  mode: Mode;
  query: string;
  setQuery: (q: string) => void;
  events: AppEvent[];
  onRun: (url: string) => void;
  running: boolean;
  error: string | null;
  initialUrl: string;
}

const TITLES: Record<ScreenId, string> = {
  landing: 'LaunchProof', dashboard: 'Live Audit Dashboard', report: 'Website Audit · Findings Report',
  loop: 'Agent Loop · Before & After', history: 'Audit History & Trends', settings: 'Settings & Scheduled Watch',
};

export function TopBar({ screen, go, mode, query, setQuery, events, onRun, running, error, initialUrl }: Props) {
  const [bell, setBell] = useState(false);
  const [runOpen, setRunOpen] = useState(false);
  const [seen, setSeen] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const unread = Math.max(0, events.length - seen);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) { setBell(false); setRunOpen(false); }
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setBell(false); setRunOpen(false); } };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, []);

  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#070b1c]/85 backdrop-blur-xl" ref={wrap}>
      <div className="flex items-center gap-3 px-4 py-3 md:px-7">
        <button type="button" onClick={() => go('landing')} className="flex items-center gap-2 md:hidden touch-target" aria-label="LaunchProof home">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-accent-cyan/25 to-accent-pink/25 text-accent-cyan"><IconShield className="h-5 w-5" /></span>
        </button>

        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[15px] font-bold tracking-tight text-white md:text-[19px]">{TITLES[screen]}</h1>
          <p className="hidden items-center gap-2 text-[11px] text-slate-500 md:flex">
            <span className={`h-1.5 w-1.5 rounded-full ${mode === 'live' ? 'bg-accent-green pulse-dot' : 'bg-accent-gold'}`} />
            {mode === 'live' ? 'LIVE · Rust engine connected' : 'SAMPLE · offline fixture data'}
          </p>
        </div>

        <div className="relative hidden lg:block">
          <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter findings…"
            aria-label="Filter findings"
            className="w-56 rounded-xl border border-white/10 bg-white/[0.04] py-2 pl-9 pr-3 text-[13px] text-white placeholder:text-slate-600"
          />
        </div>

        <div className="relative">
          <button
            type="button"
            className="icon-btn relative"
            aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
            aria-expanded={bell}
            onClick={() => { setBell((v) => !v); setRunOpen(false); setSeen(events.length); }}
          >
            <IconBell className="h-[18px] w-[18px]" />
            {unread > 0 ? <span className="absolute -right-0.5 -top-0.5 min-w-[16px] rounded-full bg-accent-pink px-1 text-[9px] font-bold leading-4 text-white">{unread}</span> : null}
          </button>
          {bell ? (
            <div className="absolute right-0 top-12 z-50 w-[min(92vw,340px)] glass-panel p-3 shadow-2xl">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-[13px] font-bold text-white">Activity</h2>
                <button type="button" className="icon-btn h-7 w-7" onClick={() => setBell(false)} aria-label="Close notifications"><IconClose className="h-4 w-4" /></button>
              </div>
              {events.length === 0 ? (
                <p className="px-1 py-4 text-[12px] text-slate-500">No events yet. Run an audit to populate the feed.</p>
              ) : (
                <ul className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                  {events.slice(0, 24).map((e) => (
                    <li key={e.id} className="flex gap-2 rounded-lg bg-white/[0.03] px-2.5 py-2">
                      <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${e.kind === 'error' ? 'bg-accent-red' : e.kind === 'warn' ? 'bg-accent-gold' : e.kind === 'success' ? 'bg-accent-green' : 'bg-accent-cyan'}`} />
                      <span className="min-w-0">
                        <span className="block text-[12px] leading-snug text-slate-200">{e.text}</span>
                        <span className="block text-[10px] text-slate-600">{relativeAge(e.at)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </div>

        <button type="button" className="btn-primary touch-target px-3 py-2 text-[13px] md:px-4" onClick={() => { setRunOpen((v) => !v); setBell(false); }} aria-expanded={runOpen}>
          <IconPlay className="h-4 w-4" />
          <span className="hidden sm:inline">{running ? 'Auditing…' : 'Run audit'}</span>
        </button>
      </div>

      {runOpen ? (
        <div className="border-t border-white/10 px-4 py-3 md:px-7">
          <AuditForm compact onRun={(u) => { onRun(u); setRunOpen(false); }} running={running} error={error} sampleMode={mode === 'sample'} initialUrl={initialUrl} />
        </div>
      ) : null}

      <div className="px-4 pb-3 lg:hidden">
        <div className="relative">
          <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter findings…"
            aria-label="Filter findings"
            className="w-full rounded-xl border border-white/10 bg-white/[0.04] py-2.5 pl-9 pr-3 text-[13px] text-white placeholder:text-slate-600 touch-target"
          />
        </div>
      </div>
    </header>
  );
}
