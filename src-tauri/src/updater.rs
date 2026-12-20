use crate::config::{bundled_commit, read_config, read_json_no_bom, user_data_dir, write_text_no_bom};
use crate::AppState;
use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use reqwest::header::{HeaderMap, HeaderValue, AUTHORIZATION, CACHE_CONTROL, IF_NONE_MATCH, USER_AGENT};
use serde_json::{json, Value};
use std::fs;
use std::path::PathBuf;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, State};

const GITHUB_REPO: &str = "dakugaming2011-droid/revify";
const UI_FILES: [&str; 3] = ["index.html", "styles.css", "script.js"];

pub fn live_dir() -> PathBuf {
    user_data_dir().join("live-update")
}

fn stage_dir() -> PathBuf {
    user_data_dir().join("live-update-staging")
}

fn prev_dir() -> PathBuf {
    user_data_dir().join("live-update-prev")
}

fn is_valid_sha(s: &str) -> bool {
    s.len() == 40 && s.bytes().all(|b| b.is_ascii_hexdigit())
}

fn github_api_headers() -> HeaderMap {
    let mut headers = HeaderMap::new();
    headers.insert(USER_AGENT, HeaderValue::from_static("Revify-Rust-Updater"));
    headers.insert(CACHE_CONTROL, HeaderValue::from_static("no-cache"));
    let tok = read_config().github_token;
    if !tok.is_empty() {
        if let Ok(v) = HeaderValue::from_str(&format!("Bearer {}", tok)) {
            headers.insert(AUTHORIZATION, v);
        }
    }
    headers
}

fn github_git_headers() -> HeaderMap {
    let mut headers = HeaderMap::new();
    headers.insert(USER_AGENT, HeaderValue::from_static("git/2.40"));
    headers.insert(CACHE_CONTROL, HeaderValue::from_static("no-cache"));
    let tok = read_config().github_token;
    if !tok.is_empty() {
        let basic = STANDARD.encode(format!("x-access-token:{}", tok));
        if let Ok(v) = HeaderValue::from_str(&format!("Basic {}", basic)) {
            headers.insert(AUTHORIZATION, v);
        }
    }
    headers
}

pub fn parse_git_main_sha(buf: &[u8]) -> String {
    let mut offset = 0usize;
    while offset + 4 <= buf.len() {
        let len_str = match std::str::from_utf8(&buf[offset..offset + 4]) {
            Ok(s) => s,
            Err(_) => break,
        };
        let len = match usize::from_str_radix(len_str, 16) {
            Ok(l) => l,
            Err(_) => break,
        };
        offset += 4;
        if len == 0 {
            continue;
        }
        if len < 4 || offset + (len - 4) > buf.len() {
            break;
        }
        let line_bytes = &buf[offset..offset + (len - 4)];
        offset += len - 4;
        let line = String::from_utf8_lossy(line_bytes);
        let clean = line.split('\0').next().unwrap_or("").trim();
        let mut parts = clean.split_whitespace();
        if let (Some(sha), Some(ref_name)) = (parts.next(), parts.next()) {
            if ref_name == "refs/heads/main" && is_valid_sha(sha) {
                return sha.to_lowercase();
            }
        }
    }
    String::new()
}

fn get_local_commit() -> String {
    let bundled = bundled_commit();
    let ld = live_dir();
    let live_ver = read_json_no_bom(&ld.join("version.json"));
    let has_live_files = ld.join("index.html").exists() && ld.join("script.js").exists();
    if has_live_files {
        if let Some(lv) = live_ver {
            let base = lv.get("baseCommit").and_then(|v| v.as_str()).unwrap_or("");
            let stale = !base.is_empty() && !bundled.is_empty() && base != bundled;
            if !stale {
                if let Some(c) = lv.get("commit").and_then(|v| v.as_str()) {
                    if !c.trim().is_empty() {
                        return c.trim().to_string();
                    }
                }
            }
        }
    }
    bundled
}

async fn get_remote_main_sha(state: &AppState) -> String {
    // Primary: Git Smart HTTP ref discovery (instant, no CDN cache, no REST rate limit, no git binary)
    let refs_url = format!("https://github.com/{}.git/info/refs?service=git-upload-pack", GITHUB_REPO);
    if let Ok(resp) = state
        .http
        .get(&refs_url)
        .headers(github_git_headers())
        .timeout(Duration::from_secs(8))
        .send()
        .await
    {
        if resp.status().is_success() {
            if let Ok(bytes) = resp.bytes().await {
                let sha = parse_git_main_sha(&bytes);
                if !sha.is_empty() {
                    return sha;
                }
            }
        }
    }

    // Fallback 1: GitHub REST API with ETag caching
    let api_url = format!("https://api.github.com/repos/{}/commits/main", GITHUB_REPO);
    let mut headers = github_api_headers();
    {
        let cache = state.updater_cache.lock().await;
        if !cache.etag.is_empty() {
            if let Ok(v) = HeaderValue::from_str(&cache.etag) {
                headers.insert(IF_NONE_MATCH, v);
            }
        }
    }
    if let Ok(resp) = state
        .http
        .get(&api_url)
        .headers(headers)
        .timeout(Duration::from_secs(8))
        .send()
        .await
    {
        if resp.status().as_u16() == 304 {
            let cached = state.updater_cache.lock().await.sha.clone();
            if !cached.is_empty() {
                return cached;
            }
        } else if resp.status().is_success() {
            let etag = resp
                .headers()
                .get("etag")
                .and_then(|v| v.to_str().ok())
                .map(|s| s.to_string());
            if let Ok(data) = resp.json::<Value>().await {
                if let Some(sha) = data.get("sha").and_then(|v| v.as_str()).filter(|s| is_valid_sha(s)) {
                    let sha_low = sha.to_lowercase();
                    let mut cache = state.updater_cache.lock().await;
                    cache.sha = sha_low.clone();
                    if let Some(e) = etag {
                        cache.etag = e;
                    }
                    if let Some(msg) = data.pointer("/commit/message").and_then(|v| v.as_str()) {
                        let first_line = msg.lines().next().unwrap_or("").trim().to_string();
                        cache.messages.insert(sha_low.clone(), first_line);
                    }
                    return sha_low;
                }
            }
        }
    }

    String::new()
}

async fn get_commit_summary(state: &AppState, sha: &str) -> String {
    if sha.is_empty() {
        return String::new();
    }
    if let Some(msg) = state.updater_cache.lock().await.messages.get(sha).cloned() {
        return msg;
    }
    let url = format!("https://api.github.com/repos/{}/commits/{}", GITHUB_REPO, sha);
    if let Ok(resp) = state
        .http
        .get(&url)
        .headers(github_api_headers())
        .timeout(Duration::from_secs(6))
        .send()
        .await
    {
        if resp.status().is_success() {
            if let Ok(data) = resp.json::<Value>().await {
                let first = data
                    .pointer("/commit/message")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .lines()
                    .next()
                    .unwrap_or("")
                    .trim()
                    .to_string();
                state.updater_cache.lock().await.messages.insert(sha.to_string(), first.clone());
                return first;
            }
        }
    }
    String::new()
}

#[cfg(test)]
async fn sync_assets_from_github(state: &AppState, remote_sha: &str, dest_assets: &PathBuf) {
    let list_url = format!(
        "https://api.github.com/repos/{}/contents/assets?ref={}",
        GITHUB_REPO, remote_sha
    );
    let resp = match state
        .http
        .get(&list_url)
        .headers(github_api_headers())
        .timeout(Duration::from_secs(10))
        .send()
        .await
    {
        Ok(r) if r.status().is_success() => r,
        _ => return,
    };
    let entries: Value = match resp.json().await {
        Ok(v) => v,
        Err(_) => return,
    };
    let arr = match entries.as_array() {
        Some(a) => a,
        None => return,
    };
    let _ = fs::create_dir_all(dest_assets);
    for item in arr {
        let is_file = item.get("type").and_then(|v| v.as_str()) == Some("file");
        let name = item.get("name").and_then(|v| v.as_str()).unwrap_or("");
        if !is_file || name.is_empty() || name.contains('/') || name.contains('\\') || name.contains("..") {
            continue;
        }
        let asset_url = format!(
            "https://raw.githubusercontent.com/{}/{}/assets/{}",
            GITHUB_REPO, remote_sha, name
        );
        if let Ok(r) = state
            .http
            .get(&asset_url)
            .headers(github_api_headers())
            .timeout(Duration::from_secs(15))
            .send()
            .await
        {
            if r.status().is_success() {
                if let Ok(bytes) = r.bytes().await {
                    let _ = fs::write(dest_assets.join(name), &bytes);
                }
            }
        }
    }
}

fn extract_body_without_scripts(html: &str) -> String {
    let lower = html.to_ascii_lowercase();
    let body_start = match lower.find("<body") {
        Some(i) => match lower[i..].find('>') {
            Some(j) => i + j + 1,
            None => 0,
        },
        None => 0,
    };
    let body_end = lower.rfind("</body>").unwrap_or(html.len());
    let mut body = html[body_start..body_end.max(body_start)].to_string();

    // Strip <script>...</script> tags so bundled/bootstrap scripts don't double-execute
    loop {
        let l = body.to_ascii_lowercase();
        let s = match l.find("<script") {
            Some(i) => i,
            None => break,
        };
        let e = match l[s..].find("</script>") {
            Some(j) => s + j + "</script>".len(),
            None => body.len(),
        };
        body.replace_range(s..e, "");
    }
    body
}

#[tauri::command]
pub fn app_get_live_ui() -> Value {
    let ld = live_dir();
    let bundled = bundled_commit();
    let live_ver = match read_json_no_bom(&ld.join("version.json")) {
        Some(v) => v,
        None => return json!({ "active": false }),
    };
    let base = live_ver.get("baseCommit").and_then(|v| v.as_str()).unwrap_or("");
    if !base.is_empty() && !bundled.is_empty() && base != bundled {
        let _ = fs::remove_dir_all(&ld);
        return json!({ "active": false });
    }
    let html_path = ld.join("index.html");
    let css_path = ld.join("styles.css");
    let js_path = ld.join("script.js");
    if !html_path.exists() || !js_path.exists() {
        return json!({ "active": false });
    }
    let html = fs::read_to_string(&html_path).unwrap_or_default();
    let css = fs::read_to_string(&css_path).unwrap_or_default();
    let js = fs::read_to_string(&js_path).unwrap_or_default();
    if html.trim().is_empty() || js.trim().is_empty() {
        return json!({ "active": false });
    }
    let body_html = extract_body_without_scripts(html.strip_prefix('\u{FEFF}').unwrap_or(&html));
    json!({
        "active": true,
        "bodyHtml": body_html,
        "css": css.strip_prefix('\u{FEFF}').unwrap_or(&css),
        "js": js.strip_prefix('\u{FEFF}').unwrap_or(&js),
        "assetsBaseUrl": "http://revify-live.localhost/assets/",
    })
}

fn emit_progress(
    app: &AppHandle,
    phase: &str,
    file: &str,
    downloaded: u64,
    total: u64,
    files_done: usize,
    files_total: usize,
    speed_kbps: u64,
    message: &str,
) {
    let eff_total = total.max(downloaded);
    let percent = if phase == "restarting" || phase == "done" {
        100u64
    } else if eff_total > 0 {
        ((downloaded as f64 / eff_total as f64) * 100.0).round().clamp(0.0, 99.0) as u64
    } else {
        0
    };
    let _ = app.emit(
        "update:progress",
        json!({
            "phase": phase,
            "file": file,
            "downloadedBytes": downloaded,
            "totalBytes": eff_total,
            "percent": percent,
            "filesDone": files_done,
            "filesTotal": files_total,
            "speedKbps": speed_kbps,
            "message": message,
        }),
    );
}

async fn fetch_update_manifest(state: &AppState, remote_sha: &str) -> (u64, Vec<String>) {
    if let Some(cached) = state.updater_cache.lock().await.manifests.get(remote_sha).cloned() {
        return cached;
    }

    let mut total_bytes: u64 = 0;
    let mut asset_names: Vec<String> = Vec::new();

    // 1. Root UI files sizes from GitHub contents API
    let root_url = format!(
        "https://api.github.com/repos/{}/contents/?ref={}",
        GITHUB_REPO, remote_sha
    );
    if let Ok(resp) = state
        .http
        .get(&root_url)
        .headers(github_api_headers())
        .timeout(Duration::from_secs(10))
        .send()
        .await
    {
        if resp.status().is_success() {
            if let Ok(Value::Array(entries)) = resp.json::<Value>().await {
                for item in entries {
                    let name = item.get("name").and_then(|v| v.as_str()).unwrap_or("");
                    if UI_FILES.contains(&name) {
                        total_bytes += item.get("size").and_then(|v| v.as_u64()).unwrap_or(0);
                    }
                }
            }
        }
    }

    // 2. Assets list + exact sizes from GitHub contents API
    let assets_url = format!(
        "https://api.github.com/repos/{}/contents/assets?ref={}",
        GITHUB_REPO, remote_sha
    );
    if let Ok(resp) = state
        .http
        .get(&assets_url)
        .headers(github_api_headers())
        .timeout(Duration::from_secs(10))
        .send()
        .await
    {
        if resp.status().is_success() {
            if let Ok(Value::Array(entries)) = resp.json::<Value>().await {
                for item in entries {
                    let is_file = item.get("type").and_then(|v| v.as_str()) == Some("file");
                    let name = item.get("name").and_then(|v| v.as_str()).unwrap_or("");
                    if !is_file || name.is_empty() || name.contains('/') || name.contains('\\') || name.contains("..") {
                        continue;
                    }
                    total_bytes += item.get("size").and_then(|v| v.as_u64()).unwrap_or(0);
                    asset_names.push(name.to_string());
                }
            }
        }
    }

    // Fallback conservative estimate if API was temporarily unreachable
    if total_bytes == 0 {
        total_bytes = 750_000;
    }

    let result = (total_bytes, asset_names);
    state
        .updater_cache
        .lock()
        .await
        .manifests
        .insert(remote_sha.to_string(), result.clone());
    result
}

async fn download_streamed_bytes(
    state: &AppState,
    app: &AppHandle,
    url: &str,
    label: &str,
    downloaded: &mut u64,
    total_bytes: &mut u64,
    files_done: usize,
    files_total: usize,
    started: Instant,
) -> Result<Vec<u8>, String> {
    let mut resp = state
        .http
        .get(url)
        .headers(github_api_headers())
        .timeout(Duration::from_secs(25))
        .send()
        .await
        .map_err(|e| format!("Failed fetching {}: {}", label, e))?;
    if !resp.status().is_success() {
        return Err(format!("HTTP {} fetching {}", resp.status(), label));
    }

    let mut out = Vec::new();
    let mut last_emit = Instant::now();
    while let Some(chunk) = resp.chunk().await.map_err(|e| format!("Stream error on {}: {}", label, e))? {
        *downloaded += chunk.len() as u64;
        if *downloaded > *total_bytes {
            *total_bytes = *downloaded;
        }
        out.extend_from_slice(&chunk);
        if last_emit.elapsed() >= Duration::from_millis(55) {
            let secs = started.elapsed().as_secs_f64().max(0.05);
            let speed_kbps = ((*downloaded as f64 / 1024.0) / secs).round() as u64;
            emit_progress(
                app,
                "downloading",
                label,
                *downloaded,
                *total_bytes,
                files_done,
                files_total,
                speed_kbps,
                &format!("Downloading {}...", label),
            );
            last_emit = Instant::now();
        }
    }
    let secs = started.elapsed().as_secs_f64().max(0.05);
    let speed_kbps = ((*downloaded as f64 / 1024.0) / secs).round() as u64;
    emit_progress(
        app,
        "downloading",
        label,
        *downloaded,
        *total_bytes,
        files_done + 1,
        files_total,
        speed_kbps,
        &format!("Downloaded {}", label),
    );
    Ok(out)
}

#[tauri::command]
pub async fn app_check_update(state: State<'_, AppState>) -> Result<Value, String> {
    let remote_sha = get_remote_main_sha(&state).await;
    let local_sha = get_local_commit();
    if remote_sha.is_empty() {
        return Ok(json!({ "updateAvailable": false, "localSha": local_sha, "error": "Unable to reach update server" }));
    }
    if local_sha.is_empty() || remote_sha != local_sha {
        let (commit_message, (total_bytes, asset_names)) = tokio::join!(
            get_commit_summary(&state, &remote_sha),
            fetch_update_manifest(&state, &remote_sha)
        );
        let file_count = UI_FILES.len() + asset_names.len();
        let total_mb = (total_bytes as f64 / (1024.0 * 1024.0) * 100.0).round() / 100.0;
        return Ok(json!({
            "updateAvailable": true,
            "remoteSha": remote_sha,
            "localSha": local_sha,
            "commitMessage": commit_message,
            "totalBytes": total_bytes,
            "totalMb": total_mb,
            "fileCount": file_count,
        }));
    }
    Ok(json!({ "updateAvailable": false, "remoteSha": remote_sha, "localSha": local_sha }))
}

#[tauri::command]
pub async fn app_apply_update(app: AppHandle, state: State<'_, AppState>) -> Result<Value, String> {
    {
        let mut busy = state.update_in_progress.lock().await;
        if *busy {
            return Ok(json!({ "ok": false, "error": "Update already in progress" }));
        }
        *busy = true;
    }

    let res = (|| async {
        emit_progress(&app, "preparing", "", 0, 0, 0, 0, 0, "Checking for updates...");
        let remote_sha = get_remote_main_sha(&state).await;
        if remote_sha.is_empty() {
            let err = "Unable to reach update server".to_string();
            emit_progress(&app, "error", "", 0, 0, 0, 0, 0, &err);
            return json!({ "ok": false, "error": err });
        }

        let (mut total_bytes, asset_names) = fetch_update_manifest(&state, &remote_sha).await;
        let files_total = UI_FILES.len() + asset_names.len();
        let mut downloaded: u64 = 0;
        let mut files_done: usize = 0;
        let started = Instant::now();

        emit_progress(
            &app,
            "preparing",
            "",
            0,
            total_bytes,
            0,
            files_total,
            0,
            "Preparing staging folder...",
        );

        let sd = stage_dir();
        let ld = live_dir();
        let pd = prev_dir();
        let _ = fs::remove_dir_all(&sd);
        if let Err(e) = fs::create_dir_all(&sd) {
            emit_progress(&app, "error", "", downloaded, total_bytes, files_done, files_total, 0, &e.to_string());
            return json!({ "ok": false, "error": e.to_string() });
        }
        let stage_assets = sd.join("assets");
        let _ = fs::create_dir_all(&stage_assets);

        // Preserve any previously synced assets first
        let old_assets = ld.join("assets");
        if old_assets.exists() {
            if let Ok(entries) = fs::read_dir(&old_assets) {
                for entry in entries.flatten() {
                    if entry.path().is_file() {
                        let _ = fs::copy(entry.path(), stage_assets.join(entry.file_name()));
                    }
                }
            }
        }

        for file in UI_FILES {
            let url = format!(
                "https://raw.githubusercontent.com/{}/{}/{}",
                GITHUB_REPO, remote_sha, file
            );
            let bytes = match download_streamed_bytes(
                &state,
                &app,
                &url,
                file,
                &mut downloaded,
                &mut total_bytes,
                files_done,
                files_total,
                started,
            )
            .await
            {
                Ok(b) => b,
                Err(e) => {
                    emit_progress(&app, "error", file, downloaded, total_bytes, files_done, files_total, 0, &e);
                    return json!({ "ok": false, "error": e });
                }
            };
            let text = String::from_utf8_lossy(&bytes).to_string();
            let clean = text.strip_prefix('\u{FEFF}').unwrap_or(&text);
            if clean.trim().is_empty() {
                let err = format!("Empty {} downloaded", file);
                emit_progress(&app, "error", file, downloaded, total_bytes, files_done, files_total, 0, &err);
                return json!({ "ok": false, "error": err });
            }
            if let Err(e) = write_text_no_bom(&sd.join(file), clean) {
                emit_progress(&app, "error", file, downloaded, total_bytes, files_done, files_total, 0, &e);
                return json!({ "ok": false, "error": e });
            }
            files_done += 1;
        }

        for name in &asset_names {
            let url = format!(
                "https://raw.githubusercontent.com/{}/{}/assets/{}",
                GITHUB_REPO, remote_sha, name
            );
            let label = format!("assets/{}", name);
            match download_streamed_bytes(
                &state,
                &app,
                &url,
                &label,
                &mut downloaded,
                &mut total_bytes,
                files_done,
                files_total,
                started,
            )
            .await
            {
                Ok(bytes) => {
                    let _ = fs::write(stage_assets.join(name), &bytes);
                }
                Err(_) => {
                    // Non-fatal: preserved local copy stays in place
                }
            }
            files_done += 1;
        }

        emit_progress(
            &app,
            "installing",
            "",
            downloaded,
            total_bytes.max(downloaded),
            files_done,
            files_total,
            0,
            "Applying update...",
        );

        let now_secs = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        let ver_json = json!({
            "version": "1.0.0",
            "commit": remote_sha,
            "baseCommit": bundled_commit(),
            "updatedAt": now_secs,
        });
        if let Err(e) = write_text_no_bom(&sd.join("version.json"), &serde_json::to_string_pretty(&ver_json).unwrap_or_default()) {
            emit_progress(&app, "error", "", downloaded, total_bytes, files_done, files_total, 0, &e);
            return json!({ "ok": false, "error": e });
        }

        // Atomic swap with rollback protection
        let _ = fs::remove_dir_all(&pd);
        let mut moved_old = false;
        if ld.exists() {
            if let Err(e) = fs::rename(&ld, &pd) {
                let err = format!("Swap failed: {}", e);
                emit_progress(&app, "error", "", downloaded, total_bytes, files_done, files_total, 0, &err);
                return json!({ "ok": false, "error": err });
            }
            moved_old = true;
        }
        if let Err(e) = fs::rename(&sd, &ld) {
            if moved_old && !ld.exists() && pd.exists() {
                let _ = fs::rename(&pd, &ld);
            }
            let err = format!("Activate failed: {}", e);
            emit_progress(&app, "error", "", downloaded, total_bytes, files_done, files_total, 0, &err);
            return json!({ "ok": false, "error": err });
        }
        let _ = fs::remove_dir_all(&pd);

        emit_progress(
            &app,
            "restarting",
            "",
            downloaded,
            downloaded.max(total_bytes),
            files_total,
            files_total,
            0,
            "Update complete! Restarting Revify...",
        );

        let app_clone = app.clone();
        tokio::spawn(async move {
            tokio::time::sleep(Duration::from_millis(450)).await;
            app_clone.restart();
        });

        json!({ "ok": true, "remoteSha": remote_sha, "downloadedBytes": downloaded })
    })()
    .await;

    *state.update_in_progress.lock().await = false;
    Ok(res)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::auth::{init_redis, redis_del, redis_get, redis_set};
    use crate::{SpotifyTokenCache, UpdaterCache};
    use std::collections::{HashMap, HashSet};
    use std::sync::Arc;
    use tokio::sync::{Mutex, RwLock};

    fn test_state() -> AppState {
        AppState {
            http: reqwest::Client::builder()
                .user_agent("Revify/1.0")
                .build()
                .unwrap(),
            redis: Arc::new(RwLock::new(None)),
            spotify_token: Arc::new(RwLock::new(SpotifyTokenCache::default())),
            stream_cache: Arc::new(RwLock::new(HashMap::new())),
            lyrics_cache: Arc::new(RwLock::new(HashMap::new())),
            offline_in_flight: Arc::new(Mutex::new(HashSet::new())),
            updater_cache: Arc::new(Mutex::new(UpdaterCache::default())),
            update_in_progress: Arc::new(Mutex::new(false)),
        }
    }

    #[tokio::test]
    #[ignore]
    async fn live_verify_rust_redis_and_updater() {
        let state = test_state();

        // 1. Live Rust Redis check (using exact config::read_config() lookup)
        let cfg = read_config();
        assert!(!cfg.redis_url.is_empty(), "config::read_config() did not find redisUrl");
        init_redis(state.clone()).await;
        assert!(state.redis.read().await.is_some(), "Rust Redis ConnectionManager failed to connect");
        let tk = format!("revify:rust-check:{}", uuid::Uuid::new_v4());
        redis_set(&state, &tk, "rust-ok").await;
        let got = redis_get(&state, &tk).await;
        redis_del(&state, &tk).await;
        assert_eq!(got.as_deref(), Some("rust-ok"), "Rust Redis SET/GET/DEL failed");
        println!("RUST REDIS: PASS (connected via config::read_config(), SET/GET/DEL ok)");

        let dev_id = crate::config::get_device_id();
        let sess_exists = redis_get(&state, &format!("revify:session:{}", dev_id)).await.is_some();
        println!("RUST REDIS EXISTING SESSION: {}", sess_exists);

        // 2. Live Rust GitHub updater check (exact remote SHA + commit message)
        let sha = get_remote_main_sha(&state).await;
        assert!(is_valid_sha(&sha), "Invalid remote SHA: {}", sha);
        let msg = get_commit_summary(&state, &sha).await;
        println!("RUST UPDATER SHA: {} | MSG: {}", sha, msg);

        // 3. Live SHA-pinned UI download + extract_body_without_scripts check
        let tmp = std::env::temp_dir().join(format!("revify-updater-test-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&tmp).unwrap();
        for file in UI_FILES {
            let url = format!("https://raw.githubusercontent.com/{}/{}/{}", GITHUB_REPO, sha, file);
            let resp = state.http.get(&url).headers(github_api_headers()).send().await.unwrap();
            assert!(resp.status().is_success(), "HTTP {} for {}", resp.status(), file);
            let text = resp.text().await.unwrap();
            assert!(!text.trim().is_empty(), "Empty {}", file);
            write_text_no_bom(&tmp.join(file), text.strip_prefix('\u{FEFF}').unwrap_or(&text)).unwrap();
        }
        let html = fs::read_to_string(tmp.join("index.html")).unwrap();
        let body = extract_body_without_scripts(&html);
        assert!(!body.to_ascii_lowercase().contains("<script"), "Script tag leaked into bodyHtml!");
        assert!(body.contains("id=\"updateBtn\""), "Missing updateBtn in bodyHtml!");
        assert!(body.contains("id=\"authPage\""), "Missing authPage in bodyHtml!");
        assert!(body.contains("id=\"workspace\""), "Missing workspace in bodyHtml!");
        assert!(body.contains("id=\"playerDock\""), "Missing playerDock in bodyHtml!");
        println!("RUST UPDATER UI FILES: PASS (bodyHtml {} chars, 0 script tags)", body.len());

        // 4. Live assets sync check
        let assets_dir = tmp.join("assets");
        sync_assets_from_github(&state, &sha, &assets_dir).await;
        let asset_count = fs::read_dir(&assets_dir).unwrap().filter_map(|e| e.ok()).count();
        assert!(asset_count >= 4, "Expected >=4 assets, got {}", asset_count);
        println!("RUST UPDATER ASSETS SYNC: PASS ({} files)", asset_count);

        let _ = fs::remove_dir_all(&tmp);
    }
}
