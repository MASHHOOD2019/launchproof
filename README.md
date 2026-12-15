# LaunchProof

**Proof over claims.**

![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)
![Rust](https://img.shields.io/badge/Rust-Tauri%20v2-orange.svg)
![Frontend](https://img.shields.io/badge/React-TypeScript-61dafb.svg)

LaunchProof is an autonomous QA agent that audits any website like a senior engineer and proves every finding with a location, quoted evidence, and — when Chrome DevTools Protocol capture is available — real desktop and mobile screenshots. No fake metrics. No invented users. Sample data is labelled SAMPLE everywhere it appears.

**Founder:** Mashhood Ali — independent AI evaluation and QA specialist.
- LinkedIn: https://www.linkedin.com/in/mashhood-ali-514862296
- GitHub: https://github.com/MASHHOOD2019

![LaunchProof dashboard](docs/screenshots/proof-dashboard-desktop.png)

## Proof screenshots

Real captures of the built frontend (SAMPLE fixture data, labelled in-app).

| Landing | Dashboard |
|---|---|
| ![Landing](docs/screenshots/proof-home-desktop.png) | ![Dashboard](docs/screenshots/proof-dashboard-desktop.png) |

| Findings report | History |
|---|---|
| ![Report](docs/screenshots/proof-report-desktop.png) | ![History](docs/screenshots/proof-history-desktop.png) |

| Agent loop | Settings |
|---|---|
| ![Agent loop](docs/screenshots/proof-loop-desktop.png) | ![Settings](docs/screenshots/proof-settings-desktop.png) |

| Mobile landing | Mobile dashboard |
|---|---|
| ![Mobile landing](docs/screenshots/proof-home-mobile.png) | ![Mobile dashboard](docs/screenshots/proof-dashboard-mobile.png) |

## Features

- **Crawl engine** — same-host link extraction, robots.txt respect, broken-link checks with bounded concurrency, missing alt/meta checks, flow entry detection (login, signup, checkout, forms), measured asset sizes via HEAD requests (never guessed).
- **Claim verification** — prices, percentages, counts, guarantees and durations extracted from rendered text and quoted back as evidence. Only mismatches become findings.
- **Health score** — category-weighted 0–100: Claims 25, Layout 15, Links 15, Flows 10, Performance 20, Accessibility 15.
- **Screenshot proof** — one CDP session captures desktop 1440px and mobile 390px, waits for the load event, collects console errors live, measures overflow, tap targets and contrast. Uncaptured frames state why.
- **Dashboard** — health ring, severity donut, category bars, sparkline, agent cards, pipeline, dense findings feed.
- **Agent loop** — round timeline, flaw list per round, fix-one indicator, before/after deltas.
- **History** — append-only local SQLite, SVG score trend, audit table with change.
- **Export** — HTML, JSON and dependency-free PDF.
- **Scheduler** — scheduled watch with live status.
- **MCP server + CLI** — tools for AI agents and CI.
- **Read-only** — never submits data, never creates accounts.

## Architecture

```
launchproof/
├─ crates/lp-core/       crawl, checks, claims, CDP browser, export, scheduler
├─ crates/lp-storage/    SQLite history + settings
├─ crates/lp-mcp/        JSON-RPC MCP server (stdio)
├─ crates/lp-cli/        headless CLI
├─ apps/desktop/src-tauri/  Tauri v2 shell (10 commands)
├─ apps/desktop/web/        React + TypeScript + Tailwind (6 screens)
├─ docs/screenshots/        proof captures
└─ .github/workflows/release.yml  Windows exe, Linux, Android APK, website
```

## Install / build

Prerequisites: Rust stable, Node.js 20+, Tauri CLI (`cargo install tauri-cli --version "^2"`).

```bash
git clone https://github.com/MASHHOOD2019/launchproof.git
cd launchproof
cargo test --workspace
npm --prefix apps/desktop/web ci && npm --prefix apps/desktop/web run build
```

### Windows (.exe / .msi)
```powershell
cd apps\desktop\src-tauri
cargo tauri build
```

### macOS (.dmg)
```bash
cd apps/desktop/src-tauri && cargo tauri build
```

### Linux (AppImage / .deb)
```bash
sudo apt-get install -y libwebkit2gtk-4.1-dev build-essential libssl-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev patchelf
cd apps/desktop/src-tauri && cargo tauri build
```

### Android (.apk)
Requires JDK 17, Android SDK 34, NDK.
```bash
rustup target add aarch64-linux-android
cd apps/desktop/src-tauri
cargo tauri android init
cargo tauri android build --apk --target aarch64
```

GitHub Actions (manual dispatch or `v*` tag) builds Windows installer, Linux bundles, Android APK and website as workflow artifacts.

## CLI usage

```bash
cargo run -p lp-cli -- audit https://example.com
cargo run -p lp-cli -- list --limit 20
cargo run -p lp-cli -- show https://example.com
cargo run -p lp-cli -- export https://example.com --format pdf
cargo run -p lp-cli -- screenshot https://example.com   # auto-launches headless Chrome/Edge
```

## MCP usage

```bash
cargo run -p lp-mcp
```
Tools: `audit_url`, `get_report`, `verify_claims`, `screenshot_page`.
```json
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}
{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"audit_url","arguments":{"url":"https://example.com"}}}
```

## Screenshot capture

No setup. On Windows/Linux the app finds installed Chrome/Edge/Brave/Chromium,
launches it headless on a free loopback port, captures desktop 1440 + mobile 390,
then kills it. Use Capture proof in the app, CLI `screenshot`, or MCP
`screenshot_page`. Override the browser with `LAUNCHPROOF_BROWSER=/path/to/chrome`,
or pass an existing debug endpoint (`--cdp http://127.0.0.1:9222`).
Android: capture is not available yet (Android blocks apps launching Chrome in
debug mode) and the app says so plainly instead of faking a screenshot.

## Honest limits

- Frontend build verified; Rust compile proof comes from GitHub Actions. Binaries exist only after a successful CI run.
- Browser mode is labelled SAMPLE only; live audits run in desktop app, CLI or MCP.
- Screenshot capture auto-launches installed Chrome/Edge on Windows/Linux; not available on Android yet (honest error, no fake image).
- Claim verification compares a claim to its own source document; true mismatch needs a second data source.
- Blocked sites (401/403/429, robots disallow) are refused honestly.
- No fake metrics, no invented users, no mock screenshots.

## Founder

Built by **Mashhood Ali**, independent AI evaluation and QA specialist.
- LinkedIn: https://www.linkedin.com/in/mashhood-ali-514862296
- GitHub: https://github.com/MASHHOOD2019

## License

MIT — see [LICENSE](LICENSE).
