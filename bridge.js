(function () {
  if (!window.__TAURI__ || !window.__TAURI__.core) return;
  const invoke = (cmd, args) => window.__TAURI__.core.invoke(cmd, args || {});

  window.revifyBridge = {
    isElectron: true,
    isTauri: true,
    loginWithGoogle: () => invoke('oauth_google'),
    loginWithApple: () => invoke('oauth_apple'),
    getOAuthConfig: () => invoke('oauth_get_config'),
    saveOAuthConfig: (cfg) => invoke('oauth_save_config', { payload: cfg || {} }),
    getAuthState: () => invoke('auth_get_state'),
    register: (payload) => invoke('auth_register', { payload: payload || {} }),
    login: (payload) => invoke('auth_login', { payload: payload || {} }),
    updateProfile: (payload) => invoke('auth_update_profile', { updates: payload || {} }),
    switchAccount: (user) => invoke('auth_switch_account', { user: user || {} }),
    savePrefs: (prefs) => invoke('auth_save_prefs', { prefs: prefs || {} }),
    logout: () => invoke('auth_logout'),
    spotifyStatus: () => invoke('spotify_status'),
    spotifySaveAndTest: (creds) => invoke('spotify_save_and_test', { payload: creds || {} }),
    spotifySearch: (query, type) => invoke('spotify_search', { query: query || '', kind: type || 'track,artist' }),
    getArtistTracks: (artistName) => invoke('music_artist_tracks', { artistName: artistName || '' }),
    getArtistAlbums: (artistName) => invoke('music_artist_albums', { artistName: artistName || '' }),
    searchSongs: (query) => invoke('music_search_songs', { query: query || '' }),
    searchArtists: (query) => invoke('music_search_artists', { query: query || '' }),
    resolveStream: (title, artist, cover, durationMs) =>
      invoke('music_resolve_stream', {
        payload: { title: title || '', artist: artist || '', cover: cover || '', durationMs: durationMs || 0 },
      }),
    getLyrics: (title, artist) => invoke('music_get_lyrics', { title: title || '', artist: artist || '' }),
    cacheTrack: (track) => invoke('music_cache_track', { track: track || {} }),
    getOfflineTracks: () => invoke('music_get_offline_tracks'),
    deleteOfflineTrack: (track) =>
      invoke('music_delete_offline_track', { title: (track && track.title) || '', artist: (track && track.artist) || '' }),
    meloChat: (payload) => invoke('melo_chat', { payload: payload || {} }),
    meloAnalyzeSuggestions: (userContext) => invoke('melo_analyze_suggestions', { userContext: userContext || {} }),
    checkUpdate: () => invoke('app_check_update'),
    applyUpdate: () => invoke('app_apply_update'),
    onUpdateProgress: (cb) => {
      if (window.__TAURI__ && window.__TAURI__.event && typeof window.__TAURI__.event.listen === 'function') {
        return window.__TAURI__.event.listen('update:progress', (e) => {
          if (typeof cb === 'function') cb(e.payload);
        });
      }
      return Promise.resolve(() => {});
    },
  };

  // Disable F5 / Ctrl+R accidental reload (matches Electron behavior)
  window.addEventListener('keydown', (e) => {
    const k = (e.key || '').toLowerCase();
    if (k === 'f5' || ((e.ctrlKey || e.metaKey) && k === 'r')) {
      e.preventDefault();
    }
  });

  const loadScriptFile = (src) => {
    const s = document.createElement('script');
    s.src = src;
    document.body.appendChild(s);
  };

  const rewriteAssetUrls = (text, baseUrl) => {
    return (text || '')
      .replace(/(src|href)=(["'])assets\//g, `$1=$2${baseUrl}`)
      .replace(/url\((["']?)assets\//g, `url($1${baseUrl}`);
  };

  // Custom frameless Windows 11-style title bar controls (replaces duplicate native title bar)
  const appWin =
    window.__TAURI__.window && typeof window.__TAURI__.window.getCurrentWindow === 'function'
      ? window.__TAURI__.window.getCurrentWindow()
      : null;

  const tauriPatch = document.createElement('style');
  tauriPatch.textContent = `
    .top-bar { padding-right: 156px !important; }
    #rv-win-controls {
      position: fixed;
      top: 0;
      right: 0;
      height: 48px;
      display: flex;
      align-items: stretch;
      z-index: 99999;
      -webkit-app-region: no-drag;
      user-select: none;
    }
    .rv-wc-btn {
      width: 46px;
      height: 100%;
      border: 0;
      background: transparent;
      color: rgba(255, 255, 255, 0.85);
      display: grid;
      place-items: center;
      cursor: pointer;
      transition: background 0.14s ease, color 0.14s ease;
    }
    .rv-wc-btn svg {
      width: 11px;
      height: 11px;
      pointer-events: none;
    }
    .rv-wc-btn:hover {
      background: rgba(255, 255, 255, 0.1);
      color: #ffffff;
    }
    .rv-wc-btn.close:hover {
      background: #e81123;
      color: #ffffff;
    }
    .rv-wc-btn:active {
      background: rgba(255, 255, 255, 0.16);
    }
    .rv-wc-btn.close:active {
      background: #c50f1f;
    }
  `;
  document.head.appendChild(tauriPatch);

  const SVG_MIN = '<svg viewBox="0 0 10 10"><path d="M1 5h8" stroke="currentColor" stroke-width="1.1" fill="none"/></svg>';
  const SVG_MAX = '<svg viewBox="0 0 10 10"><rect x="1.5" y="1.5" width="7" height="7" stroke="currentColor" stroke-width="1.1" fill="none"/></svg>';
  const SVG_RESTORE = '<svg viewBox="0 0 10 10"><path d="M3 1.5h5.5V7M1.5 3.5H7v5.5H1.5z" stroke="currentColor" stroke-width="1" fill="none"/></svg>';
  const SVG_CLOSE = '<svg viewBox="0 0 10 10"><path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke="currentColor" stroke-width="1.15" fill="none"/></svg>';

  let maxBtnRef = null;
  const syncMaxIcon = async () => {
    if (!appWin || !maxBtnRef) return;
    try {
      const isMax = await appWin.isMaximized();
      maxBtnRef.innerHTML = isMax ? SVG_RESTORE : SVG_MAX;
      maxBtnRef.title = isMax ? 'Restore' : 'Maximize';
    } catch {}
  };

  const ensureWindowControls = () => {
    if (!appWin || !document.body) return;
    const old = document.getElementById('rv-win-controls');
    if (old) old.remove();

    const bar = document.createElement('div');
    bar.id = 'rv-win-controls';

    const minBtn = document.createElement('button');
    minBtn.type = 'button';
    minBtn.className = 'rv-wc-btn min';
    minBtn.title = 'Minimize';
    minBtn.setAttribute('aria-label', 'Minimize');
    minBtn.innerHTML = SVG_MIN;
    minBtn.addEventListener('click', () => appWin.minimize().catch(() => {}));

    const maxBtn = document.createElement('button');
    maxBtn.type = 'button';
    maxBtn.className = 'rv-wc-btn max';
    maxBtn.title = 'Maximize';
    maxBtn.setAttribute('aria-label', 'Maximize');
    maxBtn.innerHTML = SVG_MAX;
    maxBtn.addEventListener('click', async () => {
      try {
        await appWin.toggleMaximize();
        syncMaxIcon();
      } catch {}
    });
    maxBtnRef = maxBtn;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'rv-wc-btn close';
    closeBtn.title = 'Close';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.innerHTML = SVG_CLOSE;
    closeBtn.addEventListener('click', () => appWin.close().catch(() => {}));

    bar.append(minBtn, maxBtn, closeBtn);
    document.body.appendChild(bar);
    syncMaxIcon();
  };

  // Drag window from empty space inside the top 48px bar (works on Auth page & Workspace)
  const isInteractive = (el) =>
    Boolean(el && el.closest('button, input, a, select, textarea, label, [role="button"], .global-search-wrap, .search-dropdown, .profile-menu, .top-actions, #rv-win-controls'));

  window.addEventListener('mousedown', (e) => {
    if (!appWin || e.button !== 0 || e.clientY > 56) return;
    if (isInteractive(e.target)) return;
    const inHeader = e.clientY <= 48 || Boolean(e.target && e.target.closest('.top-bar, .top-brand'));
    if (!inHeader) return;
    if (e.detail === 2) {
      appWin.toggleMaximize().then(syncMaxIcon).catch(() => {});
    } else {
      appWin.startDragging().catch(() => {});
    }
  });
  window.addEventListener('resize', () => syncMaxIcon());
  ensureWindowControls();

  // Boot UI: load GitHub live-update if active, otherwise bundled script.js
  (async () => {
    try {
      const live = await invoke('app_get_live_ui');
      if (live && live.active && live.bodyHtml && live.js) {
        const base = live.assetsBaseUrl || 'http://revify-live.localhost/assets/';
        if (live.css) {
          document.querySelectorAll('link[rel="stylesheet"]').forEach((lnk) => {
            if ((lnk.getAttribute('href') || '').includes('styles.css')) {
              lnk.disabled = true;
            }
          });
          const styleEl = document.createElement('style');
          styleEl.textContent = rewriteAssetUrls(live.css, base);
          document.head.appendChild(styleEl);
        }
        document.body.innerHTML = rewriteAssetUrls(live.bodyHtml, base);
        ensureWindowControls();
        const s = document.createElement('script');
        s.textContent = live.js;
        document.body.appendChild(s);
        return;
      }
    } catch {}
    loadScriptFile('script.js');
  })();
})();
