import { useId } from 'react';

interface Props { values: number[]; color?: string; height?: number; label?: string; unit?: string }

export function Sparkline({ values, color = '#00E5FF', height = 56, label, unit = '' }: Props) {
  const gid = useId().replace(/:/g, '');
  if (values.length < 2) {
    return (
      <div className="flex h-14 items-center text-[11px] text-slate-500">
        Not enough runs yet — a trend needs at least two audits.
      </div>
    );
  }
  const w = 240;
  const h = height;
  const pad = 6;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * (w - pad * 2);
    const y = pad + (1 - (v - min) / span) * (h - pad * 2);
    return [x, y] as const;
  });
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)} ${h} L${pts[0][0].toFixed(1)} ${h} Z`;
  const last = pts[pts.length - 1];
  const delta = values[values.length - 1] - values[0];

  return (
    <div className="w-full">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height }} role="img" aria-label={label ?? 'trend'}>
        <defs>
          <linearGradient id={`sp-${gid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.38" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#sp-${gid})`} />
        <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2" fill="#050816" stroke={color} strokeWidth="1.5" />)}
        <circle cx={last[0]} cy={last[1]} r="3.6" fill={color} />
      </svg>
      <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500">
        <span>{label ?? `${values.length} runs`}</span>
        <span className={delta >= 0 ? 'text-accent-green' : 'text-accent-red'}>
          {delta >= 0 ? '↗' : '↘'} {delta > 0 ? '+' : ''}{delta}{unit}
        </span>
      </div>
    </div>
  );
}
