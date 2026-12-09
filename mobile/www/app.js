(() => {
  const GITHUB_REPO = 'dakugaming2011-droid/revify';
  const OFFLINE_CACHE_NAME = 'revify-mobile-audio-v1';
  const OFFLINE_INDEX_KEY = 'revify_mobile_offline_v1';
  const RECENTS_KEY = 'revify_mobile_recents_v1';
  const LIKED_KEY = 'revify_mobile_liked_v1';
  const COMMIT_KEY = 'revify_mobile_commit_v1';
  const MELO_KEY = 'revify_mobile_melo_key_v1';

  const ARTISTS = [
    { name: 'Sidhu Moose Wala', img: 'https://i.scdn.co/image/ab6761610000e5eb4a9a9b516958e3f5b130a865' },
    { name: 'Karan Aujla', img: 'https://i.scdn.co/image/ab6761610000e5eb3f6a8d08e3570116403c40d2' },
    { name: 'Shubh', img: 'https://i.scdn.co/image/ab6761610000e5eb75e4d453797a2c7c8d67eb73' },
    { name: 'AP Dhillon', img: 'https://i.scdn.co/image/ab6761610000e5eb2b47f3d5898b44c9b2e83c24' },
    { name: 'Diljit Dosanjh', img: 'https://i.scdn.co/image/ab6761610000e5ebfc043bea91ac91c222d235c9' },
    { name: 'Arijit Singh', img: 'https://i.scdn.co/image/ab6761610000e5eb5ba2d75eb08a2d672f9b69b7' },
    { name: 'Atif Aslam', img: 'https://i.scdn.co/image/ab6761610000e5ebc40600e02356cc86f0debe84' },
  ];

  const readJSON = (k, fb) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? fb; } catch { return fb; } };
  const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  const $ = (id) => document.getElementById(id);
  const mTrendingRow = $('mTrendingRow');
  const mArtistsRow = $('mArtistsRow');
  const mRecentList = $('mRecentList');
  const mSearchInput = $('mSearchInput');
  const mSearchResults = $('mSearchResults');
  const mLibraryList = $('mLibraryList');
  const mMiniPlayer = $('mMiniPlayer');
  const mMiniPlayBtn = $('mMiniPlayBtn');
  const mMiniDlBtn = $('mMiniDlBtn');
  const mNpSheet = $('mNpSheet');
  const mNpPlay = $('mNpPlay');
  const mNpLikeBtn = $('mNpLikeBtn');
  const mNpLyricsScroll = $('mNpLyricsScroll');
  const mUpdateBtn = $('mUpdateBtn');
  const mOfflinePill = $('mOfflinePill');

  let audio = null;
  let currentTrack = null;
  let queue = [];
  let queueIdx = 0;
  let syncedLines = [];
  let activeLyricIdx = -1;
  let libTab = 'downloads';

  const trackKey = (t) => `${t?.title || ''}::${(t?.artist || '').split(/[,&]/)[0]}`.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const fmtSec = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  function phoneticRomanize(text) {
    if (!text) return '';
    const gV = { '\u0A05':'a','\u0A06':'aa','\u0A07':'i','\u0A08':'ee','\u0A09':'u','\u0A0A':'oo','\u0A0F':'e','\u0A10':'ai','\u0A13':'o','\u0A14':'au' };
    const gC = { '\u0A15':'k','\u0A16':'kh','\u0A17':'g','\u0A18':'gh','\u0A1A':'ch','\u0A1B':'chh','\u0A1C':'j','\u0A1D':'jh','\u0A1F':'t','\u0A20':'th','\u0A21':'d','\u0A22':'dh','\u0A23':'n','\u0A24':'t','\u0A25':'th','\u0A26':'d','\u0A27':'dh','\u0A28':'n','\u0A2A':'p','\u0A2B':'ph','\u0A2C':'b','\u0A2D':'bh','\u0A2E':'m','\u0A2F':'y','\u0A30':'r','\u0A32':'l','\u0A35':'v','\u0A36':'sh','\u0A38':'s','\u0A39':'h','\u0A59':'kh','\u0A5B':'z','\u0A5C':'r','\u0A5E':'f' };
    const gM = { '\u0A3E':'aa','\u0A3F':'i','\u0A40':'ee','\u0A41':'u','\u0A42':'oo','\u0A47':'e','\u0A48':'ai','\u0A4B':'o','\u0A4C':'au' };
    let out = '', gem = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i], nx = text[i + 1] || '';
      if (ch === '\u0A71') { gem = true; continue; }
      if (ch === '\u0A02' || ch === '\u0A70') { out += 'n'; continue; }
      if (ch === '\u0A4D' || ch === '\u0A3C') continue;
      if (gV[ch]) { out += gV[ch]; continue; }
      if (gC[ch]) {
        if (gem) { out += gC[ch][0]; gem = false; }
        out += gC[ch];
        if (gM[nx]) { out += gM[nx]; i++; }
        else if (nx === '\u0A4D') i++;
        else if (/[\u0A00-\u0A7F]/.test(nx)) out += 'a';
        continue;
      }
      if (gM[ch]) { out += gM[ch]; continue; }
      gem = false; out += ch;
    }
    return out;
  }

  async function downloadTrackOffline(track) {
    if (!track || !track.title) return false;
    const key = trackKey(track);
    const idx = readJSON(OFFLINE_INDEX_KEY, {});
    let url = track.streamUrl;
    if (!url || !url.startsWith('http')) {
      const q = `${track.title} ${(track.artist || '').split(/[,&]/)[0]}`.trim();
      try {
        const d = await fetch(`https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${encodeURIComponent(q)}`).then((r) => r.json());
        url = d?.data?.results?.[0]?.downloadUrl?.slice(-1)?.[0]?.link || '';
      } catch {}
    }
    if (!url) return false;
    try {
      const cache = await caches.open(OFFLINE_CACHE_NAME);
      const resp = await fetch(url);
      if (!resp.ok) return false;
      const cacheKey = `/offline/${key}.m4a`;
      await cache.put(cacheKey, resp);
      idx[key] = { ...track, key, cacheKey, cachedAt: Date.now() };
      writeJSON(OFFLINE_INDEX_KEY, idx);
      return true;
    } catch {
      return false;
    }
  }

  async function getPlayableUrl(track) {
    const key = trackKey(track);
    const idx = readJSON(OFFLINE_INDEX_KEY, {});
    if (idx[key]?.cacheKey) {
      try {
        const cache = await caches.open(OFFLINE_CACHE_NAME);
        const match = await cache.match(idx[key].cacheKey);
        if (match) {
          const blob = await match.blob();
          return URL.createObjectURL(blob);
        }
      } catch {}
    }
    if (track.streamUrl && track.streamUrl.startsWith('http')) {
      downloadTrackOffline(track);
      return track.streamUrl;
    }
    const q = `${track.title} ${(track.artist || '').split(/[,&]/)[0]}`.trim();
    const d = await fetch(`https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${encodeURIComponent(q)}`).then((r) => r.json());
    const url = d?.data?.results?.[0]?.downloadUrl?.slice(-1)?.[0]?.link || '';
    if (url) {
      track.streamUrl = url;
      downloadTrackOffline(track);
    }
    return url;
  }

  async function searchSaavn(query) {
    try {
      const d = await fetch(`https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${encodeURIComponent(query)}`, {
        signal: AbortSignal.timeout(4500),
      }).then((r) => r.json());
      return (d?.data?.results || []).slice(0, 12).map((r) => ({
        id: `saavn_${r.id}`,
        title: (r.name || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"'),
        artist: (r.primaryArtists || '').replace(/&amp;/g, '&'),
        cover: r.image?.slice(-1)?.[0]?.link || 'assets/revify-logo.png',
        durationMs: Number(r.duration || 0) * 1000,
        streamUrl: r.downloadUrl?.slice(-1)?.[0]?.link || '',
      }));
    } catch {
      const idx = Object.values(readJSON(OFFLINE_INDEX_KEY, {}));
      const ql = query.toLowerCase();
      return idx.filter((t) => `${t.title} ${t.artist}`.toLowerCase().includes(ql));
    }
  }

  function parseLrc(lrc) {
    const out = [];
    for (const raw of (lrc || '').split('\n')) {
      const m = raw.match(/\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\](.*)/);
      if (!m) continue;
      const text = m[4].trim();
      if (!text) continue;
      const sec = Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number(m[3].padEnd(3, '0')) / 1000 : 0);
      out.push({ timeSec: sec, text });
    }
    return out;
  }

  async function loadLyrics(track) {
    syncedLines = [];
    activeLyricIdx = -1;
    mNpLyricsScroll.innerHTML = `<div class="m-empty">Loading lyrics...</div>`;
    const key = trackKey(track);
    const idx = readJSON(OFFLINE_INDEX_KEY, {});
    let rawLrc = idx[key]?.syncedLyrics || '';
    if (!rawLrc && navigator.onLine) {
      try {
        const q = `${track.title} ${(track.artist || '').split(/[,&]/)[0]}`.trim();
        const list = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(4000) }).then((r) => r.json());
        const hit = (Array.isArray(list) ? list : []).find((x) => x.syncedLyrics) || list?.[0];
        rawLrc = hit?.syncedLyrics || hit?.plainLyrics || '';
        if (rawLrc) {
          rawLrc = phoneticRomanize(rawLrc);
          if (idx[key]) { idx[key].syncedLyrics = rawLrc; writeJSON(OFFLINE_INDEX_KEY, idx); }
        }
      } catch {}
    }
    if (currentTrack?.id !== track.id) return;
    syncedLines = parseLrc(rawLrc);
    if (syncedLines.length > 0) {
      mNpLyricsScroll.innerHTML = syncedLines.map((l, i) => `<div class="m-lyric" data-idx="${i}">${l.text}</div>`).join('');
    } else if (rawLrc) {
      mNpLyricsScroll.innerHTML = rawLrc.split('\n').filter(Boolean).map((l) => `<div class="m-lyric">${l}</div>`).join('');
    } else {
      mNpLyricsScroll.innerHTML = `<div class="m-empty">No lyrics available.</div>`;
    }
  }

  function updateLyrics(sec) {
    if (syncedLines.length === 0) return;
    let next = -1;
    for (let i = 0; i < syncedLines.length; i++) {
      if (sec >= syncedLines[i].timeSec) next = i;
      else break;
    }
    if (next === activeLyricIdx) return;
    activeLyricIdx = next;
    const nodes = mNpLyricsScroll.querySelectorAll('.m-lyric');
    nodes.forEach((n, i) => {
      n.classList.toggle('active', i === activeLyricIdx);
      n.classList.toggle('past', activeLyricIdx >= 0 && i < activeLyricIdx);
    });
    const active = nodes[activeLyricIdx];
    if (active) {
      const box = mNpLyricsScroll.getBoundingClientRect();
      const lr = active.getBoundingClientRect();
      const top = Math.max(0, mNpLyricsScroll.scrollTop + (lr.top - box.top) - (mNpLyricsScroll.clientHeight - active.offsetHeight) * 0.45);
      mNpLyricsScroll.scrollTo({ top, behavior: 'smooth' });
    }
  }

  setInterval(() => {
    if (audio && !audio.paused && syncedLines.length > 0) updateLyrics(audio.currentTime + 0.28);
  }, 60);

  async function playTrack(track, list = null, idx = 0) {
    if (!track) return;
    if (Array.isArray(list)) { queue = list; queueIdx = idx; }
    if (currentTrack?.id === track.id && audio) {
      if (audio.paused) audio.play().catch(() => {});
      else audio.pause();
      syncUi();
      return;
    }
    if (audio) { audio.pause(); audio = null; }
    currentTrack = track;

    const recents = readJSON(RECENTS_KEY, []).filter((x) => x.title !== track.title);
    recents.unshift(track);
    writeJSON(RECENTS_KEY, recents.slice(0, 20));
    renderTrackList(mRecentList, recents.slice(0, 10));

    syncUi();
    loadLyrics(track);

    const url = await getPlayableUrl(track);
    if (!url || currentTrack?.id !== track.id) return;
    audio = new Audio(url);
    audio.addEventListener('timeupdate', () => {
      if (!audio || !audio.duration) return;
      $('mNpCur').textContent = fmtSec(audio.currentTime);
      $('mNpTot').textContent = fmtSec(audio.duration);
      $('mNpSeekFill').style.width = `${(audio.currentTime / audio.duration) * 100}%`;
    });
    audio.addEventListener('ended', () => {
      if (queue.length > 0) playTrack(queue[(queueIdx + 1) % queue.length], queue, (queueIdx + 1) % queue.length);
    });
    audio.play().catch(() => {});
    syncUi();
  }

  function syncUi() {
    if (!currentTrack) return;
    mMiniPlayer.hidden = false;
    $('mMiniCover').src = currentTrack.cover || 'assets/revify-logo.png';
    $('mMiniTitle').textContent = currentTrack.title;
    $('mMiniArtist').textContent = currentTrack.artist;
    $('mNpCover').src = currentTrack.cover || 'assets/revify-logo.png';
    $('mNpTitle').textContent = currentTrack.title;
    $('mNpArtist').textContent = currentTrack.artist;
    const playing = Boolean(audio && !audio.paused);
    mMiniPlayBtn.classList.toggle('is-playing', playing);
    mNpPlay.classList.toggle('is-playing', playing);
    const dlIdx = readJSON(OFFLINE_INDEX_KEY, {});
    mMiniDlBtn.classList.toggle('active', Boolean(dlIdx[trackKey(currentTrack)]));
    const liked = readJSON(LIKED_KEY, []).some((x) => x.title === currentTrack.title);
    mNpLikeBtn.classList.toggle('active', liked);
  }

  function renderTrackList(el, tracks) {
    if (!tracks || tracks.length === 0) {
      el.innerHTML = `<div class="m-empty">Nothing here yet.</div>`;
      return;
    }
    const dlIdx = readJSON(OFFLINE_INDEX_KEY, {});
    el.innerHTML = tracks.map((t, i) => `
      <div class="m-row ${currentTrack?.title === t.title ? 'playing' : ''}" data-play-i="${i}">
        <img src="${t.cover || 'assets/revify-logo.png'}" alt="" loading="lazy" />
        <div class="m-row-info">
          <div class="m-row-title">${t.title}</div>
          <div class="m-row-sub">${t.artist}</div>
        </div>
        <button type="button" class="m-row-act ${dlIdx[trackKey(t)] ? 'active' : ''}" data-dl-i="${i}" aria-label="Download">
          <svg viewBox="0 0 16 16"><path d="M8 1.5a.75.75 0 0 1 .75.75v6.44l1.97-1.97a.75.75 0 1 1 1.06 1.06l-3.25 3.25a.75.75 0 0 1-1.06 0L4.22 7.78a.75.75 0 0 1 1.06-1.06l1.97 1.97V2.25A.75.75 0 0 1 8 1.5zM2.75 13a.75.75 0 0 0 0 1.5h10.5a.75.75 0 0 0 0-1.5H2.75z"/></svg>
        </button>
      </div>`).join('');
    el._tracks = tracks;
    el.onclick = async (e) => {
      const dl = e.target.closest('[data-dl-i]');
      if (dl) {
        e.stopPropagation();
        const t = el._tracks[Number(dl.dataset.dlI)];
        if (t && await downloadTrackOffline(t)) dl.classList.add('active');
        return;
      }
      const row = e.target.closest('[data-play-i]');
      if (row) {
        const idx = Number(row.dataset.playI);
        playTrack(el._tracks[idx], el._tracks, idx);
      }
    };
  }

  async function bootHome() {
    mArtistsRow.innerHTML = ARTISTS.map((a) => `
      <button type="button" class="m-card artist" data-artist="${a.name}">
        <img src="${a.img}" alt="${a.name}" />
        <div class="m-card-title">${a.name}</div>
      </button>`).join('');
    mArtistsRow.onclick = async (e) => {
      const btn = e.target.closest('[data-artist]');
      if (!btn) return;
      const name = btn.dataset.artist;
      const info = ARTISTS.find((x) => x.name === name);
      $('mArtistName').textContent = name;
      $('mArtistImg').src = info?.img || 'assets/revify-logo.png';
      document.querySelectorAll('.m-view').forEach((v) => { v.hidden = true; });
      $('viewArtist').hidden = false;
      const tracks = await searchSaavn(name);
      renderTrackList($('mArtistTracks'), tracks);
    };

    const trending = await searchSaavn('Sidhu Moose Wala');
    mTrendingRow.innerHTML = trending.map((t, i) => `
      <button type="button" class="m-card" data-trend-i="${i}">
        <img src="${t.cover}" alt="${t.title}" />
        <div class="m-card-title">${t.title}</div>
        <div class="m-card-sub">${t.artist}</div>
      </button>`).join('');
    mTrendingRow.onclick = (e) => {
      const card = e.target.closest('[data-trend-i]');
      if (card) playTrack(trending[Number(card.dataset.trendI)], trending, Number(card.dataset.trendI));
    };
    renderTrackList(mRecentList, readJSON(RECENTS_KEY, []).slice(0, 10));
  }

  function renderLibrary() {
    if (libTab === 'downloads') {
      const list = Object.values(readJSON(OFFLINE_INDEX_KEY, {})).sort((a, b) => (b.cachedAt || 0) - (a.cachedAt || 0));
      renderTrackList(mLibraryList, list);
    } else {
      renderTrackList(mLibraryList, readJSON(LIKED_KEY, []));
    }
  }

  document.querySelectorAll('.m-nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.m-nav-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const tab = btn.dataset.tab;
      document.querySelectorAll('.m-view').forEach((v) => { v.hidden = true; });
      $({ home:'viewHome', search:'viewSearch', melo:'viewMelo', library:'viewLibrary' }[tab]).hidden = false;
      if (tab === 'library') renderLibrary();
    });
  });

  document.querySelectorAll('.m-lib-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.m-lib-tab').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      libTab = btn.dataset.libTab;
      renderLibrary();
    });
  });

  $('mArtistBack').onclick = () => {
    $('viewArtist').hidden = true;
    $('viewHome').hidden = false;
  };

  let searchTimer = null;
  mSearchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    const q = mSearchInput.value.trim();
    if (!q) return;
    searchTimer = setTimeout(async () => renderTrackList(mSearchResults, await searchSaavn(q)), 300);
  });

  $('mMiniOpen').onclick = () => { mNpSheet.hidden = false; };
  $('mNpClose').onclick = () => { mNpSheet.hidden = true; };
  mMiniPlayBtn.onclick = () => playTrack(currentTrack);
  mNpPlay.onclick = () => playTrack(currentTrack);
  mMiniDlBtn.onclick = async () => { if (currentTrack && await downloadTrackOffline(currentTrack)) syncUi(); };
  mNpLikeBtn.onclick = () => {
    if (!currentTrack) return;
    let liked = readJSON(LIKED_KEY, []);
    if (liked.some((x) => x.title === currentTrack.title)) liked = liked.filter((x) => x.title !== currentTrack.title);
    else liked.unshift(currentTrack);
    writeJSON(LIKED_KEY, liked);
    syncUi();
  };

  $('mNpNext').onclick = () => { if (queue.length) playTrack(queue[(queueIdx + 1) % queue.length], queue, (queueIdx + 1) % queue.length); };
  $('mNpPrev').onclick = () => { if (queue.length) playTrack(queue[(queueIdx - 1 + queue.length) % queue.length], queue, (queueIdx - 1 + queue.length) % queue.length); };
  $('mNpSeekTrack').onclick = (e) => {
    if (!audio || !audio.duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    audio.currentTime = ((e.clientX - rect.left) / rect.width) * audio.duration;
  };

  // Melo AI Chat
  $('mMeloKeyBtn').onclick = () => {
    const k = prompt('Enter Gemini API key for Melo AI:', localStorage.getItem(MELO_KEY) || '');
    if (k !== null) localStorage.setItem(MELO_KEY, k.trim());
  };
  $('mMeloForm').onsubmit = async (e) => {
    e.preventDefault();
    const msg = $('mMeloInput').value.trim();
    if (!msg) return;
    $('mMeloInput').value = '';
    $('mMeloFeed').innerHTML += `<div class="m-melo-bubble user">${msg}</div>`;
    const key = localStorage.getItem(MELO_KEY) || '';
    if (!key) {
      $('mMeloFeed').innerHTML += `<div class="m-melo-bubble bot">Tap "API Key" above to connect Melo AI.</div>`;
      return;
    }
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(key)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: 'You are Melo, Revify music assistant. Never say you are Gemini. Only answer music questions.' }] },
          contents: [{ role: 'user', parts: [{ text: msg }] }],
        }),
      }).then((x) => x.json());
      const reply = r.candidates?.[0]?.content?.parts?.[0]?.text || 'Ask me about songs or artists.';
      $('mMeloFeed').innerHTML += `<div class="m-melo-bubble bot">${reply}</div>`;
    } catch {
      $('mMeloFeed').innerHTML += `<div class="m-melo-bubble bot">Melo is offline right now.</div>`;
    }
  };

  // Mobile OTA Updater (checks GitHub main commits every 30s)
  const checkMobileUpdate = async () => {
    if (!navigator.onLine) return;
    try {
      const d = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/commits/main`, { headers: { 'User-Agent': 'Revify-Mobile' } }).then((r) => r.json());
      const localSha = localStorage.getItem(COMMIT_KEY) || '';
      if (d.sha && !localSha) { localStorage.setItem(COMMIT_KEY, d.sha); return; }
      if (d.sha && localSha && d.sha !== localSha) mUpdateBtn.hidden = false;
    } catch {}
  };
  mUpdateBtn.onclick = async () => {
    mUpdateBtn.textContent = 'Updating...';
    try {
      const [css, js, c] = await Promise.all([
        fetch(`https://raw.githubusercontent.com/${GITHUB_REPO}/main/mobile/www/styles.css`).then((r) => r.text()),
        fetch(`https://raw.githubusercontent.com/${GITHUB_REPO}/main/mobile/www/app.js`).then((r) => r.text()),
        fetch(`https://api.github.com/repos/${GITHUB_REPO}/commits/main`).then((r) => r.json()),
      ]);
      if (css && js) {
        localStorage.setItem('revify_mobile_ota_css', css);
        localStorage.setItem('revify_mobile_ota_js', js);
        if (c.sha) localStorage.setItem(COMMIT_KEY, c.sha);
        location.reload();
      }
    } catch {
      mUpdateBtn.textContent = 'Update';
    }
  };
  checkMobileUpdate();
  setInterval(checkMobileUpdate, 30 * 1000);

  const syncNet = () => { mOfflinePill.hidden = navigator.onLine; };
  syncNet();
  window.addEventListener('online', syncNet);
  window.addEventListener('offline', syncNet);

  bootHome();
  setTimeout(() => $('mSplash').classList.add('done'), 850);
})();
