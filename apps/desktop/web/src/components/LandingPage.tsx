import { useEffect, useRef, useState } from 'react';
import type { ScreenId, ScreenProps } from '../lib/types';
import { SAMPLE_LATEST } from '../lib/sample';
import { CATEGORY_META, SEVERITY_META } from '../lib/format';
import { AuditForm } from './AuditForm';
import { HealthRing } from './HealthRing';
import { IconCheck, IconChip, IconDatabase, IconGithub, IconImage, IconLinkedin, IconLoop, IconShield, IconSpark } from './Icons';

interface Props extends ScreenProps { go: (s: ScreenId) => void }

const FEATURES = [
  { Icon: IconImage, title: 'Screenshot proof', body: 'Desktop 1440px and mobile 390px captured in one CDP session. No mock images — an uncaptured frame says so.', color: '#00E5FF' },
  { Icon: IconChip, title: 'Real engine checks', body: 'Broken links, missing alt and meta, asset weight, console errors, overflow, tap targets and contrast.', color: '#8B5CF6' },
  { Icon: IconSpark, title: 'Claim verification', body: 'Prices, percentages, counts and guarantees extracted from rendered text and quoted back as evidence.', color: '#EC4899' },
  { Icon: IconLoop, title: 'Fix-one agent loop', body: 'Re-audit, diff the flaw list, mark the single highest-severity fix, and show before/after deltas.', color: '#F59E0B' },
  { Icon: IconDatabase, title: 'Local-first history', body: 'Every run appended to on-device SQLite. Score trend and regression deltas, no cloud account.', color: '#22C55E' },
  { Icon: IconShield, title: 'Read-only by design', body: 'Flow entry points are detected and load-checked. LaunchProof never submits data or creates accounts.', color: '#F97316' },
];

const BUILD_STEPS = [
  { os: 'Windows', ext: '.exe / .msi', cmd: 'cargo tauri build' },
  { os: 'macOS', ext: '.dmg', cmd: 'cargo tauri build' },
  { os: 'Linux', ext: 'AppImage / .deb', cmd: 'cargo tauri build' },
  { os: 'Android', ext: '.apk / .aab', cmd: 'cargo tauri android build --apk' },
];

export function LandingPage(props: Props) {
  const { onRun, running, error, mode, go } = props;
  const demo = SAMPLE_LATEST;
  const [copied, setCopied] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const nodes = root.current?.querySelectorAll('[data-reveal]');
    if (!nodes?.length) return;
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('revealed'); io.unobserve(e.target); } });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    nodes.forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, []);

  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(text); window.setTimeout(() => setCopied(null), 1800); }
    catch { setCopied(null); }
  };

  return (
    <div ref={root} className="relative z-10 min-h-screen overflow-x-hidden">
      <header className="fixed inset-x-0 top-0 z-40 border-b border-white/10 bg-[#050816]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 md:px-6">
          <a href="#top" className="flex items-center gap-2.5 touch-target" aria-label="LaunchProof home">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-accent-cyan/25 to-accent-pink/25 text-accent-cyan"><IconShield className="h-5 w-5" /></span>
            <span className="text-[17px] font-extrabold tracking-tight text-white">LaunchProof</span>
          </a>
          <nav className="ml-6 hidden items-center gap-6 text-[13px] text-slate-300 lg:flex" aria-label="Sections">
            <a className="nav-link" href="#features">Features</a>
            <a className="nav-link" href="#demo">Demo</a>
            <a className="nav-link" href="#pricing">Pricing</a>
            <a className="nav-link" href="#build">Build</a>
            <a className="nav-link" href="#founder">Founder</a>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <a className="icon-btn max-sm:hidden" href="https://github.com/MASHHOOD2019" target="_blank" rel="noreferrer noopener" aria-label="GitHub"><IconGithub className="h-4 w-4" /></a>
            <a className="icon-btn max-sm:hidden" href="https://www.linkedin.com/in/mashhood-ali-514862296" target="_blank" rel="noreferrer noopener" aria-label="LinkedIn"><IconLinkedin className="h-4 w-4" /></a>
            <button type="button" className="btn-primary touch-target px-4 py-2 text-[13px]" onClick={() => go('dashboard')}><span className="whitespace-nowrap">Open dashboard</span></button>
          </div>
        </div>
      </header>

      <main id="top" className="relative z-10 pt-[76px]">
        <section className="mx-auto max-w-5xl px-4 pb-16 pt-14 text-center md:pt-20">
          <p className="reveal mb-5 text-[11px] uppercase tracking-[0.32em] text-accent-cyan/80" data-reveal>Autonomous QA agent · Rust + Tauri v2</p>
          <h1 className="reveal text-[40px] font-extrabold leading-[1.04] tracking-tight md:text-[72px] lg:text-[88px]" data-reveal>
            <span className="gradient-text">Proof</span> over claims.
          </h1>
          <p className="reveal mx-auto mt-6 max-w-2xl text-[16px] leading-relaxed text-slate-300 md:text-[19px]" data-reveal>
            LaunchProof audits any website like a senior engineer and proves every finding with a real screenshot, an exact location and quoted evidence.
          </p>
          <div className="reveal mt-9" data-reveal>
            <AuditForm onRun={onRun} running={running} error={error} sampleMode={mode === 'sample'} />
          </div>
          <div className="reveal mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[11.5px] text-slate-400" data-reveal>
            <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-accent-green pulse-dot" /> Read-only audits</span>
            <span>Local-first history</span><span>MIT License</span><span>Founder: Mashhood Ali</span>
          </div>
        </section>

        <section className="border-y border-white/10 bg-white/[0.02] py-5">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-center gap-x-10 gap-y-3 px-4 text-[12px] font-medium text-slate-400">
            <span>No data submitted</span><span>No accounts created</span><span>No invented metrics</span><span>No mock screenshots</span><span>Works offline on SAMPLE</span>
          </div>
        </section>

        <section id="demo" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16 md:py-20">
          <div className="reveal mb-8 text-center" data-reveal>
            <h2 className="text-[28px] font-extrabold tracking-tight md:text-[38px]">What an audit looks like</h2>
            <p className="mt-2 text-[14px] text-slate-400">Rendered from the bundled SAMPLE fixture — every number computed from that document.</p>
          </div>
          <div className="reveal glass-panel p-5 md:p-7" data-reveal>
            <div className="flex flex-wrap items-center gap-5">
              <HealthRing score={demo.health_score} size={116} />
              <div className="min-w-0 flex-1">
                <span className="badge-mode">SAMPLE</span>
                <p className="mt-1.5 truncate font-mono text-[12px] text-slate-400">{demo.url}</p>
                <p className="mt-1 text-[15px] font-semibold text-white">
                  {demo.health_score >= 90 ? 'Good · healthy system' : demo.health_score >= 70 ? 'Fair · needs attention' : 'At risk · act now'}
                </p>
                <p className="text-[12px] text-slate-500">{demo.findings.length} findings · {demo.claims.length} claims checked</p>
              </div>
              <div className="grid w-full grid-cols-3 gap-2 sm:w-auto">
                {demo.category_scores.slice(0, 3).map((c) => (
                  <div key={c.category} className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-center">
                    <p className="text-[9.5px] uppercase tracking-wider text-slate-500">{CATEGORY_META[c.category].label}</p>
                    <p className="text-[17px] font-bold" style={{ color: CATEGORY_META[c.category].color }}>{c.score}<span className="text-[11px] text-slate-600">/{c.weight}</span></p>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-5 grid gap-2.5 md:grid-cols-3">
              {(['critical', 'high', 'medium'] as const).map((sev) => {
                const rows = demo.findings.filter((f) => f.severity === sev);
                const m = SEVERITY_META[sev];
                return (
                  <div key={sev} className="rounded-xl bg-white/[0.03] p-3.5" style={{ borderLeft: `3px solid ${m.color}` }}>
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em]" style={{ color: m.color }}>{m.label}</p>
                    <p className="mt-0.5 text-[19px] font-extrabold text-white">{rows.length} issue{rows.length === 1 ? '' : 's'}</p>
                    <ul className="mt-1.5 space-y-1">
                      {rows.slice(0, 2).map((f) => (
                        <li key={f.id} className="truncate text-[11.5px] text-slate-400">• {f.title}</li>
                      ))}
                      {rows.length === 0 ? <li className="text-[11.5px] text-slate-600">• none in this fixture revision</li> : null}
                    </ul>
                  </div>
                );
              })}
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" className="btn-primary touch-target" onClick={() => go('report')}>Open full report</button>
              <button type="button" className="btn-ghost touch-target" onClick={() => go('loop')}>See the agent loop</button>
              <button type="button" className="btn-ghost touch-target" onClick={() => go('history')}>Score history</button>
            </div>
          </div>
        </section>

        <section id="features" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16 md:py-20">
          <h2 className="reveal mb-8 text-center text-[28px] font-extrabold tracking-tight md:text-[38px]" data-reveal>Built like a QA engineer, not a scanner</h2>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <article key={f.title} className="reveal glass-panel feature-card p-5" data-reveal>
                <span className="grid h-11 w-11 place-items-center rounded-xl" style={{ background: `${f.color}1f`, color: f.color }}><f.Icon className="h-[22px] w-[22px]" /></span>
                <h3 className="mt-3.5 text-[16px] font-bold text-white">{f.title}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-slate-400">{f.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="pricing" className="scroll-mt-24 border-y border-white/10 bg-white/[0.02] py-16 md:py-20">
          <div className="mx-auto max-w-4xl px-4">
            <h2 className="reveal mb-8 text-center text-[28px] font-extrabold tracking-tight md:text-[38px]" data-reveal>Free sample, paid Core audit</h2>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="reveal glass-panel p-6" data-reveal>
                <h3 className="text-[19px] font-bold text-white">Free sample</h3>
                <p className="mt-1 text-[34px] font-extrabold gradient-text">$0</p>
                <p className="text-[12px] text-slate-500">Every audit starts free</p>
                <ul className="mt-4 space-y-2 text-[13px] text-slate-300">
                  {['Full crawl of the entry URL', 'Severity-grouped findings', 'Category health scores', 'Shareable HTML export'].map((x) => (
                    <li key={x} className="flex gap-2"><IconCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent-green" />{x}</li>
                  ))}
                </ul>
                <button type="button" className="btn-ghost mt-5 w-full touch-target" onClick={() => go('dashboard')}>Run the free sample</button>
              </div>
              <div className="reveal glass-panel p-6 ring-1 ring-accent-violet/40" data-reveal style={{ boxShadow: '0 0 60px -22px rgba(139,92,246,.7)' }}>
                <h3 className="text-[19px] font-bold text-white">Core audit</h3>
                <p className="mt-1 text-[34px] font-extrabold gradient-text">Announced at launch</p>
                <p className="text-[12px] text-slate-500">No price is quoted until it is real</p>
                <ul className="mt-4 space-y-2 text-[13px] text-slate-300">
                  {['Multi-page crawl depth', 'Desktop + mobile proof capture', 'Scheduled nightly watch', 'PDF export and MCP tools'].map((x) => (
                    <li key={x} className="flex gap-2"><IconCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent-violet" />{x}</li>
                  ))}
                </ul>
                <a className="btn-primary mt-5 w-full touch-target" href="https://github.com/MASHHOOD2019" target="_blank" rel="noreferrer noopener">Follow releases on GitHub</a>
              </div>
            </div>
          </div>
        </section>

        <section id="build" className="mx-auto max-w-5xl scroll-mt-24 px-4 py-16 md:py-20">
          <div className="reveal mb-8 text-center" data-reveal>
            <h2 className="text-[28px] font-extrabold tracking-tight md:text-[38px]">Build it yourself</h2>
            <p className="mt-2 text-[14px] text-slate-400">One Rust codebase, four targets. No binaries are hosted here yet — these are the exact commands that produce them.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {BUILD_STEPS.map((b) => (
              <div key={b.os} className="reveal glass-panel p-5" data-reveal>
                <div className="flex items-baseline justify-between">
                  <h3 className="text-[17px] font-bold text-white">{b.os}</h3>
                  <span className="text-[11px] text-slate-500">{b.ext}</span>
                </div>
                <code className="mt-3 block overflow-x-auto rounded-lg bg-black/45 px-3 py-2.5 font-mono text-[11.5px] text-accent-cyan">{b.cmd}</code>
                <button type="button" className="btn-ghost mt-3 w-full touch-target text-[12px]" onClick={() => copy(b.cmd)}>
                  {copied === b.cmd ? <><IconCheck className="h-4 w-4 text-accent-green" /> Copied</> : 'Copy command'}
                </button>
              </div>
            ))}
          </div>
          <p className="reveal mt-4 text-center text-[12px] text-slate-500" data-reveal>
            Android also needs JDK 17, the Android SDK/NDK and <span className="font-mono text-slate-400">rustup target add aarch64-linux-android</span>. An APK that was never installed is not done.
          </p>
        </section>

        <section id="founder" className="scroll-mt-24 border-t border-white/10 bg-white/[0.02] py-16 md:py-20">
          <div className="reveal mx-auto max-w-3xl px-4 text-center" data-reveal>
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-accent-cyan/25 to-accent-pink/25 text-accent-cyan"><IconShield className="h-7 w-7" /></span>
            <h2 className="mt-4 text-[26px] font-extrabold tracking-tight md:text-[34px]">Built by Mashhood Ali</h2>
            <p className="mx-auto mt-3 max-w-[58ch] text-[15px] leading-relaxed text-slate-300">
              Independent AI evaluation and QA specialist. LaunchProof exists because software quality claims are cheap and proof is not: every finding here carries a location, quoted evidence and a concrete fix.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <a className="btn-primary touch-target" href="https://www.linkedin.com/in/mashhood-ali-514862296" target="_blank" rel="noreferrer noopener"><IconLinkedin className="h-4 w-4" /> LinkedIn</a>
              <a className="btn-ghost touch-target" href="https://github.com/MASHHOOD2019" target="_blank" rel="noreferrer noopener"><IconGithub className="h-4 w-4" /> GitHub</a>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/10 px-4 py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 text-[12px] text-slate-500 md:flex-row">
          <p>Founder: <a className="text-accent-cyan hover:underline" href="https://www.linkedin.com/in/mashhood-ali-514862296" target="_blank" rel="noreferrer noopener">Mashhood Ali</a> · <a className="text-accent-violet hover:underline" href="https://github.com/MASHHOOD2019" target="_blank" rel="noreferrer noopener">GitHub</a></p>
          <p>MIT License · Read-only audits · Honest limits stated in Settings</p>
        </div>
      </footer>
    </div>
  );
}
