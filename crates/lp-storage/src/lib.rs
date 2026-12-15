//! Local-first SQLite storage: append-only audit history + settings.

use lp_core::AuditReport;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum StorageError {
    #[error("sqlite: {0}")]
    Sql(#[from] rusqlite::Error),
    #[error("json: {0}")]
    Json(#[from] serde_json::Error),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Settings {
    pub severity_threshold: String,
    pub crawl_depth: u32,
    pub schedule_hours: u64,
    pub export_format: String,
    pub watch_url: String,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            severity_threshold: "medium".into(),
            crawl_depth: 2,
            schedule_hours: 24,
            export_format: "html".into(),
            watch_url: String::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HistoryPoint {
    pub id: i64,
    pub url: String,
    pub health_score: u32,
    pub finding_count: u32,
    pub created_at: String,
}

pub struct Store {
    conn: Connection,
}

impl Store {
    pub fn open(path: &str) -> Result<Self, StorageError> {
        let conn = Connection::open(path)?;
        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS reports (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                url TEXT NOT NULL,
                health_score INTEGER NOT NULL,
                finding_count INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                report_json TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS settings (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                settings_json TEXT NOT NULL
            );",
        )?;
        Self::migrate(&conn)?;
        conn.execute_batch(
            "CREATE INDEX IF NOT EXISTS idx_reports_url ON reports(url);
             CREATE INDEX IF NOT EXISTS idx_reports_created ON reports(created_at);",
        )?;
        Ok(Self { conn })
    }

    /// Upgrade a pre-existing round-2 schema in place. Preferences are reset
    /// once if the old column-per-setting layout is detected.
    fn migrate(conn: &Connection) -> Result<(), StorageError> {
        let mut report_cols: Vec<String> = Vec::new();
        {
            let mut stmt = conn.prepare("PRAGMA table_info(reports)")?;
            let rows = stmt.query_map([], |row| row.get::<_, String>(1))?;
            for r in rows {
                report_cols.push(r?);
            }
        }
        if !report_cols.iter().any(|c| c == "created_at") {
            conn.execute_batch(
                "ALTER TABLE reports RENAME TO reports_legacy;
                 CREATE TABLE reports (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    url TEXT NOT NULL,
                    health_score INTEGER NOT NULL,
                    finding_count INTEGER NOT NULL,
                    created_at TEXT NOT NULL,
                    report_json TEXT NOT NULL
                 );
                 INSERT INTO reports (url, health_score, finding_count, created_at, report_json)
                    SELECT url, 0, 0, '', report_json FROM reports_legacy;
                 DROP TABLE reports_legacy;",
            )?;
            tracing::info!("migrated legacy reports table to append-only history schema");
        }

        let mut setting_cols: Vec<String> = Vec::new();
        {
            let mut stmt = conn.prepare("PRAGMA table_info(settings)")?;
            let rows = stmt.query_map([], |row| row.get::<_, String>(1))?;
            for r in rows {
                setting_cols.push(r?);
            }
        }
        if !setting_cols.iter().any(|c| c == "settings_json") {
            conn.execute_batch(
                "DROP TABLE IF EXISTS settings;
                 CREATE TABLE settings (
                    id INTEGER PRIMARY KEY CHECK (id = 1),
                    settings_json TEXT NOT NULL
                 );",
            )?;
            tracing::info!("reset legacy settings table to json schema");
        }
        Ok(())
    }

    pub fn save_report(&self, report: &AuditReport) -> Result<i64, StorageError> {
        let json = serde_json::to_string(report)?;
        let created = report
            .finished_at
            .unwrap_or(report.started_at)
            .to_rfc3339();
        self.conn.execute(
            "INSERT INTO reports (url, health_score, finding_count, created_at, report_json)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![
                report.url,
                report.health_score as i64,
                report.findings.len() as i64,
                created,
                json
            ],
        )?;
        Ok(self.conn.last_insert_rowid())
    }

    pub fn get_report(&self, url: &str) -> Result<Option<AuditReport>, StorageError> {
        let mut stmt = self
            .conn
            .prepare("SELECT report_json FROM reports WHERE url = ?1 ORDER BY id DESC LIMIT 1")?;
        let rows = stmt.query_map(params![url], |row| row.get::<_, String>(0))?;
        for r in rows {
            let json = r?;
            match serde_json::from_str::<AuditReport>(&json) {
                Ok(rep) => return Ok(Some(rep)),
                Err(e) => tracing::warn!("skipping unparseable report row: {e}"),
            }
        }
        Ok(None)
    }

    pub fn list_reports(&self, limit: u32) -> Result<Vec<AuditReport>, StorageError> {
        let mut stmt = self
            .conn
            .prepare("SELECT report_json FROM reports ORDER BY id DESC LIMIT ?1")?;
        let rows = stmt.query_map(params![limit.max(1) as i64], |row| {
            row.get::<_, String>(0)
        })?;
        let mut out = Vec::new();
        for r in rows {
            let json = r?;
            match serde_json::from_str::<AuditReport>(&json) {
                Ok(rep) => out.push(rep),
                Err(e) => tracing::warn!("skipping unparseable report row: {e}"),
            }
        }
        Ok(out)
    }

    pub fn history_points(&self, url: &str, limit: u32) -> Result<Vec<HistoryPoint>, StorageError> {
        let mut stmt = self.conn.prepare(
            "SELECT id, url, health_score, finding_count, created_at
             FROM reports WHERE url = ?1 ORDER BY id DESC LIMIT ?2",
        )?;
        let rows = stmt.query_map(params![url, limit.max(1) as i64], |row| {
            Ok(HistoryPoint {
                id: row.get(0)?,
                url: row.get(1)?,
                health_score: row.get::<_, i64>(2)? as u32,
                finding_count: row.get::<_, i64>(3)? as u32,
                created_at: row.get(4)?,
            })
        })?;
        let mut out = Vec::new();
        for r in rows {
            out.push(r?);
        }
        out.reverse();
        Ok(out)
    }

    pub fn all_history_points(&self, limit: u32) -> Result<Vec<HistoryPoint>, StorageError> {
        let mut stmt = self.conn.prepare(
            "SELECT id, url, health_score, finding_count, created_at
             FROM reports ORDER BY id DESC LIMIT ?1",
        )?;
        let rows = stmt.query_map(params![limit.max(1) as i64], |row| {
            Ok(HistoryPoint {
                id: row.get(0)?,
                url: row.get(1)?,
                health_score: row.get::<_, i64>(2)? as u32,
                finding_count: row.get::<_, i64>(3)? as u32,
                created_at: row.get(4)?,
            })
        })?;
        let mut out = Vec::new();
        for r in rows {
            out.push(r?);
        }
        out.reverse();
        Ok(out)
    }

    pub fn save_settings(&self, settings: &Settings) -> Result<(), StorageError> {
        let json = serde_json::to_string(settings)?;
        self.conn.execute(
            "INSERT INTO settings (id, settings_json) VALUES (1, ?1)
             ON CONFLICT(id) DO UPDATE SET settings_json = excluded.settings_json",
            params![json],
        )?;
        Ok(())
    }

    pub fn get_settings(&self) -> Result<Settings, StorageError> {
        let mut stmt = self
            .conn
            .prepare("SELECT settings_json FROM settings WHERE id = 1")?;
        let rows = stmt.query_map([], |row| row.get::<_, String>(0))?;
        for r in rows {
            let json = r?;
            match serde_json::from_str::<Settings>(&json) {
                Ok(s) => return Ok(s),
                Err(e) => tracing::warn!("settings unreadable, returning defaults: {e}"),
            }
        }
        Ok(Settings::default())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;
    use lp_core::{compute_health_score, Category, Finding, Severity};
    use uuid::Uuid;

    fn report(url: &str, sev: Severity) -> AuditReport {
        let findings = vec![Finding::new(sev, Category::Links, "t", "l", "e", "i", "r")];
        let (score, scores) = compute_health_score(&findings);
        AuditReport {
            id: Uuid::new_v4(),
            url: url.into(),
            started_at: Utc::now(),
            finished_at: Some(Utc::now()),
            findings,
            category_scores: scores,
            health_score: score,
            screenshots: vec![],
            claims: vec![],
        }
    }

    #[test]
    fn save_and_get_latest() {
        let s = Store::open(":memory:").unwrap();
        s.save_report(&report("https://x.test", Severity::Low)).unwrap();
        s.save_report(&report("https://x.test", Severity::Critical)).unwrap();
        let latest = s.get_report("https://x.test").unwrap().unwrap();
        assert_eq!(latest.health_score, 85);
    }

    #[test]
    fn history_appends_not_overwrites() {
        let s = Store::open(":memory:").unwrap();
        for _ in 0..3 {
            s.save_report(&report("https://x.test", Severity::Low)).unwrap();
        }
        let all = s.list_reports(50).unwrap();
        assert_eq!(all.len(), 3);
        let pts = s.history_points("https://x.test", 50).unwrap();
        assert_eq!(pts.len(), 3);
        assert!(pts.windows(2).all(|w| w[0].id < w[1].id));
    }

    #[test]
    fn missing_report_is_none() {
        let s = Store::open(":memory:").unwrap();
        assert!(s.get_report("https://absent.test").unwrap().is_none());
        assert!(s.list_reports(10).unwrap().is_empty());
    }

    #[test]
    fn settings_default_then_roundtrip() {
        let s = Store::open(":memory:").unwrap();
        assert_eq!(s.get_settings().unwrap().schedule_hours, 24);
        let custom = Settings {
            severity_threshold: "high".into(),
            crawl_depth: 4,
            schedule_hours: 6,
            export_format: "pdf".into(),
            watch_url: "https://x.test".into(),
        };
        s.save_settings(&custom).unwrap();
        let back = s.get_settings().unwrap();
        assert_eq!(back.schedule_hours, 6);
        assert_eq!(back.watch_url, "https://x.test");
        s.save_settings(&Settings::default()).unwrap();
        assert_eq!(s.get_settings().unwrap().schedule_hours, 24);
    }

    #[test]
    fn legacy_schema_migrates() {
        let conn = Connection::open(":memory:").unwrap();
        conn.execute_batch(
            "CREATE TABLE reports (url TEXT PRIMARY KEY, report_json TEXT NOT NULL);
             CREATE TABLE settings (id INTEGER PRIMARY KEY, severity_threshold TEXT, crawl_depth INTEGER, schedule_hours INTEGER, export_format TEXT);",
        )
        .unwrap();
        conn.execute(
            "INSERT INTO reports (url, report_json) VALUES (?1, ?2)",
            params!["https://old.test", "{}"],
        )
        .unwrap();
        Store::migrate(&conn).unwrap();
        let count: i64 = conn
            .query_row("SELECT COUNT(*) FROM reports", [], |r| r.get(0))
            .unwrap();
        assert_eq!(count, 1);
        let cols: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM pragma_table_info('reports') WHERE name='created_at'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(cols, 1);
    }
}
