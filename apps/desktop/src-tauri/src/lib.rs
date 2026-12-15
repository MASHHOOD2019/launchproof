//! LaunchProof Tauri v2 shell: commands bridging the lp-core engine and storage.

use lp_core::browser::{discover_page_ws, CdpClient, ScreenshotData};
use lp_core::checks::{
    check_asset_sizes, check_broken_links, check_missing_alt, check_missing_meta, detect_flow_entries,
};
use lp_core::claims::{claims_to_findings, extract_claims, verify_claims};
use lp_core::crawl::Crawler;
use lp_core::scheduler::{Scheduler, SchedulerConfig, SchedulerStatus, SharedStatus};
use lp_core::{compute_health_score, AuditReport};
use lp_storage::{Settings, Store};
use serde::Serialize;
use std::sync::{Arc, Mutex};
use tauri::{Manager, State};
use uuid::Uuid;

pub struct AppState {
    db_path: String,
    store: Mutex<Store>,
    scheduler: Mutex<Option<Scheduler>>,
    sched_status: SharedStatus,
}

#[derive(Serialize)]
struct AppInfo {
    name: &'static str,
    version: &'static str,
    founder: &'static str,
    linkedin: &'static str,
    github: &'static str,
    license: &'static str,
}

#[derive(Serialize)]
struct CaptureResult {
    desktop: ScreenshotData,
    mobile: ScreenshotData,
    desktop_path: String,
    mobile_path: String,
}

fn lock<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    match m.lock() {
        Ok(g) => g,
        Err(poisoned) => poisoned.into_inner(),
    }
}

#[tauri::command]
fn app_info() -> AppInfo {
    AppInfo {
        name: "LaunchProof",
        version: env!("CARGO_PKG_VERSION"),
        founder: "Mashhood Ali",
        linkedin: "https://www.linkedin.com/in/mashhood-ali-514862296",
        github: "https://github.com/MASHHOOD2019",
        license: "MIT",
    }
}

#[tauri::command]
async fn audit_url(url: String, state: State<'_, AppState>) -> Result<AuditReport, String> {
    let report = perform_audit(&url).await?;
    {
        let store = lock(&state.store);
        store.save_report(&report).map_err(|e| e.to_string())?;
    }
    Ok(report)
}

#[tauri::command]
async fn capture_screenshots(
    url: String,
    cdp_http: Option<String>,
    app: tauri::AppHandle,
) -> Result<CaptureResult, String> {
    let cdp = cdp_http.unwrap_or_else(|| "http://127.0.0.1:9222".to_string());
    let ws = discover_page_ws(&cdp).await.map_err(|e| e.to_string())?;
    let mut client = CdpClient::connect(&ws).await.map_err(|e| e.to_string())?;
    let (desktop, mobile) = client.capture_pair(&url, 20).await.map_err(|e| e.to_string())?;

    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("screenshots");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let stamp = chrono::Utc::now().format("%Y%m%d-%H%M%S");
    let dpath = dir.join(format!("desktop-{stamp}.png"));
    let mpath = dir.join(format!("mobile-{stamp}.png"));
    std::fs::write(&dpath, &desktop.png).map_err(|e| e.to_string())?;
    std::fs::write(&mpath, &mobile.png).map_err(|e| e.to_string())?;

    Ok(CaptureResult {
        desktop,
        mobile,
        desktop_path: dpath.to_string_lossy().to_string(),
        mobile_path: mpath.to_string_lossy().to_string(),
    })
}

#[tauri::command]
fn export_report(
    report: AuditReport,
    format: String,
    path: Option<String>,
    app: tauri::AppHandle,
) -> Result<String, String> {
    let target = match path {
        Some(p) => std::path::PathBuf::from(p),
        None => {
            let dir = app
                .path()
                .app_data_dir()
                .map_err(|e| e.to_string())?
                .join("exports");
            std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
            dir.join(format!(
                "launchproof-{}.{}",
                chrono::Utc::now().format("%Y%m%d-%H%M%S"),
                format
            ))
        }
    };
    match format.as_str() {
        "html" => lp_core::export::export_html(&report, &target),
        "pdf" => lp_core::export::export_pdf(&report, &target),
        "json" => lp_core::export::export_json(&report, &target),
        other => return Err(format!("unsupported format: {other} (use html, pdf, json)")),
    }
    .map_err(|e| e.to_string())?;
    Ok(target.to_string_lossy().to_string())
}

#[tauri::command]
fn get_history(limit: Option<u32>, state: State<'_, AppState>) -> Result<Vec<AuditReport>, String> {
    let store = lock(&state.store);
    store.list_reports(limit.unwrap_or(50)).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_settings(state: State<'_, AppState>) -> Result<Settings, String> {
    let store = lock(&state.store);
    store.get_settings().map_err(|e| e.to_string())
}

#[tauri::command]
fn save_settings(settings: Settings, state: State<'_, AppState>) -> Result<(), String> {
    let store = lock(&state.store);
    store.save_settings(&settings).map_err(|e| e.to_string())
}

#[tauri::command]
fn start_scheduler(
    target_url: String,
    interval_hours: u64,
    state: State<'_, AppState>,
) -> Result<SchedulerStatus, String> {
    let parsed = url::Url::parse(&target_url).map_err(|e| format!("invalid url: {e}"))?;
    if parsed.scheme() != "http" && parsed.scheme() != "https" {
        return Err("only http and https URLs are supported".into());
    }
    {
        let mut guard = lock(&state.scheduler);
        if let Some(existing) = guard.take() {
            existing.stop();
        }
    }
    let db_path = state.db_path.clone();
    let audit: lp_core::scheduler::AuditFn = Arc::new(move |url: String| {
        let db = db_path.clone();
        Box::pin(async move {
            let report = perform_audit(&url).await?;
            let store = Store::open(&db).map_err(|e| e.to_string())?;
            store.save_report(&report).map_err(|e| e.to_string())?;
            Ok(report.health_score)
        })
    });
    let sched = Scheduler::start(
        SchedulerConfig { target_url, interval_hours },
        Arc::clone(&state.sched_status),
        audit,
    );
    *lock(&state.scheduler) = Some(sched);
    Ok(lock(&state.sched_status).clone())
}

#[tauri::command]
fn stop_scheduler(state: State<'_, AppState>) -> Result<SchedulerStatus, String> {
    let mut guard = lock(&state.scheduler);
    if let Some(s) = guard.take() {
        s.stop();
    }
    Ok(lock(&state.sched_status).clone())
}

#[tauri::command]
fn get_scheduler_status(state: State<'_, AppState>) -> Result<SchedulerStatus, String> {
    Ok(lock(&state.sched_status).clone())
}

async fn perform_audit(url: &str) -> Result<AuditReport, String> {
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::path::PathBuf::from("."));
            std::fs::create_dir_all(&data_dir).ok();
            let db_path = data_dir.join("launchproof.db");
            let db_str = db_path.to_string_lossy().to_string();
            let store = Store::open(&db_str)
                .map_err(|e| Box::new(e) as Box<dyn std::error::Error>)?;
            app.manage(AppState {
                db_path: db_str,
                store: Mutex::new(store),
                scheduler: Mutex::new(None),
                sched_status: lp_core::scheduler::shared_status(),
            });
            tracing::info!("LaunchProof v{} starting", env!("CARGO_PKG_VERSION"));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            app_info,
            audit_url,
            capture_screenshots,
            export_report,
            get_history,
            get_settings,
            save_settings,
            start_scheduler,
            stop_scheduler,
            get_scheduler_status
        ])
        .run(tauri::generate_context!())
        .expect("error while running LaunchProof");
}
