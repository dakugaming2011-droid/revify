import { connect } from 'cloudflare:sockets';

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function jsonResp(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function parseRedisUrl(rawUrl) {
  const u = new URL(rawUrl);
  return {
    hostname: u.hostname,
    port: Number(u.port) || (u.protocol === 'rediss:' ? 6380 : 6379),
    username: u.username ? decodeURIComponent(u.username) : '',
    password: u.password ? decodeURIComponent(u.password) : '',
    tls: u.protocol === 'rediss:',
  };
}

function encodeRespCommand(args) {
  const chunks = [encoder.encode(`*${args.length}\r\n`)];
  for (const arg of args) {
    const bytes = encoder.encode(String(arg ?? ''));
    chunks.push(encoder.encode(`$${bytes.length}\r\n`));
    chunks.push(bytes);
    chunks.push(encoder.encode('\r\n'));
  }
  const total = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

class RespReader {
  constructor(readable) {
    this.reader = readable.getReader();
    this.buf = new Uint8Array(0);
    this.pos = 0;
  }

  async ensure(n) {
    while (this.buf.length - this.pos < n) {
      const { value, done } = await this.reader.read();
      if (done) throw new Error('Redis connection closed');
      const rem = this.buf.length - this.pos;
      const next = new Uint8Array(rem + value.length);
      if (rem > 0) next.set(this.buf.subarray(this.pos), 0);
      next.set(value, rem);
      this.buf = next;
      this.pos = 0;
    }
  }

  async readLine() {
    while (true) {
      for (let i = this.pos; i + 1 < this.buf.length; i++) {
        if (this.buf[i] === 13 && this.buf[i + 1] === 10) {
          const line = decoder.decode(this.buf.subarray(this.pos, i));
          this.pos = i + 2;
          return line;
        }
      }
      await this.ensure(this.buf.length - this.pos + 1);
    }
  }

  async readValue() {
    await this.ensure(1);
    const prefix = this.buf[this.pos++];
    if (prefix === 43) return await this.readLine(); // + Simple String
    if (prefix === 45) throw new Error(await this.readLine()); // - Error
    if (prefix === 58) return Number(await this.readLine()); // : Integer
    if (prefix === 36) {
      // $ Bulk String
      const len = Number(await this.readLine());
      if (len < 0) return null;
      await this.ensure(len + 2);
      const data = decoder.decode(this.buf.subarray(this.pos, this.pos + len));
      this.pos += len + 2;
      return data;
    }
    if (prefix === 42) {
      // * Array
      const count = Number(await this.readLine());
      if (count < 0) return null;
      const arr = [];
      for (let i = 0; i < count; i++) arr.push(await this.readValue());
      return arr;
    }
    throw new Error(`Unexpected RESP prefix: ${prefix}`);
  }

  async close() {
    try { await this.reader.cancel(); } catch {}
  }
}

async function redisExec(env, commands) {
  if (!env.REDIS_URL) throw new Error('REDIS_URL is not configured');
  const cfg = parseRedisUrl(env.REDIS_URL);
  const socket = connect(
    { hostname: cfg.hostname, port: cfg.port },
    cfg.tls ? { secureTransport: 'on' } : {}
  );
  const writer = socket.writable.getWriter();
  const reader = new RespReader(socket.readable);
  try {
    if (cfg.password) {
      const authCmd = cfg.username && cfg.username !== 'default'
        ? ['AUTH', cfg.username, cfg.password]
        : ['AUTH', cfg.password];
      await writer.write(encodeRespCommand(authCmd));
      await reader.readValue();
    }
    const results = [];
    for (const cmd of commands) {
      await writer.write(encodeRespCommand(cmd));
      results.push(await reader.readValue());
    }
    return results;
  } finally {
    try { writer.releaseLock(); } catch {}
    await reader.close();
    try { await socket.close(); } catch {}
  }
}

async function redisGet(env, key) {
  const [val] = await redisExec(env, [['GET', key]]);
  return val;
}

async function redisSet(env, key, val) {
  await redisExec(env, [['SET', key, val]]);
}

async function redisDel(env, key) {
  await redisExec(env, [['DEL', key]]);
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function hashPasswordPbkdf2(password) {
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const salt = bytesToHex(saltBytes);
  const iters = 100000;
  const keyMat = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: iters },
    keyMat,
    256
  );
  return `pbkdf2:${iters}:${salt}:${bytesToHex(new Uint8Array(bits))}`;
}

async function verifyPassword(password, stored) {
  if (!stored || typeof stored !== 'string') return false;
  if (stored.startsWith('pbkdf2:')) {
    const parts = stored.split(':');
    if (parts.length !== 4) return false;
    const iters = Number(parts[1]);
    const salt = parts[2];
    const expected = hexToBytes(parts[3]);
    const keyMat = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: iters },
      keyMat,
      expected.length * 8
    );
    return timingSafeEqual(new Uint8Array(bits), expected);
  }
  return false;
}

function stripPassword(user) {
  if (!user || typeof user !== 'object') return user;
  const copy = { ...user };
  delete copy.passwordHash;
  return copy;
}

function safeJson(raw, fallback = null) {
  try { return raw ? JSON.parse(raw) : fallback; } catch { return fallback; }
}

async function readBody(request) {
  const text = await request.text();
  if (text.length > 2_000_000) throw new Error('Payload too large');
  return text ? JSON.parse(text) : {};
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: JSON_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    try {
      // Health check
      if (request.method === 'GET' && (path === '/' || path === '/health')) {
        const res = {
          ok: true,
          service: 'revify-api',
          hasGoogle: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
          hasRedis: Boolean(env.REDIS_URL),
          hasMelo: Boolean(env.MELO_API_KEY),
        };
        if (url.searchParams.get('check') === 'redis' && env.REDIS_URL) {
          const [pong] = await redisExec(env, [['PING']]);
          res.redis = pong;
        }
        return jsonResp(res);
      }

      // Public non-secret config
      if (request.method === 'GET' && path === '/config') {
        return jsonResp({
          ok: true,
          googleClientId: env.GOOGLE_CLIENT_ID || '',
          hasGoogle: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
          hasRedis: Boolean(env.REDIS_URL),
          hasMelo: Boolean(env.MELO_API_KEY),
        });
      }

      if (request.method !== 'POST') {
        return jsonResp({ ok: false, error: 'Not found' }, 404);
      }

      const body = await readBody(request);

      // Auth: Get State
      if (path === '/auth/state') {
        const deviceId = String(body.deviceId || '').trim();
        if (!deviceId) return jsonResp({ ok: false, error: 'Missing deviceId' }, 400);
        const [rawSession, rawPrefs] = await redisExec(env, [
          ['GET', `revify:session:${deviceId}`],
          ['GET', `revify:prefs:${deviceId}`],
        ]);
        let session = safeJson(rawSession, null);
        if (session?.email && session?.provider) {
          const userRaw = await redisGet(env, `revify:user:${session.provider}:${session.email.toLowerCase()}`);
          const userRec = safeJson(userRaw, null);
          if (userRec) session = { ...session, ...stripPassword(userRec) };
        }
        const prefs = safeJson(rawPrefs, { privateSession: false, reduceMotion: false });
        return jsonResp({ ok: true, session, prefs });
      }

      // Auth: Register
      if (path === '/auth/register') {
        const deviceId = String(body.deviceId || '').trim();
        const username = String(body.username || '').trim();
        const email = String(body.email || '').trim();
        const password = String(body.password || '');
        if (!username || !email || !password) {
          return jsonResp({ ok: false, error: 'Please fill in all fields.' });
        }
        const emailKey = `revify:user:email:${email.toLowerCase()}`;
        const unameKey = `revify:username:${username.toLowerCase()}`;
        const [exEmail, exUname] = await redisExec(env, [['GET', emailKey], ['GET', unameKey]]);
        if (exEmail || exUname) {
          return jsonResp({ ok: false, error: 'An account with this email or username already exists.' });
        }
        const user = {
          username,
          name: username,
          email,
          passwordHash: await hashPasswordPbkdf2(password),
          provider: 'email',
          bio: '',
          photo: null,
          colorIdx: Math.floor(Math.random() * 5),
        };
        const session = stripPassword(user);
        const cmds = [
          ['SET', emailKey, JSON.stringify(user)],
          ['SET', unameKey, email.toLowerCase()],
        ];
        if (deviceId) cmds.push(['SET', `revify:session:${deviceId}`, JSON.stringify(session)]);
        await redisExec(env, cmds);
        return jsonResp({ ok: true, user: session });
      }

      // Auth: Login
      if (path === '/auth/login') {
        const deviceId = String(body.deviceId || '').trim();
        const identifier = String(body.identifier || '').trim().toLowerCase();
        const password = String(body.password || '');
        let email = identifier;
        if (!identifier.includes('@')) {
          const mapped = await redisGet(env, `revify:username:${identifier}`);
          if (!mapped) return jsonResp({ ok: false, error: 'Invalid credentials. Register first or check your password.' });
          email = mapped;
        }
        const raw = await redisGet(env, `revify:user:email:${email}`);
        const user = safeJson(raw, null);
        if (!user) return jsonResp({ ok: false, error: 'Invalid credentials. Register first or check your password.' });
        if (!user.passwordHash?.startsWith('pbkdf2:')) {
          return jsonResp({ ok: false, error: 'Please sign in with Google or register a new account.' });
        }
        const valid = await verifyPassword(password, user.passwordHash);
        if (!valid) return jsonResp({ ok: false, error: 'Invalid credentials. Register first or check your password.' });
        const session = stripPassword(user);
        if (deviceId) await redisSet(env, `revify:session:${deviceId}`, JSON.stringify(session));
        return jsonResp({ ok: true, user: session });
      }

      // Auth: Update Profile / Playlists / Liked / History
      if (path === '/auth/update-profile') {
        const deviceId = String(body.deviceId || '').trim();
        const user = body.user;
        if (!user?.email || !user?.provider) return jsonResp({ ok: false, error: 'Missing user' });
        const cleanUser = stripPassword(user);
        const key = `revify:user:${cleanUser.provider}:${cleanUser.email.toLowerCase()}`;
        const existing = safeJson(await redisGet(env, key), {});
        const merged = { ...existing, ...cleanUser };
        const cmds = [['SET', key, JSON.stringify(merged)]];
        if (deviceId) cmds.push(['SET', `revify:session:${deviceId}`, JSON.stringify(stripPassword(merged))]);
        await redisExec(env, cmds);
        return jsonResp({ ok: true, user: stripPassword(merged) });
      }

      // Auth: Switch Account
      if (path === '/auth/switch-account') {
        const deviceId = String(body.deviceId || '').trim();
        const user = body.user;
        if (!user?.email) return jsonResp({ ok: false });
        let target = stripPassword(user);
        if (target.provider) {
          const stored = safeJson(await redisGet(env, `revify:user:${target.provider}:${target.email.toLowerCase()}`), null);
          if (stored) target = { ...target, ...stripPassword(stored) };
        }
        if (deviceId) await redisSet(env, `revify:session:${deviceId}`, JSON.stringify(target));
        return jsonResp({ ok: true, user: target });
      }

      // Auth: Save Prefs
      if (path === '/auth/save-prefs') {
        const deviceId = String(body.deviceId || '').trim();
        if (deviceId) await redisSet(env, `revify:prefs:${deviceId}`, JSON.stringify(body.prefs || {}));
        return jsonResp({ ok: true });
      }

      // Auth: Logout
      if (path === '/auth/logout') {
        const deviceId = String(body.deviceId || '').trim();
        if (deviceId) await redisDel(env, `revify:session:${deviceId}`);
        return jsonResp({ ok: true });
      }

      // Google OAuth PKCE Token Exchange (keeps GOOGLE_CLIENT_SECRET hidden on Cloudflare)
      if (path === '/oauth/google/exchange') {
        if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
          return jsonResp({ ok: false, error: 'Google sign-in is not configured on server.' }, 500);
        }
        const deviceId = String(body.deviceId || '').trim();
        const code = String(body.code || '');
        const codeVerifier = String(body.codeVerifier || '');
        const redirectUri = String(body.redirectUri || '');
        if (!code || !codeVerifier || !redirectUri.startsWith('http://127.0.0.1:')) {
          return jsonResp({ ok: false, error: 'Invalid OAuth callback parameters.' }, 400);
        }

        const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: env.GOOGLE_CLIENT_ID,
            client_secret: env.GOOGLE_CLIENT_SECRET,
            code,
            code_verifier: codeVerifier,
            grant_type: 'authorization_code',
            redirect_uri: redirectUri,
          }).toString(),
        });
        const tokenData = await tokenResp.json();
        if (!tokenResp.ok || !tokenData.access_token) {
          return jsonResp({ ok: false, error: tokenData.error_description || 'Google token exchange failed.' });
        }

        const profileResp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        });
        const profile = await profileResp.json();
        if (!profileResp.ok || !profile.email) {
          return jsonResp({ ok: false, error: 'Could not load Google profile.' });
        }

        let user = {
          name: profile.name || profile.email.split('@')[0],
          email: profile.email,
          photo: profile.picture || null,
          bio: '',
          colorIdx: Math.floor(Math.random() * 5),
          provider: 'google',
        };

        if (env.REDIS_URL) {
          const userKey = `revify:user:google:${profile.email.toLowerCase()}`;
          const existing = safeJson(await redisGet(env, userKey), null);
          if (existing) {
            const customPhoto = existing.photo && existing.photo.startsWith('data:') ? existing.photo : null;
            user = {
              ...user,
              ...existing,
              name: existing.customProfile && existing.name ? existing.name : (profile.name || user.name),
              email: profile.email,
              photo: customPhoto || profile.picture || existing.photo || null,
            };
          }
          const cmds = [['SET', userKey, JSON.stringify(user)]];
          if (deviceId) cmds.push(['SET', `revify:session:${deviceId}`, JSON.stringify(user)]);
          await redisExec(env, cmds);
        }

        return jsonResp({ ok: true, user });
      }

      // Melo AI Proxy (keeps MELO_API_KEY hidden on Cloudflare)
      if (path === '/melo/generate') {
        if (!env.MELO_API_KEY) {
          return jsonResp({ ok: false, error: 'Melo is not configured on server.' }, 500);
        }
        const rawPayload = body.payload && typeof body.payload === 'object' ? body.payload : {};
        const safePayload = {};
        if (rawPayload.systemInstruction) safePayload.systemInstruction = rawPayload.systemInstruction;
        if (rawPayload.contents) safePayload.contents = rawPayload.contents;
        if (rawPayload.generationConfig) safePayload.generationConfig = rawPayload.generationConfig;
        const geminiResp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(env.MELO_API_KEY)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(safePayload),
          }
        );
        const data = await geminiResp.json();
        if (!geminiResp.ok) {
          return jsonResp({ ok: false, error: data.error?.message || 'Melo could not respond right now.' });
        }
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
        return jsonResp({ ok: true, text });
      }

      return jsonResp({ ok: false, error: 'Not found' }, 404);
    } catch (e) {
      return jsonResp({ ok: false, error: e.message || 'Server error' }, 500);
    }
  },
};
