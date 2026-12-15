//! LaunchProof MCP server: JSON-RPC 2.0 over stdio.
//! Tools: audit_url, get_report, verify_claims, screenshot_page.
//! Protocol frames go to stdout; all logging goes to stderr.

use lp_core::browser::{discover_page_ws, CdpClient};
use lp_core::checks::{
    check_asset_sizes, check_broken_links, check_missing_alt, check_missing_meta, detect_flow_entries,
};
use lp_core::claims::{claims_to_findings, extract_claims, verify_claims};
use lp_core::crawl::Crawler;
use lp_core::{compute_health_score, AuditReport};
use lp_storage::Store;
use serde_json::{json, Value};
use std::io::{self, BufRead, Write};
use uuid::Uuid;

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_writer(std::io::stderr)
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new("info")),
        )
        .init();

    let db = std::env::var("LAUNCHPROOF_DB").unwrap_or_else(|_| "launchproof.db".to_string());
    let store = match Store::open(&db) {
        Ok(s) => s,
        Err(e) => {
            eprintln!("launchproof-mcp: cannot open database {db}: {e}");
            std::process::exit(1);
        }
    };

    let stdin = io::stdin();
    let mut stdout = io::stdout().lock();

    for line in stdin.lock().lines() {
        let line = match line {
            Ok(l) => l,
            Err(_) => break,
        };
        if line.trim().is_empty() {
            continue;
        }
        let req: Value = match serde_json::from_str(&line) {
            Ok(v) => v,
            Err(e) => {
                write_frame(
                    &mut stdout,
                    json!({"jsonrpc":"2.0","id":Value::Null,"error":{"code":-32700,"message":e.to_string()}}),
                );
                continue;
            }
        };
        if req.get("id").is_none() {
            // JSON-RPC notification: no response frame.
            continue;
        }
        let id = req.get("id").cloned().unwrap_or(Value::Null);
        let method = req.get("method").and_then(|m| m.as_str()).unwrap_or("");
        let params = req.get("params").cloned().unwrap_or(Value::Null);

        let frame = match dispatch(method, &params, &store).await {
            Ok(result) => json!({"jsonrpc":"2.0","id":id,"result":result}),
            Err((code, msg)) => {
                json!({"jsonrpc":"2.0","id":id,"error":{"code":code,"message":msg}})
            }
        };
        write_frame(&mut stdout, frame);
    }
}

fn write_frame(stdout: &mut impl Write, frame: Value) {
    let _ = writeln!(stdout, "{frame}");
    let _ = stdout.flush();
}

async fn dispatch(method: &str, params: &Value, store: &Store) -> Result<Value, (i32, String)> {
    match method {
        "initialize" => Ok(json!({
            "protocolVersion": "2024-11-05",
            "capabilities": {"tools": {}},
            "serverInfo": {"name": "launchproof-mcp", "version": env!("CARGO_PKG_VERSION")}
        })),
        "ping" => Ok(json!({})),
        "tools/list" => Ok(json!({"tools": [
            {"name":"audit_url","description":"Audit a URL: crawl, checks, claim verification, health score. Read-only.",
             "inputSchema":{"type":"object","properties":{"url":{"type":"string"}},"required":["url"]}},
            {"name":"get_report","description":"Return the most recent stored report for a URL.",
             "inputSchema":{"type":"object","properties":{"url":{"type":"string"}},"required":["url"]}},
            {"name":"verify_claims","description":"Extract and verify numeric claims on a page against its content.",
             "inputSchema":{"type":"object","properties":{"url":{"type":"string"}},"required":["url"]}},
            {"name":"screenshot_page","description":"Capture desktop 1440px and mobile 390px screenshots via CDP. Requires Chrome on --remote-debugging-port.",
             "inputSchema":{"type":"object","properties":{"url":{"type":"string"},"cdp_http":{"type":"string"}},"required":["url"]}}
        ]})),
        "tools/call" => {
            let name = params.get("name").and_then(|v| v.as_str()).unwrap_or("");
            let args = params.get("arguments").cloned().unwrap_or(json!({}));
            let url = args.get("url").and_then(|v| v.as_str()).unwrap_or("");
            if url.is_empty() {
                return Err((-32602, "missing required argument: url".into()));
            }
            match name {
                "audit_url" => {
                    let report = audit_page(url).await.map_err(|e| (-32603, e))?;
                    store.save_report(&report).map_err(|e| (-32603, e.to_string()))?;
                    Ok(tool_text(serde_json::to_string_pretty(&report).unwrap_or_default()))
                }
                "get_report" => match store.get_report(url).map_err(|e| (-32603, e.to_string()))? {
                    Some(r) => Ok(tool_text(serde_json::to_string_pretty(&r).unwrap_or_default())),
                    None => Err((-32602, format!("no stored report for {url}"))),
                },
                "verify_claims" => {
                    let crawler = Crawler::new().map_err(|e| (-32603, e.to_string()))?;
                    let html = crawler.fetch_html(url).await.map_err(|e| (-32603, e.to_string()))?;
                    let claims = verify_claims(&extract_claims(&html, url), &html);
                    Ok(tool_text(serde_json::to_string_pretty(&claims).unwrap_or_default()))
                }
                "screenshot_page" => {
                    let cdp = args
                        .get("cdp_http")
                        .and_then(|v| v.as_str())
                        .map(|s| s.to_string())
                        .or_else(|| std::env::var("LAUNCHPROOF_CDP_HTTP").ok())
                        .unwrap_or_else(|| "http://127.0.0.1:9222".to_string());
                    let ws = discover_page_ws(&cdp).await.map_err(|e| (-32603, e.to_string()))?;
                    let mut client = CdpClient::connect(&ws).await.map_err(|e| (-32603, e.to_string()))?;
                    let (desktop, mobile) =
                        client.capture_pair(url, 20).await.map_err(|e| (-32603, e.to_string()))?;
                    let dir = std::env::var("LAUNCHPROOF_SHOTS_DIR")
                        .unwrap_or_else(|_| "screenshots".to_string());
                    std::fs::create_dir_all(&dir).map_err(|e| (-32603, e.to_string()))?;
                    let stamp = chrono::Utc::now().format("%Y%m%d-%H%M%S");
                    let dpath = format!("{dir}/desktop-{stamp}.png");
                    let mpath = format!("{dir}/mobile-{stamp}.png");
                    std::fs::write(&dpath, &desktop.png).map_err(|e| (-32603, e.to_string()))?;
                    std::fs::write(&mpath, &mobile.png).map_err(|e| (-32603, e.to_string()))?;
                    Ok(tool_text(format!(
                        "desktop {}x{} {} bytes -> {dpath}\nmobile {}x{} {} bytes -> {mpath}",
                        desktop.width, desktop.height, desktop.png.len(),
                        mobile.width, mobile.height, mobile.png.len()
                    )))
                }
                other => Err((-32602, format!("unknown tool: {other}"))),
            }
        }
        other => Err((-32601, format!("unknown method: {other}"))),
    }
}

fn tool_text(text: String) -> Value {
    json!({"content": [{"type": "text", "text": text}], "isError": false})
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
