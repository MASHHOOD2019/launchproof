import type { AuditReport, Category, CategoryScore, Claim, Finding, Severity } from './types';
import { SEVERITIES } from './format';

/**
 * SAMPLE fixtures. These are synthetic documents shipped with the app so the
 * interface can be explored offline. Every number below is COMPUTED from the
 * fixture markup and the declared fixture responses using the same documented
 * formula as the Rust engine — nothing here is a measurement of a real website.
 */

const WEIGHTS: Record<Category, number> = {
  claims: 25, layout: 15, links: 15, flows: 10, performance: 20, accessibility: 15,
};
const DEDUCTION: Record<Severity, number> = { critical: 12, high: 6, medium: 3, low: 1, info: 0 };

interface Fixture {
  key: string;
  label: string;
  at: string;
  html: string;
  responses: Record<string, number>;
  assets: { path: string; bytes: number }[];
}

const BASE_LINKS = '<a href="/pricing">Pricing</a><a href="/login">Log in</a><a href="/signup">Sign up</a><a href="/checkout">Checkout</a><a href="/missing">Docs</a>';
const FORM = '<form action="/signup"><input type="password" name="pw"><button>Create account</button></form>';
const COPY = '<h1>Winter Sale</h1><p>Only $49/month with 99.9% uptime. Cancel within 24 hours.</p>';

function doc(opts: { title?: boolean; desc?: boolean; alts: number; heroAlt?: boolean }): string {
  const head = `<head><meta charset="utf-8">${opts.title ? '<title>Sample Store — Winter Sale</title>' : ''}${opts.desc ? '<meta name="description" content="Sample fixture document used by LaunchProof to demonstrate the audit pipeline offline.">' : ''}</head>`;
  const imgs = [
    `<img src="/hero.jpg"${opts.heroAlt ? ' alt="Winter sale hero banner"' : ''}>`,
    `<img src="/bag.jpg"${opts.alts >= 2 ? ' alt="Leather bag"' : ''}>`,
    `<img src="/case.jpg"${opts.alts >= 3 ? ' alt="Travel case"' : ''}>`,
  ].join('');
  return `<!doctype html><html>${head}<body><header>${BASE_LINKS}</header><main>${COPY}${imgs}${FORM}<script src="/app.js"></script></main></body></html>`;
}

const FIXTURES: Fixture[] = [
  {
    key: 'r1', label: 'Round 1 — baseline', at: '2026-11-24T09:12:00Z',
    html: doc({ alts: 0 }),
    responses: { '/pricing': 200, '/login': 200, '/signup': 200, '/checkout': 200, '/missing': 404 },
    assets: [{ path: '/hero.jpg', bytes: 3400000 }, { path: '/app.js', bytes: 1200000 }],
  },
  {
    key: 'r2', label: 'Round 2 — title + hero alt', at: '2026-12-01T09:12:00Z',
    html: doc({ title: true, alts: 1, heroAlt: true }),
    responses: { '/pricing': 200, '/login': 200, '/signup': 200, '/checkout': 200, '/missing': 404 },
    assets: [{ path: '/hero.jpg', bytes: 3400000 }, { path: '/app.js', bytes: 1200000 }],
  },
  {
    key: 'r3', label: 'Round 3 — meta, alts, link', at: '2026-12-08T09:12:00Z',
    html: doc({ title: true, desc: true, alts: 3, heroAlt: true }),
    responses: { '/pricing': 200, '/login': 200, '/signup': 200, '/checkout': 200, '/missing': 200 },
    assets: [{ path: '/hero.jpg', bytes: 3400000 }, { path: '/app.js', bytes: 1200000 }],
  },
  {
    key: 'r4', label: 'Round 4 — assets compressed', at: '2026-12-15T09:12:00Z',
    html: doc({ title: true, desc: true, alts: 3, heroAlt: true }),
    responses: { '/pricing': 200, '/login': 200, '/signup': 200, '/checkout': 200, '/missing': 200 },
    assets: [{ path: '/hero.jpg', bytes: 420000 }, { path: '/app.js', bytes: 180000 }],
  },
];

const SAMPLE_URL = 'https://sample.launchproof.local';

function visibleText(html: string): string {
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function finding(f: Fixture, n: number, severity: Severity, category: Category, title: string, location: string, evidence: string, impact: string, recommendation: string): Finding {
  return {
    id: `sample-${f.key}-${n}`, severity, category, title, location, evidence, impact, recommendation,
    screenshot_path: null, detected_at: f.at,
  };
}

function derive(f: Fixture): AuditReport {
  const out: Finding[] = [];
  let n = 0;
  const add = (s: Severity, c: Category, t: string, l: string, e: string, i: string, r: string) => {
    n += 1; out.push(finding(f, n, s, c, t, l, e, i, r));
  };

  if (!/<head[\s\S]*?<title>/i.test(f.html)) {
    add('high', 'layout', 'Missing <title> tag', SAMPLE_URL, 'No head > title element', 'Tab and search results show no page name', 'Add a unique descriptive <title>');
  }
  if (!/<meta[^>]+name=["']description["']/i.test(f.html)) {
    add('medium', 'layout', 'Missing meta description', SAMPLE_URL, 'No meta[name=description] element', 'Search snippet is auto-generated', 'Add a 150-160 char meta description');
  }

  const imgs = f.html.match(/<img[^>]*>/gi) ?? [];
  for (const tag of imgs) {
    if (!/\salt=["'][^"']+["']/i.test(tag)) {
      const src = /src=["']([^"']+)["']/i.exec(tag)?.[1] ?? '(no src)';
      add('medium', 'accessibility', 'Image missing alt text', `${SAMPLE_URL} img[src=${src}]`, `<img src="${src}"> has no alt attribute`, 'Screen readers cannot describe the image', 'Add descriptive alt text');
    }
  }

  const flows: [RegExp, string][] = [
    [/<form[^>]+action=/i, 'form with action'],
    [/<input[^>]+type=["']password["']/i, 'password input'],
    [/<a[^>]+href=["'][^"']*login/i, 'login link'],
    [/<a[^>]+href=["'][^"']*signup/i, 'signup link'],
    [/<a[^>]+href=["'][^"']*checkout/i, 'checkout link'],
  ];
  for (const [re, label] of flows) {
    if (re.test(f.html)) {
      add('info', 'flows', `Flow entry point detected: ${label}`, SAMPLE_URL, `Element matching ${label} present`, 'Candidate user flow for load verification (read-only)', 'Verify flow loads; never submit real data');
    }
  }

  const hrefs = Array.from(f.html.matchAll(/href=["']([^"']+)["']/gi)).map((m) => m[1]);
  for (const href of Array.from(new Set(hrefs))) {
    const status = f.responses[href];
    if (typeof status === 'number' && status >= 400) {
      add('high', 'links', 'Broken link detected', `${SAMPLE_URL}${href}`, `HTTP ${status}`, 'Users encounter a dead end', 'Fix or remove the link');
    }
  }

  for (const a of f.assets) {
    const mb = a.bytes / 1048576;
    if (mb > 2) {
      add('high', 'performance', 'Very large asset', `${SAMPLE_URL}${a.path}`, `${mb.toFixed(2)} MB transferred`, 'Dominates page load, worst on mobile', 'Compress, convert to WebP/AVIF, or lazy-load');
    } else if (mb > 1) {
      add('medium', 'performance', 'Large asset', `${SAMPLE_URL}${a.path}`, `${mb.toFixed(2)} MB transferred`, 'Slows first paint', 'Compress or cache aggressively');
    }
  }

  const text = visibleText(f.html);
  const claims: Claim[] = [];
  const patterns: [RegExp, Claim['kind']][] = [
    [/\$\d+(?:\.\d{1,2})?/g, 'price'],
    [/\b\d{1,3}(?:\.\d+)?%/g, 'percent'],
    [/\b\d+(?:\.\d+)?\s*(?:ms|s|seconds|days|hours|minutes)\b/gi, 'duration'],
  ];
  let cn = 0;
  const structured = /<table|data-price|data-claim/i.test(f.html);
  for (const [re, kind] of patterns) {
    for (const m of Array.from(text.matchAll(re))) {
      cn += 1;
      const value = m[0];
      const occurrences = text.split(value).length - 1;
      const status: Claim['status'] = occurrences === 0 ? 'mismatch' : structured ? 'verified' : 'partial';
      const idx = text.indexOf(value);
      claims.push({
        id: `sample-${f.key}-claim-${cn}`, kind, raw: value, value, location: SAMPLE_URL, status,
        evidence: idx < 0 ? '' : text.slice(Math.max(0, idx - 40), idx + value.length + 40).trim(),
      });
    }
  }

  const category_scores: CategoryScore[] = (Object.keys(WEIGHTS) as Category[]).map((category) => {
    const deduction = out.filter((x) => x.category === category).reduce((sum, x) => sum + DEDUCTION[x.severity], 0);
    return { category, score: Math.max(0, WEIGHTS[category] - deduction), weight: WEIGHTS[category] };
  });
  const health_score = category_scores.reduce((s, c) => s + c.score, 0);

  return {
    id: `sample-report-${f.key}`, url: SAMPLE_URL, started_at: f.at, finished_at: f.at,
    findings: out.sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity)),
    category_scores, health_score, screenshots: [], claims,
  };
}

export const SAMPLE_HISTORY: AuditReport[] = FIXTURES.map(derive);
export const SAMPLE_LATEST: AuditReport = SAMPLE_HISTORY[SAMPLE_HISTORY.length - 1];
export const SAMPLE_BASELINE: AuditReport = SAMPLE_HISTORY[0];
export const SAMPLE_ROUNDS = FIXTURES.map((f, i) => ({ key: f.key, label: f.label, at: f.at, report: SAMPLE_HISTORY[i] }));
export const SAMPLE_URL_LABEL = SAMPLE_URL;

export interface RoundDelta {
  key: string;
  label: string;
  at: string;
  report: AuditReport;
  resolved: Finding[];
  introduced: Finding[];
  primaryFix: Finding | null;
  scoreDelta: number;
}

function keyOf(f: Finding): string { return `${f.category}|${f.title}|${f.location}`; }

export function buildRoundDeltas(reports: AuditReport[], labels?: string[]): RoundDelta[] {
  return reports.map((report, i) => {
    const prev = i > 0 ? reports[i - 1] : null;
    const prevKeys = new Set((prev?.findings ?? []).map(keyOf));
    const currKeys = new Set(report.findings.map(keyOf));
    const resolved = (prev?.findings ?? []).filter((f) => !currKeys.has(keyOf(f)));
    const introduced = report.findings.filter((f) => !prevKeys.has(keyOf(f)));
    const primaryFix = resolved.length
      ? [...resolved].sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity))[0]
      : null;
    return {
      key: `round-${i + 1}`,
      label: labels?.[i] ?? `Round ${i + 1}`,
      at: report.finished_at ?? report.started_at,
      report,
      resolved,
      introduced,
      primaryFix,
      scoreDelta: prev ? report.health_score - prev.health_score : 0,
    };
  });
}

export const SAMPLE_ROUND_DELTAS = buildRoundDeltas(SAMPLE_HISTORY, SAMPLE_ROUNDS.map((r) => r.label));
