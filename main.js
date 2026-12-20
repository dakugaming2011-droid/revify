const { app, BrowserWindow, ipcMain, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const Module = require('module');
const vm = require('vm');

app.disableHardwareAcceleration();

function readJsonNoBomSync(filePath) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

if (!process.env.REVIFY_LIVE_MAIN) {
  const liveDir = path.join(app.getPath('userData'), 'live-update');
  const liveMain = path.join(liveDir, 'main.js');
  const liveIndex = path.join(liveDir, 'index.html');
  const liveVer = readJsonNoBomSync(path.join(liveDir, 'version.json'));
  const bundledVer = readJsonNoBomSync(path.join(__dirname, 'version.json'));
  const isStaleForBundle = Boolean(
    liveVer && liveVer.baseCommit && bundledVer && bundledVer.commit && liveVer.baseCommit !== bundledVer.commit
  );
  if (isStaleForBundle) {
    try {
      const nmPath = path.join(liveDir, 'node_modules');
      if (fs.existsSync(nmPath) && fs.lstatSync(nmPath).isSymbolicLink()) fs.unlinkSync(nmPath);
    } catch {}
    try { fs.rmSync(liveDir, { recursive: true, force: true }); } catch {}
  } else if (fs.existsSync(liveMain) && fs.existsSync(liveIndex)) {
    process.env.REVIFY_LIVE_MAIN = '1';
    process.env.REVIFY_APP_ROOT = __dirname;
    Module.globalPaths.push(path.join(__dirname, 'node_modules'));
    try {
      require(liveMain);
      return;
    } catch {
      delete process.env.REVIFY_LIVE_MAIN;
      delete process.env.REVIFY_APP_ROOT;
      try {
        const nmPath = path.join(liveDir, 'node_modules');
        if (fs.existsSync(nmPath) && fs.lstatSync(nmPath).isSymbolicLink()) fs.unlinkSync(nmPath);
      } catch {}
      try { fs.rmSync(liveDir, { recursive: true, force: true }); } catch {}
    }
  }
}

const http = require('http');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
if (process.env.REVIFY_APP_ROOT) {
  module.paths.unshift(path.join(process.env.REVIFY_APP_ROOT, 'node_modules'));
}
const Redis = require('ioredis');

const APP_ROOT = process.env.REVIFY_APP_ROOT || __dirname;
const CONFIG_PATH = path.join(APP_ROOT, 'config.json');
let mainWindow = null;
let redis = null;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.exit(0);
  return;
}

app.on('second-instance', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    if (!mainWindow.isVisible()) mainWindow.show();
    mainWindow.focus();
  }
});

function readConfig() {
  let fileCfg = {};
  try {
    fileCfg = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  } catch {
    fileCfg = {};
  }
  return {
    googleClientId: process.env.GOOGLE_CLIENT_ID || fileCfg.googleClientId || '',
    googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || fileCfg.googleClientSecret || '',
    appleClientId: process.env.APPLE_CLIENT_ID || fileCfg.appleClientId || '',
    appleRedirectUri: process.env.APPLE_REDIRECT_URI || fileCfg.appleRedirectUri || '',
    spotifyClientId: process.env.SPOTIFY_CLIENT_ID || fileCfg.spotifyClientId || '',
    spotifyClientSecret: process.env.SPOTIFY_CLIENT_SECRET || fileCfg.spotifyClientSecret || '',
    meloApiKey: process.env.MELO_API_KEY || fileCfg.meloApiKey || '',
    githubToken: process.env.GITHUB_TOKEN || fileCfg.githubToken || '',
    redisUrl: process.env.REDIS_URL || fileCfg.redisUrl || '',
  };
}

function writeConfig(next) {
  const current = readConfig();
  const merged = {
    googleClientId: (next.googleClientId ?? current.googleClientId).trim(),
    googleClientSecret: (next.googleClientSecret ?? current.googleClientSecret).trim(),
    appleClientId: (next.appleClientId ?? current.appleClientId).trim(),
    appleRedirectUri: (next.appleRedirectUri ?? current.appleRedirectUri).trim(),
    spotifyClientId: (next.spotifyClientId ?? current.spotifyClientId).trim(),
    spotifyClientSecret: (next.spotifyClientSecret ?? current.spotifyClientSecret).trim(),
    meloApiKey: (next.meloApiKey ?? current.meloApiKey).trim(),
    githubToken: (next.githubToken ?? current.githubToken).trim(),
    redisUrl: (next.redisUrl ?? current.redisUrl).trim(),
  };
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(merged, null, 2));
  return merged;
}

// Local device & session cache paths (instant startup + Redis sync)
function getUserDataPath(file) {
  return path.join(app.getPath('userData'), file);
}

function getDeviceId() {
  const file = getUserDataPath('revify-device.json');
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (data.deviceId) return data.deviceId;
  } catch {}
  const deviceId = crypto.randomUUID();
  fs.writeFileSync(file, JSON.stringify({ deviceId }));
  return deviceId;
}

function readLocalState() {
  try {
    return JSON.parse(fs.readFileSync(getUserDataPath('revify-state.json'), 'utf8'));
  } catch {
    return { session: null, prefs: { privateSession: false, reduceMotion: false } };
  }
}

function writeLocalState(state) {
  const file = getUserDataPath('revify-state.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(state));
}

function initRedis() {
  const { redisUrl } = readConfig();
  if (!redisUrl) return null;
  const client = new Redis(redisUrl, {
    connectTimeout: 5000,
    maxRetriesPerRequest: 2,
    lazyConnect: false,
  });
  client.on('error', () => {});
  return client;
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, key] = (stored || '').split(':');
  if (!salt || !key) return false;
  const hash = crypto.scryptSync(password, salt, 64);
  return crypto.timingSafeEqual(Buffer.from(key, 'hex'), hash);
}

async function persistSession(session) {
  const state = readLocalState();
  state.session = session;
  writeLocalState(state);

  if (redis) {
    const deviceId = getDeviceId();
    if (session) {
      await redis.set(`revify:session:${deviceId}`, JSON.stringify(session));
    } else {
      await redis.del(`revify:session:${deviceId}`);
    }
  }
}

async function persistPrefs(prefs) {
  const state = readLocalState();
  state.prefs = prefs;
  writeLocalState(state);

  if (redis) {
    const deviceId = getDeviceId();
    await redis.set(`revify:prefs:${deviceId}`, JSON.stringify(prefs));
  }
}

function base64Url(buf) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 460,
    minHeight: 660,
    show: false,
    backgroundColor: '#09090b',
    icon: path.join(__dirname, 'assets', 'revify-logo.png'),
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#09090b',
      symbolColor: '#ffffff',
      height: 48,
    },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  Menu.setApplicationMenu(null);

  mainWindow.webContents.on('before-input-event', (event, input) => {
    const key = (input.key || '').toLowerCase();
    const isReloadKey = key === 'f5' || ((input.control || input.meta) && key === 'r');
    if (isReloadKey) {
      event.preventDefault();
    }
  });

  let shown = false;
  const showMainWindow = () => {
    if (shown || !mainWindow || mainWindow.isDestroyed()) return;
    shown = true;
    mainWindow.maximize();
    mainWindow.show();
    mainWindow.focus();
  };

  mainWindow.once('ready-to-show', showMainWindow);
  setTimeout(showMainWindow, 2500);

  const localIndex = path.join(__dirname, 'index.html');
  const liveIndex = getUserDataPath(path.join('live-update', 'index.html'));
  mainWindow.webContents.on('did-fail-load', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.loadFile(localIndex);
    }
  });

  if (process.env.REVIFY_LIVE_MAIN === '1' && fs.existsSync(liveIndex)) {
    mainWindow.loadFile(liveIndex);
  } else {
    mainWindow.loadFile(localIndex);
  }
}

app.whenReady().then(() => {
  redis = initRedis();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (redis) redis.disconnect();
  if (process.platform !== 'darwin') app.quit();
});

// IPC: Auth State (Redis + local cache so login & playlists never reset)
ipcMain.handle('auth:get-state', async () => {
  const local = readLocalState();
  if (redis) {
    try {
      const deviceId = getDeviceId();
      const [rawSession, rawPrefs] = await Promise.all([
        redis.get(`revify:session:${deviceId}`),
        redis.get(`revify:prefs:${deviceId}`),
      ]);
      let session = rawSession ? JSON.parse(rawSession) : local.session;
      if (session?.email && session?.provider) {
        const userRaw = await redis.get(`revify:user:${session.provider}:${session.email.toLowerCase()}`);
        if (userRaw) {
          const userRec = JSON.parse(userRaw);
          delete userRec.passwordHash;
          session = { ...session, ...userRec };
        }
      }
      const prefs = rawPrefs ? JSON.parse(rawPrefs) : local.prefs;
      writeLocalState({ session, prefs });
      return { session, prefs };
    } catch {
      return local;
    }
  }
  return local;
});

ipcMain.handle('auth:register', async (_event, { username, email, password }) => {
  const emailKey = `revify:user:email:${email.toLowerCase()}`;
  const unameKey = `revify:username:${username.toLowerCase()}`;

  if (redis) {
    const [existingEmail, existingUname] = await Promise.all([
      redis.get(emailKey),
      redis.get(unameKey),
    ]);
    if (existingEmail || existingUname) {
      return { ok: false, error: 'An account with this email or username already exists.' };
    }
  }

  const user = {
    username,
    name: username,
    email,
    passwordHash: hashPassword(password),
    provider: 'email',
    bio: '',
    photo: null,
    colorIdx: Math.floor(Math.random() * 5),
  };

  if (redis) {
    await Promise.all([
      redis.set(emailKey, JSON.stringify(user)),
      redis.set(unameKey, email.toLowerCase()),
    ]);
  }

  const session = { ...user };
  delete session.passwordHash;
  await persistSession(session);
  return { ok: true, user: session };
});

ipcMain.handle('auth:login', async (_event, { identifier, password }) => {
  if (!redis) return { ok: false, error: 'Redis connection not available.' };

  const idLower = identifier.toLowerCase();
  let email = idLower;
  if (!idLower.includes('@')) {
    const mapped = await redis.get(`revify:username:${idLower}`);
    if (!mapped) return { ok: false, error: 'Invalid credentials. Register first or check your password.' };
    email = mapped;
  }

  const raw = await redis.get(`revify:user:email:${email}`);
  if (!raw) return { ok: false, error: 'Invalid credentials. Register first or check your password.' };

  const user = JSON.parse(raw);
  if (!verifyPassword(password, user.passwordHash)) {
    return { ok: false, error: 'Invalid credentials. Register first or check your password.' };
  }

  const session = { ...user };
  delete session.passwordHash;
  await persistSession(session);
  return { ok: true, user: session };
});

ipcMain.handle('auth:update-profile', async (_event, updates) => {
  const local = readLocalState();
  if (!local.session) return { ok: false };

  const updated = {
    ...local.session,
    name: updates.name || local.session.name,
    bio: updates.bio ?? local.session.bio,
    colorIdx: updates.colorIdx ?? local.session.colorIdx,
    photo: updates.photo !== undefined ? updates.photo : local.session.photo,
    customProfile: updates.customProfile ?? local.session.customProfile ?? false,
    languages: updates.languages ?? local.session.languages ?? [],
    favoriteArtists: updates.favoriteArtists ?? local.session.favoriteArtists ?? [],
    playlists: updates.playlists ?? local.session.playlists ?? [],
    likedSongs: updates.likedSongs ?? local.session.likedSongs ?? [],
    history: updates.history ?? local.session.history ?? [],
    onboardingDone: updates.onboardingDone ?? local.session.onboardingDone ?? false,
  };

  await persistSession(updated);

  if (redis) {
    const key = `revify:user:${updated.provider}:${updated.email.toLowerCase()}`;
    const raw = await redis.get(key);
    const existing = raw ? JSON.parse(raw) : {};
    await redis.set(key, JSON.stringify({ ...existing, ...updated }));
  }

  return { ok: true, user: updated };
});

ipcMain.handle('auth:switch-account', async (_event, user) => {
  if (!user?.email) return { ok: false };
  let target = { ...user };
  if (redis) {
    try {
      const key = `revify:user:${target.provider}:${target.email.toLowerCase()}`;
      const raw = await redis.get(key);
      if (raw) {
        const stored = JSON.parse(raw);
        delete stored.passwordHash;
        target = { ...target, ...stored };
      }
    } catch {}
  }
  await persistSession(target);
  return { ok: true, user: target };
});

ipcMain.handle('auth:save-prefs', async (_event, prefs) => {
  await persistPrefs(prefs);
  return { ok: true };
});

ipcMain.handle('auth:logout', async () => {
  await persistSession(null);
  return { ok: true };
});

// IPC: Config read/write
ipcMain.handle('oauth:get-config', () => {
  const cfg = readConfig();
  return {
    hasGoogle: Boolean(cfg.googleClientId),
    hasApple: Boolean(cfg.appleClientId && cfg.appleRedirectUri),
    googleClientId: cfg.googleClientId,
  };
});

ipcMain.handle('oauth:save-config', (_event, payload) => {
  const saved = writeConfig(payload || {});
  return {
    hasGoogle: Boolean(saved.googleClientId),
    hasApple: Boolean(saved.appleClientId && saved.appleRedirectUri),
  };
});

// IPC: Real Google OAuth2 Desktop Flow (PKCE + Loopback HTTP Server + Redis Sync)
ipcMain.handle('oauth:google', async () => {
  const cfg = readConfig();
  if (!cfg.googleClientId) {
    return { ok: false, needsConfig: true };
  }

  const codeVerifier = base64Url(crypto.randomBytes(32));
  const codeChallenge = base64Url(crypto.createHash('sha256').update(codeVerifier).digest());
  const state = base64Url(crypto.randomBytes(16));

  return new Promise((resolve) => {
    let settled = false;
    const finish = (res) => {
      if (settled) return;
      settled = true;
      try { server.close(); } catch {}
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
      }
      resolve(res);
    };

    const timeout = setTimeout(() => {
      finish({ ok: false, error: 'Google sign-in timed out. Try again.' });
    }, 120000);

    const server = http.createServer(async (req, res) => {
      try {
        const url = new URL(req.url, 'http://127.0.0.1');
        if (url.pathname !== '/callback') {
          res.writeHead(404);
          res.end();
          return;
        }

        const err = url.searchParams.get('error');
        const code = url.searchParams.get('code');
        const retState = url.searchParams.get('state');

        if (err || !code || retState !== state) {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(resultPage('Sign-in cancelled', 'You can close this tab and return to Revify.'));
          clearTimeout(timeout);
          return finish({ ok: false, error: err || 'Sign-in cancelled.' });
        }

        const port = server.address().port;
        const redirectUri = `http://127.0.0.1:${port}/callback`;

        const tokenParams = new URLSearchParams({
          client_id: cfg.googleClientId,
          code,
          code_verifier: codeVerifier,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
        });
        if (cfg.googleClientSecret) {
          tokenParams.set('client_secret', cfg.googleClientSecret);
        }

        const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: tokenParams.toString(),
        });
        const tokenData = await tokenResp.json();

        if (!tokenResp.ok || !tokenData.access_token) {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(resultPage('Authentication failed', tokenData.error_description || 'Could not exchange token.'));
          clearTimeout(timeout);
          return finish({ ok: false, error: tokenData.error_description || 'Google token exchange failed.' });
        }

        const userResp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        });
        const profile = await userResp.json();

        let user = {
          name: profile.name || profile.email.split('@')[0],
          email: profile.email,
          photo: profile.picture || null,
          bio: '',
          colorIdx: Math.floor(Math.random() * 5),
          provider: 'google',
        };

        // Load existing saved profile customizations from Redis if user already exists
        if (redis) {
          const userKey = `revify:user:google:${profile.email.toLowerCase()}`;
          const existingRaw = await redis.get(userKey);
          if (existingRaw) {
            const existing = JSON.parse(existingRaw);
            const customPhoto = existing.photo && existing.photo.startsWith('data:') ? existing.photo : null;
            user = {
              ...user,
              ...existing,
              name: existing.customProfile && existing.name ? existing.name : (profile.name || user.name),
              email: profile.email,
              photo: customPhoto || profile.picture || existing.photo || null,
            };
          }
          await redis.set(userKey, JSON.stringify(user));
        }

        await persistSession(user);

        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(resultPage('Signed in to Revify', `Welcome, ${user.name}. You can close this tab.`));
        clearTimeout(timeout);

        finish({ ok: true, user });
      } catch (e) {
        clearTimeout(timeout);
        finish({ ok: false, error: e.message || 'OAuth error' });
      }
    });

    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      const redirectUri = `http://127.0.0.1:${port}/callback`;
      const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      authUrl.searchParams.set('client_id', cfg.googleClientId);
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('scope', 'openid email profile');
      authUrl.searchParams.set('code_challenge', codeChallenge);
      authUrl.searchParams.set('code_challenge_method', 'S256');
      authUrl.searchParams.set('state', state);
      authUrl.searchParams.set('prompt', 'select_account');

      shell.openExternal(authUrl.toString());
    });
  });
});

// IPC: Apple ID OAuth
ipcMain.handle('oauth:apple', async () => {
  const cfg = readConfig();
  if (!cfg.appleClientId || !cfg.appleRedirectUri) {
    return { ok: false, needsConfig: true };
  }
  const authUrl = new URL('https://appleid.apple.com/auth/authorize');
  authUrl.searchParams.set('client_id', cfg.appleClientId);
  authUrl.searchParams.set('redirect_uri', cfg.appleRedirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', 'name email');
  authUrl.searchParams.set('response_mode', 'form_post');
  await shell.openExternal(authUrl.toString());
  return { ok: false, externalOpened: true };
});

// IPC: Spotify Web API (Client Credentials + Search helper, no songs shown in UI yet)
let spotifyTokenCache = { token: null, expiresAt: 0 };

async function getSpotifyAppToken(clientId, clientSecret) {
  if (spotifyTokenCache.token && Date.now() < spotifyTokenCache.expiresAt - 30000) {
    return spotifyTokenCache.token;
  }
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const resp = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  const data = await resp.json();
  if (!resp.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || 'Spotify authentication failed');
  }
  spotifyTokenCache = {
    token: data.access_token,
    expiresAt: Date.now() + (data.expires_in || 3600) * 1000,
  };
  return spotifyTokenCache.token;
}

ipcMain.handle('spotify:status', () => {
  const cfg = readConfig();
  return {
    configured: Boolean(cfg.spotifyClientId && cfg.spotifyClientSecret),
    clientId: cfg.spotifyClientId || '',
  };
});

ipcMain.handle('spotify:save-and-test', async (_event, { clientId, clientSecret }) => {
  try {
    const id = (clientId || '').trim();
    const secret = (clientSecret || '').trim();
    if (!id || !secret) return { ok: false, error: 'Enter both Spotify Client ID and Client Secret.' };
    spotifyTokenCache = { token: null, expiresAt: 0 };
    await getSpotifyAppToken(id, secret);
    writeConfig({ spotifyClientId: id, spotifyClientSecret: secret });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message || 'Could not connect to Spotify API.' };
  }
});

ipcMain.handle('spotify:search', async (_event, { query, type = 'track,artist' }) => {
  const cfg = readConfig();
  if (!cfg.spotifyClientId || !cfg.spotifyClientSecret) {
    return { ok: false, needsConfig: true };
  }
  try {
    const token = await getSpotifyAppToken(cfg.spotifyClientId, cfg.spotifyClientSecret);
    const url = new URL('https://api.spotify.com/v1/search');
    url.searchParams.set('q', query);
    url.searchParams.set('type', type);
    url.searchParams.set('limit', '10');
    const resp = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await resp.json();
    if (!resp.ok) return { ok: false, error: data.error?.message || 'Spotify search failed' };
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e.message || 'Spotify request failed' };
  }
});

const streamCache = new Map();

function decodeHtml(str) {
  return (str || '').replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, '&');
}

const { execFile } = require('child_process');
const { promisify } = require('util');
const execFileAsync = promisify(execFile);

const lyricsCache = new Map();
const offlineInFlight = new Set();

function getOfflineDir() {
  const dir = getUserDataPath('offline-cache');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function trackOfflineKey(title, artist) {
  const cleanArtist = (artist || '').split(/[,&]/)[0].trim();
  const raw = `${title || ''}::${cleanArtist}`.toLowerCase();
  return raw.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80) || 'track';
}

function readOfflineIndex() {
  try {
    const p = path.join(getOfflineDir(), 'index.json');
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {}
  return {};
}

function writeOfflineIndex(idx) {
  try {
    fs.writeFileSync(path.join(getOfflineDir(), 'index.json'), JSON.stringify(idx, null, 2), 'utf8');
  } catch {}
}

async function cacheTrackOffline(track) {
  if (!track || !track.title) return { ok: false };
  const cleanArtist = (track.artist || '').split(/[,&]/)[0].trim();
  const q = `${track.title || ''} ${cleanArtist}`.trim();
  const key = trackOfflineKey(track.title, track.artist);
  if (offlineInFlight.has(key)) return { ok: true, pending: true };
  offlineInFlight.add(key);

  try {
    const dir = getOfflineDir();
    const idx = readOfflineIndex();
    const existing = idx[key] || {};
    let audioPath = existing.audioPath || '';
    let coverPath = existing.coverPath || '';
    let streamUrl = track.streamUrl || '';
    let durationMs = track.durationMs || existing.durationMs || 0;

    if (!audioPath || !fs.existsSync(audioPath)) {
      if (!streamUrl || streamUrl.startsWith('file://')) {
        const cleanArtist = (track.artist || '').split(/[,&]/)[0].trim();
        const q = `${track.title || ''} ${cleanArtist}`.trim();
        try {
          const d = await fetch(`https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${encodeURIComponent(q)}`, {
            signal: AbortSignal.timeout(6000),
          }).then((r) => r.json());
          const pick = d?.data?.results?.[0];
          streamUrl = pick?.downloadUrl?.slice(-1)?.[0]?.link || '';
          if (!durationMs && pick?.duration) durationMs = Number(pick.duration) * 1000;
        } catch {}
      }

      if (streamUrl && streamUrl.startsWith('http')) {
        const resp = await fetch(streamUrl, { signal: AbortSignal.timeout(30000) });
        if (resp.ok) {
          const buf = Buffer.from(await resp.arrayBuffer());
          if (buf.length > 10240) {
            const target = path.join(dir, `${key}.m4a`);
            fs.writeFileSync(target, buf);
            audioPath = target;
          }
        }
      }
    }

    if ((!coverPath || !fs.existsSync(coverPath)) && track.cover && track.cover.startsWith('http')) {
      try {
        const cResp = await fetch(track.cover, { signal: AbortSignal.timeout(8000) });
        if (cResp.ok) {
          const cBuf = Buffer.from(await cResp.arrayBuffer());
          if (cBuf.length > 512) {
            const cTarget = path.join(dir, `${key}.jpg`);
            fs.writeFileSync(cTarget, cBuf);
            coverPath = cTarget;
          }
        }
      } catch {}
    }

    if (lyricsCache.has(q)) {
      // ignore
    } else if (!existing.syncedLyrics && !existing.plainLyrics) {
      try {
        const lUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`;
        const lList = await fetch(lUrl, { headers: { 'User-Agent': 'RevifyApp/1.0' }, signal: AbortSignal.timeout(4000) }).then((r) => r.json());
        const lHit = (Array.isArray(lList) ? lList : []).find((x) => x.syncedLyrics) || lList?.[0];
        if (lHit) {
          existing.syncedLyrics = lHit.syncedLyrics ? await romanizeLyricsIfNeeded(lHit.syncedLyrics) : '';
          existing.plainLyrics = !existing.syncedLyrics && lHit.plainLyrics ? await romanizeLyricsIfNeeded(lHit.plainLyrics) : '';
        }
      } catch {}
    }

    idx[key] = {
      ...existing,
      key,
      id: track.id || existing.id || `offline_${key}`,
      title: track.title,
      artist: track.artist || existing.artist || '',
      durationMs,
      audioPath,
      coverPath,
      cachedAt: Date.now(),
    };
    writeOfflineIndex(idx);
    return { ok: Boolean(audioPath && fs.existsSync(audioPath)), audioPath };
  } catch {
    return { ok: false };
  } finally {
    offlineInFlight.delete(key);
  }
}

function phoneticRomanize(text) {
  if (!text) return '';

  const gurmukhiVowels = {
    '\u0A05': 'a', '\u0A06': 'aa', '\u0A07': 'i', '\u0A08': 'ee',
    '\u0A09': 'u', '\u0A0A': 'oo', '\u0A0F': 'e', '\u0A10': 'ai',
    '\u0A13': 'o', '\u0A14': 'au', '\u0A72': 'i', '\u0A73': 'u',
  };
  const gurmukhiConsonants = {
    '\u0A15': 'k', '\u0A16': 'kh', '\u0A17': 'g', '\u0A18': 'gh', '\u0A19': 'ng',
    '\u0A1A': 'ch', '\u0A1B': 'chh', '\u0A1C': 'j', '\u0A1D': 'jh', '\u0A1E': 'ny',
    '\u0A1F': 't', '\u0A20': 'th', '\u0A21': 'd', '\u0A22': 'dh', '\u0A23': 'n',
    '\u0A24': 't', '\u0A25': 'th', '\u0A26': 'd', '\u0A27': 'dh', '\u0A28': 'n',
    '\u0A2A': 'p', '\u0A2B': 'ph', '\u0A2C': 'b', '\u0A2D': 'bh', '\u0A2E': 'm',
    '\u0A2F': 'y', '\u0A30': 'r', '\u0A32': 'l', '\u0A33': 'l', '\u0A35': 'v',
    '\u0A36': 'sh', '\u0A38': 's', '\u0A39': 'h', '\u0A59': 'kh', '\u0A5A': 'g',
    '\u0A5B': 'z', '\u0A5C': 'r', '\u0A5E': 'f',
  };
  const gurmukhiMatras = {
    '\u0A3E': 'aa', '\u0A3F': 'i', '\u0A40': 'ee', '\u0A41': 'u', '\u0A42': 'oo',
    '\u0A47': 'e', '\u0A48': 'ai', '\u0A4B': 'o', '\u0A4C': 'au',
  };
  const gurmukhiDigits = {
    '\u0A66': '0', '\u0A67': '1', '\u0A68': '2', '\u0A69': '3', '\u0A6A': '4',
    '\u0A6B': '5', '\u0A6C': '6', '\u0A6D': '7', '\u0A6E': '8', '\u0A6F': '9',
  };

  const devVowels = {
    '\u0905': 'a', '\u0906': 'aa', '\u0907': 'i', '\u0908': 'ee',
    '\u0909': 'u', '\u090A': 'oo', '\u090B': 'ri', '\u090F': 'e',
    '\u0910': 'ai', '\u0913': 'o', '\u0914': 'au',
  };
  const devConsonants = {
    '\u0915': 'k', '\u0916': 'kh', '\u0917': 'g', '\u0918': 'gh', '\u0919': 'ng',
    '\u091A': 'ch', '\u091B': 'chh', '\u091C': 'j', '\u091D': 'jh', '\u091E': 'ny',
    '\u091F': 't', '\u0920': 'th', '\u0921': 'd', '\u0922': 'dh', '\u0923': 'n',
    '\u0924': 't', '\u0925': 'th', '\u0926': 'd', '\u0927': 'dh', '\u0928': 'n',
    '\u092A': 'p', '\u092B': 'ph', '\u092C': 'b', '\u092D': 'bh', '\u092E': 'm',
    '\u092F': 'y', '\u0930': 'r', '\u0932': 'l', '\u0935': 'v', '\u0936': 'sh',
    '\u0937': 'sh', '\u0938': 's', '\u0939': 'h', '\u0958': 'q', '\u0959': 'kh',
    '\u095A': 'g', '\u095B': 'z', '\u095C': 'r', '\u095D': 'rh', '\u095E': 'f',
  };
  const devMatras = {
    '\u093E': 'aa', '\u093F': 'i', '\u0940': 'ee', '\u0941': 'u', '\u0942': 'oo',
    '\u0943': 'ri', '\u0947': 'e', '\u0948': 'ai', '\u094B': 'o', '\u094C': 'au',
  };
  const devDigits = {
    '\u0966': '0', '\u0967': '1', '\u0968': '2', '\u0969': '3', '\u096A': '4',
    '\u096B': '5', '\u096C': '6', '\u096D': '7', '\u096E': '8', '\u096F': '9',
  };

  // Pre-compose nukta pairs if decomposed
  const normalized = text
    .replace(/\u0A38\u0A3C/g, '\u0A36')
    .replace(/\u0A16\u0A3C/g, '\u0A59')
    .replace(/\u0A17\u0A3C/g, '\u0A5A')
    .replace(/\u0A1C\u0A3C/g, '\u0A5B')
    .replace(/\u0A2B\u0A3C/g, '\u0A5E')
    .replace(/\u0A32\u0A3C/g, '\u0A33')
    .replace(/\u0915\u093C/g, '\u0958')
    .replace(/\u0916\u093C/g, '\u0959')
    .replace(/\u0917\u093C/g, '\u095A')
    .replace(/\u091C\u093C/g, '\u095B')
    .replace(/\u0921\u093C/g, '\u095C')
    .replace(/\u0922\u093C/g, '\u095D')
    .replace(/\u092B\u093C/g, '\u095E');

  const isIndicChar = (c) => /[\u0900-\u097F\u0A00-\u0A7F]/.test(c);
  let out = '';
  let geminate = false;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    const next = normalized[i + 1] || '';

    if (ch === '\u0A71') {
      geminate = true;
      continue;
    }

    if (gurmukhiDigits[ch]) { out += gurmukhiDigits[ch]; continue; }
    if (devDigits[ch]) { out += devDigits[ch]; continue; }
    if (ch === '\u0A02' || ch === '\u0A70' || ch === '\u0A01' || ch === '\u0902' || ch === '\u0901') {
      out += 'n';
      continue;
    }
    if (ch === '\u0903') { out += 'h'; continue; }
    if (ch === '\u0A4D' || ch === '\u094D' || ch === '\u0A3C' || ch === '\u093C') {
      continue;
    }

    if (gurmukhiVowels[ch]) { out += gurmukhiVowels[ch]; continue; }
    if (devVowels[ch]) { out += devVowels[ch]; continue; }

    const cons = gurmukhiConsonants[ch] || devConsonants[ch];
    if (cons) {
      if (geminate) {
        out += cons[0];
        geminate = false;
      }
      out += cons;
      const matra = gurmukhiMatras[next] || devMatras[next];
      if (matra) {
        out += matra;
        i++;
      } else if (next === '\u0A4D' || next === '\u094D') {
        i++;
      } else {
        const after = normalized[i + 1] || '';
        const after2 = normalized[i + 2] || '';
        if (isIndicChar(after) || (after === '\u0A71' && isIndicChar(after2))) {
          out += 'a';
        }
      }
      continue;
    }

    if (gurmukhiMatras[ch]) { out += gurmukhiMatras[ch]; continue; }
    if (devMatras[ch]) { out += devMatras[ch]; continue; }

    geminate = false;
    out += ch;
  }

  return out;
}

async function romanizeLyricsIfNeeded(text) {
  if (!text) return '';
  const pre = phoneticRomanize(text);
  // Return immediately for English, Gurmukhi, and Devanagari (0ms local transliteration)
  if (!/[\u0600-\u06FF\u0980-\u0D7F\u3040-\u30FF\uAC00-\uD7AF]/.test(pre)) {
    return pre;
  }
  const { meloApiKey } = readConfig();
  if (!meloApiKey) return pre;

  try {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(meloApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(4500),
        body: JSON.stringify({
          contents: [{
            role: 'user',
            parts: [{
              text: `Transliterate (romanize) these song lyrics into English/Latin letters ONLY (do NOT translate the meaning—keep the original Punjabi/Hindi/etc. words written in English letters). Keep EVERY [mm:ss.xx] timestamp and line break exact:\n\n${pre}`,
            }],
          }],
          generationConfig: { temperature: 0.1, maxOutputTokens: 2500 },
        }),
      }
    );
    if (!resp.ok) return pre;
    const data = await resp.json();
    const out = (data.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
    return out || pre;
  } catch {
    return pre;
  }
}

ipcMain.handle('music:get-lyrics', async (_event, { title, artist }) => {
  const cleanArtist = (artist || '').split(/[,&]/)[0].trim();
  const q = `${title || ''} ${cleanArtist}`.trim();
  if (!q) return { ok: false };

  const offKey = trackOfflineKey(title, artist);
  const offIdx = readOfflineIndex();
  const offHit = offIdx[offKey];
  if (offHit && (offHit.syncedLyrics || offHit.plainLyrics)) {
    return {
      ok: true,
      syncedLyrics: offHit.syncedLyrics || '',
      plainLyrics: offHit.plainLyrics || '',
      offline: true,
    };
  }

  if (lyricsCache.has(q)) return lyricsCache.get(q);

  try {
    const url = `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`;
    const list = await fetch(url, { headers: { 'User-Agent': 'RevifyApp/1.0' }, signal: AbortSignal.timeout(4500) }).then((r) => r.json());
    const hit = (Array.isArray(list) ? list : []).find((x) => x.syncedLyrics) || list?.[0];
    let syncedLyrics = hit?.syncedLyrics || '';
    let plainLyrics = hit?.plainLyrics || '';

    if (syncedLyrics) syncedLyrics = await romanizeLyricsIfNeeded(syncedLyrics);
    else if (plainLyrics) plainLyrics = await romanizeLyricsIfNeeded(plainLyrics);

    const res = {
      ok: Boolean(hit),
      syncedLyrics,
      plainLyrics,
    };
    lyricsCache.set(q, res);
    if (res.ok && (syncedLyrics || plainLyrics)) {
      const idx = readOfflineIndex();
      idx[offKey] = { ...(idx[offKey] || { key: offKey, title, artist }), syncedLyrics, plainLyrics };
      writeOfflineIndex(idx);
    }
    return res;
  } catch {
    return { ok: false, syncedLyrics: '', plainLyrics: '' };
  }
});

ipcMain.handle('music:resolve-stream', async (_event, { title, artist, cover, durationMs: hintDuration }) => {
  const cleanArtist = (artist || '').split(/[,&]/)[0].trim();
  const q = `${title || ''} ${cleanArtist}`.trim();
  if (!q) return { ok: false, url: null };

  const offKey = trackOfflineKey(title, artist);
  const offEntry = readOfflineIndex()[offKey];
  if (offEntry?.audioPath && fs.existsSync(offEntry.audioPath)) {
    return {
      ok: true,
      url: pathToFileURL(offEntry.audioPath).href,
      coverUrl: offEntry.coverPath && fs.existsSync(offEntry.coverPath) ? pathToFileURL(offEntry.coverPath).href : '',
      durationMs: offEntry.durationMs || hintDuration || 0,
      offline: true,
    };
  }

  if (streamCache.has(q)) {
    const cached = streamCache.get(q);
    cacheTrackOffline({ title, artist, cover, streamUrl: cached.url, durationMs: cached.durationMs });
    return { ok: true, ...cached };
  }

  try {
    const url = `https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${encodeURIComponent(q)}`;
    const d = await fetch(url, { signal: AbortSignal.timeout(6000) }).then((r) => r.json());
    const results = d?.data?.results || [];
    const pick = results[0];
    const link = pick?.downloadUrl?.slice(-1)?.[0]?.link || null;
    const durationMs = pick?.duration ? Number(pick.duration) * 1000 : 0;
    if (link) {
      const payload = { url: link, durationMs };
      streamCache.set(q, payload);
      cacheTrackOffline({ title, artist, cover, streamUrl: link, durationMs });
      return { ok: true, ...payload };
    }
  } catch {}
  return { ok: false, url: null };
});

ipcMain.handle('music:cache-track', async (_event, track) => {
  return await cacheTrackOffline(track);
});

ipcMain.handle('music:get-offline-tracks', async () => {
  const idx = readOfflineIndex();
  const tracks = Object.values(idx)
    .filter((e) => e.audioPath && fs.existsSync(e.audioPath))
    .sort((a, b) => (b.cachedAt || 0) - (a.cachedAt || 0))
    .map((e) => ({
      id: e.id || `offline_${e.key}`,
      title: e.title,
      artist: e.artist,
      cover: e.coverPath && fs.existsSync(e.coverPath) ? pathToFileURL(e.coverPath).href : '',
      durationMs: e.durationMs || 0,
      streamUrl: pathToFileURL(e.audioPath).href,
      offline: true,
    }));
  return { ok: true, tracks };
});

ipcMain.handle('music:delete-offline-track', async (_event, { title, artist }) => {
  const key = trackOfflineKey(title, artist);
  const idx = readOfflineIndex();
  const entry = idx[key];
  if (entry) {
    try { if (entry.audioPath && fs.existsSync(entry.audioPath)) fs.unlinkSync(entry.audioPath); } catch {}
    try { if (entry.coverPath && fs.existsSync(entry.coverPath)) fs.unlinkSync(entry.coverPath); } catch {}
    delete idx[key];
    writeOfflineIndex(idx);
  }
  return { ok: true };
});

ipcMain.handle('music:search-artists', async (_event, query) => {
  const q = (query || '').trim();
  if (!q) return { ok: true, artists: [] };
  try {
    const d = await fetch(`https://jiosaavn-api-privatecvc2.vercel.app/search/artists?query=${encodeURIComponent(q)}`, {
      signal: AbortSignal.timeout(4000),
    }).then((r) => r.json());
    const artists = (d?.data?.results || []).slice(0, 12).map((a) => ({
      name: decodeHtml(a.name),
      img: a.image?.slice(-1)?.[0]?.link || '',
    }));
    if (artists.length > 0) return { ok: true, artists };
  } catch {}
  try {
    const d = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=musicArtist&limit=10`, {
      signal: AbortSignal.timeout(4000),
    }).then((r) => r.json());
    return {
      ok: true,
      artists: (d?.results || []).map((a) => ({ name: a.artistName, img: '' })),
    };
  } catch {
    return { ok: false, artists: [] };
  }
});

ipcMain.handle('music:search-songs', async (_event, query) => {
  const q = (query || '').trim();
  if (!q) return { ok: true, tracks: [] };
  try {
    const url = `https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${encodeURIComponent(q)}`;
    const d = await fetch(url, { signal: AbortSignal.timeout(4000) }).then((r) => r.json());
    const results = d?.data?.results || [];
    const tracks = results.slice(0, 10).map((r) => ({
      id: `saavn_${r.id}`,
      title: decodeHtml(r.name),
      artist: decodeHtml(r.primaryArtists || ''),
      cover: r.image?.slice(-1)?.[0]?.link || '',
      durationMs: r.duration ? Number(r.duration) * 1000 : 0,
      streamUrl: r.downloadUrl?.slice(-1)?.[0]?.link || '',
    }));
    if (tracks.length > 0) return { ok: true, tracks };
  } catch {}

  // Fallback to iTunes search
  try {
    const itunesUrl = new URL('https://itunes.apple.com/search');
    itunesUrl.searchParams.set('term', q);
    itunesUrl.searchParams.set('entity', 'song');
    itunesUrl.searchParams.set('limit', '10');
    const data = await fetch(itunesUrl.toString(), { signal: AbortSignal.timeout(4000) }).then((r) => r.json());
    const tracks = (data.results || []).map((r) => ({
      id: String(r.trackId),
      title: r.trackName,
      artist: r.artistName,
      cover: (r.artworkUrl100 || '').replace('100x100bb', '400x400bb'),
      durationMs: r.trackTimeMillis || 0,
      previewUrl: r.previewUrl || '',
    }));
    return { ok: true, tracks };
  } catch (e) {
    // Offline fallback: search locally cached tracks
    const idx = readOfflineIndex();
    const ql = q.toLowerCase();
    const offlineMatches = Object.values(idx)
      .filter((item) => item.audioPath && fs.existsSync(item.audioPath) && (`${item.title} ${item.artist}`.toLowerCase().includes(ql)))
      .slice(0, 10)
      .map((item) => ({
        id: item.id || `offline_${item.key}`,
        title: item.title,
        artist: item.artist,
        cover: item.coverPath && fs.existsSync(item.coverPath) ? pathToFileURL(item.coverPath).href : '',
        durationMs: item.durationMs || 0,
        streamUrl: pathToFileURL(item.audioPath).href,
        offline: true,
      }));
    if (offlineMatches.length > 0) return { ok: true, tracks: offlineMatches, offline: true };
    return { ok: false, tracks: [], error: e.message };
  }
});

ipcMain.handle('music:artist-albums', async (_event, artistName) => {
  const name = (artistName || '').trim();
  if (!name) return { ok: false, albums: [] };

  const cfg = readConfig();
  if (cfg.spotifyClientId && cfg.spotifyClientSecret) {
    try {
      const token = await getSpotifyAppToken(cfg.spotifyClientId, cfg.spotifyClientSecret);
      const url = new URL('https://api.spotify.com/v1/search');
      url.searchParams.set('q', `artist:"${name}"`);
      url.searchParams.set('type', 'album');
      url.searchParams.set('market', 'IN');
      url.searchParams.set('limit', '6');
      const r = await fetch(url.toString(), { headers: { Authorization: `Bearer ${token}` } });
      if (r.ok) {
        const d = await r.json();
        const albums = (d.albums?.items || []).map((a) => ({
          id: a.id,
          title: a.name,
          artist: a.artists.map((x) => x.name).join(', '),
          cover: a.images?.[1]?.url || a.images?.[0]?.url || '',
        }));
        if (albums.length > 0) return { ok: true, albums };
      }
    } catch {}
  }

  try {
    const url = new URL('https://itunes.apple.com/search');
    url.searchParams.set('term', name);
    url.searchParams.set('entity', 'album');
    url.searchParams.set('limit', '6');
    const d = await fetch(url.toString()).then((r) => r.json());
    const albums = (d.results || [])
      .filter((r) => r.collectionName && r.artistName)
      .map((r) => ({
        id: String(r.collectionId),
        title: r.collectionName,
        artist: r.artistName,
        cover: (r.artworkUrl100 || '').replace('100x100bb', '400x400bb'),
      }));
    return { ok: true, albums };
  } catch (e) {
    return { ok: false, albums: [], error: e.message };
  }
});

ipcMain.handle('music:artist-tracks', async (_event, artistName) => {
  const name = (artistName || '').trim();
  if (!name) return { ok: false, tracks: [] };

  const cfg = readConfig();
  // Prefer Spotify Web API if configured
  if (cfg.spotifyClientId && cfg.spotifyClientSecret) {
    try {
      const token = await getSpotifyAppToken(cfg.spotifyClientId, cfg.spotifyClientSecret);
      const searchUrl = new URL('https://api.spotify.com/v1/search');
      searchUrl.searchParams.set('q', `artist:"${name}"`);
      searchUrl.searchParams.set('type', 'track');
      searchUrl.searchParams.set('market', 'IN');
      searchUrl.searchParams.set('limit', '20');
      const resp = await fetch(searchUrl.toString(), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.ok) {
        const data = await resp.json();
        const items = (data.tracks?.items || []).map((t) => ({
          id: t.id,
          title: t.name,
          artist: t.artists.map((a) => a.name).join(', '),
          cover: t.album?.images?.[1]?.url || t.album?.images?.[0]?.url || '',
          durationMs: t.duration_ms || 0,
          previewUrl: t.preview_url || '',
        }));
        if (items.length > 0) return { ok: true, tracks: items };
      }
    } catch {}
  }

  // Fallback: iTunes Search API (real tracks, artwork, durations, 30s previews, zero key needed)
  try {
    const itunesUrl = new URL('https://itunes.apple.com/search');
    itunesUrl.searchParams.set('term', name);
    itunesUrl.searchParams.set('entity', 'song');
    itunesUrl.searchParams.set('limit', '20');
    const resp = await fetch(itunesUrl.toString(), { signal: AbortSignal.timeout(4000) });
    const data = await resp.json();
    const tracks = (data.results || [])
      .filter((r) => r.trackName && r.artistName)
      .map((r) => ({
        id: String(r.trackId),
        title: r.trackName,
        artist: r.artistName,
        cover: (r.artworkUrl100 || '').replace('100x100bb', '400x400bb'),
        durationMs: r.trackTimeMillis || 0,
        previewUrl: r.previewUrl || '',
      }));
    return { ok: true, tracks };
  } catch (e) {
    // Offline fallback: search locally cached tracks for this artist
    const idx = readOfflineIndex();
    const ql = name.toLowerCase();
    const offlineMatches = Object.values(idx)
      .filter((item) => item.audioPath && fs.existsSync(item.audioPath) && (`${item.title} ${item.artist}`.toLowerCase().includes(ql)))
      .slice(0, 20)
      .map((item) => ({
        id: item.id || `offline_${item.key}`,
        title: item.title,
        artist: item.artist,
        cover: item.coverPath && fs.existsSync(item.coverPath) ? pathToFileURL(item.coverPath).href : '',
        durationMs: item.durationMs || 0,
        streamUrl: pathToFileURL(item.audioPath).href,
        offline: true,
      }));
    if (offlineMatches.length > 0) return { ok: true, tracks: offlineMatches, offline: true };
    return { ok: false, tracks: [], error: e.message };
  }
});

// IPC: Melo AI (Music-Only Assistant + Playlist Builder)
async function resolveSingleTrack(query) {
  const cfg = readConfig();
  if (cfg.spotifyClientId && cfg.spotifyClientSecret) {
    try {
      const token = await getSpotifyAppToken(cfg.spotifyClientId, cfg.spotifyClientSecret);
      const url = new URL('https://api.spotify.com/v1/search');
      url.searchParams.set('q', query);
      url.searchParams.set('type', 'track');
      url.searchParams.set('limit', '1');
      const r = await fetch(url.toString(), { headers: { Authorization: `Bearer ${token}` } });
      if (r.ok) {
        const d = await r.json();
        const t = d.tracks?.items?.[0];
        if (t) {
          return {
            id: t.id,
            title: t.name,
            artist: t.artists.map((a) => a.name).join(', '),
            cover: t.album?.images?.[1]?.url || t.album?.images?.[0]?.url || '',
            durationMs: t.duration_ms || 0,
            previewUrl: t.preview_url || '',
          };
        }
      }
    } catch {}
  }

  try {
    const url = new URL('https://itunes.apple.com/search');
    url.searchParams.set('term', query);
    url.searchParams.set('entity', 'song');
    url.searchParams.set('limit', '1');
    const d = await fetch(url.toString()).then((r) => r.json());
    const r = d.results?.[0];
    if (r?.trackName) {
      return {
        id: String(r.trackId),
        title: r.trackName,
        artist: r.artistName,
        cover: (r.artworkUrl100 || '').replace('100x100bb', '400x400bb'),
        durationMs: r.trackTimeMillis || 0,
        previewUrl: r.previewUrl || '',
      };
    }
  } catch {}
  return null;
}

ipcMain.handle('melo:chat', async (_event, { messages = [], userContext = {} }) => {
  const { meloApiKey } = readConfig();
  if (!meloApiKey) return { ok: false, error: 'Melo API key is not configured.' };

  const favs = (userContext.favoriteArtists || []).join(', ') || 'None yet';
  const langs = (userContext.languages || []).join(', ') || 'Any';
  const userName = userContext.name || 'friend';
  const recents = (userContext.recentSongs || []).slice(0, 8).map((s) => `${s.name} by ${s.sub}`).join(', ') || 'None yet';
  const liked = (userContext.likedSongs || []).slice(0, 8).map((s) => `${s.title} by ${s.artist}`).join(', ') || 'None yet';
  const existingPls = (userContext.playlists || [])
    .map((p) => `"${p.name}" (id: ${p.id}, songs: ${p.songCount})`)
    .join(', ') || 'None';

  const systemText = [
    `You are Melo, a smart, warm, music-obsessed companion inside the Revify music app.`,
    `IDENTITY RULE: Always refer to yourself as Melo ("I am Melo"). NEVER mention Gemini, Google, OpenAI, or being a language model/AI trained by Google.`,
    `USER CONTEXT: User's name is ${userName}. Favorite artists: ${favs}. Preferred languages: ${langs}. Recently played songs: ${recents}. Liked songs: ${liked}. User's existing playlists: ${existingPls}.`,
    `MUSIC-ONLY RULE: You ONLY answer questions about music, songs, artists, albums, playlists, genres, moods, lyrics, beats, production, concerts, or Revify. If the user asks anything unrelated to music (coding, math, politics, homework, general trivia, etc.), politely refuse in 1-2 short, playful sentences.`,
    `MOOD & COUNT ACCURACY: Match the requested mood and exact song count strictly! If the user asks for SAD / emotional / heartbreak songs, pick genuinely sad tracks ONLY (e.g., for Punjabi/Hindi: "Sidhu Moose Wala - 295", "Sidhu Moose Wala - Dear Mama", "Sidhu Moose Wala - Regret", "B Praak - Mann Bharrya", "B Praak - Filhaal", "Harrdy Sandhu - Kya Baat Ay", "Akhil - Khaab", "Arijit Singh - Channa Mereya", "Arijit Singh - Agar Tum Saath Ho", "Arijit Singh - Phir Bhi Tumko Chaahunga", "Arijit Singh - Hamari Adhuri Kahani", "Darshan Raval - Tera Zikr", "Atif Aslam - Tera Hua", "Jubin Nautiyal - Lut Gaye", "Anuv Jain - Husn", "Anuv Jain - Baarishein", "AP Dhillon - Tere Te", "Karan Aujla - Kya Baat Aa", "Diljit Dosanjh - Ik Kudi", "Amrinder Gill - Judaa"). NEVER put upbeat/hype/party songs like "Brown Munde", "Cheques", "So High", "Hass Hass", or "Winning Speech" in a sad playlist! If the user asks for N songs (e.g. 20 songs), provide at least N distinct song queries.`,
    `PERSONALITY: Always reply in helpful, natural 1-3 full sentences (NEVER give 1-word replies like "Chal" or "Okay"). Match the user's vibe (English or Hinglish) and be smart about music.`,
    `PLAYLIST CREATE OR EDIT TOOL: Whenever the user asks to create/edit/fix/update a playlist OR confirms your previous suggestion (e.g. "make it", "yes", "do it", "banade", "krde"), you MUST include EXACTLY ONE action tag at the very end of your message:`,
    `- To CREATE a new playlist: [[PLAYLIST:{"action":"create","name":"Playlist Title","description":"Short 1-line description","queries":["Artist - Song 1", ...]}]]`,
    `- To EDIT an existing playlist (when the user says edit/update/fix/replace/add to an existing playlist): [[PLAYLIST:{"action":"edit","targetPlaylistId":"<id from existing playlists>","mode":"replace","name":"Playlist Title","description":"Short 1-line description","queries":["Artist - Song 1", ...]}]] (use mode "append" if they want to add songs while keeping existing ones, or "replace" if they want to fix/replace the songs).`,
    `Do not mention the [[PLAYLIST:...]] tag in your visible text.`,
  ].join('\n');

  const contents = messages.slice(-12).map((m) => ({
    role: m.role === 'user' ? 'user' : 'model',
    parts: [{ text: m.text }],
  }));

  try {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(meloApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemText }] },
          contents,
          generationConfig: { temperature: 0.7, maxOutputTokens: 1500 },
        }),
      }
    );
    const data = await resp.json();
    if (!resp.ok) {
      return { ok: false, error: data.error?.message || 'Melo could not respond right now.' };
    }

    let rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || 'Ask me anything about music!';
    let playlistAction = null;

    const match = rawText.match(/\[\[PLAYLIST:([\s\S]*?)\]\]/);
    if (match) {
      rawText = rawText.replace(match[0], '').trim();
      if (!rawText) rawText = 'Done! Here is your playlist.';
      try {
        const spec = JSON.parse(match[1]);
        const queries = Array.isArray(spec.queries) ? spec.queries.slice(0, 25) : [];
        const resolved = await Promise.all(queries.map((q) => resolveSingleTrack(q)));
        const seenIds = new Set();
        const songs = resolved.filter((t) => {
          if (!t || seenIds.has(t.id)) return false;
          seenIds.add(t.id);
          return true;
        });
        playlistAction = {
          action: spec.action === 'edit' ? 'edit' : 'create',
          targetPlaylistId: spec.targetPlaylistId || null,
          mode: spec.mode === 'append' ? 'append' : 'replace',
          name: (spec.name || 'Melo Mix').slice(0, 60),
          desc: (spec.description || 'Curated by Melo AI').slice(0, 180),
          songs,
        };
      } catch {}
    }

    return { ok: true, reply: rawText, playlistAction };
  } catch (e) {
    return { ok: false, error: e.message || 'Network error reaching Melo.' };
  }
});

// IPC: Melo Listening Analyzer -> Personalized Song Suggestions
ipcMain.handle('melo:analyze-suggestions', async (_event, userContext = {}) => {
  const { meloApiKey } = readConfig();
  if (!meloApiKey) return { ok: false, tracks: [] };

  const recents = (userContext.recentSongs || []).slice(0, 8).map((s) => `${s.name} - ${s.sub}`).join(', ');
  const liked = (userContext.likedSongs || []).slice(0, 8).map((s) => `${s.title} - ${s.artist}`).join(', ');
  const favs = (userContext.favoriteArtists || []).join(', ');
  const langs = (userContext.languages || []).join(', ');
  if (!recents && !liked && !favs) return { ok: false, tracks: [] };

  const prompt = [
    `Analyze this user's listening profile and return ONLY a JSON array of 10 song query strings ("Artist - Song") they will love next.`,
    `Do NOT repeat songs already in their recents/liked list. Match their vibe, language, and artists.`,
    `Recently played: ${recents || 'None'}`,
    `Liked songs: ${liked || 'None'}`,
    `Favorite artists: ${favs || 'None'}`,
    `Languages: ${langs || 'Any'}`,
    `Respond with ONLY a valid JSON array of strings, nothing else.`,
  ].join('\n');

  try {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(meloApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.7, maxOutputTokens: 450 },
        }),
      }
    );
    if (!resp.ok) return { ok: false, tracks: [] };
    const data = await resp.json();
    const text = (data.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return { ok: false, tracks: [] };
    const queries = JSON.parse(jsonMatch[0]).slice(0, 10);
    const resolved = await Promise.all(queries.map((q) => resolveSingleTrack(q)));
    const seen = new Set();
    const tracks = resolved.filter((t) => {
      if (!t || seen.has(t.id)) return false;
      seen.add(t.id);
      return true;
    });
    return { ok: true, tracks };
  } catch {
    return { ok: false, tracks: [] };
  }
});

// IPC: Custom GitHub Self-Updater (dakugaming2011-droid/revify)
const GITHUB_REPO = 'dakugaming2011-droid/revify';
const UPDATE_FILES = [
  'index.html',
  'styles.css',
  'script.js',
  'preload.js',
  'main.js',
  'package.json',
];
const JS_COMMONJS_FILES = new Set(['main.js', 'preload.js']);
const JS_BROWSER_FILES = new Set(['script.js']);

let updateInProgress = false;
let cachedApiEtag = '';
let cachedApiSha = '';
const commitMessageCache = new Map();

function getLocalCommit() {
  const candidates = [];
  if (process.env.REVIFY_LIVE_MAIN === '1') {
    const liveDir = getUserDataPath('live-update');
    const liveVer = path.join(liveDir, 'version.json');
    const liveIndex = path.join(liveDir, 'index.html');
    if (fs.existsSync(liveVer) && fs.existsSync(liveIndex)) {
      candidates.push(liveVer);
    }
  }
  candidates.push(path.join(APP_ROOT, 'version.json'));
  candidates.push(path.join(__dirname, 'version.json'));
  for (const p of candidates) {
    const v = readJsonNoBomSync(p);
    if (v && v.commit) return String(v.commit).trim();
  }
  return '';
}

function githubHeaders() {
  const { githubToken } = readConfig();
  const h = { 'User-Agent': 'Revify-Updater' };
  if (githubToken) h.Authorization = `Bearer ${githubToken}`;
  return h;
}

function githubGitHeaders() {
  const { githubToken } = readConfig();
  const h = { 'User-Agent': 'git/2.40' };
  if (githubToken) {
    h.Authorization = `Basic ${Buffer.from(`x-access-token:${githubToken}`).toString('base64')}`;
  }
  return h;
}

function parseGitMainSha(buf) {
  let offset = 0;
  while (offset + 4 <= buf.length) {
    const lenHex = buf.toString('ascii', offset, offset + 4);
    const len = parseInt(lenHex, 16);
    if (Number.isNaN(len)) break;
    offset += 4;
    if (len === 0) continue;
    if (len < 4 || offset + (len - 4) > buf.length) break;
    const line = buf.toString('utf8', offset, offset + (len - 4));
    offset += len - 4;
    const clean = line.split('\0')[0].trim();
    const match = /^([0-9a-f]{40})\s+refs\/heads\/main$/i.exec(clean);
    if (match) return match[1].toLowerCase();
  }
  return '';
}

function validateJsSyntax(file, code) {
  if (JS_COMMONJS_FILES.has(file)) {
    new vm.Script(`(function(exports,require,module,__filename,__dirname){${code}\n})`, { filename: file });
  } else if (JS_BROWSER_FILES.has(file)) {
    new vm.Script(code, { filename: file });
  }
}

function unlinkIfSymlink(targetPath) {
  try {
    if (fs.existsSync(targetPath) && fs.lstatSync(targetPath).isSymbolicLink()) {
      fs.unlinkSync(targetPath);
    }
  } catch {}
}

function safeRmDir(dirPath) {
  unlinkIfSymlink(path.join(dirPath, 'node_modules'));
  fs.rmSync(dirPath, { recursive: true, force: true });
}

function copyDirFiles(srcDir, destDir) {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirFiles(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function getRemoteMainSha() {
  // Primary: Git Smart HTTP ref discovery (instant, no CDN cache, no REST API rate limit, no git binary needed)
  try {
    const resp = await fetchWithTimeout(
      `https://github.com/${GITHUB_REPO}.git/info/refs?service=git-upload-pack`,
      { headers: githubGitHeaders(), cache: 'no-store' },
      8000
    );
    if (resp.ok) {
      const sha = parseGitMainSha(Buffer.from(await resp.arrayBuffer()));
      if (sha) return sha;
    }
  } catch {}

  // Fallback 1: GitHub REST API with ETag caching
  try {
    const headers = githubHeaders();
    if (cachedApiEtag) headers['If-None-Match'] = cachedApiEtag;
    const resp = await fetchWithTimeout(
      `https://api.github.com/repos/${GITHUB_REPO}/commits/main`,
      { headers, cache: 'no-store' },
      8000
    );
    if (resp.status === 304 && cachedApiSha) {
      return cachedApiSha;
    }
    if (resp.ok) {
      const etag = resp.headers.get('etag');
      const data = await resp.json();
      if (data.sha) {
        cachedApiSha = data.sha.toLowerCase();
        if (etag) cachedApiEtag = etag;
        if (data.commit?.message) {
          commitMessageCache.set(cachedApiSha, String(data.commit.message).split('\n')[0].trim());
        }
        return cachedApiSha;
      }
    }
  } catch {}

  // Fallback 2: Local git credentials (useful for private repos without githubToken)
  try {
    const { stdout } = await execFileAsync(
      'git',
      ['ls-remote', `https://github.com/${GITHUB_REPO}.git`, 'refs/heads/main'],
      {
        cwd: APP_ROOT,
        timeout: 8000,
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
      }
    );
    const sha = (stdout || '').trim().split(/\s+/)[0];
    if (sha && /^[0-9a-f]{40}$/i.test(sha)) return sha.toLowerCase();
  } catch {}
  return '';
}

async function getCommitSummary(sha) {
  if (!sha) return '';
  if (commitMessageCache.has(sha)) return commitMessageCache.get(sha);
  try {
    const resp = await fetchWithTimeout(
      `https://api.github.com/repos/${GITHUB_REPO}/commits/${sha}`,
      { headers: githubHeaders(), cache: 'no-store' },
      6000
    );
    if (resp.ok) {
      const data = await resp.json();
      const msg = String(data.commit?.message || '').split('\n')[0].trim();
      commitMessageCache.set(sha, msg);
      return msg;
    }
  } catch {}
  return '';
}

async function syncAssetsFromGithub(remoteSha, destAssetsDir) {
  try {
    const listResp = await fetchWithTimeout(
      `https://api.github.com/repos/${GITHUB_REPO}/contents/assets?ref=${remoteSha}`,
      { headers: githubHeaders(), cache: 'no-store' },
      10000
    );
    if (!listResp.ok) return false;
    const entries = await listResp.json();
    if (!Array.isArray(entries)) return false;
    fs.mkdirSync(destAssetsDir, { recursive: true });
    for (const item of entries) {
      if (item && item.type === 'file' && item.name) {
        const assetUrl = `https://raw.githubusercontent.com/${GITHUB_REPO}/${remoteSha}/assets/${encodeURIComponent(item.name)}`;
        const r = await fetchWithTimeout(assetUrl, { headers: githubHeaders(), cache: 'no-store' }, 15000);
        if (r.ok) {
          fs.writeFileSync(path.join(destAssetsDir, item.name), Buffer.from(await r.arrayBuffer()));
        }
      }
    }
    return true;
  } catch {
    return false;
  }
}

ipcMain.handle('app:check-update', async () => {
  try {
    const remoteSha = await getRemoteMainSha();
    const localSha = getLocalCommit();
    if (!remoteSha) {
      return { updateAvailable: false, localSha, error: 'GitHub unreachable' };
    }
    if (!localSha || remoteSha !== localSha) {
      const commitMessage = await getCommitSummary(remoteSha);
      return { updateAvailable: true, remoteSha, localSha, commitMessage };
    }
    return { updateAvailable: false, remoteSha, localSha };
  } catch {
    return { updateAvailable: false };
  }
});

ipcMain.handle('app:apply-update', async () => {
  if (updateInProgress) {
    return { ok: false, error: 'Update already in progress' };
  }
  updateInProgress = true;
  const stageDir = getUserDataPath('live-update-staging');
  const liveDir = getUserDataPath('live-update');
  const prevDir = getUserDataPath('live-update-prev');
  try {
    const remoteSha = await getRemoteMainSha();
    if (!remoteSha) return { ok: false, error: 'GitHub unreachable' };

    try { safeRmDir(stageDir); } catch {}
    fs.mkdirSync(stageDir, { recursive: true });
    const stageAssets = path.join(stageDir, 'assets');
    fs.mkdirSync(stageAssets, { recursive: true });

    // Seed assets from installed bundle (and existing live-update if present) so existing images are preserved
    copyDirFiles(path.join(APP_ROOT, 'assets'), stageAssets);
    if (fs.existsSync(path.join(liveDir, 'assets'))) {
      copyDirFiles(path.join(liveDir, 'assets'), stageAssets);
    }

    // Download every required source file pinned to the exact commit SHA (bypasses /main/ CDN cache)
    let fetchedAll = true;
    for (const file of UPDATE_FILES) {
      const rawUrl = `https://raw.githubusercontent.com/${GITHUB_REPO}/${remoteSha}/${file}`;
      const r = await fetchWithTimeout(rawUrl, { headers: githubHeaders(), cache: 'no-store' }, 15000);
      if (!r.ok) {
        fetchedAll = false;
        break;
      }
      const content = (await r.text()).replace(/^\uFEFF/, '');
      if (!content.trim()) {
        fetchedAll = false;
        break;
      }
      validateJsSyntax(file, content);
      fs.writeFileSync(path.join(stageDir, file), content, 'utf8');
    }

    if (fetchedAll) {
      await syncAssetsFromGithub(remoteSha, stageAssets);
    } else {
      // Fallback for private repo or transient raw failure: clone/fetch shallow git mirror
      const repoDir = getUserDataPath('live-update-repo');
      const repoUrl = `https://github.com/${GITHUB_REPO}.git`;
      if (fs.existsSync(path.join(repoDir, '.git'))) {
        await execFileAsync('git', ['fetch', 'origin', 'main', '--depth', '1'], {
          cwd: repoDir,
          timeout: 25000,
          env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
        });
        await execFileAsync('git', ['reset', '--hard', 'origin/main'], { cwd: repoDir, timeout: 15000 });
      } else {
        fs.rmSync(repoDir, { recursive: true, force: true });
        await execFileAsync('git', ['clone', '--depth', '1', '--branch', 'main', repoUrl, repoDir], {
          timeout: 30000,
          env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
        });
      }

      for (const file of UPDATE_FILES) {
        const srcFile = path.join(repoDir, file);
        if (!fs.existsSync(srcFile)) {
          return { ok: false, error: `Missing ${file} in update` };
        }
        const content = fs.readFileSync(srcFile, 'utf8').replace(/^\uFEFF/, '');
        if (!content.trim()) {
          return { ok: false, error: `Empty ${file} in update` };
        }
        validateJsSyntax(file, content);
        fs.writeFileSync(path.join(stageDir, file), content, 'utf8');
      }
      copyDirFiles(path.join(repoDir, 'assets'), stageAssets);
    }

    if (!fs.existsSync(path.join(stageDir, 'index.html')) || !fs.existsSync(path.join(stageDir, 'main.js'))) {
      return { ok: false, error: 'Downloaded update is incomplete' };
    }

    const pkg = readJsonNoBomSync(path.join(stageDir, 'package.json'));
    const bundledVer = readJsonNoBomSync(path.join(APP_ROOT, 'version.json'));
    const nextVersion = {
      version: pkg?.version || '1.0.0',
      commit: remoteSha,
      baseCommit: bundledVer?.commit || '',
      updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(path.join(stageDir, 'version.json'), JSON.stringify(nextVersion, null, 2), 'utf8');

    // Atomic swap with rollback protection
    try { safeRmDir(prevDir); } catch {}
    let movedOld = false;
    try {
      if (fs.existsSync(liveDir)) {
        unlinkIfSymlink(path.join(liveDir, 'node_modules'));
        fs.renameSync(liveDir, prevDir);
        movedOld = true;
      }
      fs.renameSync(stageDir, liveDir);
    } catch (swapErr) {
      if (movedOld && !fs.existsSync(liveDir) && fs.existsSync(prevDir)) {
        try { fs.renameSync(prevDir, liveDir); } catch {}
      }
      throw swapErr;
    }

    const liveNm = path.join(liveDir, 'node_modules');
    const rootNm = path.join(APP_ROOT, 'node_modules');
    if (!fs.existsSync(liveNm) && fs.existsSync(rootNm)) {
      try { fs.symlinkSync(rootNm, liveNm, 'junction'); } catch {}
    }

    try { safeRmDir(prevDir); } catch {}

    // Clear live-main env vars so the relaunched process re-evaluates and loads the newly updated live-update/main.js
    setTimeout(() => {
      delete process.env.REVIFY_LIVE_MAIN;
      delete process.env.REVIFY_APP_ROOT;
      app.relaunch();
      app.exit(0);
    }, 200);
    return { ok: true, remoteSha };
  } catch (e) {
    try { safeRmDir(stageDir); } catch {}
    return { ok: false, error: e.message || 'Update failed' };
  } finally {
    updateInProgress = false;
  }
});

function resultPage(title, subtitle) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title>
  <style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#09090b;color:#fff;font-family:Inter,system-ui,sans-serif;text-align:center}
  .box{padding:32px 36px;border-radius:16px;background:#121215;border:1px solid rgba(255,255,255,.1)}
  h1{font-size:1.35rem;margin:0 0 8px}p{color:#a1a1aa;margin:0;font-size:.95rem}</style></head>
  <body><div class="box"><h1>${title}</h1><p>${subtitle}</p></div></body></html>`;
}
