#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod auth;
mod config;
mod melo;
mod music;
mod updater;

use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;
use std::sync::Arc;
use tauri::http::{header, Response, StatusCode};
use tokio::sync::{Mutex, RwLock};

#[derive(Default)]
pub struct SpotifyTokenCache {
    pub token: String,
    pub expires_at_ms: u64,
}

#[derive(Default)]
pub struct UpdaterCache {
    pub etag: String,
    pub sha: String,
    pub messages: HashMap<String, String>,
    pub manifests: HashMap<String, (u64, Vec<String>)>,
}

#[derive(Clone)]
pub struct AppState {
    pub http: reqwest::Client,
    pub redis: Arc<RwLock<Option<redis::aio::ConnectionManager>>>,
    pub spotify_token: Arc<RwLock<SpotifyTokenCache>>,
    pub stream_cache: Arc<RwLock<HashMap<String, (String, u64)>>>,
    pub lyrics_cache: Arc<RwLock<HashMap<String, Value>>>,
    pub offline_in_flight: Arc<Mutex<HashSet<String>>>,
    pub updater_cache: Arc<Mutex<UpdaterCache>>,
    pub update_in_progress: Arc<Mutex<bool>>,
}

fn mime_for_path(path: &Path) -> &'static str {
    match path.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase().as_str() {
        "m4a" | "mp4" => "audio/mp4",
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "ogg" => "audio/ogg",
        "jpg" | "jpeg" => "image/jpeg",
        "png" => "image/png",
        "webp" => "image/webp",
        "ico" => "image/x-icon",
        "svg" => "image/svg+xml",
        "css" => "text/css; charset=utf-8",
        "js" => "application/javascript; charset=utf-8",
        "html" => "text/html; charset=utf-8",
        _ => "application/octet-stream",
    }
}

fn serve_file_with_range(file_path: &Path, range_header: Option<&str>) -> Response<Vec<u8>> {
    if !file_path.exists() || !file_path.is_file() {
        return Response::builder()
            .status(StatusCode::NOT_FOUND)
            .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
            .body(Vec::new())
            .unwrap();
    }
    let mime = mime_for_path(file_path);
    let mut file = match fs::File::open(file_path) {
        Ok(f) => f,
        Err(_) => {
            return Response::builder()
                .status(StatusCode::INTERNAL_SERVER_ERROR)
                .body(Vec::new())
                .unwrap();
        }
    };
    let total = match file.metadata() {
        Ok(m) => m.len(),
        Err(_) => 0,
    };

    if let Some(range) = range_header.and_then(|r| r.strip_prefix("bytes=")) {
        if total > 0 {
            let first = range.split(',').next().unwrap_or("");
            let mut parts = first.splitn(2, '-');
            let s_str = parts.next().unwrap_or("").trim();
            let e_str = parts.next().unwrap_or("").trim();
            let start = s_str.parse::<u64>().unwrap_or(0);
            let end = e_str
                .parse::<u64>()
                .ok()
                .filter(|&e| e < total)
                .unwrap_or(total - 1);
            if start <= end && start < total {
                let len = (end - start + 1) as usize;
                let mut buf = vec![0u8; len];
                if file.seek(SeekFrom::Start(start)).is_ok() && file.read_exact(&mut buf).is_ok() {
                    return Response::builder()
                        .status(StatusCode::PARTIAL_CONTENT)
                        .header(header::CONTENT_TYPE, mime)
                        .header(header::ACCEPT_RANGES, "bytes")
                        .header(header::CONTENT_RANGE, format!("bytes {}-{}/{}", start, end, total))
                        .header(header::CONTENT_LENGTH, len.to_string())
                        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
                        .body(buf)
                        .unwrap();
                }
            }
        }
    }

    let mut data = Vec::with_capacity(total as usize);
    let _ = file.read_to_end(&mut data);
    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, mime)
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::CONTENT_LENGTH, data.len().to_string())
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .body(data)
        .unwrap()
}

fn safe_single_segment(raw_path: &str) -> Option<&str> {
    let trimmed = raw_path.trim_start_matches('/');
    if trimmed.is_empty() || trimmed.contains('/') || trimmed.contains('\\') || trimmed.contains("..") {
        return None;
    }
    Some(trimmed)
}

fn main() {
    let http = reqwest::Client::builder()
        .pool_max_idle_per_host(8)
        .user_agent("Revify/1.0")
        .build()
        .expect("reqwest client");

    let state = AppState {
        http,
        redis: Arc::new(RwLock::new(None)),
        spotify_token: Arc::new(RwLock::new(SpotifyTokenCache::default())),
        stream_cache: Arc::new(RwLock::new(HashMap::new())),
        lyrics_cache: Arc::new(RwLock::new(HashMap::new())),
        offline_in_flight: Arc::new(Mutex::new(HashSet::new())),
        updater_cache: Arc::new(Mutex::new(UpdaterCache::default())),
        update_in_progress: Arc::new(Mutex::new(false)),
    };

    let init_state = state.clone();
    tauri::Builder::default()
        .manage(state)
        .setup(move |_app| {
            let s = init_state.clone();
            tauri::async_runtime::spawn(async move {
                auth::init_redis(s).await;
            });
            Ok(())
        })
        .register_uri_scheme_protocol("revify-media", |_ctx, req| {
            let name = match safe_single_segment(req.uri().path()) {
                Some(n) => n,
                None => {
                    return Response::builder()
                        .status(StatusCode::BAD_REQUEST)
                        .body(Vec::new())
                        .unwrap();
                }
            };
            let decoded = urlencoding_decode(name);
            let target = config::offline_dir().join(decoded);
            let range = req.headers().get(header::RANGE).and_then(|v| v.to_str().ok());
            serve_file_with_range(&target, range)
        })
        .register_uri_scheme_protocol("revify-live", |_ctx, req| {
            let rel = req.uri().path().trim_start_matches('/');
            if rel.is_empty() || rel.contains("..") || rel.contains('\\') {
                return Response::builder()
                    .status(StatusCode::BAD_REQUEST)
                    .body(Vec::new())
                    .unwrap();
            }
            let target = updater::live_dir().join(rel);
            serve_file_with_range(&target, None)
        })
        .invoke_handler(tauri::generate_handler![
            auth::auth_get_state,
            auth::auth_register,
            auth::auth_login,
            auth::auth_update_profile,
            auth::auth_switch_account,
            auth::auth_save_prefs,
            auth::auth_logout,
            auth::oauth_get_config,
            auth::oauth_save_config,
            auth::oauth_google,
            auth::oauth_apple,
            music::spotify_status,
            music::spotify_save_and_test,
            music::spotify_search,
            music::music_get_lyrics,
            music::music_resolve_stream,
            music::music_cache_track,
            music::music_get_offline_tracks,
            music::music_delete_offline_track,
            music::music_search_artists,
            music::music_search_songs,
            music::music_artist_albums,
            music::music_artist_tracks,
            melo::melo_chat,
            melo::melo_analyze_suggestions,
            updater::app_get_live_ui,
            updater::app_check_update,
            updater::app_apply_update,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Revify");
}

fn urlencoding_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(hex_str) = std::str::from_utf8(&bytes[i + 1..i + 3]) {
                if let Ok(val) = u8::from_str_radix(hex_str, 16) {
                    out.push(val);
                    i += 3;
                    continue;
                }
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}
