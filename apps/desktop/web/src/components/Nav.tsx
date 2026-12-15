import type { ReactNode } from 'react';
import type { AppEvent, Mode, ScreenId } from '../lib/types';
import { Sidebar } from './Sidebar';
import { BottomNav } from './BottomNav';
import { TopBar } from './TopBar';

interface Props {
  screen: ScreenId;
  go: (s: ScreenId) => void;
  mode: Mode;
  findingCount: number;
  query: string;
  setQuery: (q: string) => void;
  events: AppEvent[];
  onRun: (url: string) => void;
  running: boolean;
  error: string | null;
  initialUrl: string;
  children: ReactNode;
}

/** Single navigation owner: sidebar on desktop, bottom bar on mobile. Never both. */
export function Nav(props: Props) {
  const { screen, go, mode, findingCount, query, setQuery, events, onRun, running, error, initialUrl, children } = props;
  if (screen === 'landing') return <>{children}</>;
  return (
    <div className="relative z-10 min-h-screen">
      <Sidebar screen={screen} go={go} mode={mode} findingCount={findingCount} />
      <div className="flex min-h-screen flex-col md:pl-[248px]">
        <TopBar
          screen={screen} go={go} mode={mode} query={query} setQuery={setQuery}
          events={events} onRun={onRun} running={running} error={error} initialUrl={initialUrl}
        />
        <main className="flex-1 pb-[92px] md:pb-8">{children}</main>
        <footer className="hidden border-t border-white/10 px-7 py-5 text-[11px] text-slate-500 md:block">
          Founder: <a className="text-accent-cyan hover:underline" href="https://www.linkedin.com/in/mashhood-ali-514862296" target="_blank" rel="noreferrer noopener">Mashhood Ali</a>
          {' · '}<a className="text-accent-violet hover:underline" href="https://github.com/MASHHOOD2019" target="_blank" rel="noreferrer noopener">GitHub</a>
          {' · MIT License · Read-only audits · No data is ever submitted to audited sites.'}
        </footer>
      </div>
      <BottomNav screen={screen} go={go} findingCount={findingCount} />
    </div>
  );
}
