import type { AuditReport, ExportFormat } from './types';
import { CATEGORY_META, SEVERITY_META, fullDate } from './format';

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function renderHtml(report: AuditReport): string {
  const rings = report.category_scores.map((c) => {
    const p = c.weight ? Math.round((c.score / c.weight) * 100) : 0;
    return `<div class=ring><div class=rl>${esc(CATEGORY_META[c.category].label)}</div><div class=rv>${c.score}<span>/${c.weight}</span></div><div class=rb><i style="width:${p}%;background:${CATEGORY_META[c.category].color}"></i></div></div>`;
  }).join('');

  const groups = (['critical', 'high', 'medium', 'low', 'info'] as const).map((sev) => {
    const rows = report.findings.filter((f) => f.severity === sev);
    if (!rows.length) return '';
    const meta = SEVERITY_META[sev];
    return `<h3 style="color:${meta.color}">${meta.label} — ${rows.length}</h3>` + rows.map((f) =>
      `<div class=f style="border-left-color:${meta.color}"><b>${esc(f.title)}</b><div class=m>${esc(f.location)}</div><div class=m mono>${esc(f.evidence)}</div><div class=m>Impact: ${esc(f.impact)} · Fix: ${esc(f.recommendation)}</div></div>`
    ).join('');
  }).join('') || '<p class=empty>No findings recorded for this run.</p>';

  const claims = report.claims.length
    ? report.claims.map((c) => `<tr><td>${esc(c.raw)}</td><td class=mono>${esc(c.value)}</td><td>${c.status.toUpperCase()}</td><td class=mono>${esc(c.evidence)}</td></tr>`).join('')
    : '<tr><td colspan=4 class=empty>No numeric claims found on this page.</td></tr>';

  const shots = report.screenshots.length
    ? report.screenshots.map((s) => `<figure><img src="${esc(s.path)}" alt="${esc(s.viewport)} capture"><figcaption>${esc(s.viewport)} · ${esc(s.url)}</figcaption></figure>`).join('')
    : '<p class=empty>No screenshots captured. Run Capture proof in the Windows/Linux app (it launches Chrome itself) to attach desktop 1440px and mobile 390px images.</p>';

  return `<!doctype html><html lang=en><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>LaunchProof — ${esc(report.url)}</title><style>
body{margin:0;padding:32px;background:linear-gradient(135deg,#050816,#0B1026);color:#f8fafc;font-family:Inter,system-ui,sans-serif}
h1{font-size:32px;margin:0 0 4px}h3{font-size:12px;letter-spacing:.14em;margin:18px 0 8px}
.sub{color:#94a3b8;font-size:13px;margin-bottom:22px}
.panel{background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);border-radius:18px;padding:20px;margin-bottom:18px}
.score{font-size:54px;font-weight:800;background:linear-gradient(90deg,#00E5FF,#8B5CF6,#EC4899);-webkit-background-clip:text;background-clip:text;color:transparent}
.rings{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px}
.rl{font-size:11px;text-transform:uppercase;letter-spacing:.12em;color:#94a3b8}.rv{font-size:24px;font-weight:700}.rv span{font-size:13px;color:#64748b}
.rb{height:6px;background:rgba(255,255,255,.08);border-radius:99px;overflow:hidden;margin-top:6px}.rb i{display:block;height:100%}
.f{background:rgba(255,255,255,.04);border-left:4px solid #64748b;border-radius:10px;padding:12px;margin-bottom:8px}
.m{color:#94a3b8;font-size:12px;margin-top:4px}.mono{font-family:ui-monospace,Menlo,monospace}
table{width:100%;border-collapse:collapse;font-size:13px}td,th{padding:9px;border-bottom:1px solid rgba(255,255,255,.08);text-align:left;vertical-align:top}
figure{display:inline-block;margin:0 16px 16px 0}img{max-width:420px;border-radius:12px;border:1px solid rgba(255,255,255,.12)}
figcaption{font-size:11px;color:#94a3b8;margin-top:6px}.empty{color:#64748b;font-size:13px}
footer{margin-top:28px;font-size:12px;color:#64748b}a{color:#00E5FF}
</style></head><body>
<h1>LaunchProof — Proof over claims</h1>
<div class=sub>${esc(report.url)} · ${esc(fullDate(report.started_at))} · MIT License</div>
<div class=panel><div class=rl>Health score</div><div class=score>${report.health_score}<span style="font-size:20px;color:#64748b">/100</span></div></div>
<div class=panel><h3 style="margin-top:0;color:#94a3b8">CATEGORY SCORES</h3><div class=rings>${rings}</div></div>
<div class=panel><h3 style="margin-top:0;color:#94a3b8">SCREENSHOT PROOF</h3>${shots}</div>
<div class=panel><h3 style="margin-top:0;color:#94a3b8">FINDINGS BY SEVERITY</h3>${groups}</div>
<div class=panel><h3 style="margin-top:0;color:#94a3b8">CLAIM VERIFICATION</h3><table><thead><tr><th>Claim</th><th>Value</th><th>Status</th><th>Quoted evidence</th></tr></thead><tbody>${claims}</tbody></table></div>
<footer>Founder: Mashhood Ali · <a href="https://www.linkedin.com/in/mashhood-ali-514862296">LinkedIn</a> · <a href="https://github.com/MASHHOOD2019">GitHub</a> · MIT License</footer>
</body></html>`;
}

function pdfEscape(s: string): string {
  let out = '';
  for (const ch of s) {
    if (ch === '\\') out += '\\\\';
    else if (ch === '(') out += '\\(';
    else if (ch === ')') out += '\\)';
    else if (ch === '\n' || ch === '\r' || ch === '\t') out += ' ';
    else if (ch.charCodeAt(0) < 128) out += ch;
    else out += '?';
  }
  return out;
}

export function renderPdf(report: AuditReport): Uint8Array {
  const lines: string[] = [
    'LaunchProof - Proof over claims',
    `URL: ${report.url}`,
    `Health score: ${report.health_score}/100`,
    `Started: ${report.started_at}`,
    '',
    'Category scores',
    ...report.category_scores.map((c) => `  ${CATEGORY_META[c.category].label}: ${c.score}/${c.weight}`),
    '',
    `Findings (${report.findings.length})`,
    ...(report.findings.length ? [] : ['  No findings recorded for this run.']),
    ...report.findings.flatMap((f) => [
      `  [${SEVERITY_META[f.severity].label}] ${f.title}`,
      `      at ${f.location}`,
      `      evidence: ${f.evidence}`,
      `      fix: ${f.recommendation}`,
    ]),
    '',
    `Claims (${report.claims.length})`,
    ...report.claims.map((c) => `  ${c.raw} -> ${c.status.toUpperCase()} | ${c.evidence}`),
    '',
    'Founder: Mashhood Ali',
    'linkedin.com/in/mashhood-ali-514862296',
    'github.com/MASHHOOD2019',
    'MIT License',
  ];

  const perPage = 44;
  const chunks: string[][] = [];
  for (let i = 0; i < Math.max(1, Math.ceil(lines.length / perPage)); i += 1) {
    chunks.push(lines.slice(i * perPage, (i + 1) * perPage));
  }
  const pageCount = chunks.length;
  const totalObjs = 3 + pageCount * 2;
  const offsets = new Array<number>(totalObjs + 1).fill(0);
  let out = '';
  out += '%PDF-1.4\n';
  offsets[1] = out.length;
  out += '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n';
  offsets[2] = out.length;
  const kids = chunks.map((_, p) => `${4 + p * 2} 0 R`).join(' ');
  out += `2 0 obj\n<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>\nendobj\n`;
  offsets[3] = out.length;
  out += '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n';

  chunks.forEach((chunk, p) => {
    const pageId = 4 + p * 2;
    const contentId = pageId + 1;
    let content = 'BT\n/F1 10 Tf\n14 TL\n50 792 Td\n';
    chunk.forEach((line, i) => {
      if (i > 0) content += 'T*\n';
      content += `(${pdfEscape(line)}) Tj\n`;
    });
    content += 'ET\n';
    offsets[pageId] = out.length;
    out += `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`;
    offsets[contentId] = out.length;
    out += `${contentId} 0 obj\n<< /Length ${content.length} >>\nstream\n${content}endstream\nendobj\n`;
  });

  const xref = out.length;
  out += `xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= totalObjs; id += 1) {
    out += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i += 1) bytes[i] = out.charCodeAt(i) & 0xff;
  return bytes;
}

export function downloadBrowser(report: AuditReport, format: ExportFormat): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const name = `launchproof-${stamp}.${format}`;
  let blob: Blob;
  if (format === 'json') blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
  else if (format === 'html') blob = new Blob([renderHtml(report)], { type: 'text/html' });
  else blob = new Blob([renderPdf(report).buffer as ArrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return name;
}
