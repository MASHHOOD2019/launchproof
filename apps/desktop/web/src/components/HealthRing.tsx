import { useEffect, useId, useState } from 'react';

interface Props { score: number; size?: number; caption?: string; max?: number }

export function HealthRing({ score, size = 140, caption, max = 100 }: Props) {
  const gid = useId().replace(/:/g, '');
  const [shown, setShown] = useState(score);
  useEffect(() => {
    const t = window.setTimeout(() => setShown(score), 60);
    return () => window.clearTimeout(t);
  }, [score]);

  const stroke = Math.max(6, Math.round(size / 14));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const ratio = max > 0 ? Math.min(1, Math.max(0, shown / max)) : 0;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" role="img" aria-label={`Health score ${score} of ${max}`}>
        <defs>
          <linearGradient id={`hr-${gid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#00E5FF" />
            <stop offset="52%" stopColor="#8B5CF6" />
            <stop offset="100%" stopColor="#EC4899" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`url(#hr-${gid})`} strokeWidth={stroke}
          strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - ratio * c}
          style={{ transition: 'stroke-dashoffset 1100ms cubic-bezier(.22,1,.36,1)', filter: 'drop-shadow(0 0 6px rgba(139,92,246,.45))' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-extrabold leading-none" style={{ fontSize: size * 0.3 }}>{score}</span>
        <span className="text-slate-500" style={{ fontSize: Math.max(10, size * 0.1) }}>/{max}</span>
        {caption ? <span className="mt-1 text-[10px] uppercase tracking-widest text-slate-400">{caption}</span> : null}
      </div>
    </div>
  );
}
