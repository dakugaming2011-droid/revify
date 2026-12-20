use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use uuid::Uuid;

pub const BUNDLED_VERSION_JSON: &str = include_str!("../../version.json");
pub const DEFAULT_API_BASE_URL: &str = "https://quiet-queen-ea6a.dakugaming2011.workers.dev";

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    #[serde(default)]
    pub api_base_url: String,
    #[serde(default)]
    pub google_client_id: String,
    #[serde(default)]
    pub google_client_secret: String,
    #[serde(default)]
    pub apple_client_id: String,
    #[serde(default)]
    pub apple_redirect_uri: String,
    #[serde(default)]
    pub spotify_client_id: String,
    #[serde(default)]
    pub spotify_client_secret: String,
    #[serde(default)]
    pub melo_api_key: String,
    #[serde(default)]
    pub github_token: String,
    #[serde(default)]
    pub redis_url: String,
}

pub fn user_data_dir() -> PathBuf {
    let base = std::env::var_os("APPDATA")
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".config")))
        .unwrap_or_else(|| PathBuf::from("."));
    let dir = base.join("revify");
    let _ = fs::create_dir_all(&dir);
    dir
}

pub fn read_json_no_bom(path: &Path) -> Option<Value> {
    let raw = fs::read_to_string(path).ok()?;
    let trimmed = raw.strip_prefix('\u{FEFF}').unwrap_or(&raw);
    serde_json::from_str(trimmed).ok()
}

pub fn write_text_no_bom(path: &Path, content: &str) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::write(path, content.as_bytes()).map_err(|e| e.to_string())
}

pub fn bundled_commit() -> String {
    let raw = BUNDLED_VERSION_JSON.strip_prefix('\u{FEFF}').unwrap_or(BUNDLED_VERSION_JSON);
    serde_json::from_str::<Value>(raw)
        .ok()
        .and_then(|v| v.get("commit").and_then(|c| c.as_str()).map(|s| s.trim().to_string()))
        .unwrap_or_default()
}

fn config_search_paths() -> Vec<PathBuf> {
    let mut paths = Vec::new();
    paths.push(user_data_dir().join("config.json"));
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            paths.push(dir.join("config.json"));
            paths.push(dir.join("resources").join("app").join("config.json"));
        }
    }
    // Also check existing Electron install config.json for seamless migration on the same PC
    if let Some(local_appdata) = std::env::var_os("LOCALAPPDATA") {
        paths.push(
            PathBuf::from(local_appdata)
                .join("Programs")
                .join("Revify")
                .join("resources")
                .join("app")
                .join("config.json"),
        );
    }
    if let Ok(cwd) = std::env::current_dir() {
        paths.push(cwd.join("config.json"));
    }
    paths
}

pub fn read_config() -> AppConfig {
    let mut file_cfg = AppConfig::default();
    for p in config_search_paths() {
        if p.exists() {
            if let Some(val) = read_json_no_bom(&p) {
                if let Ok(parsed) = serde_json::from_value::<AppConfig>(val) {
                    file_cfg = parsed;
                    break;
                }
            }
        }
    }

    let env_or = |key: &str, fallback: String| {
        std::env::var(key)
            .ok()
            .filter(|s| !s.trim().is_empty())
            .unwrap_or(fallback)
    };

    AppConfig {
        api_base_url: env_or("REVIFY_API_BASE_URL", file_cfg.api_base_url),
        google_client_id: env_or("GOOGLE_CLIENT_ID", file_cfg.google_client_id),
        google_client_secret: env_or("GOOGLE_CLIENT_SECRET", file_cfg.google_client_secret),
        apple_client_id: env_or("APPLE_CLIENT_ID", file_cfg.apple_client_id),
        apple_redirect_uri: env_or("APPLE_REDIRECT_URI", file_cfg.apple_redirect_uri),
        spotify_client_id: env_or("SPOTIFY_CLIENT_ID", file_cfg.spotify_client_id),
        spotify_client_secret: env_or("SPOTIFY_CLIENT_SECRET", file_cfg.spotify_client_secret),
        melo_api_key: env_or("MELO_API_KEY", file_cfg.melo_api_key),
        github_token: env_or("GITHUB_TOKEN", file_cfg.github_token),
        redis_url: env_or("REDIS_URL", file_cfg.redis_url),
    }
}

pub fn api_base_url() -> String {
    let raw = read_config().api_base_url;
    let trimmed = raw.trim().trim_end_matches('/');
    if trimmed.is_empty() {
        DEFAULT_API_BASE_URL.to_string()
    } else {
        trimmed.to_string()
    }
}

pub fn write_config(updates: &Value) -> AppConfig {
    let current = read_config();
    let pick = |key: &str, fallback: &str| {
        updates
            .get(key)
            .and_then(|v| v.as_str())
            .unwrap_or(fallback)
            .trim()
            .to_string()
    };
    let merged = AppConfig {
        api_base_url: pick("apiBaseUrl", &current.api_base_url),
        google_client_id: pick("googleClientId", &current.google_client_id),
        google_client_secret: pick("googleClientSecret", &current.google_client_secret),
        apple_client_id: pick("appleClientId", &current.apple_client_id),
        apple_redirect_uri: pick("appleRedirectUri", &current.apple_redirect_uri),
        spotify_client_id: pick("spotifyClientId", &current.spotify_client_id),
        spotify_client_secret: pick("spotifyClientSecret", &current.spotify_client_secret),
        melo_api_key: pick("meloApiKey", &current.melo_api_key),
        github_token: pick("githubToken", &current.github_token),
        redis_url: pick("redisUrl", &current.redis_url),
    };
    if let Ok(text) = serde_json::to_string_pretty(&merged) {
        let _ = write_text_no_bom(&user_data_dir().join("config.json"), &text);
    }
    merged
}

pub fn get_device_id() -> String {
    let path = user_data_dir().join("revify-device.json");
    if let Some(val) = read_json_no_bom(&path) {
        if let Some(id) = val.get("deviceId").and_then(|v| v.as_str()) {
            if !id.is_empty() {
                return id.to_string();
            }
        }
    }
    let id = Uuid::new_v4().to_string();
    let _ = write_text_no_bom(&path, &json!({ "deviceId": id }).to_string());
    id
}

pub fn read_local_state() -> Value {
    let path = user_data_dir().join("revify-state.json");
    read_json_no_bom(&path).unwrap_or_else(|| {
        json!({
            "session": Value::Null,
            "prefs": { "privateSession": false, "reduceMotion": false }
        })
    })
}

pub fn write_local_state(state: &Value) {
    let path = user_data_dir().join("revify-state.json");
    if let Ok(text) = serde_json::to_string(state) {
        let _ = write_text_no_bom(&path, &text);
    }
}

pub fn offline_dir() -> PathBuf {
    let dir = user_data_dir().join("offline-cache");
    let _ = fs::create_dir_all(&dir);
    dir
}

pub fn offline_media_url(path_str: &str) -> String {
    let file_name = Path::new(path_str)
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("");
    if file_name.is_empty() {
        return String::new();
    }
    format!("http://revify-media.localhost/{}", file_name)
}
