import type { ReactElement } from 'react';
import type { Mode, ScreenId } from '../lib/types';
import { IconDashboard, IconFindings, IconHistory, IconLoop, IconSettings, IconGithub, IconLinkedin, IconShield } from './Icons';

interface Props { screen: ScreenId; go: (s: ScreenId) => void; mode: Mode; findingCount: number }

const ITEMS: { id: ScreenId; label: string; Icon: (p: { className?: string }) => ReactElement }[] = [
  { id: 'dashboard', label: 'Dashboard', Icon: IconDashboard },
  { id: 'report', label: 'Findings', Icon: IconFindings },
  { id: 'loop', label: 'Agent Loop', Icon: IconLoop },
  { id: 'history', label: 'History', Icon: IconHistory },
  { id: 'settings', label: 'Settings', Icon: IconSettings },
];

export function Sidebar({ screen, go, mode, findingCount }: Props) {
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] flex-col border-r border-white/10 bg-[#070b1c]/85 backdrop-blur-xl md:flex">
      <button type="button" onClick={() => go('landing')} className="flex items-center gap-3 px-5 py-5 text-left touch-target" aria-label="LaunchProof home">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-accent-cyan/25 to-accent-pink/25 text-accent-cyan"><IconShield className="h-6 w-6" /></span>
        <span>
          <span className="block text-[17px] font-extrabold leading-tight tracking-tight text-white">LaunchProof</span>
          <span className="block text-[10px] uppercase tracking-[0.18em] text-slate-500">QA Agent</span>
        </span>
      </button>

      <div className="mx-4 mb-4 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${mode === 'live' ? 'bg-accent-green pulse-dot' : 'bg-accent-gold'}`} />
          <span className="text-[12px] font-semibold text-slate-200">{mode === 'live' ? 'Desktop engine' : 'Browser preview'}</span>
        </div>
        <p className="mt-1 text-[10.5px] leading-snug text-slate-500">{mode === 'live' ? 'Rust engine · local SQLite history' : 'SAMPLE fixture · no network calls'}</p>
      </div>

      <nav className="flex-1 space-y-1 px-3" aria-label="Primary">
        {ITEMS.map(({ id, label, Icon }) => {
          const active = screen === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => go(id)}
              aria-current={active ? 'page' : undefined}
              className={`nav-item touch-target ${active ? 'nav-item-active' : ''}`}
            >
              <Icon className="h-[18px] w-[18px] shrink-0" />
              <span className="flex-1 text-left text-[13.5px] font-medium">{label}</span>
              {id === 'report' && findingCount > 0 ? <span className="rounded-full bg-accent-gold/20 px-1.5 py-0.5 text-[10px] font-bold text-accent-gold tabular-nums">{findingCount}</span> : null}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/10 px-5 py-4">
        <p className="text-[11px] font-semibold text-slate-300">Mashhood Ali</p>
        <p className="mb-2 text-[10px] text-slate-500">Founder · AI evaluation &amp; QA</p>
        <div className="flex items-center gap-2">
          <a className="icon-btn" href="https://github.com/MASHHOOD2019" target="_blank" rel="noreferrer noopener" aria-label="GitHub — Mashhood Ali"><IconGithub className="h-4 w-4" /></a>
          <a className="icon-btn" href="https://www.linkedin.com/in/mashhood-ali-514862296" target="_blank" rel="noreferrer noopener" aria-label="LinkedIn — Mashhood Ali"><IconLinkedin className="h-4 w-4" /></a>
          <span className="ml-auto text-[10px] text-slate-600">MIT</span>
        </div>
      </div>
    </aside>
  );
}
