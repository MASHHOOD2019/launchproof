//! Report export: shareable dark HTML, JSON, and a dependency-free PDF
//! (base-14 Helvetica, no font embedding required).

use crate::{AuditReport, Severity};
use std::fs;
use std::path::Path;

pub fn export_json(report: &AuditReport, path: &Path) -> Result<(), crate::AuditError> {
    let json = serde_json::to_string_pretty(report)?;
    fs::write(path, json)?;
    Ok(())
}

pub fn export_html(report: &AuditReport, path: &Path) -> Result<(), crate::AuditError> {
    fs::write(path, render_html(report))?;
    Ok(())
}

pub fn export_pdf(report: &AuditReport, path: &Path) -> Result<(), crate::AuditError> {
    fs::write(path, render_pdf(report))?;
    Ok(())
}

fn esc(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

pub fn render_html(report: &AuditReport) -> String {
    let mut rings = String::new();
    for cs in &report.category_scores {
        let pct = if cs.weight == 0 {
            0
        } else {
            (cs.score * 100) / cs.weight
        };
        rings.push_str(&format!(
            "<div class=ring><div class=rlabel>{}</div><div class=rval>{}<span>/{}</span></div><div class=rbar><i style=\"width:{pct}%\"></i></div></div>",
            esc(cs.category.label()), cs.score, cs.weight
        ));
    }

    let mut findings = String::new();
    for sev in [Severity::Critical, Severity::High, Severity::Medium, Severity::Low, Severity::Info] {
        let group: Vec<_> = report.findings.iter().filter(|f| f.severity == sev).collect();
        if group.is_empty() {
            continue;
        }
        findings.push_str(&format!(
            "<h3 class=\"grp {}\">{} — {}</h3>",
            sev.css_class(),
            sev.label(),
            group.len()
        ));
        for f in group {
            findings.push_str(&format!(
                "<div class=\"finding {}\"><b>{}</b><div class=loc>{}</div><div class=ev>{}</div><div class=meta>Impact: {} · Fix: {}</div></div>",
                f.severity.css_class(), esc(&f.title), esc(&f.location), esc(&f.evidence),
                esc(&f.impact), esc(&f.recommendation)
            ));
        }
    }
    if report.findings.is_empty() {
        findings.push_str("<p class=empty>No findings recorded for this run.</p>");
    }

    let mut claims = String::new();
    for c in &report.claims {
        claims.push_str(&format!(
            "<tr><td>{}</td><td class=mono>{}</td><td>{:?}</td><td class=mono>{}</td></tr>",
            esc(&c.raw), esc(&c.value), c.status, esc(&c.evidence)
        ));
    }
    if report.claims.is_empty() {
        claims.push_str("<tr><td colspan=4 class=empty>No numeric claims found on this page.</td></tr>");
    }

    let shots = if report.screenshots.is_empty() {
        "<p class=empty>No screenshots captured. Run capture in the Windows/Linux app (it launches Chrome itself) to attach desktop 1440px and mobile 390px proof.</p>".to_string()
    } else {
        report
            .screenshots
            .iter()
            .map(|s| {
                format!(
                    "<figure class=\"frame {:?}\"><img src=\"{}\" alt=\"{} screenshot\"><figcaption>{:?} · {}</figcaption></figure>",
                    s.viewport, esc(&s.path), esc(&s.url), s.viewport, esc(&s.url)
                )
            })
            .collect::<Vec<_>>()
            .join("")
    };

    format!(
        "<!doctype html><html lang=en><head><meta charset=utf-8><meta name=viewport content=\"width=device-width,initial-scale=1\"><title>LaunchProof — {url}</title><style>
:root{{--cyan:#00E5FF;--violet:#8B5CF6;--pink:#EC4899;--gold:#F59E0B;--green:#22C55E;--red:#EF4444}}
body{{margin:0;padding:32px;background:linear-gradient(135deg,#050816,#0B1026);color:#f8fafc;font-family:Inter,system-ui,sans-serif}}
h1{{font-size:34px;margin:0 0 4px}} h2{{font-size:20px;margin:28px 0 12px}}
.sub{{color:#94a3b8;font-size:13px;margin-bottom:24px}}
.score{{font-size:56px;font-weight:800;background:linear-gradient(90deg,var(--cyan),var(--violet),var(--pink));-webkit-background-clip:text;background-clip:text;color:transparent}}
.panel{{background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);border-radius:18px;padding:20px;margin-bottom:20px}}
.rings{{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px}}
.rlabel{{font-size:11px;text-transform:uppercase;letter-spacing:.12em;color:#94a3b8}}
.rval{{font-size:26px;font-weight:700}} .rval span{{font-size:13px;color:#64748b}}
.rbar{{height:6px;background:rgba(255,255,255,.08);border-radius:99px;overflow:hidden;margin-top:6px}}
.rbar i{{display:block;height:100%;background:linear-gradient(90deg,var(--cyan),var(--violet))}}
.grp{{font-size:12px;letter-spacing:.14em;margin:18px 0 8px}}
.finding{{background:rgba(255,255,255,.04);border-left:4px solid #64748b;border-radius:10px;padding:12px;margin-bottom:8px}}
.severity-critical{{border-left-color:var(--red);color:var(--red)}}
.severity-high{{border-left-color:#F97316;color:#F97316}}
.severity-medium{{border-left-color:var(--gold);color:var(--gold)}}
.severity-low{{border-left-color:#22D3EE;color:#22D3EE}}
.severity-info{{border-left-color:var(--green);color:var(--green)}}
.finding b{{color:#f8fafc;font-size:15px}}
.loc,.ev,.meta{{color:#94a3b8;font-size:12px;margin-top:4px}}
.ev,.mono{{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}}
table{{width:100%;border-collapse:collapse;font-size:13px}}
td,th{{padding:9px;border-bottom:1px solid rgba(255,255,255,.08);text-align:left;vertical-align:top}}
.frames{{display:flex;gap:20px;flex-wrap:wrap}}
.frame{{margin:0;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.12);border-radius:16px;padding:12px}}
.frame img{{display:block;max-width:100%;border-radius:10px}}
.frame.Mobile img{{max-width:280px}}
figcaption{{font-size:11px;color:#94a3b8;margin-top:8px}}
.empty{{color:#64748b;font-size:13px}}
footer{{margin-top:32px;font-size:12px;color:#64748b}}
a{{color:var(--cyan)}}
</style></head><body>
<h1>LaunchProof — Proof over claims</h1>
<div class=sub>{url} · started {started} · MIT License</div>
<div class=panel><div class=rlabel>Health Score</div><div class=score>{score}<span style=\"font-size:20px;color:#64748b\">/100</span></div></div>
<div class=panel><h2 style=\"margin-top:0\">Category scores</h2><div class=rings>{rings}</div></div>
<div class=panel><h2 style=\"margin-top:0\">Screenshot proof</h2><div class=frames>{shots}</div></div>
<div class=panel><h2 style=\"margin-top:0\">Findings by severity</h2>{findings}</div>
<div class=panel><h2 style=\"margin-top:0\">Claim verification</h2><table><thead><tr><th>Claim</th><th>Value</th><th>Status</th><th>Quoted evidence</th></tr></thead><tbody>{claims}</tbody></table></div>
<footer>Founder: Mashhood Ali · <a href=\"https://www.linkedin.com/in/mashhood-ali-514862296\">LinkedIn</a> · <a href=\"https://github.com/MASHHOOD2019\">GitHub</a> · MIT License</footer>
</body></html>",
        url = esc(&report.url),
        started = esc(&report.started_at.to_rfc3339()),
        score = report.health_score,
        rings = rings,
        shots = shots,
        findings = findings,
        claims = claims,
    )
}

fn pdf_escape(s: &str) -> String {
    let mut out = String::new();
    for ch in s.chars() {
        match ch {
            '\\' => out.push_str("\\\\"),
            '(' => out.push_str("\\("),
            ')' => out.push_str("\\)"),
            '\n' | '\r' | '\t' => out.push(' '),
            c if c.is_ascii() => out.push(c),
            _ => out.push('?'),
        }
    }
    out
}

pub fn render_pdf(report: &AuditReport) -> Vec<u8> {
    let mut lines: Vec<String> = Vec::new();
    lines.push("LaunchProof - Proof over claims".to_string());
    lines.push(format!("URL: {}", report.url));
    lines.push(format!("Health score: {}/100", report.health_score));
    lines.push(format!("Started: {}", report.started_at.to_rfc3339()));
    lines.push(String::new());
    lines.push("Category scores".to_string());
    for cs in &report.category_scores {
        lines.push(format!("  {}: {}/{}", cs.category.label(), cs.score, cs.weight));
    }
    lines.push(String::new());
    lines.push(format!("Findings ({})", report.findings.len()));
    if report.findings.is_empty() {
        lines.push("  No findings recorded for this run.".to_string());
    }
    for f in &report.findings {
        lines.push(format!("  [{}] {}", f.severity.label(), f.title));
        lines.push(format!("      at {}", f.location));
        lines.push(format!("      evidence: {}", f.evidence));
        lines.push(format!("      fix: {}", f.recommendation));
    }
    lines.push(String::new());
    lines.push(format!("Claims ({})", report.claims.len()));
    for c in &report.claims {
        lines.push(format!("  {} -> {:?} | {}", c.raw, c.status, c.evidence));
    }
    lines.push(String::new());
    lines.push("Founder: Mashhood Ali".to_string());
    lines.push("linkedin.com/in/mashhood-ali-514862296".to_string());
    lines.push("github.com/MASHHOOD2019".to_string());
    lines.push("MIT License".to_string());
    build_pdf(&lines)
}

fn build_pdf(lines: &[String]) -> Vec<u8> {
    const LINES_PER_PAGE: usize = 44;
    let empty: Vec<String> = Vec::new();
    let chunks: Vec<&[String]> = if lines.is_empty() {
        vec![empty.as_slice()]
    } else {
        lines.chunks(LINES_PER_PAGE).collect()
    };
    let page_count = chunks.len();
    let total_objs = 3 + page_count * 2;

    let mut out: Vec<u8> = Vec::new();
    let mut offsets: Vec<usize> = vec![0; total_objs + 1];
    out.extend_from_slice(b"%PDF-1.4\n");

    offsets[1] = out.len();
    out.extend_from_slice(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

    let kids: Vec<String> = (0..page_count).map(|p| format!("{} 0 R", 4 + p * 2)).collect();
    offsets[2] = out.len();
    out.extend_from_slice(
        format!(
            "2 0 obj\n<< /Type /Pages /Kids [{}] /Count {} >>\nendobj\n",
            kids.join(" "),
            page_count
        )
        .as_bytes(),
    );

    offsets[3] = out.len();
    out.extend_from_slice(
        b"3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n",
    );

    for (p, chunk) in chunks.iter().enumerate() {
        let page_id = 4 + p * 2;
        let content_id = page_id + 1;

        let mut content = String::from("BT\n/F1 10 Tf\n14 TL\n50 792 Td\n");
        for (i, line) in chunk.iter().enumerate() {
            if i > 0 {
                content.push_str("T*\n");
            }
            content.push_str(&format!("({}) Tj\n", pdf_escape(line)));
        }
        content.push_str("ET\n");
        let bytes = content.as_bytes();

        offsets[page_id] = out.len();
        out.extend_from_slice(
            format!(
                "{} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents {} 0 R >>\nendobj\n",
                page_id, content_id
            )
            .as_bytes(),
        );

        offsets[content_id] = out.len();
        out.extend_from_slice(
            format!("{} 0 obj\n<< /Length {} >>\nstream\n", content_id, bytes.len()).as_bytes(),
        );
        out.extend_from_slice(bytes);
        out.extend_from_slice(b"endstream\nendobj\n");
    }

    let xref_pos = out.len();
    out.extend_from_slice(format!("xref\n0 {}\n", total_objs + 1).as_bytes());
    out.extend_from_slice(b"0000000000 65535 f \n");
    for id in 1..=total_objs {
        out.extend_from_slice(format!("{:010} 00000 n \n", offsets[id]).as_bytes());
    }
    out.extend_from_slice(
        format!(
            "trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{}\n%%EOF\n",
            total_objs + 1,
            xref_pos
        )
        .as_bytes(),
    );
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{compute_health_score, Category, Finding, Severity};
    use chrono::Utc;
    use uuid::Uuid;

    fn sample_report() -> AuditReport {
        let findings = vec![Finding::new(
            Severity::High,
            Category::Links,
            "Broken link detected",
            "https://x.test/missing",
            "HTTP 404",
            "Users hit a dead end",
            "Fix or remove the link",
        )];
        let (score, scores) = compute_health_score(&findings);
        AuditReport {
            id: Uuid::new_v4(),
            url: "https://x.test".into(),
            started_at: Utc::now(),
            finished_at: Some(Utc::now()),
            findings,
            category_scores: scores,
            health_score: score,
            screenshots: vec![],
            claims: vec![],
        }
    }

    fn tmp(name: &str) -> std::path::PathBuf {
        std::env::temp_dir().join(format!("lp-{}-{}", Uuid::new_v4(), name))
    }

    #[test]
    fn html_has_url_finding_and_credit() {
        let html = render_html(&sample_report());
        assert!(html.contains("https://x.test"));
        assert!(html.contains("Broken link detected"));
        assert!(html.contains("Mashhood Ali"));
        assert!(html.contains("No screenshots captured"));
    }

    #[test]
    fn html_escapes_injection() {
        let mut r = sample_report();
        r.url = "<script>alert(1)</script>".into();
        let html = render_html(&r);
        assert!(!html.contains("<script>alert(1)</script>"));
        assert!(html.contains("&lt;script&gt;"));
    }

    #[test]
    fn json_file_roundtrips() {
        let p = tmp("report.json");
        export_json(&sample_report(), &p).unwrap();
        let text = fs::read_to_string(&p).unwrap();
        let back: AuditReport = serde_json::from_str(&text).unwrap();
        assert_eq!(back.url, "https://x.test");
        fs::remove_file(&p).ok();
    }

    #[test]
    fn pdf_is_structurally_valid() {
        let bytes = render_pdf(&sample_report());
        assert!(bytes.starts_with(b"%PDF-1.4"));
        let s = String::from_utf8_lossy(&bytes);
        assert!(s.contains("/Type /Catalog"));
        assert!(s.contains("/Type /Page"));
        assert!(s.contains("/BaseFont /Helvetica"));
        assert!(s.contains("startxref"));
        assert!(s.trim_end().ends_with("%%EOF"));
    }

    #[test]
    fn pdf_paginates_long_reports() {
        let mut r = sample_report();
        for i in 0..60 {
            r.findings.push(Finding::new(
                Severity::Low,
                Category::Layout,
                format!("finding {i}"),
                "/",
                "e",
                "i",
                "r",
            ));
        }
        let bytes = render_pdf(&r);
        let s = String::from_utf8_lossy(&bytes);
        assert!(s.contains("/Count 2") || s.contains("/Count 3"));
    }

    #[test]
    fn pdf_escapes_parens_and_backslash() {
        assert_eq!(pdf_escape("a(b)c\\d"), "a\\(b\\)c\\\\d");
        assert_eq!(pdf_escape("héllo"), "h?llo");
    }

    #[test]
    fn empty_report_exports_cleanly() {
        let mut r = sample_report();
        r.findings.clear();
        r.category_scores.clear();
        let html = render_html(&r);
        assert!(html.contains("No findings recorded"));
        let p = tmp("empty.pdf");
        export_pdf(&r, &p).unwrap();
        assert!(fs::metadata(&p).unwrap().len() > 400);
        fs::remove_file(&p).ok();
    }
}
