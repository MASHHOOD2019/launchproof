import { useId } from 'react';

interface Slice { label: string; value: number; color: string }
interface Props { data: Slice[]; size?: number; centerLabel?: string }

export function SeverityDonut({ data, size = 176, centerLabel = 'Total' }: Props) {
  const gid = useId().replace(/:/g, '');
  const total = data.reduce((s, d) => s + d.value, 0);
  const stroke = size * 0.13;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  let acc = 0;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" role="img" aria-label={`Severity distribution, ${total} findings`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={stroke} />
        {total > 0 && data.filter((d) => d.value > 0).map((d, i) => {
          const len = (d.value / total) * c;
          const dash = `${len} ${c - len}`;
          const offset = -acc;
          acc += len;
          return (
            <circle
              key={`${gid}-${i}`} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={d.color}
              strokeWidth={stroke} strokeDasharray={dash} strokeDashoffset={offset}
              style={{ transition: 'stroke-dasharray 800ms cubic-bezier(.22,1,.36,1)' }}
            >
              <title>{`${d.label}: ${d.value}`}</title>
            </circle>
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-extrabold leading-none">{total}</span>
        <span className="mt-1 text-[10px] uppercase tracking-widest text-slate-400">{centerLabel}</span>
      </div>
    </div>
  );
}
