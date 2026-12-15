import { useEffect, useState } from 'react';

interface Props { label: string; value: number; max?: number; color: string; hint?: string }

export function MetricsBar({ label, value, max = 100, color, hint }: Props) {
  const [w, setW] = useState(0);
  const target = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  useEffect(() => {
    const t = window.setTimeout(() => setW(target), 80);
    return () => window.clearTimeout(t);
  }, [target]);

  return (
    <div className="mb-3.5">
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <span className="text-[13px] font-medium text-slate-200">{label}</span>
        <span className="text-[13px] font-bold tabular-nums" style={{ color }}>{value}<span className="text-slate-500">/{max}</span></span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
        <div
          className="h-full rounded-full"
          style={{ width: `${w}%`, background: `linear-gradient(90deg, ${color}55, ${color})`, transition: 'width 1000ms cubic-bezier(.22,1,.36,1)', boxShadow: `0 0 12px -2px ${color}88` }}
        />
      </div>
      {hint ? <p className="mt-1 text-[10px] text-slate-500">{hint}</p> : null}
    </div>
  );
}
