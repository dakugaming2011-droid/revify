(() => {
  const GITHUB_REPO = 'dakugaming2011-droid/revify';
  const OFFLINE_CACHE_NAME = 'revify-mobile-audio-v1';
  const OFFLINE_INDEX_KEY = 'revify_mobile_offline_v1';
  const RECENTS_KEY = 'revify_mobile_recents_v1';
  const LIKED_KEY = 'revify_mobile_liked_v1';
  const SAVED_KEY = 'revify_mobile_saved_v1';
  const PLAYLISTS_KEY = 'revify_mobile_playlists_v1';
  const FOLLOWED_KEY = 'revify_mobile_followed_v1';
  const COMMIT_KEY = 'revify_mobile_commit_v1';
  const MELO_KEY = 'revify_mobile_melo_key_v1';

  const DEFAULT_ARTISTS = [
    { name: 'Sidhu Moose Wala', img: 'https://i.scdn.co/image/ab6761610000e5eb4a9a9b516958e3f5b130a865' },
    { name: 'Shubh', img: 'https://i.scdn.co/image/ab6761610000e5eb75e4d453797a2c7c8d67eb73' },
    { name: 'Karan Aujla', img: 'https://i.scdn.co/image/ab6761610000e5eb3f6a8d08e3570116403c40d2' },
    { name: 'AP Dhillon', img: 'https://i.scdn.co/image/ab6761610000e5eb2b47f3d5898b44c9b2e83c24' },
    { name: 'Diljit Dosanjh', img: 'https://i.scdn.co/image/ab6761610000e5ebfc043bea91ac91c222d235c9' },
    { name: 'Arijit Singh', img: 'https://i.scdn.co/image/ab6761610000e5eb5ba2d75eb08a2d672f9b69b7' },
    { name: 'Atif Aslam', img: 'https://i.scdn.co/image/ab6761610000e5ebc40600e02356cc86f0debe84' },
  ];

  const readJSON = (k, fb) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? fb; } catch { return fb; } };
  const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const decHtml = (s) => (s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;/g, "'");
  const $ = (id) => document.getElementById(id);

  let audio = null;
  let currentTrack = null;
  let queue = [];
  let queueIdx = 0;
  let isShuffle = false;
  let isRepeat = false;
  let syncedLines = [];
  let activeLyricIdx = -1;
  let libTab = 'recents';
  let searchFilter = 'all';
  let lastSearchData = { artists: [], songs: [], albums: [] };
  let activeTab = 'home';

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
    } catch { return false; }
  }

  async function getPlayableUrl(track) {
    const key = trackKey(track);
    const idx = readJSON(OFFLINE_INDEX_KEY, {});
    if (idx[key]?.cacheKey) {
      try {
        const cache = await caches.open(OFFLINE_CACHE_NAME);
        const match = await cache.match(idx[key].cacheKey);
        if (match) return URL.createObjectURL(await match.blob());
      } catch {}
    }
    if (track.streamUrl && track.streamUrl.startsWith('http')) {
      downloadTrackOffline(track);
      return track.streamUrl;
    }
    const q = `${track.title} ${(track.artist || '').split(/[,&]/)[0]}`.trim();
    const d = await fetch(`https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${encodeURIComponent(q)}`).then((r) => r.json());
    const url = d?.data?.results?.[0]?.downloadUrl?.slice(-1)?.[0]?.link || '';
    if (url) { track.streamUrl = url; downloadTrackOffline(track); }
    return url;
  }

  async function searchSongsLive(query) {
    try {
      const d = await fetch(`https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${encodeURIComponent(query)}`, {
        signal: AbortSignal.timeout(4500),
      }).then((r) => r.json());
      return (d?.data?.results || []).slice(0, 15).map((r) => ({
        id: `saavn_${r.id}`,
        title: decHtml(r.name),
        artist: decHtml(r.primaryArtists),
        cover: r.image?.slice(-1)?.[0]?.link || 'assets/revify-logo.png',
        durationMs: Number(r.duration || 0) * 1000,
        streamUrl: r.downloadUrl?.slice(-1)?.[0]?.link || '',
      }));
    } catch {
      const ql = query.toLowerCase();
      return Object.values(readJSON(OFFLINE_INDEX_KEY, {})).filter((t) => `${t.title} ${t.artist}`.toLowerCase().includes(ql));
    }
  }

  async function searchArtistsLive(query) {
    try {
      const d = await fetch(`https://jiosaavn-api-privatecvc2.vercel.app/search/artists?query=${encodeURIComponent(query)}`, {
        signal: AbortSignal.timeout(4500),
      }).then((r) => r.json());
      const list = (d?.data?.results || []).map((a) => ({
        id: a.id,
        name: decHtml(a.name),
        img: a.image?.slice(-1)?.[0]?.link || 'assets/revify-logo.png',
      }));
      if (list.length > 0) return list;
    } catch {}
    try {
      const d = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=musicArtist&limit=10`, {
        signal: AbortSignal.timeout(4000),
      }).then((r) => r.json());
      return (d?.results || []).map((a) => ({
        id: String(a.artistId),
        name: a.artistName,
        img: 'assets/revify-logo.png',
      }));
    } catch { return []; }
  }

  async function searchAlbumsLive(query) {
    try {
      const d = await fetch(`https://jiosaavn-api-privatecvc2.vercel.app/search/albums?query=${encodeURIComponent(query)}`, {
        signal: AbortSignal.timeout(4500),
      }).then((r) => r.json());
      return (d?.data?.results || []).slice(0, 10).map((a) => ({
        id: a.id,
        title: decHtml(a.name),
        artist: decHtml(a.primaryArtists || a.artist || ''),
        cover: a.image?.slice(-1)?.[0]?.link || 'assets/revify-logo.png',
      }));
    } catch { return []; }
  }

  function parseLrc(lrc) {
    const out = [];
    for (const raw of (lrc || '').split('\n')) {
      const m = raw.match(/\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\](.*)/);
      if (!m || !m[4].trim()) continue;
      out.push({ timeSec: Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number(m[3].padEnd(3, '0')) / 1000 : 0), text: m[4].trim() });
    }
    return out;
  }

  async function loadLyrics(track) {
    syncedLines = [];
    activeLyricIdx = -1;
    $('mNpLyricsScroll').innerHTML = `<div class="m-empty">Loading lyrics...</div>`;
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
      $('mNpLyricsScroll').innerHTML = syncedLines.map((l, i) => `<div class="m-lyric" data-idx="${i}">${l.text}</div>`).join('');
    } else if (rawLrc) {
      $('mNpLyricsScroll').innerHTML = rawLrc.split('\n').filter(Boolean).map((l) => `<div class="m-lyric">${l}</div>`).join('');
    } else {
      $('mNpLyricsScroll').innerHTML = `<div class="m-empty">No lyrics available.</div>`;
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
    const nodes = $('mNpLyricsScroll').querySelectorAll('.m-lyric');
    nodes.forEach((n, i) => {
      n.classList.toggle('active', i === activeLyricIdx);
      n.classList.toggle('past', activeLyricIdx >= 0 && i < activeLyricIdx);
    });
    const active = nodes[activeLyricIdx];
    if (active && !$('mNpLyricsDrawer').hidden) active.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
    writeJSON(RECENTS_KEY, recents.slice(0, 25));
    if (activeTab === 'library' && libTab === 'recents') renderLibrary();

    syncUi();
    loadLyrics(track);

    const url = await getPlayableUrl(track);
    if (!url || currentTrack?.id !== track.id) return;
    audio = new Audio(url);
    audio.addEventListener('timeupdate', () => {
      if (!audio || !audio.duration) return;
      const pct = (audio.currentTime / audio.duration) * 100;
      $('mNpCur').textContent = fmtSec(audio.currentTime);
      $('mNpTot').textContent = fmtSec(audio.duration);
      $('mNpSeekFill').style.width = `${pct}%`;
      $('mMiniProgFill').style.width = `${pct}%`;
    });
    audio.addEventListener('ended', () => {
      if (isRepeat) { audio.currentTime = 0; audio.play().catch(() => {}); return; }
      playNext();
    });
    audio.play().catch(() => {});
    syncUi();
  }

  function playNext() {
    if (!queue.length) return;
    queueIdx = isShuffle ? Math.floor(Math.random() * queue.length) : (queueIdx + 1) % queue.length;
    playTrack(queue[queueIdx], queue, queueIdx);
  }

  function syncUi() {
    if (!currentTrack) return;
    $('mMiniPlayer').hidden = false;
    $('mMiniCover').src = currentTrack.cover || 'assets/revify-logo.png';
    $('mMiniTitle').textContent = currentTrack.title;
    $('mMiniArtist').textContent = currentTrack.artist;
    $('mNpCover').src = currentTrack.cover || 'assets/revify-logo.png';
    $('mNpTitle').textContent = currentTrack.title;
    $('mNpArtist').textContent = currentTrack.artist;
    const playing = Boolean(audio && !audio.paused);
    $('mMiniPlayBtn').classList.toggle('is-playing', playing);
    $('mNpPlay').classList.toggle('is-playing', playing);
    const dlIdx = readJSON(OFFLINE_INDEX_KEY, {});
    $('mNpDlBtn').classList.toggle('active', Boolean(dlIdx[trackKey(currentTrack)]));
    $('mNpLikeBtn').classList.toggle('active', readJSON(LIKED_KEY, []).some((x) => x.title === currentTrack.title));
  }

  function renderTrackRows(el, tracks, showPlayCircle = false) {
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
        ${showPlayCircle
          ? `<button type="button" class="m-row-play" aria-label="Play"><svg viewBox="0 0 16 16"><path d="M3 1.713a.7.7 0 0 1 1.05-.607l10.89 6.288a.7.7 0 0 1 0 1.212L4.05 14.894A.7.7 0 0 1 3 14.288V1.713z"/></svg></button>`
          : `<button type="button" class="m-row-act ${dlIdx[trackKey(t)] ? 'active' : ''}" data-dl-i="${i}" aria-label="Download"><svg viewBox="0 0 16 16"><path d="M8 1.5a.75.75 0 0 1 .75.75v6.44l1.97-1.97a.75.75 0 1 1 1.06 1.06l-3.25 3.25a.75.75 0 0 1-1.06 0L4.22 7.78a.75.75 0 0 1 1.06-1.06l1.97 1.97V2.25A.75.75 0 0 1 8 1.5zM2.75 13a.75.75 0 0 0 0 1.5h10.5a.75.75 0 0 0 0-1.5H2.75z"/></svg></button>`}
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

  async function openArtistDetail(artist) {
    document.querySelectorAll('.m-view').forEach((v) => { v.hidden = true; });
    $('viewDetail').hidden = false;
    $('mDetailHero').hidden = false;
    $('mDetailImg').src = artist.img || 'assets/revify-logo.png';
    $('mDetailTitle').textContent = artist.name;
    $('mDetailSub').textContent = 'Artist • Popular';
    $('mDetailList').innerHTML = `<div class="m-empty">Loading songs...</div>`;
    const followed = readJSON(FOLLOWED_KEY, []);
    if (!followed.some((a) => a.name === artist.name)) {
      followed.unshift(artist);
      writeJSON(FOLLOWED_KEY, followed.slice(0, 40));
    }
    const tracks = await searchSongsLive(artist.name);
    renderTrackRows($('mDetailList'), tracks);
  }

  function renderSearchView() {
    const { artists, songs, albums } = lastSearchData;
    const box = $('mSearchResults');
    if (!artists.length && !songs.length && !albums.length) {
      box.innerHTML = `<div class="m-empty">No results found.</div>`;
      return;
    }
    let html = '';
    if (searchFilter === 'all' && artists[0]) {
      const top = artists[0];
      html += `<div class="m-section-head"><h2>Top result</h2></div>
        <div class="m-row" data-open-artist="0">
          <img class="circle" src="${top.img}" alt="" />
          <div class="m-row-info"><div class="m-row-title">${top.name}</div><div class="m-row-sub">Artist</div></div>
          <span class="m-chevron">&rsaquo;</span>
        </div>`;
    }
    if ((searchFilter === 'artists') || (searchFilter === 'all' && artists.length > 1)) {
      const list = searchFilter === 'artists' ? artists : artists.slice(1, 5);
      if (list.length) {
        html += `<div class="m-section-head"><h2>Artists</h2></div>` + list.map((a) => {
          const idx = artists.indexOf(a);
          return `<div class="m-row" data-open-artist="${idx}">
            <img class="circle" src="${a.img}" alt="" />
            <div class="m-row-info"><div class="m-row-title">${a.name}</div><div class="m-row-sub">Artist</div></div>
            <span class="m-chevron">&rsaquo;</span>
          </div>`;
        }).join('');
      }
    }
    if ((searchFilter === 'all' || searchFilter === 'songs') && songs.length) {
      html += `<div class="m-section-head"><h2>Songs</h2></div>` + songs.map((t, i) => `
        <div class="m-row" data-s-song="${i}">
          <img src="${t.cover}" alt="" />
          <div class="m-row-info"><div class="m-row-title">${t.title}</div><div class="m-row-sub">${t.artist}</div></div>
        </div>`).join('');
    }
    if ((searchFilter === 'all' || searchFilter === 'albums') && albums.length) {
      html += `<div class="m-section-head"><h2>Albums</h2></div>` + albums.map((al, i) => `
        <div class="m-row" data-s-album="${i}">
          <img src="${al.cover}" alt="" />
          <div class="m-row-info"><div class="m-row-title">${al.title}</div><div class="m-row-sub">${al.artist}</div></div>
          <span class="m-chevron">&rsaquo;</span>
        </div>`).join('');
    }
    box.innerHTML = html;
    box.onclick = (e) => {
      const aRow = e.target.closest('[data-open-artist]');
      if (aRow) { openArtistDetail(artists[Number(aRow.dataset.openArtist)]); return; }
      const sRow = e.target.closest('[data-s-song]');
      if (sRow) { const idx = Number(sRow.dataset.sSong); playTrack(songs[idx], songs, idx); return; }
      const alRow = e.target.closest('[data-s-album]');
      if (alRow) { const al = albums[Number(alRow.dataset.sAlbum)]; openArtistDetail({ name: al.title, img: al.cover }); }
    };
  }

  function renderLibrary() {
    if (libTab === 'recents') {
      renderTrackRows($('mLibraryList'), readJSON(RECENTS_KEY, []));
    } else {
      const pls = readJSON(PLAYLISTS_KEY, []);
      if (!pls.length) {
        $('mLibraryList').innerHTML = `<div class="m-empty">Tap + to create a playlist.</div>`;
        return;
      }
      $('mLibraryList').innerHTML = pls.map((p, i) => `
        <div class="m-row" data-open-pl="${i}">
          <img src="${p.songs?.[0]?.cover || 'assets/revify-logo.png'}" alt="" />
          <div class="m-row-info"><div class="m-row-title">${p.name}</div><div class="m-row-sub">${(p.songs || []).length} songs</div></div>
          <span class="m-chevron">&rsaquo;</span>
        </div>`).join('');
      $('mLibraryList').onclick = (e) => {
        const row = e.target.closest('[data-open-pl]');
        if (!row) return;
        const p = pls[Number(row.dataset.openPl)];
        document.querySelectorAll('.m-view').forEach((v) => { v.hidden = true; });
        $('viewDetail').hidden = false;
        $('mDetailHero').hidden = true;
        renderTrackRows($('mDetailList'), p.songs || []);
      };
    }
  }

  async function bootHome() {
    $('mArtistsRow').innerHTML = DEFAULT_ARTISTS.map((a, i) => `
      <button type="button" class="m-card artist" data-def-a="${i}">
        <img src="${a.img}" alt="${a.name}" />
        <div class="m-card-title">${a.name}</div>
      </button>`).join('');
    $('mArtistsRow').onclick = (e) => {
      const btn = e.target.closest('[data-def-a]');
      if (btn) openArtistDetail(DEFAULT_ARTISTS[Number(btn.dataset.defA)]);
    };

    const [trending, albums] = await Promise.all([
      searchSongsLive('Sidhu Moose Wala'),
      searchAlbumsLive('Karan Aujla'),
    ]);

    $('mTrendingRow').innerHTML = trending.slice(0, 10).map((t, i) => `
      <button type="button" class="m-card" data-trend-i="${i}">
        <img src="${t.cover}" alt="${t.title}" />
        <div class="m-card-title">${t.title}</div>
        <div class="m-card-sub">${t.artist}</div>
      </button>`).join('');
    $('mTrendingRow').onclick = (e) => {
      const card = e.target.closest('[data-trend-i]');
      if (card) playTrack(trending[Number(card.dataset.trendI)], trending, Number(card.dataset.trendI));
    };

    $('mAlbumsRow').innerHTML = albums.slice(0, 10).map((al, i) => `
      <button type="button" class="m-card" data-alb-i="${i}">
        <img src="${al.cover}" alt="${al.title}" />
        <div class="m-card-title">${al.title}</div>
        <div class="m-card-sub">${al.artist}</div>
      </button>`).join('');
    $('mAlbumsRow').onclick = (e) => {
      const card = e.target.closest('[data-alb-i]');
      if (card) { const al = albums[Number(card.dataset.albI)]; openArtistDetail({ name: al.title, img: al.cover }); }
    };

    const meloSug = trending.slice(0, 5);
    renderTrackRows($('mMeloHomeList'), meloSug, true);
    renderTrackRows($('mMeloTabSuggested'), meloSug, true);
  }

  document.querySelectorAll('.m-nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.m-nav-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeTab = btn.dataset.tab;
      document.querySelectorAll('.m-view').forEach((v) => { v.hidden = true; });
      $({ home: 'viewHome', search: 'viewSearch', library: 'viewLibrary', melo: 'viewMelo' }[activeTab]).hidden = false;
      if (activeTab === 'library') renderLibrary();
    });
  });

  document.querySelectorAll('[data-lib-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-lib-tab]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      libTab = btn.dataset.libTab;
      renderLibrary();
    });
  });

  document.querySelectorAll('[data-lib-sec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sec = btn.dataset.libSec;
      document.querySelectorAll('.m-view').forEach((v) => { v.hidden = true; });
      $('viewDetail').hidden = false;
      $('mDetailHero').hidden = true;
      if (sec === 'downloads') {
        renderTrackRows($('mDetailList'), Object.values(readJSON(OFFLINE_INDEX_KEY, {})));
      } else if (sec === 'liked') {
        renderTrackRows($('mDetailList'), readJSON(LIKED_KEY, []));
      } else if (sec === 'saved') {
        renderTrackRows($('mDetailList'), readJSON(SAVED_KEY, []));
      } else if (sec === 'artists') {
        const list = readJSON(FOLLOWED_KEY, DEFAULT_ARTISTS);
        $('mDetailList').innerHTML = list.map((a, i) => `
          <div class="m-row" data-fa="${i}">
            <img class="circle" src="${a.img || 'assets/revify-logo.png'}" alt="" />
            <div class="m-row-info"><div class="m-row-title">${a.name}</div><div class="m-row-sub">Artist</div></div>
            <span class="m-chevron">&rsaquo;</span>
          </div>`).join('');
        $('mDetailList').onclick = (e) => {
          const r = e.target.closest('[data-fa]');
          if (r) openArtistDetail(list[Number(r.dataset.fa)]);
        };
      }
    });
  });

  $('mDetailBack').onclick = () => {
    $('viewDetail').hidden = true;
    $({ home: 'viewHome', search: 'viewSearch', library: 'viewLibrary', melo: 'viewMelo' }[activeTab]).hidden = false;
  };

  $('mNewPlaylistBtn').onclick = () => {
    const name = prompt('Playlist name:');
    if (!name || !name.trim()) return;
    const pls = readJSON(PLAYLISTS_KEY, []);
    pls.unshift({ name: name.trim(), songs: currentTrack ? [currentTrack] : [] });
    writeJSON(PLAYLISTS_KEY, pls);
    libTab = 'playlists';
    renderLibrary();
  };

  let sTimer = null;
  $('mSearchInput').addEventListener('input', () => {
    const q = $('mSearchInput').value.trim();
    $('mSearchClear').hidden = !q;
    clearTimeout(sTimer);
    if (!q) return;
    sTimer = setTimeout(async () => {
      const [artists, songs, albums] = await Promise.all([
        searchArtistsLive(q),
        searchSongsLive(q),
        searchAlbumsLive(q),
      ]);
      lastSearchData = { artists, songs, albums };
      renderSearchView();
    }, 280);
  });
  $('mSearchClear').onclick = () => {
    $('mSearchInput').value = '';
    $('mSearchClear').hidden = true;
    $('mSearchResults').innerHTML = `<div class="m-empty">Search any singer, song, or album worldwide</div>`;
  };
  document.querySelectorAll('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-filter]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      searchFilter = btn.dataset.filter;
      renderSearchView();
    });
  });

  $('mMiniOpen').onclick = () => { $('mNpSheet').hidden = false; };
  $('mNpClose').onclick = () => { $('mNpSheet').hidden = true; };
  $('mMiniPlayBtn').onclick = () => playTrack(currentTrack);
  $('mMiniNextBtn').onclick = playNext;
  $('mNpPlay').onclick = () => playTrack(currentTrack);
  $('mNpNext').onclick = playNext;
  $('mNpPrev').onclick = () => { if (queue.length) playTrack(queue[(queueIdx - 1 + queue.length) % queue.length], queue, (queueIdx - 1 + queue.length) % queue.length); };
  $('mNpShuffle').onclick = () => { isShuffle = !isShuffle; $('mNpShuffle').classList.toggle('active', isShuffle); };
  $('mNpRepeat').onclick = () => { isRepeat = !isRepeat; $('mNpRepeat').classList.toggle('active', isRepeat); };
  $('mNpDlBtn').onclick = async () => { if (currentTrack && await downloadTrackOffline(currentTrack)) syncUi(); };
  $('mNpLikeBtn').onclick = () => {
    if (!currentTrack) return;
    let liked = readJSON(LIKED_KEY, []);
    if (liked.some((x) => x.title === currentTrack.title)) liked = liked.filter((x) => x.title !== currentTrack.title);
    else liked.unshift(currentTrack);
    writeJSON(LIKED_KEY, liked);
    syncUi();
  };
  $('mNpSeekTrack').onclick = (e) => {
    if (!audio || !audio.duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    audio.currentTime = ((e.clientX - rect.left) / rect.width) * audio.duration;
  };
  $('mNpLyricsBtn').onclick = () => {
    const show = $('mNpLyricsDrawer').hidden;
    $('mNpQueueDrawer').hidden = true;
    $('mNpLyricsDrawer').hidden = !show;
    $('mNpCoverWrap').hidden = show;
    $('mNpLyricsBtn').classList.toggle('active', show);
    $('mNpQueueBtn').classList.remove('active');
  };
  $('mNpQueueBtn').onclick = () => {
    const show = $('mNpQueueDrawer').hidden;
    $('mNpLyricsDrawer').hidden = true;
    $('mNpQueueDrawer').hidden = !show;
    $('mNpCoverWrap').hidden = show;
    $('mNpQueueBtn').classList.toggle('active', show);
    $('mNpLyricsBtn').classList.remove('active');
    if (show) renderTrackRows($('mNpQueueList'), queue);
  };

  $('mMeloKeyBtn').onclick = () => {
    const k = prompt('Enter Gemini API key for Melo AI:', localStorage.getItem(MELO_KEY) || '');
    if (k !== null) localStorage.setItem(MELO_KEY, k.trim());
  };
  const askMelo = async (msg) => {
    if (!msg) return;
    $('mMeloFeed').innerHTML += `<div class="m-melo-bubble user">${msg}</div>`;
    const key = localStorage.getItem(MELO_KEY) || '';
    if (!key) { $('mMeloFeed').innerHTML += `<div class="m-melo-bubble bot">Tap "API Key" above to connect Melo AI.</div>`; return; }
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(key)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: 'You are Melo, Revify music assistant. Never say you are Gemini. Only answer music questions.' }] },
          contents: [{ role: 'user', parts: [{ text: msg }] }],
        }),
      }).then((x) => x.json());
      $('mMeloFeed').innerHTML += `<div class="m-melo-bubble bot">${r.candidates?.[0]?.content?.parts?.[0]?.text || 'Ask me about songs or artists.'}</div>`;
    } catch { $('mMeloFeed').innerHTML += `<div class="m-melo-bubble bot">Melo is offline right now.</div>`; }
  };
  $('mMeloForm').onsubmit = (e) => { e.preventDefault(); const v = $('mMeloInput').value.trim(); $('mMeloInput').value = ''; askMelo(v); };
  document.querySelectorAll('[data-melo-chip]').forEach((b) => { b.onclick = () => askMelo(b.dataset.meloChip); });

  const checkMobileUpdate = async () => {
    if (!navigator.onLine) return;
    try {
      const d = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/commits/main`, { headers: { 'User-Agent': 'Revify-Mobile' } }).then((r) => r.json());
      const localSha = localStorage.getItem(COMMIT_KEY) || '';
      if (d.sha && !localSha) { localStorage.setItem(COMMIT_KEY, d.sha); return; }
      if (d.sha && localSha && d.sha !== localSha) $('mUpdateBtn').hidden = false;
    } catch {}
  };
  $('mUpdateBtn').onclick = async () => {
    $('mUpdateBtn').textContent = 'Updating...';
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
    } catch { $('mUpdateBtn').textContent = 'Update'; }
  };
  checkMobileUpdate();
  setInterval(checkMobileUpdate, 30 * 1000);

  const syncNet = () => { $('mOfflinePill').hidden = navigator.onLine; };
  syncNet();
  window.addEventListener('online', syncNet);
  window.addEventListener('offline', syncNet);

  bootHome();
  setTimeout(() => $('mSplash').classList.add('done'), 850);
})();
