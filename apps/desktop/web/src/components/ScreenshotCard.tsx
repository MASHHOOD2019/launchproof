import { IconImage, IconMonitor, IconPhone } from './Icons';

interface Props {
  viewport: 'desktop' | 'mobile';
  src?: string | null;
  width?: number;
  height?: number;
  status?: string;
  caption?: string;
}

export function ScreenshotCard({ viewport, src, width, height, status, caption }: Props) {
  const mobile = viewport === 'mobile';
  const dims = mobile ? `${width ?? 390}×${height ?? 844}` : `${width ?? 1440}×${height ?? 900}`;
  const label = mobile ? 'Mobile View' : 'Desktop View';

  return (
    <figure className="glass-panel flex flex-col p-4">
      <figcaption className="mb-3 flex items-center gap-2.5">
        <span className={`grid h-9 w-9 place-items-center rounded-lg ${mobile ? 'bg-accent-pink/15 text-accent-pink' : 'bg-accent-cyan/15 text-accent-cyan'}`}>
          {mobile ? <IconPhone /> : <IconMonitor />}
        </span>
        <span className="flex-1">
          <span className="block text-sm font-semibold text-white">{label}</span>
          <span className="block text-[10px] uppercase tracking-widest text-slate-500">{mobile ? 'Mobile' : 'Desktop'} · {dims}</span>
        </span>
      </figcaption>

      <div className={mobile ? 'mx-auto w-full max-w-[260px]' : 'w-full'}>
        <div className={`overflow-hidden border border-white/10 bg-[#080d1f] ${mobile ? 'rounded-[26px] p-2' : 'rounded-xl'}`}>
          {mobile ? (
            <div className="relative overflow-hidden rounded-[20px] bg-black">
              <div className="absolute left-1/2 top-1.5 z-10 h-1.5 w-14 -translate-x-1/2 rounded-full bg-white/25" />
              {src ? <img src={src} alt={`Mobile capture at ${dims}`} className="block w-full" /> : <EmptyShot mobile />}
            </div>
          ) : (
            <div>
              <div className="flex items-center gap-1.5 border-b border-white/10 bg-white/[0.04] px-3 py-2">
                <span className="h-2.5 w-2.5 rounded-full bg-accent-red/70" />
                <span className="h-2.5 w-2.5 rounded-full bg-accent-gold/70" />
                <span className="h-2.5 w-2.5 rounded-full bg-accent-green/70" />
                <span className="ml-2 flex-1 truncate rounded bg-black/40 px-2 py-1 font-mono text-[10px] text-slate-400">{caption ?? 'about:blank'}</span>
              </div>
              {src ? <img src={src} alt={`Desktop capture at ${dims}`} className="block w-full" /> : <EmptyShot />}
            </div>
          )}
        </div>
      </div>

      {status ? <p className="mt-3 break-all text-[11px] leading-relaxed text-accent-gold">{status}</p> : null}
    </figure>
  );
}

function EmptyShot({ mobile = false }: { mobile?: boolean }) {
  return (
    <div className={`flex flex-col items-center justify-center gap-2 px-5 text-center ${mobile ? 'aspect-[390/844]' : 'aspect-[16/9]'}`} style={{ background: 'radial-gradient(120% 90% at 50% 0%, rgba(139,92,246,.14), transparent 60%)' }}>
      <IconImage className="h-7 w-7 text-slate-600" />
      <p className="text-[12px] font-semibold text-slate-400">No screenshot captured</p>
      <p className="max-w-[34ch] text-[10px] leading-relaxed text-slate-600">
        LaunchProof never shows a mock image. Start Chrome with <span className="font-mono text-slate-500">--remote-debugging-port=9222</span>, then run <span className="text-slate-500">Capture proof</span> to attach a real {mobile ? '390px' : '1440px'} capture.
      </p>
    </div>
  );
}
