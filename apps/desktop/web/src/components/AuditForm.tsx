import { useState } from 'react';
import type { FormEvent } from 'react';
import { IconPlay } from './Icons';

interface Props {
  onRun: (url: string) => void;
  running: boolean;
  error: string | null;
  sampleMode: boolean;
  compact?: boolean;
  initialUrl?: string;
}

export function AuditForm({ onRun, running, error, sampleMode, compact = false, initialUrl = '' }: Props) {
  const [url, setUrl] = useState(initialUrl);
  const [local, setLocal] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (running) return;
    const value = url.trim();
    if (!value) { setLocal('Enter a URL to audit.'); return; }
    try {
      const parsed = new URL(value);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') { setLocal('Only http and https URLs are supported.'); return; }
    } catch {
      setLocal('That is not a valid URL. Example: https://example.com');
      return;
    }
    setLocal(null);
    onRun(value);
  };

  const shown = local ?? error;

  return (
    <form onSubmit={submit} className={compact ? 'w-full' : 'mx-auto w-full max-w-2xl'} noValidate>
      <div className={`glass-panel flex flex-col gap-2 p-2 sm:flex-row ${compact ? 'sm:items-center' : ''}`}>
        <label htmlFor={compact ? 'audit-url-compact' : 'audit-url'} className="sr-only">Website URL</label>
        <input
          id={compact ? 'audit-url-compact' : 'audit-url'}
          type="url"
          inputMode="url"
          autoComplete="url"
          value={url}
          onChange={(e) => { setUrl(e.target.value); setLocal(null); }}
          placeholder="https://example.com"
          disabled={running}
          className={`min-w-0 flex-1 rounded-xl bg-white/[0.04] px-4 text-white placeholder:text-slate-600 touch-target ${compact ? 'py-2.5 text-sm' : 'py-3.5 text-base'}`}
        />
        <button type="submit" disabled={running} className={`btn-primary touch-target ${compact ? 'px-4 py-2.5 text-sm' : 'px-7 py-3.5'}`}>
          {running ? <><span className="spinner" aria-hidden="true" /> Auditing…</> : <><IconPlay className="h-4 w-4" /> {sampleMode ? 'Run sample audit' : 'Start audit'}</>}
        </button>
      </div>
      {shown ? <p role="alert" className="mt-2 rounded-lg border border-accent-red/30 bg-accent-red/10 px-3 py-2 text-[12px] text-accent-red">{shown}</p> : null}
      {sampleMode && !compact ? (
        <p className="mt-2 text-center text-[11px] text-slate-500">Browser mode audits the bundled SAMPLE fixture. Live website audits run in the desktop app.</p>
      ) : null}
    </form>
  );
}
