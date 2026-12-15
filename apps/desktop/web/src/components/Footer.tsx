export function Footer() {
  return (
    <footer className="relative z-10 border-t border-white/10 px-6 py-10">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6 text-sm text-slate-400">
        <div className="flex flex-col md:flex-row items-center gap-4">
          <span>© 2026 LaunchProof</span><span>·</span>
          <span>Founder: <a href="https://www.linkedin.com/in/mashhood-ali-514862296" className="text-accent-cyan hover:underline">Mashhood Ali</a></span><span>·</span>
          <a href="https://github.com/MASHHOOD2019" className="text-accent-violet hover:underline">GitHub</a>
        </div>
        <div className="flex items-center gap-4">
          <span>MIT License</span><span>·</span>
          <a href="#honest-limits" className="hover:text-white transition-colors">Honest limits</a>
        </div>
      </div>
    </footer>
  );
}
