import type { Category, ClaimStatus, Severity } from './types';

export const SEVERITIES: Severity[] = ['critical', 'high', 'medium', 'low', 'info'];

export const SEVERITY_META: Record<Severity, { label: string; color: string; edge: string; chip: string }> = {
  critical: { label: 'CRITICAL', color: '#EF4444', edge: 'edge-critical', chip: 'chip-critical' },
  high: { label: 'HIGH', color: '#F97316', edge: 'edge-high', chip: 'chip-high' },
  medium: { label: 'MEDIUM', color: '#F59E0B', edge: 'edge-medium', chip: 'chip-medium' },
  low: { label: 'LOW', color: '#22D3EE', edge: 'edge-low', chip: 'chip-low' },
  info: { label: 'INFO', color: '#22C55E', edge: 'edge-info', chip: 'chip-info' },
};

export const CATEGORY_META: Record<Category, { label: string; color: string }> = {
  claims: { label: 'Claims', color: '#00E5FF' },
  layout: { label: 'Layout', color: '#8B5CF6' },
  links: { label: 'Links', color: '#EC4899' },
  flows: { label: 'Flows', color: '#F59E0B' },
  performance: { label: 'Performance', color: '#F97316' },
  accessibility: { label: 'Accessibility', color: '#22C55E' },
};

export const CLAIM_META: Record<ClaimStatus, { label: string; color: string }> = {
  verified: { label: 'VERIFIED', color: '#22C55E' },
  partial: { label: 'PARTIAL', color: '#F59E0B' },
  unverified: { label: 'UNVERIFIED', color: '#94A3B8' },
  mismatch: { label: 'MISMATCH', color: '#EF4444' },
};

export function severityRank(s: Severity): number { return SEVERITIES.indexOf(s); }

export function relativeAge(iso: string, now = Date.now()): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return 'unknown';
  const secs = Math.max(0, Math.round((now - t) / 1000));
  if (secs < 60) return `${secs}s ago`;
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

export function shortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: 'short', day: '2-digit' });
}

export function fullDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1048576).toFixed(2)} MB`;
}

export function pct(part: number, whole: number): number {
  return whole <= 0 ? 0 : Math.round((part / whole) * 100);
}

export function signed(n: number): string { return n > 0 ? `+${n}` : `${n}`; }

export function matchesQuery(haystack: string[], query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return haystack.some((h) => h.toLowerCase().includes(q));
}
