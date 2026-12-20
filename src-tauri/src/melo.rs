use crate::config::{api_base_url, read_config};
use crate::music::resolve_single_track;
use crate::AppState;
use serde_json::{json, Value};
use std::collections::HashSet;
use std::time::Duration;
use tauri::State;
use url::Url;

pub async fn melo_generate_text(state: &AppState, body: &Value, timeout_secs: u64) -> Result<String, String> {
    let local_key = read_config().melo_api_key;
    if !local_key.is_empty() {
        let mut url = Url::parse("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent")
            .map_err(|e| e.to_string())?;
        url.query_pairs_mut().append_pair("key", &local_key);
        let resp = state
            .http
            .post(url.as_str())
            .json(body)
            .timeout(Duration::from_secs(timeout_secs))
            .send()
            .await
            .map_err(|e| e.to_string())?;
        let ok = resp.status().is_success();
        let data: Value = resp.json().await.unwrap_or_else(|_| json!({}));
        if !ok {
            return Err(data
                .pointer("/error/message")
                .and_then(|v| v.as_str())
                .unwrap_or("Melo could not respond right now.")
                .to_string());
        }
        return Ok(data
            .pointer("/candidates/0/content/parts/0/text")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string());
    }

    let url = format!("{}/melo/generate", api_base_url());
    let resp = state
        .http
        .post(&url)
        .json(&json!({ "payload": body }))
        .timeout(Duration::from_secs(timeout_secs))
        .send()
        .await
        .map_err(|e| e.to_string())?;
    let data: Value = resp.json().await.unwrap_or_else(|_| json!({}));
    if data.get("ok").and_then(|v| v.as_bool()) != Some(true) {
        return Err(data
            .get("error")
            .and_then(|v| v.as_str())
            .unwrap_or("Melo could not respond right now.")
            .to_string());
    }
    Ok(data.get("text").and_then(|v| v.as_str()).unwrap_or("").to_string())
}

fn join_strings(val: Option<&Value>) -> String {
    val.and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|x| x.as_str())
                .collect::<Vec<_>>()
                .join(", ")
        })
        .unwrap_or_default()
}

fn extract_playlist_tag(text: &str) -> Option<(usize, usize, &str)> {
    let start = text.find("[[PLAYLIST:")?;
    let inner_start = start + "[[PLAYLIST:".len();
    let end_rel = text[inner_start..].find("]]")?;
    let end = inner_start + end_rel + 2;
    Some((start, end, &text[inner_start..inner_start + end_rel]))
}

#[tauri::command]
pub async fn melo_chat(state: State<'_, AppState>, payload: Value) -> Result<Value, String> {
    let user_ctx = payload.get("userContext").cloned().unwrap_or_else(|| json!({}));
    let favs = {
        let s = join_strings(user_ctx.get("favoriteArtists"));
        if s.is_empty() { "None yet".to_string() } else { s }
    };
    let langs = {
        let s = join_strings(user_ctx.get("languages"));
        if s.is_empty() { "Any".to_string() } else { s }
    };
    let user_name = user_ctx.get("name").and_then(|v| v.as_str()).unwrap_or("friend");
    let recents = user_ctx
        .get("recentSongs")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .take(8)
                .map(|s| format!("{} by {}", s.get("name").and_then(|v| v.as_str()).unwrap_or(""), s.get("sub").and_then(|v| v.as_str()).unwrap_or("")))
                .collect::<Vec<_>>()
                .join(", ")
        })
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "None yet".to_string());
    let liked = user_ctx
        .get("likedSongs")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .take(8)
                .map(|s| format!("{} by {}", s.get("title").and_then(|v| v.as_str()).unwrap_or(""), s.get("artist").and_then(|v| v.as_str()).unwrap_or("")))
                .collect::<Vec<_>>()
                .join(", ")
        })
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "None yet".to_string());
    let existing_pls = user_ctx
        .get("playlists")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .map(|p| {
                    format!(
                        "\"{}\" (id: {}, songs: {})",
                        p.get("name").and_then(|v| v.as_str()).unwrap_or(""),
                        p.get("id").and_then(|v| v.as_str()).unwrap_or(""),
                        p.get("songCount").and_then(|v| v.as_u64()).unwrap_or(0)
                    )
                })
                .collect::<Vec<_>>()
                .join(", ")
        })
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "None".to_string());

    let system_text = [
        "You are Melo, a smart, warm, music-obsessed companion inside the Revify music app.".to_string(),
        "IDENTITY RULE: Always refer to yourself as Melo (\"I am Melo\"). NEVER mention Gemini, Google, OpenAI, or being a language model/AI trained by Google.".to_string(),
        format!("USER CONTEXT: User's name is {}. Favorite artists: {}. Preferred languages: {}. Recently played songs: {}. Liked songs: {}. User's existing playlists: {}.", user_name, favs, langs, recents, liked, existing_pls),
        "MUSIC-ONLY RULE: You ONLY answer questions about music, songs, artists, albums, playlists, genres, moods, lyrics, beats, production, concerts, or Revify. If the user asks anything unrelated to music (coding, math, politics, homework, general trivia, etc.), politely refuse in 1-2 short, playful sentences.".to_string(),
        "MOOD & COUNT ACCURACY: Match the requested mood and exact song count strictly! If the user asks for SAD / emotional / heartbreak songs, pick genuinely sad tracks ONLY (e.g., for Punjabi/Hindi: \"Sidhu Moose Wala - 295\", \"Sidhu Moose Wala - Dear Mama\", \"Sidhu Moose Wala - Regret\", \"B Praak - Mann Bharrya\", \"B Praak - Filhaal\", \"Harrdy Sandhu - Kya Baat Ay\", \"Akhil - Khaab\", \"Arijit Singh - Channa Mereya\", \"Arijit Singh - Agar Tum Saath Ho\", \"Arijit Singh - Phir Bhi Tumko Chaahunga\", \"Arijit Singh - Hamari Adhuri Kahani\", \"Darshan Raval - Tera Zikr\", \"Atif Aslam - Tera Hua\", \"Jubin Nautiyal - Lut Gaye\", \"Anuv Jain - Husn\", \"Anuv Jain - Baarishein\", \"AP Dhillon - Tere Te\", \"Karan Aujla - Kya Baat Aa\", \"Diljit Dosanjh - Ik Kudi\", \"Amrinder Gill - Judaa\"). NEVER put upbeat/hype/party songs like \"Brown Munde\", \"Cheques\", \"So High\", \"Hass Hass\", or \"Winning Speech\" in a sad playlist! If the user asks for N songs (e.g. 20 songs), provide at least N distinct song queries.".to_string(),
        "PERSONALITY: Always reply in helpful, natural 1-3 full sentences (NEVER give 1-word replies like \"Chal\" or \"Okay\"). Match the user's vibe (English or Hinglish) and be smart about music.".to_string(),
        "PLAYLIST CREATE OR EDIT TOOL: Whenever the user asks to create/edit/fix/update a playlist OR confirms your previous suggestion (e.g. \"make it\", \"yes\", \"do it\", \"banade\", \"krde\"), you MUST include EXACTLY ONE action tag at the very end of your message:".to_string(),
        "- To CREATE a new playlist: [[PLAYLIST:{\"action\":\"create\",\"name\":\"Playlist Title\",\"description\":\"Short 1-line description\",\"queries\":[\"Artist - Song 1\", ...]}]]".to_string(),
        "- To EDIT an existing playlist (when the user says edit/update/fix/replace/add to an existing playlist): [[PLAYLIST:{\"action\":\"edit\",\"targetPlaylistId\":\"<id from existing playlists>\",\"mode\":\"replace\",\"name\":\"Playlist Title\",\"description\":\"Short 1-line description\",\"queries\":[\"Artist - Song 1\", ...]}]] (use mode \"append\" if they want to add songs while keeping existing ones, or \"replace\" if they want to fix/replace the songs).".to_string(),
        "Do not mention the [[PLAYLIST:...]] tag in your visible text.".to_string(),
    ].join("\n");

    let messages = payload.get("messages").and_then(|v| v.as_array()).cloned().unwrap_or_default();
    let skip = messages.len().saturating_sub(12);
    let contents: Vec<Value> = messages
        .into_iter()
        .skip(skip)
        .map(|m| {
            let role = if m.get("role").and_then(|v| v.as_str()) == Some("user") { "user" } else { "model" };
            let text = m.get("text").and_then(|v| v.as_str()).unwrap_or("");
            json!({ "role": role, "parts": [{ "text": text }] })
        })
        .collect();

    let body = json!({
        "systemInstruction": { "parts": [{ "text": system_text }] },
        "contents": contents,
        "generationConfig": { "temperature": 0.7, "maxOutputTokens": 1500 }
    });

    match melo_generate_text(&state, &body, 25).await {
        Ok(gen_text) => {
            let mut raw_text = if gen_text.trim().is_empty() {
                "Ask me anything about music!".to_string()
            } else {
                gen_text
            };

            let mut playlist_action = Value::Null;
            if let Some((start, end, spec_str)) = extract_playlist_tag(&raw_text) {
                let spec_owned = spec_str.to_string();
                let mut cleaned = String::with_capacity(raw_text.len());
                cleaned.push_str(&raw_text[..start]);
                cleaned.push_str(&raw_text[end..]);
                raw_text = cleaned.trim().to_string();
                if raw_text.is_empty() {
                    raw_text = "Done! Here is your playlist.".to_string();
                }

                if let Ok(spec) = serde_json::from_str::<Value>(&spec_owned) {
                    let queries: Vec<String> = spec
                        .get("queries")
                        .and_then(|v| v.as_array())
                        .map(|arr| {
                            arr.iter()
                                .take(25)
                                .filter_map(|x| x.as_str().map(|s| s.to_string()))
                                .collect()
                        })
                        .unwrap_or_default();

                    let mut handles = Vec::with_capacity(queries.len());
                    for q in queries {
                        let st = state.inner().clone();
                        handles.push(tokio::spawn(async move { resolve_single_track(&st, &q).await }));
                    }
                    let mut seen = HashSet::new();
                    let mut songs = Vec::new();
                    for h in handles {
                        if let Ok(Some(t)) = h.await {
                            let id = t.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
                            if !id.is_empty() && seen.insert(id) {
                                songs.push(t);
                            }
                        }
                    }

                    let name: String = spec
                        .get("name")
                        .and_then(|v| v.as_str())
                        .unwrap_or("Melo Mix")
                        .chars()
                        .take(60)
                        .collect();
                    let desc: String = spec
                        .get("description")
                        .and_then(|v| v.as_str())
                        .unwrap_or("Curated by Melo AI")
                        .chars()
                        .take(180)
                        .collect();
                    playlist_action = json!({
                        "action": if spec.get("action").and_then(|v| v.as_str()) == Some("edit") { "edit" } else { "create" },
                        "targetPlaylistId": spec.get("targetPlaylistId").cloned().unwrap_or(Value::Null),
                        "mode": if spec.get("mode").and_then(|v| v.as_str()) == Some("append") { "append" } else { "replace" },
                        "name": name,
                        "desc": desc,
                        "songs": songs,
                    });
                }
            }

            Ok(json!({ "ok": true, "reply": raw_text, "playlistAction": playlist_action }))
        }
        Err(e) => Ok(json!({ "ok": false, "error": e })),
    }
}

#[tauri::command]
pub async fn melo_analyze_suggestions(state: State<'_, AppState>, user_context: Value) -> Result<Value, String> {
    let recents = user_context
        .get("recentSongs")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .take(8)
                .map(|s| format!("{} - {}", s.get("name").and_then(|v| v.as_str()).unwrap_or(""), s.get("sub").and_then(|v| v.as_str()).unwrap_or("")))
                .collect::<Vec<_>>()
                .join(", ")
        })
        .unwrap_or_default();
    let liked = user_context
        .get("likedSongs")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .take(8)
                .map(|s| format!("{} - {}", s.get("title").and_then(|v| v.as_str()).unwrap_or(""), s.get("artist").and_then(|v| v.as_str()).unwrap_or("")))
                .collect::<Vec<_>>()
                .join(", ")
        })
        .unwrap_or_default();
    let favs = join_strings(user_context.get("favoriteArtists"));
    let langs = join_strings(user_context.get("languages"));

    if recents.is_empty() && liked.is_empty() && favs.is_empty() {
        return Ok(json!({ "ok": false, "tracks": [] }));
    }

    let prompt = [
        "Analyze this user's listening profile and return ONLY a JSON array of 10 song query strings (\"Artist - Song\") they will love next.".to_string(),
        "Do NOT repeat songs already in their recents/liked list. Match their vibe, language, and artists.".to_string(),
        format!("Recently played: {}", if recents.is_empty() { "None" } else { &recents }),
        format!("Liked songs: {}", if liked.is_empty() { "None" } else { &liked }),
        format!("Favorite artists: {}", if favs.is_empty() { "None" } else { &favs }),
        format!("Languages: {}", if langs.is_empty() { "Any" } else { &langs }),
        "Respond with ONLY a valid JSON array of strings, nothing else.".to_string(),
    ]
    .join("\n");

    let body = json!({
        "contents": [{ "role": "user", "parts": [{ "text": prompt }] }],
        "generationConfig": { "temperature": 0.7, "maxOutputTokens": 450 }
    });

    match melo_generate_text(&state, &body, 20).await {
        Ok(raw) => {
            let text = raw.trim();
            let start = match text.find('[') {
                Some(i) => i,
                None => return Ok(json!({ "ok": false, "tracks": [] })),
            };
            let end = match text.rfind(']') {
                Some(i) if i >= start => i + 1,
                _ => return Ok(json!({ "ok": false, "tracks": [] })),
            };
            let queries: Vec<String> = serde_json::from_str::<Vec<String>>(&text[start..end])
                .unwrap_or_default()
                .into_iter()
                .take(10)
                .collect();

            let mut handles = Vec::with_capacity(queries.len());
            for q in queries {
                let st = state.inner().clone();
                handles.push(tokio::spawn(async move { resolve_single_track(&st, &q).await }));
            }
            let mut seen = HashSet::new();
            let mut tracks = Vec::new();
            for h in handles {
                if let Ok(Some(t)) = h.await {
                    let id = t.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
                    if !id.is_empty() && seen.insert(id) {
                        tracks.push(t);
                    }
                }
            }
            Ok(json!({ "ok": true, "tracks": tracks }))
        }
        _ => Ok(json!({ "ok": false, "tracks": [] })),
    }
}
