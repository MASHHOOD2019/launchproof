//! Crawler: robots-aware fetch, link + asset extraction, HEAD size probing.

use crate::AuditError;
use futures_util::StreamExt;
use reqwest::Client;
use scraper::{Html, Selector};
use std::collections::HashSet;
use std::time::Duration;
use url::Url;

pub struct CrawlConfig {
    pub timeout: Duration,
    pub user_agent: String,
}

impl Default for CrawlConfig {
    fn default() -> Self {
        Self {
            timeout: Duration::from_secs(15),
            user_agent: "LaunchProofAgent/0.1 (+https://github.com/MASHHOOD2019)".into(),
        }
    }
}

pub struct Crawler {
    client: Client,
}

impl Crawler {
    pub fn new() -> Result<Self, AuditError> {
        Self::with_config(CrawlConfig::default())
    }

    pub fn with_config(cfg: CrawlConfig) -> Result<Self, AuditError> {
        let client = Client::builder()
            .user_agent(cfg.user_agent)
            .timeout(cfg.timeout)
            .build()?;
        Ok(Self { client })
    }

    pub fn client(&self) -> &Client {
        &self.client
    }

    pub async fn fetch_html(&self, url: &str) -> Result<String, AuditError> {
        let response = self.client.get(url).send().await?;
        let status = response.status().as_u16();
        if status == 401 || status == 403 || status == 429 || status >= 400 {
            return Err(AuditError::Blocked(format!("HTTP {status}")));
        }
        Ok(response.text().await?)
    }

    pub fn extract_links(html: &str, base_url: &str) -> Result<Vec<String>, AuditError> {
        let base = Url::parse(base_url)?;
        let document = Html::parse_document(html);
        let selector =
            Selector::parse("a[href]").map_err(|e| AuditError::Selector(e.to_string()))?;
        let mut seen = HashSet::new();
        let mut out = Vec::new();
        for el in document.select(&selector) {
            let href = match el.value().attr("href") {
                Some(h) => h,
                None => continue,
            };
            if href.starts_with('#') || href.starts_with("mailto:") || href.starts_with("javascript:")
            {
                continue;
            }
            if let Ok(abs) = base.join(href) {
                if (abs.scheme() == "http" || abs.scheme() == "https")
                    && abs.host_str() == base.host_str()
                {
                    let s = abs.to_string();
                    if seen.insert(s.clone()) {
                        out.push(s);
                    }
                }
            }
        }
        Ok(out)
    }

    pub fn extract_asset_refs(
        html: &str,
        base_url: &str,
    ) -> Result<Vec<(String, String)>, AuditError> {
        let base = Url::parse(base_url)?;
        let document = Html::parse_document(html);
        let specs: [(&str, &str, &str); 3] = [
            ("img[src]", "src", "img"),
            ("script[src]", "src", "script"),
            ("link[rel='stylesheet'][href]", "href", "stylesheet"),
        ];
        let mut out = Vec::new();
        for (sel_str, attr, kind) in specs {
            let selector =
                Selector::parse(sel_str).map_err(|e| AuditError::Selector(e.to_string()))?;
            for el in document.select(&selector) {
                if let Some(src) = el.value().attr(attr) {
                    if let Ok(abs) = base.join(src) {
                        out.push((kind.to_string(), abs.to_string()));
                    }
                }
            }
        }
        Ok(out)
    }

    /// HEAD-probe each asset for content-length, concurrency limited to 5.
    /// Assets without a reported content-length are skipped (never guessed).
    pub async fn fetch_asset_sizes(&self, refs: &[(String, String)]) -> Vec<(String, u64)> {
        let results: Vec<Option<(String, u64)>> =
            futures_util::stream::iter(refs.iter().cloned())
                .map(|(_kind, url)| async move {
                    let client = self.client.clone();
                    let resp = client.head(&url).send().await.ok()?;
                    let bytes = resp
                        .headers()
                        .get(reqwest::header::CONTENT_LENGTH)?
                        .to_str()
                        .ok()?
                        .parse::<u64>()
                        .ok()?;
                    Some((url, bytes))
                })
                .buffer_unordered(5)
                .collect()
                .await;
        results.into_iter().flatten().collect()
    }

    pub async fn robots_allows(&self, url: &str) -> Result<bool, AuditError> {
        let base = Url::parse(url)?;
        let robots_url = match base.join("/robots.txt") {
            Ok(u) => u,
            Err(_) => return Ok(true),
        };
        let body = match self.client.get(robots_url.as_str()).send().await {
            Ok(r) if r.status().is_success() => r.text().await.unwrap_or_default(),
            _ => return Ok(true),
        };
        Ok(robots_allows_path(&body, base.path()))
    }
}

pub fn robots_allows_path(robots: &str, path: &str) -> bool {
    let mut disallow: Vec<String> = Vec::new();
    let mut in_star = false;
    for line in robots.lines() {
        let l = line.trim();
        if let Some(agent) = l.strip_prefix("User-agent:") {
            in_star = agent.trim() == "*";
        } else if in_star {
            if let Some(p) = l.strip_prefix("Disallow:") {
                let p = p.trim();
                if !p.is_empty() {
                    disallow.push(p.to_string());
                }
            }
        }
    }
    !disallow.iter().any(|d| path.starts_with(d))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extract_links_same_host_only() {
        let html = r##"<a href="/about">A</a><a href="https://other.test/x">O</a><a href="#s">S</a>"##;
        let links = Crawler::extract_links(html, "https://example.test").unwrap();
        assert_eq!(links.len(), 1);
        assert!(links[0].ends_with("/about"));
    }

    #[test]
    fn extract_links_dedupes() {
        let html = r##"<a href="/a">1</a><a href="/a">2</a>"#;
        let links = Crawler::extract_links(html, "https://example.test").unwrap();
        assert_eq!(links.len(), 1);
    }

    #[test]
    fn extract_asset_refs_finds_three() {
        let html = r#"<img src="/a.png"><script src="/b.js"></script><link rel="stylesheet" href="/c.css">"##;
        let refs = Crawler::extract_asset_refs(html, "https://example.test").unwrap();
        assert_eq!(refs.len(), 3);
    }

    #[test]
    fn bad_url_is_error_not_panic() {
        assert!(Crawler::extract_links("<a href='/x'>x</a>", "not a url").is_err());
    }

    #[test]
    fn robots_disallow_respected() {
        assert!(!robots_allows_path("User-agent: *\nDisallow: /admin", "/admin/x"));
        assert!(robots_allows_path("User-agent: *\nDisallow: /admin", "/pub"));
        assert!(robots_allows_path("", "/anything"));
    }
}
