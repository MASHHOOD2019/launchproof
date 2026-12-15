//! Static + CDP-derived checks producing Findings. No fake findings: every
//! finding is derived from observed HTML, network status, or CDP metrics.

use crate::browser::ConsoleEvent;
use crate::browser::ConsoleKind;
use crate::{AuditError, Category, Finding, Severity};
use futures_util::StreamExt;
use reqwest::Client;
use scraper::{Html, Selector};

pub fn check_missing_alt(html: &str, url: &str) -> Vec<Finding> {
    let document = Html::parse_document(html);
    let selector = match Selector::parse("img") {
        Ok(s) => s,
        Err(_) => return Vec::new(),
    };
    let mut out = Vec::new();
    for el in document.select(&selector) {
        let missing = el.value().attr("alt").map(|a| a.trim().is_empty()).unwrap_or(true);
        if missing {
            let src = el.value().attr("src").unwrap_or("(no src)");
            out.push(Finding::new(
                Severity::Medium,
                Category::Accessibility,
                "Image missing alt text",
                format!("{url} img[src={src}]"),
                format!("<img src=\"{src}\"> has no alt attribute"),
                "Screen readers cannot describe the image",
                "Add descriptive alt text",
            ));
        }
    }
    out
}

pub fn check_missing_meta(html: &str, url: &str) -> Vec<Finding> {
    let document = Html::parse_document(html);
    let mut out = Vec::new();
    let has_title = Selector::parse("head > title")
        .map(|s| document.select(&s).next().is_some())
        .unwrap_or(false);
    let has_desc = Selector::parse("meta[name='description']")
        .map(|s| document.select(&s).next().is_some())
        .unwrap_or(false);
    if !has_title {
        out.push(Finding::new(
            Severity::High,
            Category::Layout,
            "Missing <title> tag",
            url.to_string(),
            "No head > title element",
            "Tab and search results show no page name",
            "Add a unique descriptive <title>",
        ));
    }
    if !has_desc {
        out.push(Finding::new(
            Severity::Medium,
            Category::Layout,
            "Missing meta description",
            url.to_string(),
            "No meta[name=description] element",
            "Search snippet is auto-generated",
            "Add a 150-160 char meta description",
        ));
    }
    out
}

pub fn detect_flow_entries(html: &str, url: &str) -> Vec<Finding> {
    let document = Html::parse_document(html);
    let specs: [(&str, &str); 5] = [
        ("form[action]", "form with action"),
        ("input[type='password']", "password input"),
        ("a[href*='login']", "login link"),
        ("a[href*='signup']", "signup link"),
        ("a[href*='checkout']", "checkout link"),
    ];
    let mut out = Vec::new();
    for (sel_str, label) in specs {
        let found = Selector::parse(sel_str)
            .map(|s| document.select(&s).next().is_some())
            .unwrap_or(false);
        if found {
            out.push(Finding::new(
                Severity::Info,
                Category::Flows,
                format!("Flow entry point detected: {label}"),
                url.to_string(),
                format!("Element matching {sel_str} present"),
                "Candidate user flow for load verification (read-only)",
                "Verify flow loads; never submit real data",
            ));
        }
    }
    out
}

/// Flag only assets whose measured size exceeds thresholds (real bytes).
pub fn check_asset_sizes(sizes: &[(String, u64)]) -> Vec<Finding> {
    let mut out = Vec::new();
    for (url, bytes) in sizes {
        let mb = *bytes as f64 / 1_048_576.0;
        if mb > 2.0 {
            out.push(Finding::new(
                Severity::High,
                Category::Performance,
                "Very large asset",
                url.clone(),
                format!("{mb:.2} MB transferred"),
                "Dominates page load, worst on mobile",
                "Compress, convert to WebP/AVIF, or lazy-load",
            ));
        } else if mb > 1.0 {
            out.push(Finding::new(
                Severity::Medium,
                Category::Performance,
                "Large asset",
                url.clone(),
                format!("{mb:.2} MB transferred"),
                "Slows first paint",
                "Compress or cache aggressively",
            ));
        }
    }
    out
}

/// Broken-link check with concurrency limit of 5.
pub async fn check_broken_links(client: &Client, links: &[String]) -> Vec<Finding> {
    let stream = futures_util::stream::iter(links.iter().cloned())
        .map(|link| async move {
            let c = client.clone();
            let outcome = match c.get(&link).send().await {
                Ok(r) => {
                    let s = r.status().as_u16();
                    if s >= 400 { Some(format!("HTTP {s}")) } else { None }
                }
                Err(e) => Some(format!("network error: {e}")),
            };
            (link, outcome)
        })
        .buffer_unordered(5);
    let results: Vec<(String, Option<String>)> = stream.collect::<Vec<_>>().await;
    results
        .into_iter()
        .filter_map(|(link, outcome)| outcome.map(|o| (link, o)))
        .map(|(link, evidence)| {
            Finding::new(
                Severity::High,
                Category::Links,
                "Broken link detected",
                link.clone(),
                evidence,
                "Users encounter a dead end",
                "Fix or remove the link",
            )
        })
        .collect()
}

pub fn console_findings(events: &[ConsoleEvent]) -> Vec<Finding> {
    events
        .iter()
        .filter_map(|e| match e.kind {
            ConsoleKind::Error | ConsoleKind::Exception => Some(Finding::new(
                Severity::High,
                Category::Performance,
                "Console error during page load",
                e.source.clone(),
                e.text.clone(),
                "JavaScript error may break interactivity",
                "Fix or guard the failing script",
            )),
            ConsoleKind::Warning => Some(Finding::new(
                Severity::Medium,
                Category::Performance,
                "Console warning during page load",
                e.source.clone(),
                e.text.clone(),
                "Possible deprecation or layout issue",
                "Review the warning source",
            )),
            ConsoleKind::Info => None,
        })
        .collect()
}

pub fn overflow_findings(overflow: bool, url: &str, viewport_width: u32, content_width: u32) -> Vec<Finding> {
    if overflow {
        vec![Finding::new(
            Severity::High,
            Category::Layout,
            "Horizontal scroll on mobile viewport",
            url.to_string(),
            format!("content_width={content_width} > viewport_width={viewport_width}"),
            "Page shifts sideways; broken mobile UX",
            "Constrain the overflowing element width",
        )]
    } else {
        Vec::new()
    }
}

pub fn tap_target_findings(rects: &[(String, f64, f64)]) -> Vec<Finding> {
    rects
        .iter()
        .filter(|(_, w, h)| *w < 44.0 || *h < 44.0)
        .map(|(label, w, h)| {
            Finding::new(
                Severity::Medium,
                Category::Accessibility,
                "Tap target too small",
                label.clone(),
                format!("{:.0}x{:.0} CSS px (< 44x44)", w, h),
                "Hard to press on touch devices",
                "Increase to at least 44x44 CSS px",
            )
        })
        .collect()
}

pub fn contrast_ratio(fg: &str, bg: &str) -> Result<f64, AuditError> {
    let f = parse_hex(fg).ok_or_else(|| AuditError::Selector(format!("bad fg {fg}")))?;
    let b = parse_hex(bg).ok_or_else(|| AuditError::Selector(format!("bad bg {bg}")))?;
    let lf = luminance(f);
    let lb = luminance(b);
    let (hi, lo) = if lf > lb { (lf, lb) } else { (lb, lf) };
    Ok((hi + 0.05) / (lo + 0.05))
}

pub fn contrast_findings(pairs: &[(String, String, String)]) -> Vec<Finding> {
    pairs
        .iter()
        .filter_map(|(label, fg, bg)| {
            let r = contrast_ratio(fg, bg).ok()?;
            if r >= 4.5 {
                return None;
            }
            let sev = if r < 3.0 { Severity::High } else { Severity::Medium };
            Some(Finding::new(
                sev,
                Category::Accessibility,
                "Low text contrast",
                label.clone(),
                format!("ratio {:.2}:1 (fg {fg} on bg {bg})", r),
                "Fails WCAG AA for normal text",
                "Darken text or lighten background",
            ))
        })
        .collect()
}

fn parse_hex(s: &str) -> Option<(f64, f64, f64)> {
    let s = s.trim().trim_start_matches('#');
    if s.len() != 6 {
        return None;
    }
    let r = u8::from_str_radix(&s[0..2], 16).ok()? as f64 / 255.0;
    let g = u8::from_str_radix(&s[2..4], 16).ok()? as f64 / 255.0;
    let b = u8::from_str_radix(&s[4..6], 16).ok()? as f64 / 255.0;
    Some((r, g, b))
}

fn luminance(c: (f64, f64, f64)) -> f64 {
    let lin = |v: f64| if v <= 0.03928 { v / 12.92 } else { ((v + 0.055) / 1.055).powf(2.4) };
    0.2126 * lin(c.0) + 0.7152 * lin(c.1) + 0.0722 * lin(c.2)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn missing_alt_detected() {
        let f = check_missing_alt(r##"<img src="a.png"><img src="b.png" alt="ok">"#, "https://x.test");
        assert_eq!(f.len(), 1);
        assert_eq!(f[0].category, Category::Accessibility);
    }

    #[test]
    fn missing_meta_detected() {
        let f = check_missing_meta("<html><head></head><body></body></html>", "https://x.test");
        assert_eq!(f.len(), 2);
    }

    #[test]
    fn flow_entries_detected() {
        let f = detect_flow_entries(r#"<form action="/l"><input type="password"></form>"##, "https://x.test");
        assert_eq!(f.len(), 2);
        assert!(f.iter().all(|x| x.severity == Severity::Info));
    }

    #[test]
    fn asset_sizes_only_flag_large() {
        let sizes = vec![("small.js".into(), 500u64), ("big.jpg".into(), 3_000_000u64)];
        let f = check_asset_sizes(&sizes);
        assert_eq!(f.len(), 1);
        assert_eq!(f[0].severity, Severity::High);
    }

    #[test]
    fn console_errors_map_to_findings() {
        let events = vec![
            ConsoleEvent { kind: ConsoleKind::Error, text: "boom".into(), source: "app.js".into() },
            ConsoleEvent { kind: ConsoleKind::Info, text: "hi".into(), source: "app.js".into() },
        ];
        let f = console_findings(&events);
        assert_eq!(f.len(), 1);
    }

    #[test]
    fn contrast_math() {
        let r = contrast_ratio("#000000", "#ffffff").unwrap();
        assert!((r - 21.0).abs() < 0.01);
        let f = contrast_findings(&[("body".into(), "#777777".into(), "#888888".into())]);
        assert_eq!(f.len(), 1);
    }
}
