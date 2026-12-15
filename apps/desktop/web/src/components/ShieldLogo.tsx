export function ShieldLogo({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 44 44" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="lg-shield" x1="0" y1="0" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop stopColor="#00E5FF" />
          <stop offset="0.5" stopColor="#8B5CF6" />
          <stop offset="1" stopColor="#EC4899" />
        </linearGradient>
      </defs>
      <path d="M22 4 L38 10 V22 C38 31 31 38 22 40 C13 38 6 31 6 22 V10 Z" stroke="url(#lg-shield)" strokeWidth="2.5" fill="rgba(255,255,255,0.04)" />
      <path d="M15 22 L20 27 L30 16" stroke="url(#lg-shield)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
