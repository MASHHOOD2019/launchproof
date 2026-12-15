//! LaunchProof headless CLI for CI and fixture audits.

use clap::{Parser, Subcommand};
use lp_core::browser::{discover_page_ws, CdpClient};
use lp_core::checks::{
    check_asset_sizes, check_broken_links, check_missing_alt, check_missing_meta, detect_flow_entries,
};
use lp_core::claims::{claims_to_findings, extract_claims, verify_claims};
use lp_core::crawl::Crawler;
use lp_core::{compute_health_score, AuditReport, Severity};
use lp_storage::Store;
use std::path::PathBuf;
use uuid::Uuid;

#[derive(Parser)]
#[command(name = "lp", about = "LaunchProof — proof over claims", version)]
struct Cli {
    #[arg(long, default_value = "launchproof.db", global = true)]
    db: String,
    #[command(subcommand)]
    command: Command,
}

#[derive(Subcommand)]
enum Command {
    /// Audit a URL and store the report
    Audit { url: String },
    /// List stored reports
    List {
        #[arg(long, default_value_t = 20)]
        limit: u32,
    },
    /// Print the latest report for a URL
    Show { url: String },
    /// Export the latest report as html, pdf, or json
    Export {
        url: String,
        #[arg(long, default_value = "html")]
        format: String,
        #[arg(long)]
        out: Option<PathBuf>,
    },
    /// Capture desktop + mobile screenshots via CDP
    Screenshot {
        url: String,
        #[arg(long, default_value = "http://127.0.0.1:9222")]
        cdp: String,
        #[arg(long, default_value = "screenshots")]
        dir: PathBuf,
    },
}

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_writer(std::io::stderr)
        .init();
    let cli = Cli::parse();
    let store = open_store(&cli.db);

    match cli.command {
        Command::Audit { url } => {
            let report = audit_or_exit(&url).await;
            match store.save_report(&report) {
                Ok(id) => println!(
                    "audited {} — health {}/100, {} findings (row {id})",
                    report.url,
                    report.health_score,
                    report.findings.len()
                ),
                Err(e) => fail(&format!("save failed: {e}")),
            }
            for sev in [Severity::Critical, Severity::High, Severity::Medium, Severity::Low, Severity::Info] {
                let n = report.findings.iter().filter(|f| f.severity == sev).count();
                if n > 0 {
                    println!("  {}: {n}", sev.label());
                }
            }
        }
        Command::List { limit } => match store.list_reports(limit) {
            Ok(reports) => {
                if reports.is_empty() {
                    println!("no reports stored");
                }
                for r in reports {
                    println!(
                        "{}  {}/100  {} findings  {}",
                        r.url,
                        r.health_score,
                        r.findings.len(),
                        r.started_at.to_rfc3339()
                    );
                }
            }
            Err(e) => fail(&format!("list failed: {e}")),
        },
        Command::Show { url } => match store.get_report(&url) {
            Ok(Some(r)) => {
                println!("{} — health {}/100", r.url, r.health_score);
                for cs in &r.category_scores {
                    println!("  {}: {}/{}", cs.category.label(), cs.score, cs.weight);
                }
                for f in &r.findings {
                    println!("  [{}] {} @ {}", f.severity.label(), f.title, f.location);
                    println!("      evidence: {}", f.evidence);
                    println!("      fix: {}", f.recommendation);
                }
            }
            Ok(None) => fail(&format!("no report for {url}")),
            Err(e) => fail(&format!("show failed: {e}")),
        },
        Command::Export { url, format, out } => {
            let report = match store.get_report(&url) {
                Ok(Some(r)) => r,
                Ok(None) => fail(&format!("no report for {url}")),
                Err(e) => fail(&format!("lookup failed: {e}")),
            };
            let path = out.unwrap_or_else(|| PathBuf::from(format!("launchproof-report.{format}")));
            let result = match format.as_str() {
                "html" => lp_core::export::export_html(&report, &path),
                "pdf" => lp_core::export::export_pdf(&report, &path),
                "json" => lp_core::export::export_json(&report, &path),
                other => fail(&format!("unsupported format: {other} (use html, pdf, json)")),
            };
            match result {
                Ok(()) => println!("exported {format} -> {}", path.display()),
                Err(e) => fail(&format!("export failed: {e}")),
            }
        }
        Command::Screenshot { url, cdp, dir } => {
            let ws = match discover_page_ws(&cdp).await {
                Ok(w) => w,
                Err(e) => fail(&format!("CDP discovery failed (is Chrome running with --remote-debugging-port?): {e}")),
            };
            let mut client = match CdpClient::connect(&ws).await {
                Ok(c) => c,
                Err(e) => fail(&format!("CDP connect failed: {e}")),
            };
            let (desktop, mobile) = match client.capture_pair(&url, 20).await {
                Ok(p) => p,
                Err(e) => fail(&format!("capture failed: {e}")),
            };
            if let Err(e) = std::fs::create_dir_all(&dir) {
                fail(&format!("cannot create {}: {e}", dir.display()));
            }
            let dpath = dir.join("desktop.png");
            let mpath = dir.join("mobile.png");
            if let Err(e) = std::fs::write(&dpath, &desktop.png) {
                fail(&format!("write failed: {e}"));
            }
            if let Err(e) = std::fs::write(&mpath, &mobile.png) {
                fail(&format!("write failed: {e}"));
            }
            println!(
                "desktop {}x{} -> {} ({} bytes)",
                desktop.width, desktop.height, dpath.display(), desktop.png.len()
            );
            println!(
                "mobile {}x{} -> {} ({} bytes)",
                mobile.width, mobile.height, mpath.display(), mobile.png.len()
            );
        }
    }
}

fn open_store(db: &str) -> Store {
    match Store::open(db) {
        Ok(s) => s,
        Err(e) => fail(&format!("cannot open database {db}: {e}")),
    }
}

fn fail(msg: &str) -> ! {
    eprintln!("lp: {msg}");
    std::process::exit(1);
}

async fn audit_or_exit(url: &str) -> AuditReport {
    match audit_page(url).await {
        Ok(r) => r,
        Err(e) => fail(&e),
    }
}

async fn audit_page(url: &str) -> Result<AuditReport, String> {
    let parsed = url::Url::parse(url).map_err(|e| format!("invalid url: {e}"))?;
    if parsed.scheme() != "http" && parsed.scheme() != "https" {
        return Err("only http and https URLs are supported".into());
    }
    let started = chrono::Utc::now();
    let crawler = Crawler::new().map_err(|e| e.to_string())?;
    if !crawler.robots_allows(url).await.map_err(|e| e.to_string())? {
        return Err("blocked: robots.txt disallows this path".into());
    }
    let html = crawler.fetch_html(url).await.map_err(|e| e.to_string())?;

    let mut findings = Vec::new();
    findings.extend(check_missing_alt(&html, url));
    findings.extend(check_missing_meta(&html, url));
    findings.extend(detect_flow_entries(&html, url));
    let refs = Crawler::extract_asset_refs(&html, url).map_err(|e| e.to_string())?;
    let sizes = crawler.fetch_asset_sizes(&refs).await;
    findings.extend(check_asset_sizes(&sizes));
    let links = Crawler::extract_links(&html, url).map_err(|e| e.to_string())?;
    findings.extend(check_broken_links(crawler.client(), &links).await);
    let claims = verify_claims(&extract_claims(&html, url), &html);
    findings.extend(claims_to_findings(&claims));

    let (health_score, category_scores) = compute_health_score(&findings);
    Ok(AuditReport {
        id: Uuid::new_v4(),
        url: url.to_string(),
        started_at: started,
        finished_at: Some(chrono::Utc::now()),
        findings,
        category_scores,
        health_score,
        screenshots: vec![],
        claims,
    })
}
