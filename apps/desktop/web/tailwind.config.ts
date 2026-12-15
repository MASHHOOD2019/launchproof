import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: { deep: "#050816", mid: "#0B1026" },
        accent: { cyan: "#00E5FF", violet: "#8B5CF6", pink: "#EC4899", gold: "#F59E0B", green: "#22C55E", red: "#EF4444" },
        severity: { critical: "#EF4444", high: "#F97316", medium: "#F59E0B", low: "#22D3EE", passed: "#22C55E" },
      },
      fontFamily: { sans: ["Inter", "system-ui", "sans-serif"], mono: ["JetBrains Mono", "ui-monospace", "monospace"] },
      borderRadius: { glass: "20px" },
      boxShadow: {
        "glow-cyan": "0 0 40px -8px rgba(0,229,255,0.35)",
        "glow-violet": "0 0 40px -8px rgba(139,92,246,0.35)",
        "glow-pink": "0 0 40px -8px rgba(236,72,153,0.35)",
      },
    },
  },
  plugins: [],
} satisfies Config;
