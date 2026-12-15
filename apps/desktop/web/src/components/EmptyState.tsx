import type { ReactNode } from 'react';

interface Props { icon?: ReactNode; title: string; body: string; action?: ReactNode }

export function EmptyState({ icon, title, body, action }: Props) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-12 text-center">
      {icon ? <span className="grid h-12 w-12 place-items-center rounded-xl bg-white/[0.05] text-slate-400">{icon}</span> : null}
      <h3 className="text-base font-semibold text-slate-200">{title}</h3>
      <p className="max-w-[52ch] text-[13px] leading-relaxed text-slate-500">{body}</p>
      {action}
    </div>
  );
}
