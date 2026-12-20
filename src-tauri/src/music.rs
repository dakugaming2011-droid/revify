use crate::config::{offline_dir, offline_media_url, read_config, read_json_no_bom, write_config, write_text_no_bom};
use crate::AppState;
use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde::Deserialize;
use serde_json::{json, Value};
use std::fs;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::State;
use url::Url;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolveStreamPayload {
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub artist: String,
    #[serde(default)]
    pub cover: String,
    #[serde(default)]
    pub duration_ms: u64,
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub fn decode_html(s: &str) -> String {
    s.replace("&quot;", "\"")
        .replace("&#039;", "'")
        .replace("&amp;", "&")
}

fn clean_primary_artist(artist: &str) -> String {
    artist
        .split(|c| c == ',' || c == '&')
        .next()
        .unwrap_or("")
        .trim()
        .to_string()
}

pub fn track_offline_key(title: &str, artist: &str) -> String {
    let raw = format!("{}::{}", title, clean_primary_artist(artist)).to_lowercase();
    let mut out = String::with_capacity(raw.len());
    let mut prev_underscore = false;
    for ch in raw.chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch);
            prev_underscore = false;
        } else if !prev_underscore && !out.is_empty() {
            out.push('_');
            prev_underscore = true;
        }
        if out.len() >= 80 {
            break;
        }
    }
    let trimmed = out.trim_matches('_').to_string();
    if trimmed.is_empty() {
        "track".to_string()
    } else {
        trimmed
    }
}

pub fn read_offline_index() -> Value {
    let p = offline_dir().join("index.json");
    read_json_no_bom(&p)
        .filter(|v| v.is_object())
        .unwrap_or_else(|| json!({}))
}

pub fn write_offline_index(idx: &Value) {
    let p = offline_dir().join("index.json");
    if let Ok(text) = serde_json::to_string_pretty(idx) {
        let _ = write_text_no_bom(&p, &text);
    }
}

pub async fn get_spotify_app_token(state: &AppState, client_id: &str, client_secret: &str) -> Result<String, String> {
    {
        let cache = state.spotify_token.read().await;
        if !cache.token.is_empty() && now_ms() + 30_000 < cache.expires_at_ms {
            return Ok(cache.token.clone());
        }
    }
    let basic = STANDARD.encode(format!("{}:{}", client_id, client_secret));
    let resp = state
        .http
        .post("https://accounts.spotify.com/api/token")
        .header("Authorization", format!("Basic {}", basic))
        .header("Content-Type", "application/x-www-form-urlencoded")
        .body("grant_type=client_credentials")
        .timeout(Duration::from_secs(10))
        .send()
        .await
        .map_err(|e| e.to_string())?;
    let ok = resp.status().is_success();
    let data: Value = resp.json().await.map_err(|e| e.to_string())?;
    if !ok {
        return Err(data
            .get("error_description")
            .or_else(|| data.get("error"))
            .and_then(|v| v.as_str())
            .unwrap_or("Spotify authentication failed")
            .to_string());
    }
    let token = data
        .get("access_token")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "Spotify authentication failed".to_string())?
        .to_string();
    let expires_in = data.get("expires_in").and_then(|v| v.as_u64()).unwrap_or(3600);
    let mut cache = state.spotify_token.write().await;
    cache.token = token.clone();
    cache.expires_at_ms = now_ms() + expires_in * 1000;
    Ok(token)
}

#[tauri::command]
pub fn spotify_status() -> Value {
    let cfg = read_config();
    json!({
        "configured": !cfg.spotify_client_id.is_empty() && !cfg.spotify_client_secret.is_empty(),
        "clientId": cfg.spotify_client_id,
    })
}

#[tauri::command]
pub async fn spotify_save_and_test(state: State<'_, AppState>, payload: Value) -> Result<Value, String> {
    let id = payload.get("clientId").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
    let secret = payload.get("clientSecret").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
    if id.is_empty() || secret.is_empty() {
        return Ok(json!({ "ok": false, "error": "Enter both Spotify Client ID and Client Secret." }));
    }
    {
        let mut cache = state.spotify_token.write().await;
        cache.token.clear();
        cache.expires_at_ms = 0;
    }
    match get_spotify_app_token(&state, &id, &secret).await {
        Ok(_) => {
            write_config(&json!({ "spotifyClientId": id, "spotifyClientSecret": secret }));
            Ok(json!({ "ok": true }))
        }
        Err(e) => Ok(json!({ "ok": false, "error": e })),
    }
}

#[tauri::command]
pub async fn spotify_search(state: State<'_, AppState>, query: String, kind: String) -> Result<Value, String> {
    let cfg = read_config();
    if cfg.spotify_client_id.is_empty() || cfg.spotify_client_secret.is_empty() {
        return Ok(json!({ "ok": false, "needsConfig": true }));
    }
    let token = match get_spotify_app_token(&state, &cfg.spotify_client_id, &cfg.spotify_client_secret).await {
        Ok(t) => t,
        Err(e) => return Ok(json!({ "ok": false, "error": e })),
    };
    let mut url = Url::parse("https://api.spotify.com/v1/search").map_err(|e| e.to_string())?;
    let search_type = if kind.is_empty() { "track,artist" } else { kind.as_str() };
    url.query_pairs_mut()
        .append_pair("q", &query)
        .append_pair("type", search_type)
        .append_pair("limit", "10");
    match state
        .http
        .get(url.as_str())
        .bearer_auth(token)
        .timeout(Duration::from_secs(8))
        .send()
        .await
    {
        Ok(resp) => {
            let ok = resp.status().is_success();
            let data: Value = resp.json().await.unwrap_or_else(|_| json!({}));
            if !ok {
                let msg = data
                    .get("error")
                    .and_then(|e| e.get("message"))
                    .and_then(|m| m.as_str())
                    .unwrap_or("Spotify search failed");
                return Ok(json!({ "ok": false, "error": msg }));
            }
            Ok(json!({ "ok": true, "data": data }))
        }
        Err(e) => Ok(json!({ "ok": false, "error": e.to_string() })),
    }
}

fn is_indic(ch: char) -> bool {
    matches!(ch as u32, 0x0900..=0x097F | 0x0A00..=0x0A7F)
}

fn gurmukhi_digit(ch: char) -> Option<&'static str> {
    match ch {
        '\u{0A66}' => Some("0"), '\u{0A67}' => Some("1"), '\u{0A68}' => Some("2"),
        '\u{0A69}' => Some("3"), '\u{0A6A}' => Some("4"), '\u{0A6B}' => Some("5"),
        '\u{0A6C}' => Some("6"), '\u{0A6D}' => Some("7"), '\u{0A6E}' => Some("8"),
        '\u{0A6F}' => Some("9"), _ => None,
    }
}

fn dev_digit(ch: char) -> Option<&'static str> {
    match ch {
        '\u{0966}' => Some("0"), '\u{0967}' => Some("1"), '\u{0968}' => Some("2"),
        '\u{0969}' => Some("3"), '\u{096A}' => Some("4"), '\u{096B}' => Some("5"),
        '\u{096C}' => Some("6"), '\u{096D}' => Some("7"), '\u{096E}' => Some("8"),
        '\u{096F}' => Some("9"), _ => None,
    }
}

fn vowel_map(ch: char) -> Option<&'static str> {
    match ch {
        '\u{0A05}' | '\u{0905}' => Some("a"),
        '\u{0A06}' | '\u{0906}' => Some("aa"),
        '\u{0A07}' | '\u{0907}' => Some("i"),
        '\u{0A08}' | '\u{0908}' => Some("ee"),
        '\u{0A09}' | '\u{0909}' => Some("u"),
        '\u{0A0A}' | '\u{090A}' => Some("oo"),
        '\u{090B}' => Some("ri"),
        '\u{0A0F}' | '\u{090F}' => Some("e"),
        '\u{0A10}' | '\u{0910}' => Some("ai"),
        '\u{0A13}' | '\u{0913}' => Some("o"),
        '\u{0A14}' | '\u{0914}' => Some("au"),
        '\u{0A72}' => Some("i"),
        '\u{0A73}' => Some("u"),
        _ => None,
    }
}

fn consonant_map(ch: char) -> Option<&'static str> {
    match ch {
        '\u{0A15}' | '\u{0915}' => Some("k"),
        '\u{0A16}' | '\u{0916}' | '\u{0A59}' | '\u{0959}' => Some("kh"),
        '\u{0A17}' | '\u{0917}' | '\u{0A5A}' | '\u{095A}' => Some("g"),
        '\u{0A18}' | '\u{0918}' => Some("gh"),
        '\u{0A19}' | '\u{0919}' => Some("ng"),
        '\u{0A1A}' | '\u{091A}' => Some("ch"),
        '\u{0A1B}' | '\u{091B}' => Some("chh"),
        '\u{0A1C}' | '\u{091C}' => Some("j"),
        '\u{0A1D}' | '\u{091D}' => Some("jh"),
        '\u{0A1E}' | '\u{091E}' => Some("ny"),
        '\u{0A1F}' | '\u{091F}' | '\u{0A24}' | '\u{0924}' => Some("t"),
        '\u{0A20}' | '\u{0920}' | '\u{0A25}' | '\u{0925}' => Some("th"),
        '\u{0A21}' | '\u{0921}' | '\u{0A26}' | '\u{0926}' => Some("d"),
        '\u{0A22}' | '\u{0922}' | '\u{0A27}' | '\u{0927}' => Some("dh"),
        '\u{0A23}' | '\u{0923}' | '\u{0A28}' | '\u{0928}' => Some("n"),
        '\u{0A2A}' | '\u{092A}' => Some("p"),
        '\u{0A2B}' | '\u{092B}' => Some("ph"),
        '\u{0A2C}' | '\u{092C}' => Some("b"),
        '\u{0A2D}' | '\u{092D}' => Some("bh"),
        '\u{0A2E}' | '\u{092E}' => Some("m"),
        '\u{0A2F}' | '\u{092F}' => Some("y"),
        '\u{0A30}' | '\u{0930}' | '\u{0A5C}' | '\u{095C}' => Some("r"),
        '\u{0A32}' | '\u{0932}' | '\u{0A33}' => Some("l"),
        '\u{0A35}' | '\u{0935}' => Some("v"),
        '\u{0A36}' | '\u{0936}' | '\u{0937}' => Some("sh"),
        '\u{0A38}' | '\u{0938}' => Some("s"),
        '\u{0A39}' | '\u{0939}' => Some("h"),
        '\u{0958}' => Some("q"),
        '\u{0A5B}' | '\u{095B}' => Some("z"),
        '\u{095D}' => Some("rh"),
        '\u{0A5E}' | '\u{095E}' => Some("f"),
        _ => None,
    }
}

fn matra_map(ch: char) -> Option<&'static str> {
    match ch {
        '\u{0A3E}' | '\u{093E}' => Some("aa"),
        '\u{0A3F}' | '\u{093F}' => Some("i"),
        '\u{0A40}' | '\u{0940}' => Some("ee"),
        '\u{0A41}' | '\u{0941}' => Some("u"),
        '\u{0A42}' | '\u{0942}' => Some("oo"),
        '\u{0943}' => Some("ri"),
        '\u{0A47}' | '\u{0947}' => Some("e"),
        '\u{0A48}' | '\u{0948}' => Some("ai"),
        '\u{0A4B}' | '\u{094B}' => Some("o"),
        '\u{0A4C}' | '\u{094C}' => Some("au"),
        _ => None,
    }
}

pub fn phonetic_romanize(text: &str) -> String {
    if text.is_empty() {
        return String::new();
    }
    let normalized = text
        .replace("\u{0A38}\u{0A3C}", "\u{0A36}")
        .replace("\u{0A16}\u{0A3C}", "\u{0A59}")
        .replace("\u{0A17}\u{0A3C}", "\u{0A5A}")
        .replace("\u{0A1C}\u{0A3C}", "\u{0A5B}")
        .replace("\u{0A2B}\u{0A3C}", "\u{0A5E}")
        .replace("\u{0A32}\u{0A3C}", "\u{0A33}")
        .replace("\u{0915}\u{093C}", "\u{0958}")
        .replace("\u{0916}\u{093C}", "\u{0959}")
        .replace("\u{0917}\u{093C}", "\u{095A}")
        .replace("\u{091C}\u{093C}", "\u{095B}")
        .replace("\u{0921}\u{093C}", "\u{095C}")
        .replace("\u{0922}\u{093C}", "\u{095D}")
        .replace("\u{092B}\u{093C}", "\u{095E}");

    let chars: Vec<char> = normalized.chars().collect();
    let mut out = String::with_capacity(text.len());
    let mut geminate = false;
    let mut i = 0;

    while i < chars.len() {
        let ch = chars[i];
        let next = chars.get(i + 1).copied().unwrap_or('\0');
        if ch == '\u{0A71}' {
            geminate = true;
            i += 1;
            continue;
        }
        if let Some(d) = gurmukhi_digit(ch).or_else(|| dev_digit(ch)) {
            out.push_str(d);
            i += 1;
            continue;
        }
        if matches!(ch, '\u{0A02}' | '\u{0A70}' | '\u{0A01}' | '\u{0902}' | '\u{0901}') {
            out.push('n');
            i += 1;
            continue;
        }
        if ch == '\u{0903}' {
            out.push('h');
            i += 1;
            continue;
        }
        if matches!(ch, '\u{0A4D}' | '\u{094D}' | '\u{0A3C}' | '\u{093C}') {
            i += 1;
            continue;
        }
        if let Some(v) = vowel_map(ch) {
            out.push_str(v);
            i += 1;
            continue;
        }
        if let Some(cons) = consonant_map(ch) {
            if geminate {
                if let Some(first) = cons.chars().next() {
                    out.push(first);
                }
                geminate = false;
            }
            out.push_str(cons);
            if let Some(matra) = matra_map(next) {
                out.push_str(matra);
                i += 2;
                continue;
            } else if next == '\u{0A4D}' || next == '\u{094D}' {
                i += 2;
                continue;
            } else {
                let after2 = chars.get(i + 2).copied().unwrap_or('\0');
                if is_indic(next) || (next == '\u{0A71}' && is_indic(after2)) {
                    out.push('a');
                }
            }
            i += 1;
            continue;
        }
        if let Some(matra) = matra_map(ch) {
            out.push_str(matra);
            i += 1;
            continue;
        }
        geminate = false;
        out.push(ch);
        i += 1;
    }
    out
}

fn needs_gemini_romanize(s: &str) -> bool {
    s.chars().any(|c| {
        matches!(
            c as u32,
            0x0600..=0x06FF | 0x0980..=0x0D7F | 0x3040..=0x30FF | 0xAC00..=0xD7AF
        )
    })
}

async fn romanize_lyrics_if_needed(state: &AppState, text: &str) -> String {
    if text.is_empty() {
        return String::new();
    }
    let pre = phonetic_romanize(text);
    if !needs_gemini_romanize(&pre) {
        return pre;
    }
    let key = read_config().melo_api_key;
    if key.is_empty() {
        return pre;
    }
    let mut url = match Url::parse("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent") {
        Ok(u) => u,
        Err(_) => return pre,
    };
    url.query_pairs_mut().append_pair("key", &key);
    let body = json!({
        "contents": [{
            "role": "user",
            "parts": [{
                "text": format!("Transliterate (romanize) these song lyrics into English/Latin letters ONLY (do NOT translate the meaning—keep the original Punjabi/Hindi/etc. words written in English letters). Keep EVERY [mm:ss.xx] timestamp and line break exact:\n\n{}", pre)
            }]
        }],
        "generationConfig": { "temperature": 0.1, "maxOutputTokens": 2500 }
    });
    if let Ok(resp) = state
        .http
        .post(url.as_str())
        .json(&body)
        .timeout(Duration::from_millis(4500))
        .send()
        .await
    {
        if resp.status().is_success() {
            if let Ok(data) = resp.json::<Value>().await {
                if let Some(out) = data
                    .pointer("/candidates/0/content/parts/0/text")
                    .and_then(|v| v.as_str())
                    .map(|s| s.trim())
                    .filter(|s| !s.is_empty())
                {
                    return out.to_string();
                }
            }
        }
    }
    pre
}

async fn cache_track_offline_inner(state: &AppState, track: Value) -> Value {
    let title = track.get("title").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
    if title.is_empty() {
        return json!({ "ok": false });
    }
    let artist = track.get("artist").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let cover = track.get("cover").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let q = format!("{} {}", title, clean_primary_artist(&artist)).trim().to_string();
    let key = track_offline_key(&title, &artist);

    {
        let mut inflight = state.offline_in_flight.lock().await;
        if inflight.contains(&key) {
            return json!({ "ok": true, "pending": true });
        }
        inflight.insert(key.clone());
    }

    let result = (|| async {
        let dir = offline_dir();
        let mut idx = read_offline_index();
        let mut existing = idx.get(&key).cloned().unwrap_or_else(|| json!({}));
        let mut audio_path = existing.get("audioPath").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let mut cover_path = existing.get("coverPath").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let mut stream_url = track.get("streamUrl").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let mut duration_ms = track
            .get("durationMs")
            .and_then(|v| v.as_u64())
            .or_else(|| existing.get("durationMs").and_then(|v| v.as_u64()))
            .unwrap_or(0);

        if audio_path.is_empty() || !std::path::Path::new(&audio_path).exists() {
            if !stream_url.starts_with("http://") && !stream_url.starts_with("https://")
                || stream_url.starts_with("http://revify-media.localhost")
            {
                if let Ok(mut u) = Url::parse("https://jiosaavn-api-privatecvc2.vercel.app/search/songs") {
                    u.query_pairs_mut().append_pair("query", &q);
                    if let Ok(resp) = state.http.get(u.as_str()).timeout(Duration::from_secs(6)).send().await {
                        if let Ok(d) = resp.json::<Value>().await {
                            if let Some(pick) = d.pointer("/data/results/0") {
                                if let Some(link) = pick
                                    .get("downloadUrl")
                                    .and_then(|v| v.as_array())
                                    .and_then(|arr| arr.last())
                                    .and_then(|x| x.get("link"))
                                    .and_then(|v| v.as_str())
                                {
                                    stream_url = link.to_string();
                                }
                                if duration_ms == 0 {
                                    duration_ms = pick
                                        .get("duration")
                                        .and_then(|v| v.as_u64().or_else(|| v.as_str().and_then(|s| s.parse().ok())))
                                        .unwrap_or(0)
                                        * 1000;
                                }
                            }
                        }
                    }
                }
            }

            if (stream_url.starts_with("http://") || stream_url.starts_with("https://"))
                && !stream_url.starts_with("http://revify-media.localhost")
            {
                if let Ok(resp) = state.http.get(&stream_url).timeout(Duration::from_secs(30)).send().await {
                    if resp.status().is_success() {
                        if let Ok(bytes) = resp.bytes().await {
                            if bytes.len() > 10_240 {
                                let target = dir.join(format!("{}.m4a", key));
                                if fs::write(&target, &bytes).is_ok() {
                                    audio_path = target.to_string_lossy().to_string();
                                }
                            }
                        }
                    }
                }
            }
        }

        if (cover_path.is_empty() || !std::path::Path::new(&cover_path).exists())
            && cover.starts_with("http")
            && !cover.starts_with("http://revify-media.localhost")
        {
            if let Ok(resp) = state.http.get(&cover).timeout(Duration::from_secs(8)).send().await {
                if resp.status().is_success() {
                    if let Ok(bytes) = resp.bytes().await {
                        if bytes.len() > 512 {
                            let target = dir.join(format!("{}.jpg", key));
                            if fs::write(&target, &bytes).is_ok() {
                                cover_path = target.to_string_lossy().to_string();
                            }
                        }
                    }
                }
            }
        }

        let has_lyrics = !existing.get("syncedLyrics").and_then(|v| v.as_str()).unwrap_or("").is_empty()
            || !existing.get("plainLyrics").and_then(|v| v.as_str()).unwrap_or("").is_empty();
        if !has_lyrics {
            if let Ok(mut u) = Url::parse("https://lrclib.net/api/search") {
                u.query_pairs_mut().append_pair("q", &q);
                if let Ok(resp) = state
                    .http
                    .get(u.as_str())
                    .header("User-Agent", "RevifyApp/1.0")
                    .timeout(Duration::from_secs(4))
                    .send()
                    .await
                {
                    if let Ok(list) = resp.json::<Value>().await {
                        if let Some(arr) = list.as_array() {
                            let hit = arr
                                .iter()
                                .find(|x| !x.get("syncedLyrics").and_then(|v| v.as_str()).unwrap_or("").is_empty())
                                .or_else(|| arr.first());
                            if let Some(h) = hit {
                                let synced = h.get("syncedLyrics").and_then(|v| v.as_str()).unwrap_or("");
                                let plain = h.get("plainLyrics").and_then(|v| v.as_str()).unwrap_or("");
                                if let Some(obj) = existing.as_object_mut() {
                                    if !synced.is_empty() {
                                        obj.insert("syncedLyrics".to_string(), Value::String(romanize_lyrics_if_needed(state, synced).await));
                                        obj.insert("plainLyrics".to_string(), Value::String(String::new()));
                                    } else if !plain.is_empty() {
                                        obj.insert("syncedLyrics".to_string(), Value::String(String::new()));
                                        obj.insert("plainLyrics".to_string(), Value::String(romanize_lyrics_if_needed(state, plain).await));
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        let id = track
            .get("id")
            .and_then(|v| v.as_str())
            .or_else(|| existing.get("id").and_then(|v| v.as_str()))
            .map(|s| s.to_string())
            .unwrap_or_else(|| format!("offline_{}", key));

        let mut merged = existing.as_object().cloned().unwrap_or_default();
        merged.insert("key".to_string(), Value::String(key.clone()));
        merged.insert("id".to_string(), Value::String(id));
        merged.insert("title".to_string(), Value::String(title));
        merged.insert("artist".to_string(), Value::String(artist));
        merged.insert("durationMs".to_string(), json!(duration_ms));
        merged.insert("audioPath".to_string(), Value::String(audio_path.clone()));
        merged.insert("coverPath".to_string(), Value::String(cover_path));
        merged.insert("cachedAt".to_string(), json!(now_ms()));

        if let Some(idx_obj) = idx.as_object_mut() {
            idx_obj.insert(key.clone(), Value::Object(merged));
        }
        write_offline_index(&idx);

        let ok = !audio_path.is_empty() && std::path::Path::new(&audio_path).exists();
        json!({ "ok": ok, "audioPath": if ok { offline_media_url(&audio_path) } else { String::new() } })
    })()
    .await;

    state.offline_in_flight.lock().await.remove(&key);
    result
}

#[tauri::command]
pub async fn music_get_lyrics(state: State<'_, AppState>, title: String, artist: String) -> Result<Value, String> {
    let q = format!("{} {}", title, clean_primary_artist(&artist)).trim().to_string();
    if q.is_empty() {
        return Ok(json!({ "ok": false }));
    }

    let off_key = track_offline_key(&title, &artist);
    let off_idx = read_offline_index();
    if let Some(hit) = off_idx.get(&off_key) {
        let synced = hit.get("syncedLyrics").and_then(|v| v.as_str()).unwrap_or("");
        let plain = hit.get("plainLyrics").and_then(|v| v.as_str()).unwrap_or("");
        if !synced.is_empty() || !plain.is_empty() {
            return Ok(json!({ "ok": true, "syncedLyrics": synced, "plainLyrics": plain, "offline": true }));
        }
    }

    if let Some(cached) = state.lyrics_cache.read().await.get(&q).cloned() {
        return Ok(cached);
    }

    let mut url = Url::parse("https://lrclib.net/api/search").map_err(|e| e.to_string())?;
    url.query_pairs_mut().append_pair("q", &q);
    match state
        .http
        .get(url.as_str())
        .header("User-Agent", "RevifyApp/1.0")
        .timeout(Duration::from_millis(4500))
        .send()
        .await
    {
        Ok(resp) => {
            let list: Value = resp.json().await.unwrap_or_else(|_| json!([]));
            let hit = list.as_array().and_then(|arr| {
                arr.iter()
                    .find(|x| !x.get("syncedLyrics").and_then(|v| v.as_str()).unwrap_or("").is_empty())
                    .or_else(|| arr.first())
            });
            let mut synced = hit.and_then(|h| h.get("syncedLyrics")).and_then(|v| v.as_str()).unwrap_or("").to_string();
            let mut plain = hit.and_then(|h| h.get("plainLyrics")).and_then(|v| v.as_str()).unwrap_or("").to_string();
            if !synced.is_empty() {
                synced = romanize_lyrics_if_needed(&state, &synced).await;
            } else if !plain.is_empty() {
                plain = romanize_lyrics_if_needed(&state, &plain).await;
            }
            let res = json!({ "ok": hit.is_some(), "syncedLyrics": synced, "plainLyrics": plain });
            state.lyrics_cache.write().await.insert(q, res.clone());
            if hit.is_some() && (!synced.is_empty() || !plain.is_empty()) {
                let mut idx = read_offline_index();
                let mut entry = idx
                    .get(&off_key)
                    .and_then(|v| v.as_object())
                    .cloned()
                    .unwrap_or_else(|| {
                        let mut m = serde_json::Map::new();
                        m.insert("key".to_string(), Value::String(off_key.clone()));
                        m.insert("title".to_string(), Value::String(title));
                        m.insert("artist".to_string(), Value::String(artist));
                        m
                    });
                entry.insert("syncedLyrics".to_string(), Value::String(synced));
                entry.insert("plainLyrics".to_string(), Value::String(plain));
                if let Some(obj) = idx.as_object_mut() {
                    obj.insert(off_key, Value::Object(entry));
                }
                write_offline_index(&idx);
            }
            Ok(res)
        }
        Err(_) => Ok(json!({ "ok": false, "syncedLyrics": "", "plainLyrics": "" })),
    }
}

#[tauri::command]
pub async fn music_resolve_stream(state: State<'_, AppState>, payload: ResolveStreamPayload) -> Result<Value, String> {
    let q = format!("{} {}", payload.title, clean_primary_artist(&payload.artist)).trim().to_string();
    if q.is_empty() {
        return Ok(json!({ "ok": false, "url": Value::Null }));
    }

    let off_key = track_offline_key(&payload.title, &payload.artist);
    if let Some(entry) = read_offline_index().get(&off_key).cloned() {
        let ap = entry.get("audioPath").and_then(|v| v.as_str()).unwrap_or("");
        if !ap.is_empty() && std::path::Path::new(ap).exists() {
            let cp = entry.get("coverPath").and_then(|v| v.as_str()).unwrap_or("");
            let cover_url = if !cp.is_empty() && std::path::Path::new(cp).exists() {
                offline_media_url(cp)
            } else {
                String::new()
            };
            let dur = entry.get("durationMs").and_then(|v| v.as_u64()).unwrap_or(payload.duration_ms);
            return Ok(json!({
                "ok": true,
                "url": offline_media_url(ap),
                "coverUrl": cover_url,
                "durationMs": dur,
                "offline": true,
            }));
        }
    }

    if let Some((cached_url, cached_dur)) = state.stream_cache.read().await.get(&q).cloned() {
        let bg_state = state.inner().clone();
        let bg_track = json!({
            "title": payload.title,
            "artist": payload.artist,
            "cover": payload.cover,
            "streamUrl": cached_url,
            "durationMs": cached_dur,
        });
        tokio::spawn(async move {
            let _ = cache_track_offline_inner(&bg_state, bg_track).await;
        });
        return Ok(json!({ "ok": true, "url": cached_url, "durationMs": cached_dur }));
    }

    let mut url = Url::parse("https://jiosaavn-api-privatecvc2.vercel.app/search/songs").map_err(|e| e.to_string())?;
    url.query_pairs_mut().append_pair("query", &q);
    if let Ok(resp) = state.http.get(url.as_str()).timeout(Duration::from_secs(6)).send().await {
        if let Ok(d) = resp.json::<Value>().await {
            if let Some(pick) = d.pointer("/data/results/0") {
                if let Some(link) = pick
                    .get("downloadUrl")
                    .and_then(|v| v.as_array())
                    .and_then(|arr| arr.last())
                    .and_then(|x| x.get("link"))
                    .and_then(|v| v.as_str())
                {
                    let duration_ms = pick
                        .get("duration")
                        .and_then(|v| v.as_u64().or_else(|| v.as_str().and_then(|s| s.parse().ok())))
                        .unwrap_or(0)
                        * 1000;
                    state.stream_cache.write().await.insert(q, (link.to_string(), duration_ms));
                    let bg_state = state.inner().clone();
                    let bg_track = json!({
                        "title": payload.title,
                        "artist": payload.artist,
                        "cover": payload.cover,
                        "streamUrl": link,
                        "durationMs": duration_ms,
                    });
                    tokio::spawn(async move {
                        let _ = cache_track_offline_inner(&bg_state, bg_track).await;
                    });
                    return Ok(json!({ "ok": true, "url": link, "durationMs": duration_ms }));
                }
            }
        }
    }

    Ok(json!({ "ok": false, "url": Value::Null }))
}

#[tauri::command]
pub async fn music_cache_track(state: State<'_, AppState>, track: Value) -> Result<Value, String> {
    Ok(cache_track_offline_inner(&state, track).await)
}

#[tauri::command]
pub fn music_get_offline_tracks() -> Value {
    let idx = read_offline_index();
    let mut items: Vec<Value> = idx
        .as_object()
        .map(|m| m.values().cloned().collect::<Vec<_>>())
        .unwrap_or_default()
        .into_iter()
        .filter(|e| {
            let ap = e.get("audioPath").and_then(|v| v.as_str()).unwrap_or("");
            !ap.is_empty() && std::path::Path::new(ap).exists()
        })
        .collect();
    items.sort_by(|a, b| {
        let ba = a.get("cachedAt").and_then(|v| v.as_u64()).unwrap_or(0);
        let bb = b.get("cachedAt").and_then(|v| v.as_u64()).unwrap_or(0);
        bb.cmp(&ba)
    });
    let tracks: Vec<Value> = items
        .into_iter()
        .map(|e| {
            let key = e.get("key").and_then(|v| v.as_str()).unwrap_or("");
            let ap = e.get("audioPath").and_then(|v| v.as_str()).unwrap_or("");
            let cp = e.get("coverPath").and_then(|v| v.as_str()).unwrap_or("");
            let cover = if !cp.is_empty() && std::path::Path::new(cp).exists() {
                offline_media_url(cp)
            } else {
                String::new()
            };
            json!({
                "id": e.get("id").and_then(|v| v.as_str()).unwrap_or(&format!("offline_{}", key)),
                "title": e.get("title").and_then(|v| v.as_str()).unwrap_or(""),
                "artist": e.get("artist").and_then(|v| v.as_str()).unwrap_or(""),
                "cover": cover,
                "durationMs": e.get("durationMs").and_then(|v| v.as_u64()).unwrap_or(0),
                "streamUrl": offline_media_url(ap),
                "offline": true,
            })
        })
        .collect();
    json!({ "ok": true, "tracks": tracks })
}

#[tauri::command]
pub fn music_delete_offline_track(title: String, artist: String) -> Value {
    let key = track_offline_key(&title, &artist);
    let mut idx = read_offline_index();
    if let Some(obj) = idx.as_object_mut() {
        if let Some(entry) = obj.remove(&key) {
            if let Some(ap) = entry.get("audioPath").and_then(|v| v.as_str()) {
                let _ = fs::remove_file(ap);
            }
            if let Some(cp) = entry.get("coverPath").and_then(|v| v.as_str()) {
                let _ = fs::remove_file(cp);
            }
            write_offline_index(&idx);
        }
    }
    json!({ "ok": true })
}

fn offline_search_matches(query: &str, limit: usize) -> Vec<Value> {
    let ql = query.to_lowercase();
    let idx = read_offline_index();
    idx.as_object()
        .map(|m| m.values().cloned().collect::<Vec<_>>())
        .unwrap_or_default()
        .into_iter()
        .filter(|item| {
            let ap = item.get("audioPath").and_then(|v| v.as_str()).unwrap_or("");
            let title = item.get("title").and_then(|v| v.as_str()).unwrap_or("");
            let artist = item.get("artist").and_then(|v| v.as_str()).unwrap_or("");
            !ap.is_empty()
                && std::path::Path::new(ap).exists()
                && format!("{} {}", title, artist).to_lowercase().contains(&ql)
        })
        .take(limit)
        .map(|item| {
            let key = item.get("key").and_then(|v| v.as_str()).unwrap_or("");
            let ap = item.get("audioPath").and_then(|v| v.as_str()).unwrap_or("");
            let cp = item.get("coverPath").and_then(|v| v.as_str()).unwrap_or("");
            let cover = if !cp.is_empty() && std::path::Path::new(cp).exists() {
                offline_media_url(cp)
            } else {
                String::new()
            };
            json!({
                "id": item.get("id").and_then(|v| v.as_str()).unwrap_or(&format!("offline_{}", key)),
                "title": item.get("title").and_then(|v| v.as_str()).unwrap_or(""),
                "artist": item.get("artist").and_then(|v| v.as_str()).unwrap_or(""),
                "cover": cover,
                "durationMs": item.get("durationMs").and_then(|v| v.as_u64()).unwrap_or(0),
                "streamUrl": offline_media_url(ap),
                "offline": true,
            })
        })
        .collect()
}

#[tauri::command]
pub async fn music_search_artists(state: State<'_, AppState>, query: String) -> Result<Value, String> {
    let q = query.trim();
    if q.is_empty() {
        return Ok(json!({ "ok": true, "artists": [] }));
    }

    if let Ok(mut u) = Url::parse("https://jiosaavn-api-privatecvc2.vercel.app/search/artists") {
        u.query_pairs_mut().append_pair("query", q);
        if let Ok(resp) = state.http.get(u.as_str()).timeout(Duration::from_secs(4)).send().await {
            if let Ok(d) = resp.json::<Value>().await {
                let artists: Vec<Value> = d
                    .pointer("/data/results")
                    .and_then(|v| v.as_array())
                    .map(|arr| {
                        arr.iter()
                            .take(12)
                            .map(|a| {
                                let name = decode_html(a.get("name").and_then(|v| v.as_str()).unwrap_or(""));
                                let img = a
                                    .get("image")
                                    .and_then(|v| v.as_array())
                                    .and_then(|arr| arr.last())
                                    .and_then(|x| x.get("link"))
                                    .and_then(|v| v.as_str())
                                    .unwrap_or("");
                                json!({ "name": name, "img": img })
                            })
                            .collect()
                    })
                    .unwrap_or_default();
                if !artists.is_empty() {
                    return Ok(json!({ "ok": true, "artists": artists }));
                }
            }
        }
    }

    if let Ok(mut u) = Url::parse("https://itunes.apple.com/search") {
        u.query_pairs_mut()
            .append_pair("term", q)
            .append_pair("entity", "musicArtist")
            .append_pair("limit", "10");
        if let Ok(resp) = state.http.get(u.as_str()).timeout(Duration::from_secs(4)).send().await {
            if let Ok(d) = resp.json::<Value>().await {
                let artists: Vec<Value> = d
                    .get("results")
                    .and_then(|v| v.as_array())
                    .map(|arr| {
                        arr.iter()
                            .map(|a| json!({ "name": a.get("artistName").and_then(|v| v.as_str()).unwrap_or(""), "img": "" }))
                            .collect()
                    })
                    .unwrap_or_default();
                return Ok(json!({ "ok": true, "artists": artists }));
            }
        }
    }

    Ok(json!({ "ok": false, "artists": [] }))
}

#[tauri::command]
pub async fn music_search_songs(state: State<'_, AppState>, query: String) -> Result<Value, String> {
    let q = query.trim();
    if q.is_empty() {
        return Ok(json!({ "ok": true, "tracks": [] }));
    }

    if let Ok(mut u) = Url::parse("https://jiosaavn-api-privatecvc2.vercel.app/search/songs") {
        u.query_pairs_mut().append_pair("query", q);
        if let Ok(resp) = state.http.get(u.as_str()).timeout(Duration::from_secs(4)).send().await {
            if let Ok(d) = resp.json::<Value>().await {
                let tracks: Vec<Value> = d
                    .pointer("/data/results")
                    .and_then(|v| v.as_array())
                    .map(|arr| {
                        arr.iter()
                            .take(10)
                            .map(|r| {
                                let id = format!("saavn_{}", r.get("id").and_then(|v| v.as_str()).unwrap_or(""));
                                let title = decode_html(r.get("name").and_then(|v| v.as_str()).unwrap_or(""));
                                let artist = decode_html(r.get("primaryArtists").and_then(|v| v.as_str()).unwrap_or(""));
                                let cover = r
                                    .get("image")
                                    .and_then(|v| v.as_array())
                                    .and_then(|a| a.last())
                                    .and_then(|x| x.get("link"))
                                    .and_then(|v| v.as_str())
                                    .unwrap_or("");
                                let dur = r
                                    .get("duration")
                                    .and_then(|v| v.as_u64().or_else(|| v.as_str().and_then(|s| s.parse().ok())))
                                    .unwrap_or(0)
                                    * 1000;
                                let stream = r
                                    .get("downloadUrl")
                                    .and_then(|v| v.as_array())
                                    .and_then(|a| a.last())
                                    .and_then(|x| x.get("link"))
                                    .and_then(|v| v.as_str())
                                    .unwrap_or("");
                                json!({
                                    "id": id,
                                    "title": title,
                                    "artist": artist,
                                    "cover": cover,
                                    "durationMs": dur,
                                    "streamUrl": stream,
                                })
                            })
                            .collect()
                    })
                    .unwrap_or_default();
                if !tracks.is_empty() {
                    return Ok(json!({ "ok": true, "tracks": tracks }));
                }
            }
        }
    }

    if let Ok(mut u) = Url::parse("https://itunes.apple.com/search") {
        u.query_pairs_mut()
            .append_pair("term", q)
            .append_pair("entity", "song")
            .append_pair("limit", "10");
        match state.http.get(u.as_str()).timeout(Duration::from_secs(4)).send().await {
            Ok(resp) => {
                if let Ok(data) = resp.json::<Value>().await {
                    let tracks: Vec<Value> = data
                        .get("results")
                        .and_then(|v| v.as_array())
                        .map(|arr| {
                            arr.iter()
                                .map(|r| {
                                    let id = r.get("trackId").map(|v| v.to_string()).unwrap_or_default();
                                    let cover = r
                                        .get("artworkUrl100")
                                        .and_then(|v| v.as_str())
                                        .unwrap_or("")
                                        .replace("100x100bb", "400x400bb");
                                    json!({
                                        "id": id,
                                        "title": r.get("trackName").and_then(|v| v.as_str()).unwrap_or(""),
                                        "artist": r.get("artistName").and_then(|v| v.as_str()).unwrap_or(""),
                                        "cover": cover,
                                        "durationMs": r.get("trackTimeMillis").and_then(|v| v.as_u64()).unwrap_or(0),
                                        "previewUrl": r.get("previewUrl").and_then(|v| v.as_str()).unwrap_or(""),
                                    })
                                })
                                .collect()
                        })
                        .unwrap_or_default();
                    return Ok(json!({ "ok": true, "tracks": tracks }));
                }
            }
            Err(e) => {
                let offline = offline_search_matches(q, 10);
                if !offline.is_empty() {
                    return Ok(json!({ "ok": true, "tracks": offline, "offline": true }));
                }
                return Ok(json!({ "ok": false, "tracks": [], "error": e.to_string() }));
            }
        }
    }

    let offline = offline_search_matches(q, 10);
    if !offline.is_empty() {
        return Ok(json!({ "ok": true, "tracks": offline, "offline": true }));
    }
    Ok(json!({ "ok": false, "tracks": [] }))
}

#[tauri::command]
pub async fn music_artist_albums(state: State<'_, AppState>, artist_name: String) -> Result<Value, String> {
    let name = artist_name.trim();
    if name.is_empty() {
        return Ok(json!({ "ok": false, "albums": [] }));
    }
    let cfg = read_config();
    if !cfg.spotify_client_id.is_empty() && !cfg.spotify_client_secret.is_empty() {
        if let Ok(token) = get_spotify_app_token(&state, &cfg.spotify_client_id, &cfg.spotify_client_secret).await {
            if let Ok(mut u) = Url::parse("https://api.spotify.com/v1/search") {
                u.query_pairs_mut()
                    .append_pair("q", &format!("artist:\"{}\"", name))
                    .append_pair("type", "album")
                    .append_pair("market", "IN")
                    .append_pair("limit", "6");
                if let Ok(r) = state.http.get(u.as_str()).bearer_auth(token).timeout(Duration::from_secs(6)).send().await {
                    if r.status().is_success() {
                        if let Ok(d) = r.json::<Value>().await {
                            let albums: Vec<Value> = d
                                .pointer("/albums/items")
                                .and_then(|v| v.as_array())
                                .map(|arr| {
                                    arr.iter()
                                        .map(|a| {
                                            let artists = a
                                                .get("artists")
                                                .and_then(|v| v.as_array())
                                                .map(|ar| {
                                                    ar.iter()
                                                        .filter_map(|x| x.get("name").and_then(|n| n.as_str()))
                                                        .collect::<Vec<_>>()
                                                        .join(", ")
                                                })
                                                .unwrap_or_default();
                                            let cover = a
                                                .pointer("/images/1/url")
                                                .or_else(|| a.pointer("/images/0/url"))
                                                .and_then(|v| v.as_str())
                                                .unwrap_or("");
                                            json!({
                                                "id": a.get("id").and_then(|v| v.as_str()).unwrap_or(""),
                                                "title": a.get("name").and_then(|v| v.as_str()).unwrap_or(""),
                                                "artist": artists,
                                                "cover": cover,
                                            })
                                        })
                                        .collect()
                                })
                                .unwrap_or_default();
                            if !albums.is_empty() {
                                return Ok(json!({ "ok": true, "albums": albums }));
                            }
                        }
                    }
                }
            }
        }
    }

    let mut url = Url::parse("https://itunes.apple.com/search").map_err(|e| e.to_string())?;
    url.query_pairs_mut()
        .append_pair("term", name)
        .append_pair("entity", "album")
        .append_pair("limit", "6");
    match state.http.get(url.as_str()).timeout(Duration::from_secs(6)).send().await {
        Ok(resp) => {
            let d: Value = resp.json().await.unwrap_or_else(|_| json!({}));
            let albums: Vec<Value> = d
                .get("results")
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter(|r| {
                            r.get("collectionName").and_then(|v| v.as_str()).is_some()
                                && r.get("artistName").and_then(|v| v.as_str()).is_some()
                        })
                        .map(|r| {
                            let cover = r
                                .get("artworkUrl100")
                                .and_then(|v| v.as_str())
                                .unwrap_or("")
                                .replace("100x100bb", "400x400bb");
                            json!({
                                "id": r.get("collectionId").map(|v| v.to_string()).unwrap_or_default(),
                                "title": r.get("collectionName").and_then(|v| v.as_str()).unwrap_or(""),
                                "artist": r.get("artistName").and_then(|v| v.as_str()).unwrap_or(""),
                                "cover": cover,
                            })
                        })
                        .collect()
                })
                .unwrap_or_default();
            Ok(json!({ "ok": true, "albums": albums }))
        }
        Err(e) => Ok(json!({ "ok": false, "albums": [], "error": e.to_string() })),
    }
}

#[tauri::command]
pub async fn music_artist_tracks(state: State<'_, AppState>, artist_name: String) -> Result<Value, String> {
    let name = artist_name.trim();
    if name.is_empty() {
        return Ok(json!({ "ok": false, "tracks": [] }));
    }
    let cfg = read_config();
    if !cfg.spotify_client_id.is_empty() && !cfg.spotify_client_secret.is_empty() {
        if let Ok(token) = get_spotify_app_token(&state, &cfg.spotify_client_id, &cfg.spotify_client_secret).await {
            if let Ok(mut u) = Url::parse("https://api.spotify.com/v1/search") {
                u.query_pairs_mut()
                    .append_pair("q", &format!("artist:\"{}\"", name))
                    .append_pair("type", "track")
                    .append_pair("market", "IN")
                    .append_pair("limit", "20");
                if let Ok(r) = state.http.get(u.as_str()).bearer_auth(token).timeout(Duration::from_secs(6)).send().await {
                    if r.status().is_success() {
                        if let Ok(d) = r.json::<Value>().await {
                            let tracks: Vec<Value> = d
                                .pointer("/tracks/items")
                                .and_then(|v| v.as_array())
                                .map(|arr| {
                                    arr.iter()
                                        .map(|t| {
                                            let artists = t
                                                .get("artists")
                                                .and_then(|v| v.as_array())
                                                .map(|ar| {
                                                    ar.iter()
                                                        .filter_map(|x| x.get("name").and_then(|n| n.as_str()))
                                                        .collect::<Vec<_>>()
                                                        .join(", ")
                                                })
                                                .unwrap_or_default();
                                            let cover = t
                                                .pointer("/album/images/1/url")
                                                .or_else(|| t.pointer("/album/images/0/url"))
                                                .and_then(|v| v.as_str())
                                                .unwrap_or("");
                                            json!({
                                                "id": t.get("id").and_then(|v| v.as_str()).unwrap_or(""),
                                                "title": t.get("name").and_then(|v| v.as_str()).unwrap_or(""),
                                                "artist": artists,
                                                "cover": cover,
                                                "durationMs": t.get("duration_ms").and_then(|v| v.as_u64()).unwrap_or(0),
                                                "previewUrl": t.get("preview_url").and_then(|v| v.as_str()).unwrap_or(""),
                                            })
                                        })
                                        .collect()
                                })
                                .unwrap_or_default();
                            if !tracks.is_empty() {
                                return Ok(json!({ "ok": true, "tracks": tracks }));
                            }
                        }
                    }
                }
            }
        }
    }

    let mut url = Url::parse("https://itunes.apple.com/search").map_err(|e| e.to_string())?;
    url.query_pairs_mut()
        .append_pair("term", name)
        .append_pair("entity", "song")
        .append_pair("limit", "20");
    match state.http.get(url.as_str()).timeout(Duration::from_secs(4)).send().await {
        Ok(resp) => {
            if let Ok(d) = resp.json::<Value>().await {
                let tracks: Vec<Value> = d
                    .get("results")
                    .and_then(|v| v.as_array())
                    .map(|arr| {
                        arr.iter()
                            .filter(|r| {
                                r.get("trackName").and_then(|v| v.as_str()).is_some()
                                    && r.get("artistName").and_then(|v| v.as_str()).is_some()
                            })
                            .map(|r| {
                                let cover = r
                                    .get("artworkUrl100")
                                    .and_then(|v| v.as_str())
                                    .unwrap_or("")
                                    .replace("100x100bb", "400x400bb");
                                json!({
                                    "id": r.get("trackId").map(|v| v.to_string()).unwrap_or_default(),
                                    "title": r.get("trackName").and_then(|v| v.as_str()).unwrap_or(""),
                                    "artist": r.get("artistName").and_then(|v| v.as_str()).unwrap_or(""),
                                    "cover": cover,
                                    "durationMs": r.get("trackTimeMillis").and_then(|v| v.as_u64()).unwrap_or(0),
                                    "previewUrl": r.get("previewUrl").and_then(|v| v.as_str()).unwrap_or(""),
                                })
                            })
                            .collect()
                    })
                    .unwrap_or_default();
                return Ok(json!({ "ok": true, "tracks": tracks }));
            }
            let offline = offline_search_matches(name, 20);
            if !offline.is_empty() {
                return Ok(json!({ "ok": true, "tracks": offline, "offline": true }));
            }
            Ok(json!({ "ok": false, "tracks": [] }))
        }
        Err(e) => {
            let offline = offline_search_matches(name, 20);
            if !offline.is_empty() {
                return Ok(json!({ "ok": true, "tracks": offline, "offline": true }));
            }
            Ok(json!({ "ok": false, "tracks": [], "error": e.to_string() }))
        }
    }
}

pub async fn resolve_single_track(state: &AppState, query: &str) -> Option<Value> {
    let cfg = read_config();
    if !cfg.spotify_client_id.is_empty() && !cfg.spotify_client_secret.is_empty() {
        if let Ok(token) = get_spotify_app_token(state, &cfg.spotify_client_id, &cfg.spotify_client_secret).await {
            if let Ok(mut u) = Url::parse("https://api.spotify.com/v1/search") {
                u.query_pairs_mut()
                    .append_pair("q", query)
                    .append_pair("type", "track")
                    .append_pair("limit", "1");
                if let Ok(r) = state.http.get(u.as_str()).bearer_auth(token).timeout(Duration::from_secs(6)).send().await {
                    if r.status().is_success() {
                        if let Ok(d) = r.json::<Value>().await {
                            if let Some(t) = d.pointer("/tracks/items/0") {
                                let artists = t
                                    .get("artists")
                                    .and_then(|v| v.as_array())
                                    .map(|ar| {
                                        ar.iter()
                                            .filter_map(|x| x.get("name").and_then(|n| n.as_str()))
                                            .collect::<Vec<_>>()
                                            .join(", ")
                                    })
                                    .unwrap_or_default();
                                let cover = t
                                    .pointer("/album/images/1/url")
                                    .or_else(|| t.pointer("/album/images/0/url"))
                                    .and_then(|v| v.as_str())
                                    .unwrap_or("");
                                return Some(json!({
                                    "id": t.get("id").and_then(|v| v.as_str()).unwrap_or(""),
                                    "title": t.get("name").and_then(|v| v.as_str()).unwrap_or(""),
                                    "artist": artists,
                                    "cover": cover,
                                    "durationMs": t.get("duration_ms").and_then(|v| v.as_u64()).unwrap_or(0),
                                    "previewUrl": t.get("preview_url").and_then(|v| v.as_str()).unwrap_or(""),
                                }));
                            }
                        }
                    }
                }
            }
        }
    }

    let mut u = Url::parse("https://itunes.apple.com/search").ok()?;
    u.query_pairs_mut()
        .append_pair("term", query)
        .append_pair("entity", "song")
        .append_pair("limit", "1");
    let resp = state.http.get(u.as_str()).timeout(Duration::from_secs(6)).send().await.ok()?;
    let d: Value = resp.json().await.ok()?;
    let r = d.pointer("/results/0")?;
    let title = r.get("trackName")?.as_str()?;
    let cover = r
        .get("artworkUrl100")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .replace("100x100bb", "400x400bb");
    Some(json!({
        "id": r.get("trackId").map(|v| v.to_string()).unwrap_or_default(),
        "title": title,
        "artist": r.get("artistName").and_then(|v| v.as_str()).unwrap_or(""),
        "cover": cover,
        "durationMs": r.get("trackTimeMillis").and_then(|v| v.as_u64()).unwrap_or(0),
        "previewUrl": r.get("previewUrl").and_then(|v| v.as_str()).unwrap_or(""),
    }))
}
