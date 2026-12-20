use crate::config::{api_base_url, get_device_id, read_config, read_local_state, write_config, write_local_state};
use crate::AppState;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use rand::Rng;
use rand::RngCore;
use redis::AsyncCommands;
use scrypt::{scrypt, Params};
use serde_json::{json, Map, Value};
use sha2::{Digest, Sha256};
use std::time::Duration;
use subtle::ConstantTimeEq;
use tauri::{AppHandle, Manager, State};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use url::Url;

pub async fn init_redis(state: AppState) {
    let url = read_config().redis_url;
    if url.trim().is_empty() {
        return;
    }
    let client = match redis::Client::open(url) {
        Ok(c) => c,
        Err(_) => return,
    };
    if let Ok(Ok(mgr)) = tokio::time::timeout(Duration::from_secs(5), client.get_connection_manager()).await {
        *state.redis.write().await = Some(mgr);
    }
}

async fn get_redis(state: &AppState) -> Option<redis::aio::ConnectionManager> {
    state.redis.read().await.clone()
}

pub async fn redis_get(state: &AppState, key: &str) -> Option<String> {
    let mut mgr = get_redis(state).await?;
    tokio::time::timeout(Duration::from_secs(5), mgr.get::<_, Option<String>>(key))
        .await
        .ok()?
        .ok()?
}

pub async fn redis_set(state: &AppState, key: &str, val: &str) {
    if let Some(mut mgr) = get_redis(state).await {
        let _ = tokio::time::timeout(Duration::from_secs(5), mgr.set::<_, _, ()>(key, val)).await;
    }
}

pub async fn redis_del(state: &AppState, key: &str) {
    if let Some(mut mgr) = get_redis(state).await {
        let _ = tokio::time::timeout(Duration::from_secs(5), mgr.del::<_, ()>(key)).await;
    }
}

fn hash_password(password: &str) -> String {
    let mut salt_bytes = [0u8; 16];
    rand::thread_rng().fill_bytes(&mut salt_bytes);
    let salt = hex::encode(salt_bytes);
    let params = Params::new(14, 8, 1, 64).expect("valid scrypt params");
    let mut output = [0u8; 64];
    scrypt(password.as_bytes(), salt.as_bytes(), &params, &mut output).expect("scrypt");
    format!("{}:{}", salt, hex::encode(output))
}

fn verify_password(password: &str, stored: &str) -> bool {
    let mut parts = stored.splitn(2, ':');
    let salt = match parts.next() {
        Some(s) if !s.is_empty() => s,
        _ => return false,
    };
    let expected_hex = match parts.next() {
        Some(h) if !h.is_empty() => h,
        _ => return false,
    };
    let expected = match hex::decode(expected_hex) {
        Ok(b) if b.len() == 64 => b,
        _ => return false,
    };
    let params = Params::new(14, 8, 1, 64).expect("valid scrypt params");
    let mut output = [0u8; 64];
    if scrypt(password.as_bytes(), salt.as_bytes(), &params, &mut output).is_err() {
        return false;
    }
    output.ct_eq(&expected[..]).into()
}

fn random_b64url(len: usize) -> String {
    let mut bytes = vec![0u8; len];
    rand::thread_rng().fill_bytes(&mut bytes);
    URL_SAFE_NO_PAD.encode(bytes)
}

async fn persist_session(state: &AppState, session: Option<Value>) {
    let mut local = read_local_state();
    if let Some(obj) = local.as_object_mut() {
        obj.insert(
            "session".to_string(),
            session.clone().unwrap_or(Value::Null),
        );
    }
    write_local_state(&local);

    let device_id = get_device_id();
    let key = format!("revify:session:{}", device_id);
    match session {
        Some(s) => redis_set(state, &key, &s.to_string()).await,
        None => redis_del(state, &key).await,
    }
}

async fn persist_prefs(state: &AppState, prefs: Value) {
    let mut local = read_local_state();
    if let Some(obj) = local.as_object_mut() {
        obj.insert("prefs".to_string(), prefs.clone());
    }
    write_local_state(&local);

    let device_id = get_device_id();
    redis_set(state, &format!("revify:prefs:{}", device_id), &prefs.to_string()).await;
}

fn merge_objects(base: &Value, overlay: &Value) -> Value {
    let mut map = base.as_object().cloned().unwrap_or_default();
    if let Some(over) = overlay.as_object() {
        for (k, v) in over {
            map.insert(k.clone(), v.clone());
        }
    }
    Value::Object(map)
}

fn result_page(title: &str, subtitle: &str) -> String {
    format!(
        "<!doctype html><html><head><meta charset=\"utf-8\"><title>{}</title>\
         <style>body{{margin:0;min-height:100vh;display:grid;place-items:center;background:#09090b;color:#fff;font-family:Inter,system-ui,sans-serif;text-align:center}}\
         .box{{padding:32px 36px;border-radius:16px;background:#121215;border:1px solid rgba(255,255,255,.1)}}\
         h1{{font-size:1.35rem;margin:0 0 8px}}p{{color:#a1a1aa;margin:0;font-size:.95rem}}</style></head>\
         <body><div class=\"box\"><h1>{}</h1><p>{}</p></div></body></html>",
        title, title, subtitle
    )
}

async fn send_http_response(stream: &mut tokio::net::TcpStream, status: &str, content_type: &str, body: &str) {
    let resp = format!(
        "HTTP/1.1 {}\r\nContent-Type: {}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        status,
        content_type,
        body.len(),
        body
    );
    let _ = stream.write_all(resp.as_bytes()).await;
    let _ = stream.flush().await;
}

async fn api_post(state: &AppState, path: &str, body: &Value, timeout_secs: u64) -> Result<Value, String> {
    let url = format!("{}{}", api_base_url(), path);
    let resp = state
        .http
        .post(&url)
        .json(body)
        .timeout(Duration::from_secs(timeout_secs))
        .send()
        .await
        .map_err(|e| e.to_string())?;
    resp.json::<Value>().await.map_err(|e| e.to_string())
}

async fn api_get_json(state: &AppState, path: &str, timeout_secs: u64) -> Result<Value, String> {
    let url = format!("{}{}", api_base_url(), path);
    let resp = state
        .http
        .get(&url)
        .timeout(Duration::from_secs(timeout_secs))
        .send()
        .await
        .map_err(|e| e.to_string())?;
    resp.json::<Value>().await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn auth_get_state(state: State<'_, AppState>) -> Result<Value, String> {
    let local = read_local_state();
    let device_id = get_device_id();

    if get_redis(&state).await.is_none() {
        if let Ok(resp) = api_post(&state, "/auth/state", &json!({ "deviceId": device_id }), 8).await {
            if resp.get("ok").and_then(|v| v.as_bool()) == Some(true) {
                let session = resp
                    .get("session")
                    .filter(|v| !v.is_null())
                    .cloned()
                    .or_else(|| local.get("session").cloned())
                    .unwrap_or(Value::Null);
                let prefs = resp
                    .get("prefs")
                    .cloned()
                    .or_else(|| local.get("prefs").cloned())
                    .unwrap_or_else(|| json!({ "privateSession": false, "reduceMotion": false }));
                let next = json!({ "session": session, "prefs": prefs });
                write_local_state(&next);
                return Ok(next);
            }
        }
        return Ok(local);
    }

    let sess_key = format!("revify:session:{}", device_id);
    let prefs_key = format!("revify:prefs:{}", device_id);
    let (raw_session, raw_prefs) = tokio::join!(
        redis_get(&state, &sess_key),
        redis_get(&state, &prefs_key)
    );

    let mut session = raw_session
        .and_then(|s| serde_json::from_str::<Value>(&s).ok())
        .unwrap_or_else(|| local.get("session").cloned().unwrap_or(Value::Null));

    if let (Some(email), Some(provider)) = (
        session.get("email").and_then(|v| v.as_str()).map(|s| s.to_lowercase()),
        session.get("provider").and_then(|v| v.as_str()).map(|s| s.to_string()),
    ) {
        if let Some(user_raw) = redis_get(&state, &format!("revify:user:{}:{}", provider, email)).await {
            if let Ok(mut user_rec) = serde_json::from_str::<Value>(&user_raw) {
                if let Some(obj) = user_rec.as_object_mut() {
                    obj.remove("passwordHash");
                }
                session = merge_objects(&session, &user_rec);
            }
        }
    }

    let prefs = raw_prefs
        .and_then(|s| serde_json::from_str::<Value>(&s).ok())
        .unwrap_or_else(|| local.get("prefs").cloned().unwrap_or_else(|| json!({ "privateSession": false, "reduceMotion": false })));

    let next = json!({ "session": session, "prefs": prefs });
    write_local_state(&next);
    Ok(next)
}

#[tauri::command]
pub async fn auth_register(state: State<'_, AppState>, payload: Value) -> Result<Value, String> {
    let username = payload.get("username").and_then(|v| v.as_str()).unwrap_or("").trim();
    let email = payload.get("email").and_then(|v| v.as_str()).unwrap_or("").trim();
    let password = payload.get("password").and_then(|v| v.as_str()).unwrap_or("");
    if username.is_empty() || email.is_empty() || password.is_empty() {
        return Ok(json!({ "ok": false, "error": "Please fill in all fields." }));
    }

    if get_redis(&state).await.is_none() {
        let device_id = get_device_id();
        return match api_post(
            &state,
            "/auth/register",
            &json!({ "deviceId": device_id, "username": username, "email": email, "password": password }),
            12,
        )
        .await
        {
            Ok(resp) => {
                if resp.get("ok").and_then(|v| v.as_bool()) == Some(true) {
                    if let Some(u) = resp.get("user") {
                        let mut local = read_local_state();
                        if let Some(obj) = local.as_object_mut() {
                            obj.insert("session".to_string(), u.clone());
                        }
                        write_local_state(&local);
                    }
                }
                Ok(resp)
            }
            Err(e) => Ok(json!({ "ok": false, "error": e })),
        };
    }

    let email_key = format!("revify:user:email:{}", email.to_lowercase());
    let uname_key = format!("revify:username:{}", username.to_lowercase());

    if get_redis(&state).await.is_some() {
        let (ex_email, ex_uname) = tokio::join!(
            redis_get(&state, &email_key),
            redis_get(&state, &uname_key)
        );
        if ex_email.is_some() || ex_uname.is_some() {
            return Ok(json!({ "ok": false, "error": "An account with this email or username already exists." }));
        }
    }

    let color_idx: u8 = rand::thread_rng().gen_range(0..5);
    let user = json!({
        "username": username,
        "name": username,
        "email": email,
        "passwordHash": hash_password(password),
        "provider": "email",
        "bio": "",
        "photo": Value::Null,
        "colorIdx": color_idx,
    });

    if get_redis(&state).await.is_some() {
        let user_json = user.to_string();
        let email_lower = email.to_lowercase();
        tokio::join!(
            redis_set(&state, &email_key, &user_json),
            redis_set(&state, &uname_key, &email_lower)
        );
    }

    let mut session = user;
    if let Some(obj) = session.as_object_mut() {
        obj.remove("passwordHash");
    }
    persist_session(&state, Some(session.clone())).await;
    Ok(json!({ "ok": true, "user": session }))
}

#[tauri::command]
pub async fn auth_login(state: State<'_, AppState>, payload: Value) -> Result<Value, String> {
    let identifier = payload.get("identifier").and_then(|v| v.as_str()).unwrap_or("").trim();
    let password = payload.get("password").and_then(|v| v.as_str()).unwrap_or("");
    if get_redis(&state).await.is_none() {
        let device_id = get_device_id();
        return match api_post(
            &state,
            "/auth/login",
            &json!({ "deviceId": device_id, "identifier": identifier, "password": password }),
            12,
        )
        .await
        {
            Ok(resp) => {
                if resp.get("ok").and_then(|v| v.as_bool()) == Some(true) {
                    if let Some(u) = resp.get("user") {
                        let mut local = read_local_state();
                        if let Some(obj) = local.as_object_mut() {
                            obj.insert("session".to_string(), u.clone());
                        }
                        write_local_state(&local);
                    }
                }
                Ok(resp)
            }
            Err(_) => Ok(json!({ "ok": false, "error": "Unable to reach server. Try again." })),
        };
    }
    let id_lower = identifier.to_lowercase();
    let email = if id_lower.contains('@') {
        id_lower
    } else {
        match redis_get(&state, &format!("revify:username:{}", id_lower)).await {
            Some(m) => m,
            None => return Ok(json!({ "ok": false, "error": "Invalid credentials. Register first or check your password." })),
        }
    };

    let raw = match redis_get(&state, &format!("revify:user:email:{}", email)).await {
        Some(r) => r,
        None => return Ok(json!({ "ok": false, "error": "Invalid credentials. Register first or check your password." })),
    };

    let mut user: Value = match serde_json::from_str(&raw) {
        Ok(u) => u,
        Err(_) => return Ok(json!({ "ok": false, "error": "Invalid credentials. Register first or check your password." })),
    };

    let hash = user.get("passwordHash").and_then(|v| v.as_str()).unwrap_or("");
    if !verify_password(password, hash) {
        return Ok(json!({ "ok": false, "error": "Invalid credentials. Register first or check your password." }));
    }

    if let Some(obj) = user.as_object_mut() {
        obj.remove("passwordHash");
    }
    persist_session(&state, Some(user.clone())).await;
    Ok(json!({ "ok": true, "user": user }))
}

#[tauri::command]
pub async fn auth_update_profile(state: State<'_, AppState>, updates: Value) -> Result<Value, String> {
    let local = read_local_state();
    let cur = match local.get("session") {
        Some(s) if s.is_object() => s.clone(),
        _ => return Ok(json!({ "ok": false })),
    };

    let mut next_map: Map<String, Value> = cur.as_object().cloned().unwrap_or_default();
    let pick_or = |key: &str, default_val: Value| -> Value {
        if let Some(v) = updates.get(key) {
            if !v.is_null() {
                return v.clone();
            }
        }
        cur.get(key).cloned().unwrap_or(default_val)
    };

    if let Some(name) = updates.get("name").and_then(|v| v.as_str()) {
        if !name.is_empty() {
            next_map.insert("name".to_string(), Value::String(name.to_string()));
        }
    }
    next_map.insert("bio".to_string(), pick_or("bio", Value::String(String::new())));
    next_map.insert("colorIdx".to_string(), pick_or("colorIdx", json!(0)));
    if updates.get("photo").is_some() {
        next_map.insert("photo".to_string(), updates.get("photo").cloned().unwrap_or(Value::Null));
    }
    next_map.insert("customProfile".to_string(), pick_or("customProfile", json!(false)));
    next_map.insert("languages".to_string(), pick_or("languages", json!([])));
    next_map.insert("favoriteArtists".to_string(), pick_or("favoriteArtists", json!([])));
    next_map.insert("playlists".to_string(), pick_or("playlists", json!([])));
    next_map.insert("likedSongs".to_string(), pick_or("likedSongs", json!([])));
    next_map.insert("history".to_string(), pick_or("history", json!([])));
    next_map.insert("onboardingDone".to_string(), pick_or("onboardingDone", json!(false)));

    let updated = Value::Object(next_map);
    persist_session(&state, Some(updated.clone())).await;

    if get_redis(&state).await.is_some() {
        if let (Some(provider), Some(email)) = (
            updated.get("provider").and_then(|v| v.as_str()),
            updated.get("email").and_then(|v| v.as_str()),
        ) {
            let key = format!("revify:user:{}:{}", provider, email.to_lowercase());
            let existing = redis_get(&state, &key)
                .await
                .and_then(|s| serde_json::from_str::<Value>(&s).ok())
                .unwrap_or_else(|| json!({}));
            let merged = merge_objects(&existing, &updated);
            redis_set(&state, &key, &merged.to_string()).await;
        }
    } else {
        let device_id = get_device_id();
        let _ = api_post(
            &state,
            "/auth/update-profile",
            &json!({ "deviceId": device_id, "user": updated }),
            8,
        )
        .await;
    }

    Ok(json!({ "ok": true, "user": updated }))
}

#[tauri::command]
pub async fn auth_switch_account(state: State<'_, AppState>, user: Value) -> Result<Value, String> {
    let email = match user.get("email").and_then(|v| v.as_str()) {
        Some(e) if !e.is_empty() => e.to_lowercase(),
        _ => return Ok(json!({ "ok": false })),
    };
    let mut target = user.clone();
    if get_redis(&state).await.is_some() {
        if let Some(provider) = user.get("provider").and_then(|v| v.as_str()) {
            if let Some(raw) = redis_get(&state, &format!("revify:user:{}:{}", provider, email)).await {
                if let Ok(mut stored) = serde_json::from_str::<Value>(&raw) {
                    if let Some(obj) = stored.as_object_mut() {
                        obj.remove("passwordHash");
                    }
                    target = merge_objects(&target, &stored);
                }
            }
        }
        persist_session(&state, Some(target.clone())).await;
    } else {
        let device_id = get_device_id();
        if let Ok(resp) = api_post(
            &state,
            "/auth/switch-account",
            &json!({ "deviceId": device_id, "user": user }),
            8,
        )
        .await
        {
            if let Some(u) = resp.get("user") {
                target = u.clone();
            }
        }
        persist_session(&state, Some(target.clone())).await;
    }
    Ok(json!({ "ok": true, "user": target }))
}

#[tauri::command]
pub async fn auth_save_prefs(state: State<'_, AppState>, prefs: Value) -> Result<Value, String> {
    if get_redis(&state).await.is_none() {
        let device_id = get_device_id();
        let _ = api_post(
            &state,
            "/auth/save-prefs",
            &json!({ "deviceId": device_id, "prefs": prefs }),
            8,
        )
        .await;
    }
    persist_prefs(&state, prefs).await;
    Ok(json!({ "ok": true }))
}

#[tauri::command]
pub async fn auth_logout(state: State<'_, AppState>) -> Result<Value, String> {
    if get_redis(&state).await.is_none() {
        let device_id = get_device_id();
        let _ = api_post(&state, "/auth/logout", &json!({ "deviceId": device_id }), 8).await;
    }
    persist_session(&state, None).await;
    Ok(json!({ "ok": true }))
}

#[tauri::command]
pub fn oauth_get_config() -> Value {
    let cfg = read_config();
    let has_remote = !api_base_url().is_empty();
    json!({
        "hasGoogle": !cfg.google_client_id.is_empty() || has_remote,
        "hasApple": !cfg.apple_client_id.is_empty() && !cfg.apple_redirect_uri.is_empty(),
        "googleClientId": cfg.google_client_id,
    })
}

#[tauri::command]
pub fn oauth_save_config(payload: Value) -> Value {
    let saved = write_config(&payload);
    json!({
        "hasGoogle": !saved.google_client_id.is_empty(),
        "hasApple": !saved.apple_client_id.is_empty() && !saved.apple_redirect_uri.is_empty(),
    })
}

#[tauri::command]
pub async fn oauth_google(app: AppHandle, state: State<'_, AppState>) -> Result<Value, String> {
    let cfg = read_config();
    let use_remote_exchange = cfg.google_client_id.is_empty() || cfg.google_client_secret.is_empty();
    let client_id = if !cfg.google_client_id.is_empty() {
        cfg.google_client_id.clone()
    } else {
        match api_get_json(&state, "/config", 8).await {
            Ok(data) => data
                .get("googleClientId")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string(),
            Err(_) => String::new(),
        }
    };
    if client_id.is_empty() {
        return Ok(json!({ "ok": false, "needsConfig": true }));
    }

    let code_verifier = random_b64url(32);
    let challenge_hash = Sha256::digest(code_verifier.as_bytes());
    let code_challenge = URL_SAFE_NO_PAD.encode(challenge_hash);
    let oauth_state = random_b64url(16);

    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let redirect_uri = format!("http://127.0.0.1:{}/callback", port);

    let mut auth_url = Url::parse("https://accounts.google.com/o/oauth2/v2/auth")
        .map_err(|e| e.to_string())?;
    auth_url
        .query_pairs_mut()
        .append_pair("client_id", &client_id)
        .append_pair("redirect_uri", &redirect_uri)
        .append_pair("response_type", "code")
        .append_pair("scope", "openid email profile")
        .append_pair("code_challenge", &code_challenge)
        .append_pair("code_challenge_method", "S256")
        .append_pair("state", &oauth_state)
        .append_pair("prompt", "select_account");

    let _ = open::that(auth_url.as_str());

    let accept_res = tokio::time::timeout(Duration::from_secs(120), async {
        loop {
            let (mut stream, _) = listener.accept().await.map_err(|e| e.to_string())?;
            let mut buf = [0u8; 4096];
            let n = stream.read(&mut buf).await.unwrap_or(0);
            let req = String::from_utf8_lossy(&buf[..n]);
            let req_path = req
                .lines()
                .next()
                .and_then(|l| l.split_whitespace().nth(1))
                .unwrap_or("/");
            let parsed = Url::parse(&format!("http://127.0.0.1{}", req_path)).ok();
            let path = parsed.as_ref().map(|u| u.path()).unwrap_or("/");
            if path != "/callback" {
                send_http_response(&mut stream, "404 Not Found", "text/plain", "").await;
                continue;
            }

            let mut err_param = None;
            let mut code = None;
            let mut ret_state = None;
            if let Some(u) = parsed {
                for (k, v) in u.query_pairs() {
                    match k.as_ref() {
                        "error" => err_param = Some(v.to_string()),
                        "code" => code = Some(v.to_string()),
                        "state" => ret_state = Some(v.to_string()),
                        _ => {}
                    }
                }
            }

            if err_param.is_some() || code.is_none() || ret_state.as_deref() != Some(&oauth_state) {
                let page = result_page("Sign-in cancelled", "You can close this tab and return to Revify.");
                send_http_response(&mut stream, "200 OK", "text/html; charset=utf-8", &page).await;
                return Ok::<Value, String>(json!({
                    "ok": false,
                    "error": err_param.unwrap_or_else(|| "Sign-in cancelled.".to_string())
                }));
            }

            let code_val = code.unwrap_or_default();
            if use_remote_exchange {
                let device_id = get_device_id();
                let resp = api_post(
                    &state,
                    "/oauth/google/exchange",
                    &json!({
                        "deviceId": device_id,
                        "code": code_val,
                        "codeVerifier": code_verifier,
                        "redirectUri": redirect_uri,
                    }),
                    18,
                )
                .await
                .map_err(|e| e.to_string())?;
                if resp.get("ok").and_then(|v| v.as_bool()) != Some(true) {
                    let msg = resp
                        .get("error")
                        .and_then(|v| v.as_str())
                        .unwrap_or("Google sign-in failed.");
                    let page = result_page("Authentication failed", msg);
                    send_http_response(&mut stream, "200 OK", "text/html; charset=utf-8", &page).await;
                    return Ok(json!({ "ok": false, "error": msg }));
                }
                let user = resp.get("user").cloned().unwrap_or_else(|| json!({}));
                persist_session(&state, Some(user.clone())).await;
                let disp_name = user.get("name").and_then(|v| v.as_str()).unwrap_or("Listener");
                let page = result_page("Signed in to Revify", &format!("Welcome, {}. You can close this tab.", disp_name));
                send_http_response(&mut stream, "200 OK", "text/html; charset=utf-8", &page).await;
                return Ok(json!({ "ok": true, "user": user }));
            }

            let mut params = vec![
                ("client_id", client_id.clone()),
                ("code", code_val),
                ("code_verifier", code_verifier.clone()),
                ("grant_type", "authorization_code".to_string()),
                ("redirect_uri", redirect_uri.clone()),
            ];
            if !cfg.google_client_secret.is_empty() {
                params.push(("client_secret", cfg.google_client_secret.clone()));
            }

            let token_resp = state
                .http
                .post("https://oauth2.googleapis.com/token")
                .form(&params)
                .timeout(Duration::from_secs(15))
                .send()
                .await
                .map_err(|e| e.to_string())?;
            let ok = token_resp.status().is_success();
            let token_data: Value = token_resp.json().await.unwrap_or_else(|_| json!({}));
            let access_token = token_data.get("access_token").and_then(|v| v.as_str()).unwrap_or("");
            if !ok || access_token.is_empty() {
                let msg = token_data
                    .get("error_description")
                    .and_then(|v| v.as_str())
                    .unwrap_or("Could not exchange token.");
                let page = result_page("Authentication failed", msg);
                send_http_response(&mut stream, "200 OK", "text/html; charset=utf-8", &page).await;
                return Ok(json!({ "ok": false, "error": msg }));
            }

            let profile: Value = state
                .http
                .get("https://www.googleapis.com/oauth2/v3/userinfo")
                .bearer_auth(access_token)
                .timeout(Duration::from_secs(10))
                .send()
                .await
                .map_err(|e| e.to_string())?
                .json()
                .await
                .unwrap_or_else(|_| json!({}));

            let email = profile.get("email").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let g_name = profile
                .get("name")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string())
                .unwrap_or_else(|| email.split('@').next().unwrap_or("Listener").to_string());
            let g_pic = profile.get("picture").cloned().unwrap_or(Value::Null);
            let color_idx: u8 = rand::thread_rng().gen_range(0..5);

            let mut user = json!({
                "name": g_name,
                "email": email,
                "photo": g_pic,
                "bio": "",
                "colorIdx": color_idx,
                "provider": "google",
            });

            if get_redis(&state).await.is_some() && !email.is_empty() {
                let user_key = format!("revify:user:google:{}", email.to_lowercase());
                if let Some(existing_raw) = redis_get(&state, &user_key).await {
                    if let Ok(existing) = serde_json::from_str::<Value>(&existing_raw) {
                        let custom_photo = existing
                            .get("photo")
                            .and_then(|v| v.as_str())
                            .filter(|s| s.starts_with("data:"))
                            .map(|s| Value::String(s.to_string()));
                        let keep_custom_name = existing
                            .get("customProfile")
                            .and_then(|v| v.as_bool())
                            .unwrap_or(false);
                        let mut merged = merge_objects(&user, &existing);
                        if let Some(obj) = merged.as_object_mut() {
                            if !keep_custom_name || existing.get("name").and_then(|v| v.as_str()).unwrap_or("").is_empty() {
                                obj.insert("name".to_string(), Value::String(g_name.clone()));
                            }
                            obj.insert("email".to_string(), Value::String(email.clone()));
                            let final_photo = custom_photo
                                .or_else(|| profile.get("picture").cloned())
                                .or_else(|| existing.get("photo").cloned())
                                .unwrap_or(Value::Null);
                            obj.insert("photo".to_string(), final_photo);
                        }
                        user = merged;
                    }
                }
                redis_set(&state, &user_key, &user.to_string()).await;
            }

            persist_session(&state, Some(user.clone())).await;
            let disp_name = user.get("name").and_then(|v| v.as_str()).unwrap_or("Listener");
            let page = result_page("Signed in to Revify", &format!("Welcome, {}. You can close this tab.", disp_name));
            send_http_response(&mut stream, "200 OK", "text/html; charset=utf-8", &page).await;
            return Ok(json!({ "ok": true, "user": user }));
        }
    })
    .await;

    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.set_focus();
    }

    match accept_res {
        Ok(Ok(val)) => Ok(val),
        Ok(Err(e)) => Ok(json!({ "ok": false, "error": e })),
        Err(_) => Ok(json!({ "ok": false, "error": "Google sign-in timed out. Try again." })),
    }
}

#[tauri::command]
pub fn oauth_apple() -> Value {
    let cfg = read_config();
    if cfg.apple_client_id.is_empty() || cfg.apple_redirect_uri.is_empty() {
        return json!({ "ok": false, "needsConfig": true });
    }
    if let Ok(mut auth_url) = Url::parse("https://appleid.apple.com/auth/authorize") {
        auth_url
            .query_pairs_mut()
            .append_pair("client_id", &cfg.apple_client_id)
            .append_pair("redirect_uri", &cfg.apple_redirect_uri)
            .append_pair("response_type", "code")
            .append_pair("scope", "name email")
            .append_pair("response_mode", "form_post");
        let _ = open::that(auth_url.as_str());
    }
    json!({ "ok": false, "externalOpened": true })
}
