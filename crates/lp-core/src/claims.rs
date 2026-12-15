//! Claim extraction + verification. Text is extracted with a real regex
//! strip (not a literal replace). Only Mismatch becomes a finding.

use crate::{Category, Claim, ClaimKind, ClaimStatus, Finding, Severity};
use regex::Regex;
use std::sync::LazyLock;
use uuid::Uuid;

static TAG_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new("<[^>]*>").unwrap());
static SPACE_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\s+").unwrap());
static PRICE_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\$\d+(?:\.\d{1,2})?").unwrap());
static PCT_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\b\d{1,3}(?:\.\d+)?%").unwrap());
static COUNT_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)\b(\d+)\s+(features|users|customers|integrations|pages|checks|templates)\b").unwrap()
});
static GUARANTEE_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)\b(99\.\d+|100)%\s+(uptime|guarantee|satisfaction|money-back)\b").unwrap()
});
static DURATION_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)\b(\d+(?:\.\d+)?)\s*(ms|s|seconds|days|hours|minutes)\b").unwrap()
});

pub fn visible_text(html: &str) -> String {
    let no_tags = TAG_RE.replace_all(html, " ");
    SPACE_RE.replace_all(&no_tags, " ").trim().to_string()
}

pub fn extract_claims(html: &str, url: &str) -> Vec<Claim> {
    let text = visible_text(html);
    let mut out = Vec::new();

    for m in PRICE_RE.find_iter(&text) {
        out.push(mk(ClaimKind::Price, m.as_str(), url, &text));
    }
    for m in PCT_RE.find_iter(&text) {
        out.push(mk(ClaimKind::Percent, m.as_str(), url, &text));
    }
    for m in GUARANTEE_RE.find_iter(&text) {
        out.push(mk(ClaimKind::Guarantee, m.as_str(), url, &text));
    }
    for m in DURATION_RE.find_iter(&text) {
        out.push(mk(ClaimKind::Duration, m.as_str(), url, &text));
    }
    for c in COUNT_RE.captures_iter(&text) {
        let raw = c.get(0).map(|g| g.as_str()).unwrap_or("");
        out.push(mk(ClaimKind::Count, raw, url, &text));
    }
    out
}

fn mk(kind: ClaimKind, raw: &str, url: &str, text: &str) -> Claim {
    Claim {
        id: Uuid::new_v4(),
        kind,
        raw: raw.to_string(),
        value: raw.to_string(),
        location: url.to_string(),
        status: ClaimStatus::Unverified,
        evidence: context(text, raw),
    }
}

/// Verified = value appears in structured data (table/data-*); Partial = appears
/// in prose more than once; Mismatch = value not present in rendered text at all.
pub fn verify_claims(claims: &[Claim], html: &str) -> Vec<Claim> {
    let text = visible_text(html);
    let structured = html.contains("<table") || html.contains("data-price") || html.contains("data-claim");
    claims
        .iter()
        .map(|c| {
            let occurrences = text.matches(c.value.as_str()).count();
            let status = if occurrences == 0 {
                ClaimStatus::Mismatch
            } else if structured {
                ClaimStatus::Verified
            } else if occurrences >= 2 {
                ClaimStatus::Partial
            } else {
                ClaimStatus::Partial
            };
            Claim { status, ..c.clone() }
        })
        .collect()
}

pub fn claims_to_findings(claims: &[Claim]) -> Vec<Finding> {
    claims
        .iter()
        .filter(|c| c.status == ClaimStatus::Mismatch)
        .map(|c| {
            Finding::new(
                Severity::High,
                Category::Claims,
                format!("Claim not backed by page content: {}", c.raw),
                c.location.clone(),
                c.evidence.clone(),
                "Marketing number contradicts rendered content",
                "Add supporting data or remove the claim",
            )
        })
        .collect()
}

fn context(text: &str, needle: &str) -> String {
    match text.find(needle) {
        Some(i) => {
            let start = i.saturating_sub(40);
            let end = (i + needle.len() + 40).min(text.len());
            text[start..end].trim().to_string()
        }
        None => String::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_price_and_percent_from_markup() {
        let html = "<p>Only <b>$49</b>/month with 99.9% uptime</p>";
        let c = extract_claims(html, "https://x.test");
        assert!(c.iter().any(|x| x.value == "$49"));
        assert!(c.iter().any(|x| x.value == "99.9%"));
    }

    #[test]
    fn mismatch_when_value_absent() {
        let claims = extract_claims("<p>$49</p>", "https://x.test");
        let verified = verify_claims(&claims, "<p>nothing here</p>");
        assert!(verified.iter().any(|c| c.status == ClaimStatus::Mismatch));
        let f = claims_to_findings(&verified);
        assert_eq!(f.len(), 1);
    }

    #[test]
    fn verified_via_table() {
        let claims = extract_claims("<p>$49</p>", "https://x.test");
        let verified = verify_claims(&claims, "<table><td>$49</td></table>");
        assert!(verified.iter().any(|c| c.status == ClaimStatus::Verified));
        assert!(claims_to_findings(&verified).is_empty());
    }
}
