import type { ReactElement } from 'react';
import type { ScreenId } from '../lib/types';
import { IconDashboard, IconFindings, IconHistory, IconLoop, IconSettings } from './Icons';

interface Props { screen: ScreenId; go: (s: ScreenId) => void; findingCount: number }

const ITEMS: { id: ScreenId; label: string; Icon: (p: { className?: string }) => ReactElement }[] = [
  { id: 'dashboard', label: 'Dashboard', Icon: IconDashboard },
  { id: 'report', label: 'Findings', Icon: IconFindings },
  { id: 'loop', label: 'Loop', Icon: IconLoop },
  { id: 'history', label: 'History', Icon: IconHistory },
  { id: 'settings', label: 'Settings', Icon: IconSettings },
];

export function BottomNav({ screen, go, findingCount }: Props) {
  return (
    <nav className="bottom-nav md:hidden" aria-label="Primary">
      <div className="flex items-stretch justify-around gap-0.5 px-1.5 py-1.5">
        {ITEMS.map(({ id, label, Icon }) => {
          const active = screen === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => go(id)}
              aria-current={active ? 'page' : undefined}
              aria-label={label}
              className={`bottom-item touch-target ${active ? 'bottom-item-active' : ''}`}
            >
              <span className="relative">
                <Icon className="h-[20px] w-[20px]" />
                {id === 'report' && findingCount > 0 ? <span className="absolute -right-2 -top-1.5 min-w-[15px] rounded-full bg-accent-gold px-1 text-[9px] font-bold leading-[15px] text-[#050816]">{findingCount}</span> : null}
              </span>
              <span className="text-[10px] font-medium leading-none">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
