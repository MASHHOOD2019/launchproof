import { useEffect, useRef, useState } from 'react';

interface Props { end: number; duration?: number; className?: string }

export function AnimatedCounter({ end, duration = 850, className }: Props) {
  const [n, setN] = useState(end);
  const from = useRef(end);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setN(end); return; }
    const start = performance.now();
    const origin = from.current;
    let raf = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setN(Math.round(origin + (end - origin) * eased));
      if (p < 1) raf = requestAnimationFrame(step);
      else from.current = end;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [end, duration]);
  return <span className={className}>{n}</span>;
}
