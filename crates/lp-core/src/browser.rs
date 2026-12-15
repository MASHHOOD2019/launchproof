//! Chrome DevTools Protocol client: one session, real load-event wait,
//! desktop 1440 + mobile 390 capture, live console/exception listening.

use crate::{AuditError, Viewport};
use base64::Engine;
use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::time::{Duration, Instant};
use tokio::net::TcpStream;
use tokio_tungstenite::tungstenite::Message;
use tokio_tungstenite::{connect_async, MaybeTlsStream, WebSocketStream};

pub type WsStream = WebSocketStream<MaybeTlsStream<TcpStream>>;

pub const DESKTOP_WIDTH: u32 = 1440;
pub const DESKTOP_HEIGHT: u32 = 900;
pub const MOBILE_WIDTH: u32 = 390;
pub const MOBILE_HEIGHT: u32 = 844;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ConsoleKind {
    Error,
    Exception,
    Warning,
    Info,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConsoleEvent {
    pub kind: ConsoleKind,
    pub text: String,
    pub source: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScreenshotData {
    pub viewport: Viewport,
    pub width: u32,
    pub height: u32,
    #[serde(skip)]
    pub png: Vec<u8>,
    pub png_base64: String,
}

/// Resolve a page-target websocket URL from a running Chrome's HTTP endpoint.
/// Chrome must be started with --remote-debugging-port=9222.
pub async fn discover_page_ws(http_base: &str) -> Result<String, AuditError> {
    let client = reqwest::Client::new();
    let url = format!("{}/json/list", http_base.trim_end_matches('/'));
    let body = client.get(&url).send().await?.text().await?;
    let targets: Value = serde_json::from_str(&body)?;
    let arr = targets
        .as_array()
        .ok_or_else(|| AuditError::Cdp("DevTools /json/list did not return an array".into()))?;
    for t in arr {
        if t.get("type").and_then(|v| v.as_str()) == Some("page") {
            if let Some(ws) = t.get("webSocketDebuggerUrl").and_then(|v| v.as_str()) {
                return Ok(ws.to_string());
            }
        }
    }
    Err(AuditError::Cdp(
        "no page target exposing webSocketDebuggerUrl".into(),
    ))
}

/// Pure parser for CDP event frames. Unit-tested with mock messages.
pub fn parse_console_message(msg: &Value) -> Option<ConsoleEvent> {
    let method = msg.get("method")?.as_str()?;
    let params = msg.get("params")?;
    match method {
        "Runtime.consoleAPICalled" => {
            let ty = params.get("type").and_then(|v| v.as_str()).unwrap_or("log");
            let kind = match ty {
                "error" | "assert" => ConsoleKind::Error,
                "warning" => ConsoleKind::Warning,
                _ => ConsoleKind::Info,
            };
            let text = params
                .get("args")
                .and_then(|a| a.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|arg| {
                            arg.get("value")
                                .and_then(|v| v.as_str())
                                .map(|s| s.to_string())
                                .or_else(|| {
                                    arg.get("description")
                                        .and_then(|v| v.as_str())
                                        .map(|s| s.to_string())
                                })
                        })
                        .collect::<Vec<_>>()
                        .join(" ")
                })
                .unwrap_or_default();
            let source = params
                .get("stackTrace")
                .and_then(|st| st.get("callFrames"))
                .and_then(|cf| cf.as_array())
                .and_then(|frames| frames.first())
                .and_then(|f| f.get("url"))
                .and_then(|u| u.as_str())
                .unwrap_or("")
                .to_string();
            Some(ConsoleEvent { kind, text, source })
        }
        "Runtime.exceptionThrown" => {
            let details = params.get("exceptionDetails")?;
            let text = details
                .get("exception")
                .and_then(|e| e.get("description"))
                .and_then(|d| d.as_str())
                .or_else(|| details.get("text").and_then(|t| t.as_str()))
                .unwrap_or("Uncaught exception")
                .to_string();
            let source = details
                .get("url")
                .and_then(|u| u.as_str())
                .unwrap_or("")
                .to_string();
            Some(ConsoleEvent {
                kind: ConsoleKind::Exception,
                text,
                source,
            })
        }
        "Log.entryAdded" => {
            let entry = params.get("entry")?;
            let level = entry.get("level").and_then(|l| l.as_str()).unwrap_or("info");
            let kind = match level {
                "error" => ConsoleKind::Error,
                "warning" => ConsoleKind::Warning,
                _ => ConsoleKind::Info,
            };
            let text = entry
                .get("text")
                .and_then(|t| t.as_str())
                .unwrap_or("")
                .to_string();
            let source = entry
                .get("url")
                .and_then(|u| u.as_str())
                .unwrap_or("")
                .to_string();
            Some(ConsoleEvent { kind, text, source })
        }
        _ => None,
    }
}

pub struct CdpClient {
    ws: WsStream,
    next_id: u64,
    events: Vec<Value>,
}

impl CdpClient {
    pub async fn connect(ws_url: &str) -> Result<Self, AuditError> {
        let (ws, _) = connect_async(ws_url)
            .await
            .map_err(|e| AuditError::Cdp(e.to_string()))?;
        Ok(Self {
            ws,
            next_id: 1,
            events: Vec::new(),
        })
    }

    async fn call(&mut self, method: &str, params: Value) -> Result<Value, AuditError> {
        let id = self.next_id;
        self.next_id += 1;
        let payload = json!({"id": id, "method": method, "params": params});
        self.ws
            .send(Message::Text(payload.to_string()))
            .await
            .map_err(|e| AuditError::Cdp(e.to_string()))?;

        let deadline = Instant::now() + Duration::from_secs(30);
        loop {
            if Instant::now() >= deadline {
                return Err(AuditError::Timeout(30));
            }
            let remaining = deadline.saturating_duration_since(Instant::now());
            match tokio::time::timeout(remaining, self.ws.next()).await {
                Ok(Some(Ok(Message::Text(text)))) => {
                    let v: Value = serde_json::from_str(&text)?;
                    if v.get("id").and_then(|i| i.as_u64()) == Some(id) {
                        if let Some(err) = v.get("error") {
                            return Err(AuditError::Cdp(err.to_string()));
                        }
                        return Ok(v.get("result").cloned().unwrap_or(Value::Null));
                    }
                    if v.get("method").is_some() {
                        self.events.push(v);
                    }
                }
                Ok(Some(Ok(_))) => continue,
                Ok(Some(Err(e))) => return Err(AuditError::Cdp(e.to_string())),
                Ok(None) => return Err(AuditError::Cdp("websocket closed".into())),
                Err(_) => return Err(AuditError::Timeout(30)),
            }
        }
    }

    pub async fn enable_domains(&mut self) -> Result<(), AuditError> {
        self.call("Page.enable", json!({})).await?;
        self.call("Runtime.enable", json!({})).await?;
        self.call("Log.enable", json!({})).await?;
        self.call("Network.enable", json!({})).await?;
        Ok(())
    }

    pub async fn navigate(&mut self, url: &str) -> Result<(), AuditError> {
        self.call("Page.navigate", json!({"url": url})).await?;
        Ok(())
    }

    /// Wait for Page.loadEventFired, buffering every other event meanwhile.
    pub async fn wait_load(&mut self, secs: u64) -> Result<(), AuditError> {
        let deadline = Instant::now() + Duration::from_secs(secs);
        loop {
            if Instant::now() >= deadline {
                return Err(AuditError::Timeout(secs));
            }
            let remaining = deadline.saturating_duration_since(Instant::now());
            let slice = remaining.min(Duration::from_millis(500));
            match tokio::time::timeout(slice, self.ws.next()).await {
                Ok(Some(Ok(Message::Text(text)))) => {
                    let v: Value = serde_json::from_str(&text)?;
                    let is_load =
                        v.get("method").and_then(|m| m.as_str()) == Some("Page.loadEventFired");
                    if v.get("method").is_some() {
                        self.events.push(v);
                    }
                    if is_load {
                        return Ok(());
                    }
                }
                Ok(Some(Ok(_))) => continue,
                Ok(Some(Err(e))) => return Err(AuditError::Cdp(e.to_string())),
                Ok(None) => return Err(AuditError::Cdp("websocket closed".into())),
                Err(_) => continue,
            }
        }
    }

    pub async fn set_viewport(&mut self, width: u32, height: u32) -> Result<(), AuditError> {
        self.call(
            "Emulation.setDeviceMetricsOverride",
            json!({
                "width": width,
                "height": height,
                "deviceScaleFactor": 1,
                "mobile": width < 500
            }),
        )
        .await?;
        Ok(())
    }

    pub async fn screenshot(
        &mut self,
        viewport: Viewport,
        width: u32,
        height: u32,
    ) -> Result<ScreenshotData, AuditError> {
        self.set_viewport(width, height).await?;
        tokio::time::sleep(Duration::from_millis(400)).await;
        let result = self
            .call(
                "Page.captureScreenshot",
                json!({"format": "png", "captureBeyondViewport": true}),
            )
            .await?;
        let b64 = result
            .get("data")
            .and_then(|d| d.as_str())
            .ok_or_else(|| AuditError::Cdp("captureScreenshot returned no data".into()))?;
        let png = base64::engine::general_purpose::STANDARD
            .decode(b64)
            .map_err(|e| AuditError::Cdp(e.to_string()))?;
        Ok(ScreenshotData {
            viewport,
            width,
            height,
            png,
            png_base64: b64.to_string(),
        })
    }

    /// One session: enable domains, navigate, wait for load, capture 1440 then 390.
    pub async fn capture_pair(
        &mut self,
        url: &str,
        load_timeout_secs: u64,
    ) -> Result<(ScreenshotData, ScreenshotData), AuditError> {
        self.enable_domains().await?;
        self.navigate(url).await?;
        match self.wait_load(load_timeout_secs).await {
            Ok(()) => {}
            Err(AuditError::Timeout(_)) => {
                tracing::warn!(
                    "load event not observed within {load_timeout_secs}s; capturing current state"
                );
            }
            Err(e) => return Err(e),
        }
        let desktop = self
            .screenshot(Viewport::Desktop, DESKTOP_WIDTH, DESKTOP_HEIGHT)
            .await?;
        let mobile = self
            .screenshot(Viewport::Mobile, MOBILE_WIDTH, MOBILE_HEIGHT)
            .await?;
        Ok((desktop, mobile))
    }

    /// Listen for console/exception/log events for `secs`, then return them.
    pub async fn collect_console(&mut self, secs: u64) -> Vec<ConsoleEvent> {
        let deadline = Instant::now() + Duration::from_secs(secs);
        loop {
            if Instant::now() >= deadline {
                break;
            }
            let remaining = deadline.saturating_duration_since(Instant::now());
            let slice = remaining.min(Duration::from_millis(300));
            match tokio::time::timeout(slice, self.ws.next()).await {
                Ok(Some(Ok(Message::Text(text)))) => {
                    if let Ok(v) = serde_json::from_str::<Value>(&text) {
                        if v.get("method").is_some() {
                            self.events.push(v);
                        }
                    }
                }
                Ok(Some(Ok(_))) => continue,
                Ok(Some(Err(_))) | Ok(None) => break,
                Err(_) => continue,
            }
        }
        self.drain_console()
    }

    pub fn drain_console(&mut self) -> Vec<ConsoleEvent> {
        let buffered = std::mem::take(&mut self.events);
        buffered.iter().filter_map(parse_console_message).collect()
    }

    /// Measure real overflow + tap targets + contrast pairs from the live DOM.
    pub async fn measure_layout(&mut self) -> Result<LayoutMetrics, AuditError> {
        let expr = r#"(() => {
  const vw = window.innerWidth;
  const cw = document.documentElement.scrollWidth;
  const targets = [...document.querySelectorAll('a,button,input,select,textarea')]
    .slice(0, 60)
    .map(e => { const r = e.getBoundingClientRect();
      return { label: (e.getAttribute('aria-label') || e.textContent || e.tagName).trim().slice(0,40),
               w: r.width, h: r.height }; })
    .filter(t => t.w > 0 && t.h > 0);
  const toHex = c => { const m = c.match(/\d+/g); if (!m || m.length < 3) return null;
    return '#' + m.slice(0,3).map(n => (+n).toString(16).padStart(2,'0')).join(''); };
  const pairs = [...document.querySelectorAll('p,a,h1,h2,h3,span,button,li')]
    .slice(0, 60)
    .map(e => { const s = getComputedStyle(e);
      return { label: e.tagName.toLowerCase(), fg: toHex(s.color), bg: toHex(s.backgroundColor) }; })
    .filter(p => p.fg && p.bg);
  return JSON.stringify({ vw, cw, targets, pairs });
})()"#;
        let res = self
            .call(
                "Runtime.evaluate",
                json!({"expression": expr, "returnByValue": true}),
            )
            .await?;
        let raw = res
            .get("result")
            .and_then(|r| r.get("value"))
            .and_then(|v| v.as_str())
            .unwrap_or("{}");
        let parsed: Value = serde_json::from_str(raw)?;
        let viewport_width = parsed.get("vw").and_then(|v| v.as_u64()).unwrap_or(0) as u32;
        let content_width = parsed.get("cw").and_then(|v| v.as_u64()).unwrap_or(0) as u32;
        let targets = parsed
            .get("targets")
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .map(|t| {
                        (
                            t.get("label").and_then(|l| l.as_str()).unwrap_or("").to_string(),
                            t.get("w").and_then(|w| w.as_f64()).unwrap_or(0.0),
                            t.get("h").and_then(|h| h.as_f64()).unwrap_or(0.0),
                        )
                    })
                    .collect()
            })
            .unwrap_or_default();
        let pairs = parsed
            .get("pairs")
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .map(|p| {
                        (
                            p.get("label").and_then(|l| l.as_str()).unwrap_or("").to_string(),
                            p.get("fg").and_then(|f| f.as_str()).unwrap_or("").to_string(),
                            p.get("bg").and_then(|b| b.as_str()).unwrap_or("").to_string(),
                        )
                    })
                    .collect()
            })
            .unwrap_or_default();
        Ok(LayoutMetrics {
            viewport_width,
            content_width,
            targets,
            pairs,
        })
    }
}

#[derive(Debug, Clone, Default)]
pub struct LayoutMetrics {
    pub viewport_width: u32,
    pub content_width: u32,
    pub targets: Vec<(String, f64, f64)>,
    pub pairs: Vec<(String, String, String)>,
}

impl LayoutMetrics {
    pub fn has_overflow(&self) -> bool {
        self.content_width > self.viewport_width && self.viewport_width > 0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_console_error() {
        let msg = json!({
            "method": "Runtime.consoleAPICalled",
            "params": {
                "type": "error",
                "args": [{"value": "Failed to load resource"}],
                "stackTrace": {"callFrames": [{"url": "https://x.test/app.js"}]}
            }
        });
        let e = parse_console_message(&msg).unwrap();
        assert_eq!(e.kind, ConsoleKind::Error);
        assert_eq!(e.text, "Failed to load resource");
        assert_eq!(e.source, "https://x.test/app.js");
    }

    #[test]
    fn parses_console_warning_and_info() {
        let warn = json!({"method":"Runtime.consoleAPICalled","params":{"type":"warning","args":[{"value":"deprecated"}]}});
        assert_eq!(parse_console_message(&warn).unwrap().kind, ConsoleKind::Warning);
        let log = json!({"method":"Runtime.consoleAPICalled","params":{"type":"log","args":[{"value":"hi"}]}});
        assert_eq!(parse_console_message(&log).unwrap().kind, ConsoleKind::Info);
    }

    #[test]
    fn parses_exception_thrown() {
        let msg = json!({
            "method": "Runtime.exceptionThrown",
            "params": {"exceptionDetails": {
                "text": "Uncaught",
                "url": "https://x.test/main.js",
                "exception": {"description": "TypeError: x is not a function"}
            }}
        });
        let e = parse_console_message(&msg).unwrap();
        assert_eq!(e.kind, ConsoleKind::Exception);
        assert!(e.text.contains("TypeError"));
        assert_eq!(e.source, "https://x.test/main.js");
    }

    #[test]
    fn parses_log_entry_added() {
        let msg = json!({
            "method": "Log.entryAdded",
            "params": {"entry": {"level":"error","text":"404 Not Found","url":"https://x.test/missing.js"}}
        });
        let e = parse_console_message(&msg).unwrap();
        assert_eq!(e.kind, ConsoleKind::Error);
        assert_eq!(e.text, "404 Not Found");
    }

    #[test]
    fn ignores_unrelated_and_malformed() {
        assert!(parse_console_message(&json!({"method":"Page.loadEventFired","params":{}})).is_none());
        assert!(parse_console_message(&json!({"id":1,"result":{}})).is_none());
        assert!(parse_console_message(&json!({"method":"Runtime.exceptionThrown","params":{}})).is_none());
    }

    #[test]
    fn joins_multiple_args_and_description_fallback() {
        let msg = json!({"method":"Runtime.consoleAPICalled","params":{"type":"error","args":[
            {"value":"count"}, {"description":"Error: boom"}
        ]}});
        let e = parse_console_message(&msg).unwrap();
        assert_eq!(e.text, "count Error: boom");
    }

    #[test]
    fn overflow_logic() {
        let m = LayoutMetrics { viewport_width: 390, content_width: 520, ..Default::default() };
        assert!(m.has_overflow());
        let ok = LayoutMetrics { viewport_width: 390, content_width: 390, ..Default::default() };
        assert!(!ok.has_overflow());
        let unknown = LayoutMetrics::default();
        assert!(!unknown.has_overflow());
    }

    #[test]
    fn screenshot_data_serializes_without_raw_bytes() {
        let d = ScreenshotData {
            viewport: Viewport::Mobile,
            width: MOBILE_WIDTH,
            height: MOBILE_HEIGHT,
            png: vec![1, 2, 3],
            png_base64: "AQID".into(),
        };
        let j = serde_json::to_string(&d).unwrap();
        assert!(j.contains("390"));
        assert!(!j.contains("\"png\""));
        let back: ScreenshotData = serde_json::from_str(&j).unwrap();
        assert!(back.png.is_empty());
        assert_eq!(back.width, 390);
    }
}
