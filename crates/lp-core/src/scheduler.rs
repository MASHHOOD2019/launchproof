//! Scheduled watch: repeats an audit on an interval, exposes live status,
//! and stops cleanly via a watch channel.

use serde::{Deserialize, Serialize};
use std::future::Future;
use std::pin::Pin;
use std::sync::{Arc, Mutex};
use tokio::sync::watch;
use tokio::time::{interval, Duration, MissedTickBehavior};

pub type AuditFn = Arc<
    dyn Fn(String) -> Pin<Box<dyn Future<Output = Result<u32, String>> + Send>> + Send + Sync,
>;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SchedulerConfig {
    pub target_url: String,
    pub interval_hours: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SchedulerStatus {
    pub running: bool,
    pub target_url: String,
    pub interval_hours: u64,
    pub runs: u64,
    pub last_run: Option<String>,
    pub last_result: Option<String>,
    pub last_score: Option<u32>,
}

impl SchedulerStatus {
    pub fn idle() -> Self {
        Self {
            running: false,
            target_url: String::new(),
            interval_hours: 24,
            runs: 0,
            last_run: None,
            last_result: None,
            last_score: None,
        }
    }
}

pub type SharedStatus = Arc<Mutex<SchedulerStatus>>;

pub fn shared_status() -> SharedStatus {
    Arc::new(Mutex::new(SchedulerStatus::idle()))
}

fn lock<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    match m.lock() {
        Ok(g) => g,
        Err(poisoned) => poisoned.into_inner(),
    }
}

pub struct Scheduler {
    stop_tx: watch::Sender<bool>,
    status: SharedStatus,
}

impl Scheduler {
    /// First audit fires immediately, then every `interval_hours` (min 1).
    pub fn start(cfg: SchedulerConfig, status: SharedStatus, audit: AuditFn) -> Self {
        let hours = cfg.interval_hours.max(1);
        let (stop_tx, mut stop_rx) = watch::channel(false);

        {
            let mut s = lock(&status);
            s.running = true;
            s.target_url = cfg.target_url.clone();
            s.interval_hours = hours;
            s.runs = 0;
            s.last_run = None;
            s.last_result = None;
            s.last_score = None;
        }

        let task_status = Arc::clone(&status);
        let url = cfg.target_url.clone();

        tokio::spawn(async move {
            let mut tick = interval(Duration::from_secs(hours * 3600));
            tick.set_missed_tick_behavior(MissedTickBehavior::Delay);
            loop {
                tokio::select! {
                    changed = stop_rx.changed() => {
                        if changed.is_err() || *stop_rx.borrow() { break; }
                    }
                    _ = tick.tick() => {
                        let outcome = audit(url.clone()).await;
                        let mut s = lock(&task_status);
                        s.runs += 1;
                        s.last_run = Some(chrono::Utc::now().to_rfc3339());
                        match outcome {
                            Ok(score) => {
                                s.last_score = Some(score);
                                s.last_result = Some(format!("Completed — health score {score}/100"));
                            }
                            Err(e) => {
                                s.last_score = None;
                                s.last_result = Some(format!("Failed — {e}"));
                            }
                        }
                    }
                }
            }
            let mut s = lock(&task_status);
            s.running = false;
        });

        Self { stop_tx, status }
    }

    pub fn stop(&self) {
        let _ = self.stop_tx.send(true);
        let mut s = lock(&self.status);
        s.running = false;
    }

    pub fn status(&self) -> SchedulerStatus {
        lock(&self.status).clone()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn idle_defaults() {
        let s = SchedulerStatus::idle();
        assert!(!s.running);
        assert_eq!(s.runs, 0);
        assert_eq!(s.interval_hours, 24);
        assert!(s.last_run.is_none());
    }

    #[tokio::test]
    async fn start_runs_immediately_then_stops() {
        let status = shared_status();
        let audit: AuditFn = Arc::new(|_url| Box::pin(async move { Ok(97u32) }));
        let sched = Scheduler::start(
            SchedulerConfig { target_url: "https://x.test".into(), interval_hours: 1 },
            Arc::clone(&status),
            audit,
        );
        assert!(sched.status().running);

        tokio::time::sleep(Duration::from_millis(120)).await;
        let s = sched.status();
        assert!(s.runs >= 1);
        assert_eq!(s.last_score, Some(97));
        assert!(s.last_run.is_some());

        sched.stop();
        assert!(!sched.status().running);
    }

    #[tokio::test]
    async fn failure_is_recorded_not_panicked() {
        let status = shared_status();
        let audit: AuditFn =
            Arc::new(|_url| Box::pin(async move { Err("blocked: HTTP 403".to_string()) }));
        let sched = Scheduler::start(
            SchedulerConfig { target_url: "https://x.test".into(), interval_hours: 0 },
            Arc::clone(&status),
            audit,
        );
        tokio::time::sleep(Duration::from_millis(120)).await;
        let s = sched.status();
        assert_eq!(s.interval_hours, 1, "0 hours must clamp to 1");
        assert!(s.last_result.unwrap_or_default().contains("Failed"));
        assert!(s.last_score.is_none());
        sched.stop();
    }
}
