//! LaunchProof audit engine core: types, scoring, and module surface.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::fmt;
use thiserror::Error;
use uuid::Uuid;

pub mod browser;
pub mod checks;
pub mod claims;
pub mod crawl;
pub mod export;
pub mod scheduler;

#[derive(Debug, Error)]
pub enum AuditError {
    #[error("http: {0}")]
    Http(#[from] reqwest::Error),
    #[error("url: {0}")]
    Url(#[from] url::ParseError),
    #[error("selector: {0}")]
    Selector(String),
    #[error("blocked: {0}")]
    Blocked(String),
    #[error("cdp: {0}")]
    Cdp(String),
    #[error("io: {0}")]
    Io(#[from] std::io::Error),
    #[error("json: {0}")]
    Json(#[from] serde_json::Error),
    #[error("timeout after {0}s")]
    Timeout(u64),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Severity {
    Critical,
    High,
    Medium,
    Low,
    Info,
}

impl Severity {
    pub fn deduction(&self) -> u32 {
        match self {
            Severity::Critical => 12,
            Severity::High => 6,
            Severity::Medium => 3,
            Severity::Low => 1,
            Severity::Info => 0,
        }
    }
    pub fn label(&self) -> &'static str {
        match self {
            Severity::Critical => "CRITICAL",
            Severity::High => "HIGH",
            Severity::Medium => "MEDIUM",
            Severity::Low => "LOW",
            Severity::Info => "INFO",
        }
    }
    pub fn css_class(&self) -> &'static str {
        match self {
            Severity::Critical => "severity-critical",
            Severity::High => "severity-high",
            Severity::Medium => "severity-medium",
            Severity::Low => "severity-low",
            Severity::Info => "severity-info",
        }
    }
}

impl fmt::Display for Severity {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.label())
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Category {
    Claims,
    Layout,
    Links,
    Flows,
    Performance,
    Accessibility,
}

impl Category {
    pub const ALL: [Category; 6] = [
        Category::Claims,
        Category::Layout,
        Category::Links,
        Category::Flows,
        Category::Performance,
        Category::Accessibility,
    ];
    pub fn label(&self) -> &'static str {
        match self {
            Category::Claims => "Claims",
            Category::Layout => "Layout",
            Category::Links => "Links",
            Category::Flows => "Flows",
            Category::Performance => "Performance",
            Category::Accessibility => "Accessibility",
        }
    }
    pub fn weight(&self) -> u32 {
        match self {
            Category::Claims => 25,
            Category::Layout => 15,
            Category::Links => 15,
            Category::Flows => 10,
            Category::Performance => 20,
            Category::Accessibility => 15,
        }
    }
}

impl fmt::Display for Category {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.label())
    }
}

pub fn max_score() -> u32 {
    Category::ALL.iter().map(|c| c.weight()).sum()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Finding {
    pub id: Uuid,
    pub severity: Severity,
    pub category: Category,
    pub title: String,
    pub location: String,
    pub evidence: String,
    pub impact: String,
    pub recommendation: String,
    pub screenshot_path: Option<String>,
    pub detected_at: DateTime<Utc>,
}

impl Finding {
    pub fn new(
        severity: Severity,
        category: Category,
        title: impl Into<String>,
        location: impl Into<String>,
        evidence: impl Into<String>,
        impact: impl Into<String>,
        recommendation: impl Into<String>,
    ) -> Self {
        Self {
            id: Uuid::new_v4(),
            severity,
            category,
            title: title.into(),
            location: location.into(),
            evidence: evidence.into(),
            impact: impact.into(),
            recommendation: recommendation.into(),
            screenshot_path: None,
            detected_at: Utc::now(),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Viewport {
    Desktop,
    Mobile,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Screenshot {
    pub url: String,
    pub viewport: Viewport,
    pub path: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ClaimKind {
    Price,
    Percent,
    Count,
    Guarantee,
    Duration,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ClaimStatus {
    Verified,
    Partial,
    Unverified,
    Mismatch,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Claim {
    pub id: Uuid,
    pub kind: ClaimKind,
    pub raw: String,
    pub value: String,
    pub location: String,
    pub status: ClaimStatus,
    pub evidence: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CategoryScore {
    pub category: Category,
    pub score: u32,
    pub weight: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditReport {
    pub id: Uuid,
    pub url: String,
    pub started_at: DateTime<Utc>,
    pub finished_at: Option<DateTime<Utc>>,
    pub findings: Vec<Finding>,
    pub category_scores: Vec<CategoryScore>,
    pub health_score: u32,
    pub screenshots: Vec<Screenshot>,
    pub claims: Vec<Claim>,
}

/// Documented formula: each category starts at its weight; deductions per
/// finding severity are clamped so a category cannot drop below 0.
/// Health score = sum of category scores (max 100).
pub fn compute_health_score(findings: &[Finding]) -> (u32, Vec<CategoryScore>) {
    let mut scores = Vec::with_capacity(Category::ALL.len());
    let mut total = 0u32;
    for cat in Category::ALL {
        let deduction: u32 = findings
            .iter()
            .filter(|f| f.category == cat)
            .map(|f| f.severity.deduction())
            .sum();
        let score = cat.weight().saturating_sub(deduction);
        scores.push(CategoryScore { category: cat, score, weight: cat.weight() });
        total += score;
    }
    (total, scores)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clean_site_scores_max() {
        let (score, scores) = compute_health_score(&[]);
        assert_eq!(score, 100);
        assert_eq!(scores.len(), 6);
    }

    #[test]
    fn critical_clamps_category() {
        let findings: Vec<Finding> = (0..3)
            .map(|_| Finding::new(Severity::Critical, Category::Performance, "t", "l", "e", "i", "r"))
            .collect();
        let (score, scores) = compute_health_score(&findings);
        let perf = scores.iter().find(|s| s.category == Category::Performance).map(|s| s.score).unwrap_or(0);
        assert_eq!(perf, 0);
        assert_eq!(score, 80);
    }

    #[test]
    fn finding_new_sets_id_and_time() {
        let f = Finding::new(Severity::High, Category::Links, "t", "l", "e", "i", "r");
        assert_ne!(f.id, Uuid::nil());
        assert_eq!(f.category, Category::Links);
    }
}
