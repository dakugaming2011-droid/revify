// Revify — Auth + Pre-generated Avatar + Working Spotify-Style Menu
(() => {
  const USERS_KEY = 'revify_users_v1';
  const SESSION_KEY = 'revify_session_v1';
  const PREFS_KEY = 'revify_prefs_v1';

  const AVATAR_GRADIENTS = [
    'linear-gradient(135deg, #d41420, #680910)',
    'linear-gradient(135deg, #2563eb, #1e1b4b)',
    'linear-gradient(135deg, #7c3aed, #2e1065)',
    'linear-gradient(135deg, #0d9488, #042f2e)',
    'linear-gradient(135deg, #d97706, #451a03)',
  ];

  const authPage = document.getElementById('authPage');
  const stage = document.getElementById('stage');
  const workspace = document.getElementById('workspace');

  const tabLogin = document.getElementById('tabLogin');
  const tabRegister = document.getElementById('tabRegister');
  const usernameField = document.getElementById('usernameField');
  const usernameInput = document.getElementById('usernameInput');
  const emailLabel = document.getElementById('emailLabel');
  const emailInput = document.getElementById('emailInput');
  const passwordInput = document.getElementById('passwordInput');
  const togglePw = document.getElementById('togglePw');
  const formMsg = document.getElementById('formMsg');
  const submitBtn = document.getElementById('submitBtn');
  const switchPrompt = document.getElementById('switchPrompt');
  const switchLink = document.getElementById('switchLink');
  const authForm = document.getElementById('authForm');

  const googleBtn = document.getElementById('googleBtn');
  const appleBtn = document.getElementById('appleBtn');
  const oauthModal = document.getElementById('oauthModal');
  const modalIcon = document.getElementById('modalIcon');
  const modalTitle = document.getElementById('modalTitle');
  const modalSub = document.getElementById('modalSub');
  const savedAccounts = document.getElementById('savedAccounts');
  const oauthForm = document.getElementById('oauthForm');
  const oauthNameInput = document.getElementById('oauthNameInput');
  const oauthEmailLabel = document.getElementById('oauthEmailLabel');
  const oauthEmailInput = document.getElementById('oauthEmailInput');
  const oauthMsg = document.getElementById('oauthMsg');

  // Workspace & Profile Menu Elements
  const privatePill = document.getElementById('privatePill');
  const updateBtn = document.getElementById('updateBtn');
  const homeFeed = document.getElementById('homeFeed');
  const trendingRow = document.getElementById('trendingRow');
  const popularArtistsRow = document.getElementById('popularArtistsRow');
  const popularAlbumsRow = document.getElementById('popularAlbumsRow');
  const meloSuggestedRow = document.getElementById('meloSuggestedRow');
  const plPlayBtn = document.getElementById('plPlayBtn');

  // Floating Player Dock Elements
  const playerDock = document.getElementById('playerDock');
  const playerCover = document.getElementById('playerCover');
  const playerTitle = document.getElementById('playerTitle');
  const playerArtist = document.getElementById('playerArtist');
  const playerShuffleBtn = document.getElementById('playerShuffleBtn');
  const playerPrevBtn = document.getElementById('playerPrevBtn');
  const playerPlayBtn = document.getElementById('playerPlayBtn');
  const playerNextBtn = document.getElementById('playerNextBtn');
  const playerRepeatBtn = document.getElementById('playerRepeatBtn');
  const playerCurTime = document.getElementById('playerCurTime');
  const playerTotTime = document.getElementById('playerTotTime');
  const playerSeekTrack = document.getElementById('playerSeekTrack');
  const playerSeekFill = document.getElementById('playerSeekFill');
  const playerVolTrack = document.getElementById('playerVolTrack');
  const playerVolFill = document.getElementById('playerVolFill');
  const playerLyricsBtn = document.getElementById('playerLyricsBtn');

  // Right-Side Now Playing & Synced Lyrics Panel
  const nowPlayingPanel = document.getElementById('nowPlayingPanel');
  const npCloseBtn = document.getElementById('npCloseBtn');
  const npCover = document.getElementById('npCover');
  const npTitle = document.getElementById('npTitle');
  const npArtist = document.getElementById('npArtist');
  const npLyricsScroll = document.getElementById('npLyricsScroll');
  let syncedLines = [];
  let activeLyricIdx = -1;
  let npPanelDismissed = false;
  const artistView = document.getElementById('artistView');
  const artistHeroBg = document.getElementById('artistHeroBg');
  const artistHeroName = document.getElementById('artistHeroName');
  const artistHeroSub = document.getElementById('artistHeroSub');
  const artistPlayBtn = document.getElementById('artistPlayBtn');
  const artistFollowBtn = document.getElementById('artistFollowBtn');
  const artistTrackList = document.getElementById('artistTrackList');
  const artistSeeMoreBtn = document.getElementById('artistSeeMoreBtn');
  const topBrand = document.getElementById('topBrand');
  const homeBtn = document.getElementById('homeBtn');
  const globalSearchWrap = document.getElementById('globalSearchWrap');
  const globalSearchInput = document.getElementById('globalSearchInput');
  const browseBtn = document.getElementById('browseBtn');
  const searchDropdown = document.getElementById('searchDropdown');

  // Left Library / Sidebar Elements
  const sideHomeBtn = document.getElementById('sideHomeBtn');
  const createPlaylistBtn = document.getElementById('createPlaylistBtn');
  const sideBottomList = document.getElementById('sideBottomList');
  const sideProfileWrap = document.getElementById('sideProfileWrap');
  const sideProfileDock = document.getElementById('sideProfileDock');
  const sideProfileAvatar = document.getElementById('sideProfileAvatar');
  const sideProfileName = document.getElementById('sideProfileName');
  const sideProfileSub = document.getElementById('sideProfileSub');
  const statusDot = document.getElementById('statusDot');
  const dockLogoutBtn = document.getElementById('dockLogoutBtn');
  const accountSwitcher = document.getElementById('accountSwitcher');
  const switchAuthModal = document.getElementById('switchAuthModal');
  const swGoogleBtn = document.getElementById('swGoogleBtn');
  const swAppleBtn = document.getElementById('swAppleBtn');
  const switchAuthForm = document.getElementById('switchAuthForm');
  const swEmailInput = document.getElementById('swEmailInput');
  const swPasswordInput = document.getElementById('swPasswordInput');
  const swFormMsg = document.getElementById('swFormMsg');
  const SWITCH_ACCOUNTS_KEY = 'revify_known_accounts_v1';
  const sectionView = document.getElementById('sectionView');
  const secTitle = document.getElementById('secTitle');
  const secBody = document.getElementById('secBody');
  let sideBottomTab = 'recents';

  // Playlist View & Modal Elements
  const playlistView = document.getElementById('playlistView');
  const plCover = document.getElementById('plCover');
  const plTitle = document.getElementById('plTitle');
  const plDesc = document.getElementById('plDesc');
  const plAddSongsBtn = document.getElementById('plAddSongsBtn');
  const addSongsModal = document.getElementById('addSongsModal');
  const addSongsSearch = document.getElementById('addSongsSearch');
  const addSongsResults = document.getElementById('addSongsResults');
  const plEmptyState = document.getElementById('plEmptyState');
  const plTrackList = document.getElementById('plTrackList');

  // Melo AI Elements
  const meloNavBtn = document.getElementById('meloNavBtn');
  const meloView = document.getElementById('meloView');
  const meloHero = document.getElementById('meloHero');
  const meloChips = document.getElementById('meloChips');
  const meloMessages = document.getElementById('meloMessages');
  const meloForm = document.getElementById('meloForm');
  const meloInput = document.getElementById('meloInput');
  const meloSendBtn = document.getElementById('meloSendBtn');
  let meloHistory = [];

  const playlistModal = document.getElementById('playlistModal');
  const playlistModalTitle = document.getElementById('playlistModalTitle');
  const playlistForm = document.getElementById('playlistForm');
  const plModalCover = document.getElementById('plModalCover');
  const plNameInput = document.getElementById('plNameInput');
  const plDescInput = document.getElementById('plDescInput');
  const plSaveBtn = document.getElementById('plSaveBtn');

  let activePlaylistId = null;
  let editingPlaylistId = null;
  const EMPTY_PLAYLIST_IMG = 'assets/playlist-empty.jpg';
  const getPlaylistCover = (pl) => pl?.songs?.[0]?.cover || EMPTY_PLAYLIST_IMG;

  // Onboarding Elements
  const onboarding = document.getElementById('onboarding');
  const stepIndicator = document.getElementById('stepIndicator');
  const onboardFill = document.getElementById('onboardFill');
  const stepLang = document.getElementById('stepLang');
  const stepArtists = document.getElementById('stepArtists');
  const langGrid = document.getElementById('langGrid');
  const langNextBtn = document.getElementById('langNextBtn');
  const artistCounter = document.getElementById('artistCounter');
  const artistSearchInput = document.getElementById('artistSearchInput');
  const artistsGrid = document.getElementById('artistsGrid');
  const artistsBackBtn = document.getElementById('artistsBackBtn');
  const artistsDoneBtn = document.getElementById('artistsDoneBtn');

  const LANGUAGES = [
    'Hindi', 'Punjabi', 'English', 'Urdu',
    'Tamil', 'Telugu', 'Korean', 'Spanish',
    'Japanese', 'Arabic', 'French', 'Instrumental',
  ];

  const ARTISTS = [
    { name: 'Arijit Singh', lang: 'Hindi', grad: 'linear-gradient(135deg, #d41420, #4a060b)', img: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/44/Arijit_singh_in_2026.jpg/330px-Arijit_singh_in_2026.jpg' },
    { name: 'Diljit Dosanjh', lang: 'Punjabi', grad: 'linear-gradient(135deg, #f59e0b, #78350f)', img: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e2/Diljit_Dosanjh.jpg/330px-Diljit_Dosanjh.jpg' },
    { name: 'AP Dhillon', lang: 'Punjabi', grad: 'linear-gradient(135deg, #7c3aed, #2e1065)', img: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/95/AP_Dhillon_CA.jpg/330px-AP_Dhillon_CA.jpg' },
    { name: 'Karan Aujla', lang: 'Punjabi', grad: 'linear-gradient(135deg, #dc2626, #450a0a)', img: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/76/Karan_Aujla_2020.jpg/330px-Karan_Aujla_2020.jpg' },
    { name: 'Shubh', lang: 'Punjabi', grad: 'linear-gradient(135deg, #334155, #0f172a)', img: 'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/dc/46/a9/dc46a9c9-794e-2d7a-1afb-97eb4ae0fff6/197188915704.jpg/300x300bb.jpg' },
    { name: 'Sidhu Moose Wala', lang: 'Punjabi', grad: 'linear-gradient(135deg, #b91c1c, #18181b)', img: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7a/Sidhu_Moose_Wala_during_the_shooting_of_his_film_Moosa_Jatt_%28cropped%29.jpg/330px-Sidhu_Moose_Wala_during_the_shooting_of_his_film_Moosa_Jatt_%28cropped%29.jpg' },
    { name: 'Pritam', lang: 'Hindi', grad: 'linear-gradient(135deg, #0284c7, #0c4a6e)', img: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b1/Pritam_Live_%28cropped%29.jpg/330px-Pritam_Live_%28cropped%29.jpg' },
    { name: 'A.R. Rahman', lang: 'Tamil', grad: 'linear-gradient(135deg, #0d9488, #042f2e)', img: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/10/AR_Rahman_at_Premier_Futsal_Press_Meet_%28cropped%29.jpg/330px-AR_Rahman_at_Premier_Futsal_Press_Meet_%28cropped%29.jpg' },
    { name: 'Atif Aslam', lang: 'Urdu', grad: 'linear-gradient(135deg, #2563eb, #1e1b4b)', img: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2d/Atif_Aslam_at_Badlapur_%28cropped%29.jpg/330px-Atif_Aslam_at_Badlapur_%28cropped%29.jpg' },
    { name: 'Anuv Jain', lang: 'Hindi', grad: 'linear-gradient(135deg, #d97706, #451a03)', img: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/89/Anuv_Jain_at_Ludhiana_concert.jpg/330px-Anuv_Jain_at_Ludhiana_concert.jpg' },
    { name: 'The Weeknd', lang: 'English', grad: 'linear-gradient(135deg, #be123c, #1f040b)', img: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a0/The_Weeknd_Portrait_by_Brian_Ziff.jpg/330px-The_Weeknd_Portrait_by_Brian_Ziff.jpg' },
    { name: 'Drake', lang: 'English', grad: 'linear-gradient(135deg, #4f46e5, #1e1b4b)', img: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/15/Drake_at_The_Carter_Effect_2017_%2836818935200%29_%28cropped%29.jpg/330px-Drake_at_The_Carter_Effect_2017_%2836818935200%29_%28cropped%29.jpg' },
    { name: 'Travis Scott', lang: 'English', grad: 'linear-gradient(135deg, #92400e, #1c0f04)', img: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/30/TravisScott-byPhilipRomano_%28cropped%29.jpg/330px-TravisScott-byPhilipRomano_%28cropped%29.jpg' },
    { name: 'Taylor Swift', lang: 'English', grad: 'linear-gradient(135deg, #ec4899, #500724)', img: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b1/Taylor_Swift_at_the_2023_MTV_Video_Music_Awards_%283%29.png/330px-Taylor_Swift_at_the_2023_MTV_Video_Music_Awards_%283%29.png' },
    { name: 'Billie Eilish', lang: 'English', grad: 'linear-gradient(135deg, #16a34a, #052e16)', img: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c7/BillieEilishO2140725-39_-_54665577407_%28cropped%29.jpg/330px-BillieEilishO2140725-39_-_54665577407_%28cropped%29.jpg' },
    { name: 'Kendrick Lamar', lang: 'English', grad: 'linear-gradient(135deg, #ea580c, #431407)', img: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/18/KendrickSZASPurs230725-144_%28cropped%29_desaturated.jpg/330px-KendrickSZASPurs230725-144_%28cropped%29_desaturated.jpg' },
    { name: 'Post Malone', lang: 'English', grad: 'linear-gradient(135deg, #6366f1, #1e1b4b)', img: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a9/Post_Malone_July_2021_%28cropped%29.jpg/330px-Post_Malone_July_2021_%28cropped%29.jpg' },
    { name: 'Dua Lipa', lang: 'English', grad: 'linear-gradient(135deg, #c026d3, #4a044e)', img: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/66/Dua_Lipa-69798_%28cropped%29.jpg/330px-Dua_Lipa-69798_%28cropped%29.jpg' },
    { name: 'Coldplay', lang: 'English', grad: 'linear-gradient(135deg, #0ea5e9, #082f49)', img: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cc/ColdplayWembley120925_%28cropped%29.jpg/330px-ColdplayWembley120925_%28cropped%29.jpg' },
    { name: 'BTS', lang: 'Korean', grad: 'linear-gradient(135deg, #8b5cf6, #2e1065)', img: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/73/BTS_during_a_White_House_press_conference_May_31%2C_2022_%28cropped%29.jpg/330px-BTS_during_a_White_House_press_conference_May_31%2C_2022_%28cropped%29.jpg' },
    { name: 'BLACKPINK', lang: 'Korean', grad: 'linear-gradient(135deg, #f43f5e, #18181b)', img: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/18/20240809_Blackpink_Pink_Carpet_09.png/330px-20240809_Blackpink_Pink_Carpet_09.png' },
    { name: 'Bad Bunny', lang: 'Spanish', grad: 'linear-gradient(135deg, #eab308, #422006)', img: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b1/Bad_Bunny_2019_by_Glenn_Francis_%28cropped%29.jpg/330px-Bad_Bunny_2019_by_Glenn_Francis_%28cropped%29.jpg' },
    { name: 'Anirudh Ravichander', lang: 'Tamil', grad: 'linear-gradient(135deg, #e11d48, #4c0519)', img: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d4/Anirudh_Ravichander_at_Audi_Ritz_Style_Awards_2017_%28cropped%29.jpg/330px-Anirudh_Ravichander_at_Audi_Ritz_Style_Awards_2017_%28cropped%29.jpg' },
    { name: 'YOASOBI', lang: 'Japanese', grad: 'linear-gradient(135deg, #db2777, #31102f)', img: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Yoasobi.jpg/330px-Yoasobi.jpg' },
  ];

  const CHECK_SVG = `<svg viewBox="0 0 16 16"><path d="M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.75.75 0 0 1 1.06-1.06L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0z"/></svg>`;

  let selectedLangs = new Set();
  let selectedArtists = new Set();

  // Edit Profile Modal
  const profileModal = document.getElementById('profileModal');
  const profileForm = document.getElementById('profileForm');
  const editAvatarPreview = document.getElementById('editAvatarPreview');
  const avatarFileInput = document.getElementById('avatarFileInput');
  const swatchRow = document.getElementById('swatchRow');
  const editNameInput = document.getElementById('editNameInput');
  const editBioInput = document.getElementById('editBioInput');

  // Account & Settings Modals
  const accountModal = document.getElementById('accountModal');
  const accProvider = document.getElementById('accProvider');
  const accEmail = document.getElementById('accEmail');
  const accUsername = document.getElementById('accUsername');
  const accLogoutBtn = document.getElementById('accLogoutBtn');

  const settingsModal = document.getElementById('settingsModal');
  const settingPrivate = document.getElementById('settingPrivate');
  const settingMotion = document.getElementById('settingMotion');
  const spotifyConfigForm = document.getElementById('spotifyConfigForm');
  const spClientIdInput = document.getElementById('spClientIdInput');
  const spClientSecretInput = document.getElementById('spClientSecretInput');
  const spConfigMsg = document.getElementById('spConfigMsg');
  const spSaveBtn = document.getElementById('spSaveBtn');

  let mode = 'login';
  let activeProvider = 'google';
  let draftColorIdx = 0;
  let draftPhoto = null;

  const GOOGLE_SVG = `<svg viewBox="0 0 24 24"><path fill="#EA4335" d="M12 5.04c1.94 0 3.51.68 4.6 1.72l3.43-3.43C17.95 1.39 15.23.36 12 .36 7.31.36 3.26 3.05 1.32 6.98l3.99 3.1C6.25 7.21 8.89 5.04 12 5.04z"/><path fill="#4285F4" d="M23.64 12.27c0-.85-.08-1.68-.22-2.47H12v4.67h6.53c-.28 1.51-1.13 2.79-2.41 3.65l3.9 3.03c2.28-2.1 3.62-5.19 3.62-8.88z"/><path fill="#FBBC05" d="M5.31 14.92a7.17 7.17 0 0 1 0-4.56L1.32 7.26a11.98 11.98 0 0 0 0 10.76l3.99-3.1z"/><path fill="#34A853" d="M12 23.64c3.24 0 5.96-1.07 7.95-2.91l-3.9-3.03c-1.07.72-2.45 1.15-4.05 1.15-3.11 0-5.75-2.1-6.69-4.93l-3.99 3.1c1.94 3.93 5.99 6.62 10.68 6.62z"/></svg>`;
  const APPLE_SVG = `<svg viewBox="0 0 24 24"><path fill="#FFFFFF" d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z"/></svg>`;

  const readJSON = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  };

  const writeJSON = (key, val) => localStorage.setItem(key, JSON.stringify(val));

  const isElectron = Boolean(window.revifyBridge?.isElectron);
  let cachedSession = readJSON(SESSION_KEY, null);
  let cachedPrefs = readJSON(PREFS_KEY, { privateSession: false, reduceMotion: false });

  const getUsers = () => readJSON(USERS_KEY, []);
  const saveUsers = (users) => writeJSON(USERS_KEY, users);
  const getSession = () => cachedSession;
  const getPrefs = () => cachedPrefs;
  const savePrefs = async (p) => {
    cachedPrefs = p;
    writeJSON(PREFS_KEY, p);
    if (isElectron) await window.revifyBridge.savePrefs(p);
  };

  const showError = (el, msg) => {
    el.textContent = msg;
    el.hidden = !msg;
  };

  const applyAvatar = (el, name, colorIdx, photo) => {
    el.style.backgroundImage = AVATAR_GRADIENTS[colorIdx % AVATAR_GRADIENTS.length];
    if (photo) {
      el.innerHTML = `<img src="${photo}" alt="" referrerpolicy="no-referrer" onerror="this.remove()" />`;
    } else {
      el.textContent = (name || 'R').trim()[0].toUpperCase();
    }
  };

  const applyPrefs = () => {
    const prefs = getPrefs();
    document.body.classList.toggle('reduce-motion', !!prefs.reduceMotion);
    privatePill.hidden = !prefs.privateSession;
    statusDot.classList.toggle('private', !!prefs.privateSession);
    sideProfileSub.textContent = prefs.privateSession ? 'Private' : 'Online';
    settingPrivate.checked = !!prefs.privateSession;
    settingMotion.checked = !!prefs.reduceMotion;
  };

  const initials = (name) => {
    const parts = name.trim().split(/\s+/);
    return parts.length > 1 ? (parts[0][0] + parts[1][0]).toUpperCase() : name.slice(0, 2).toUpperCase();
  };

  const renderLanguages = () => {
    langGrid.innerHTML = LANGUAGES.map(
      (lang, idx) => `
      <button type="button" class="lang-card ${selectedLangs.has(lang) ? 'selected' : ''}" data-lang="${lang}" style="--i: ${idx}">
        <span>${lang}</span>
        <span class="lang-check">${CHECK_SVG}</span>
      </button>`
    ).join('');
    langNextBtn.disabled = selectedLangs.size === 0;
  };

  const renderArtists = (filter = '') => {
    const q = filter.trim().toLowerCase();
    // Sort artists matching chosen languages first, then filter by search query
    const sorted = [...ARTISTS].sort((a, b) => {
      const aMatch = selectedLangs.has(a.lang) ? 0 : 1;
      const bMatch = selectedLangs.has(b.lang) ? 0 : 1;
      return aMatch - bMatch;
    });
    const list = q
      ? sorted.filter((a) => a.name.toLowerCase().includes(q) || a.lang.toLowerCase().includes(q))
      : sorted;

    artistsGrid.innerHTML = list
      .map(
        (a, idx) => `
      <button type="button" class="artist-card ${selectedArtists.has(a.name) ? 'selected' : ''}" data-artist="${a.name}" style="--i: ${Math.min(idx, 18)}">
        <div class="artist-circle-wrap">
          <div class="artist-circle" style="background: ${a.grad}">${initials(a.name)}${a.img ? `<img src="${a.img}" alt="${a.name}" class="artist-photo" loading="lazy" onerror="this.remove()" />` : ''}</div>
          <span class="artist-badge">${CHECK_SVG}</span>
        </div>
        <span class="artist-name">${a.name}</span>
        <span class="artist-lang-tag">${a.lang}</span>
      </button>`
      )
      .join('');

    const count = selectedArtists.size;
    artistCounter.textContent = count >= 5
      ? `${count} artists selected — ready`
      : `Select at least 5 artists you like (${count}/5)`;
    artistsDoneBtn.disabled = count < 5;
    artistsDoneBtn.textContent = count >= 5 ? `Done (${count})` : `Done (${count}/5)`;
  };

  let currentAudio = null;
  let playingTrackId = null;
  let currentTrackObj = null;
  let playbackQueue = [];
  let queueIdx = -1;
  let isShuffle = false;
  let isRepeat = false;
  let playerVol = 0.7;
  let currentArtistTracks = [];
  let currentArtistName = null;
  let artistVisibleCount = 10;
  const artistCache = new Map();

  const formatMs = (ms) => {
    const totalSec = Math.floor((ms || 0) / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const formatSec = (sec) => {
    const m = Math.floor((sec || 0) / 60);
    const s = Math.floor((sec || 0) % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const fetchTracksForArtist = async (artistName) => {
    if (artistCache.has(artistName)) return artistCache.get(artistName);
    let tracks = [];
    if (isElectron && window.revifyBridge.getArtistTracks) {
      const res = await window.revifyBridge.getArtistTracks(artistName);
      tracks = res?.tracks || [];
    } else {
      try {
        const url = new URL('https://itunes.apple.com/search');
        url.searchParams.set('term', artistName);
        url.searchParams.set('entity', 'song');
        url.searchParams.set('limit', '10');
        const data = await fetch(url.toString()).then((r) => r.json());
        tracks = (data.results || []).map((r) => ({
          id: String(r.trackId),
          title: r.trackName,
          artist: r.artistName,
          cover: (r.artworkUrl100 || '').replace('100x100bb', '400x400bb'),
          durationMs: r.trackTimeMillis || 0,
          previewUrl: r.previewUrl || '',
        }));
      } catch {}
    }
    artistCache.set(artistName, tracks);
    return tracks;
  };

  const syncPlayerUI = (isPlayingState) => {
    playerDock.hidden = false;
    if (!currentTrackObj) {
      playerDock.classList.remove('playing');
      playerCover.src = 'assets/revify-logo.png';
      playerTitle.textContent = 'Nothing playing';
      playerArtist.textContent = 'Pick a song to play';
      playerCurTime.textContent = '0:00';
      playerTotTime.textContent = '0:00';
      playerSeekFill.style.width = '0%';
      nowPlayingPanel.hidden = true;
      playerLyricsBtn.classList.remove('active');
      return;
    }
    playerDock.classList.toggle('playing', isPlayingState);
    playerCover.src = currentTrackObj.cover || 'assets/revify-logo.png';
    playerTitle.textContent = currentTrackObj.title || '';
    playerArtist.textContent = currentTrackObj.artist || '';
    const dlBtn = document.getElementById('playerDownloadBtn');
    if (dlBtn) dlBtn.classList.toggle('active', isTrackDownloaded(currentTrackObj));

    if (!npPanelDismissed) {
      nowPlayingPanel.hidden = false;
      playerLyricsBtn.classList.add('active');
    }
    npCover.src = currentTrackObj.cover || 'assets/revify-logo.png';
    npTitle.textContent = currentTrackObj.title || '';
    npArtist.textContent = currentTrackObj.artist || '';
  };

  const parseLrc = (lrc) => {
    const out = [];
    for (const line of (lrc || '').split('\n')) {
      const m = line.match(/^\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)$/);
      if (m) {
        const timeSec = Number(m[1]) * 60 + Number(m[2]);
        const text = m[3].trim();
        if (text) out.push({ timeSec, text });
      }
    }
    return out;
  };

  let lyricLineNodes = [];

  const loadLyricsForTrack = async (track) => {
    syncedLines = [];
    lyricLineNodes = [];
    activeLyricIdx = -1;
    npLyricsScroll.innerHTML = `<div class="lib-empty-sub">Loading lyrics...</div>`;

    let res = { ok: false, syncedLyrics: '', plainLyrics: '' };
    if (isElectron && window.revifyBridge.getLyrics) {
      res = await window.revifyBridge.getLyrics(track.title, track.artist);
    } else {
      try {
        const cleanArtist = (track.artist || '').split(/[,&]/)[0].trim();
        const list = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(`${track.title} ${cleanArtist}`)}`).then((r) => r.json());
        const hit = (Array.isArray(list) ? list : []).find((x) => x.syncedLyrics) || list?.[0];
        if (hit) res = { ok: true, syncedLyrics: hit.syncedLyrics || '', plainLyrics: hit.plainLyrics || '' };
      } catch {}
    }

    if (playingTrackId !== track.id) return;

    if (res.syncedLyrics) {
      syncedLines = parseLrc(res.syncedLyrics);
      if (syncedLines.length > 0) {
        npLyricsScroll.innerHTML = syncedLines
          .map((l, i) => `<div class="lyric-line" data-lyric-idx="${i}">${l.text}</div>`)
          .join('');
        lyricLineNodes = Array.from(npLyricsScroll.querySelectorAll('.lyric-line'));
        return;
      }
    }

    if (res.plainLyrics) {
      const lines = res.plainLyrics.split('\n').filter((l) => l.trim());
      npLyricsScroll.innerHTML = lines.map((l) => `<div class="lyric-line">${l}</div>`).join('');
    } else {
      npLyricsScroll.innerHTML = `<div class="lib-empty-sub">No lyrics found for this track.</div>`;
    }
  };

  const updateSyncedLyrics = (curSec) => {
    if (syncedLines.length === 0 || lyricLineNodes.length === 0) return;
    let nextIdx = -1;
    for (let i = 0; i < syncedLines.length; i++) {
      if (curSec >= syncedLines[i].timeSec) nextIdx = i;
      else break;
    }
    if (nextIdx === activeLyricIdx) return;
    const prevIdx = activeLyricIdx;
    activeLyricIdx = nextIdx;
    // Update only changed classes instead of touching every DOM node
    for (let i = 0; i < lyricLineNodes.length; i++) {
      const n = lyricLineNodes[i];
      const shouldActive = i === activeLyricIdx;
      const shouldPast = activeLyricIdx >= 0 && i < activeLyricIdx;
      if (shouldActive !== (i === prevIdx)) n.classList.toggle('active', shouldActive);
      n.classList.toggle('past', shouldPast);
    }
    const activeNode = lyricLineNodes[activeLyricIdx];
    if (activeLyricIdx >= 0 && activeNode) {
      const targetTop = Math.max(
        0,
        activeNode.offsetTop - (npLyricsScroll.clientHeight - activeNode.offsetHeight) * 0.45
      );
      npLyricsScroll.scrollTo({ top: targetTop, behavior: 'smooth' });
    }
  };

  setInterval(() => {
    if (currentAudio && !currentAudio.paused && !isSeeking && syncedLines.length > 0 && !document.hidden) {
      updateSyncedLyrics(currentAudio.currentTime + 0.28);
    }
  }, 100);

  const playSongItem = async (track, queue = null, idx = 0) => {
    if (!track) return;
    if (Array.isArray(queue) && queue.length > 0) {
      playbackQueue = queue;
      queueIdx = idx;
    } else if (playbackQueue.length === 0) {
      playbackQueue = [track];
      queueIdx = 0;
    }

    if (playingTrackId === track.id && currentAudio) {
      if (currentAudio.paused) {
        currentAudio.play().catch(() => {});
        syncPlayerUI(true);
      } else {
        currentAudio.pause();
        syncPlayerUI(false);
      }
      renderArtistTracks(currentArtistTracks);
      return;
    }

    if (currentAudio) {
      currentAudio.pause();
      currentAudio = null;
    }

    currentTrackObj = track;
    playingTrackId = track.id;
    playerCurTime.textContent = '0:00';
    playerSeekFill.style.width = '0%';
    playerTotTime.textContent = track.durationMs ? formatMs(track.durationMs) : '0:00';
    syncPlayerUI(true);
    loadLyricsForTrack(track);

    // Play immediately when streamUrl is already known (local offline or fresh online URL), cache in background
    let audioSrc = track.streamUrl || null;
    const isLocalAudio = audioSrc && (audioSrc.startsWith('file://') || audioSrc.startsWith('http://revify-media.localhost'));
    const hasInstantOnlineUrl = Boolean(audioSrc && audioSrc.startsWith('http') && !isLocalAudio && navigator.onLine);
    if (hasInstantOnlineUrl) {
      if (isElectron && window.revifyBridge.cacheTrack) {
        window.revifyBridge.cacheTrack(track).catch(() => {});
      }
    } else if (isElectron && window.revifyBridge.resolveStream && !isLocalAudio) {
      const resolved = await window.revifyBridge.resolveStream(track.title, track.artist, track.cover, track.durationMs);
      if (resolved?.ok && resolved.url) {
        audioSrc = resolved.url;
        track.streamUrl = audioSrc;
        if (resolved.coverUrl && (!navigator.onLine || !track.cover)) {
          track.cover = resolved.coverUrl;
          if (playingTrackId === track.id) syncPlayerUI(true);
        }
        if (resolved.durationMs) {
          track.durationMs = resolved.durationMs;
          if (playingTrackId === track.id) playerTotTime.textContent = formatMs(resolved.durationMs);
        }
      }
    }
    if (!audioSrc) audioSrc = track.previewUrl || null;

    if (audioSrc && playingTrackId === track.id) {
      currentAudio = new Audio(audioSrc);
      currentAudio.volume = playerVol;
      currentAudio.addEventListener('loadedmetadata', () => {
        if (currentAudio && isFinite(currentAudio.duration)) {
          playerTotTime.textContent = formatSec(currentAudio.duration);
        }
      });
      currentAudio.addEventListener('timeupdate', () => {
        if (!currentAudio || !currentAudio.duration || isSeeking) return;
        playerCurTime.textContent = formatSec(currentAudio.currentTime);
        playerSeekFill.style.width = `${Math.min(100, (currentAudio.currentTime / currentAudio.duration) * 100)}%`;
        updateSyncedLyrics(currentAudio.currentTime);
      });
      currentAudio.addEventListener('ended', () => {
        if (isRepeat) {
          currentAudio.currentTime = 0;
          currentAudio.play().catch(() => {});
          return;
        }
        playNextInQueue();
      });
      currentAudio.play().catch(() => {});
    }

    // Record in Recents (history) & persist to Redis
    const s = getSession();
    if (s) {
      const prev = (s.history || []).filter((h) => h.id !== track.id);
      const history = [{ id: track.id, name: track.title, sub: track.artist, img: track.cover, streamUrl: track.streamUrl || '', previewUrl: track.previewUrl || '', durationMs: track.durationMs || 0 }, ...prev].slice(0, 20);
      const updated = { ...s, history };
      cachedSession = updated;
      writeJSON(SESSION_KEY, updated);
      if (isElectron) await window.revifyBridge.updateProfile(updated);
      renderLibrary();
    }
    renderArtistTracks(currentArtistTracks);
  };

  const playNextInQueue = () => {
    if (playbackQueue.length === 0) return;
    if (isShuffle && playbackQueue.length > 1) {
      queueIdx = Math.floor(Math.random() * playbackQueue.length);
    } else {
      queueIdx = (queueIdx + 1) % playbackQueue.length;
    }
    playingTrackId = null;
    playSongItem(playbackQueue[queueIdx], playbackQueue, queueIdx);
  };

  const playPrevInQueue = () => {
    if (playbackQueue.length === 0) return;
    queueIdx = (queueIdx - 1 + playbackQueue.length) % playbackQueue.length;
    playingTrackId = null;
    playSongItem(playbackQueue[queueIdx], playbackQueue, queueIdx);
  };

  const renderPopularArtists = (favNames) => {
    const picked = (favNames || [])
      .map((name) => ARTISTS.find((a) => a.name === name))
      .filter(Boolean);
    const pickedSet = new Set(picked.map((a) => a.name));
    const extras = ARTISTS.filter((a) => !pickedSet.has(a.name));
    const list = [...picked, ...extras].slice(0, 12);

    const cardsHtml = list
      .map(
        (a) => `
      <button type="button" class="pop-artist-card" data-open-artist="${a.name}">
        <div class="pop-artist-circle" style="background:${a.grad}">
          ${initials(a.name)}
          ${a.img ? `<img src="${a.img}" alt="${a.name}" loading="lazy" onerror="this.remove()" />` : ''}
        </div>
        <div class="song-title">${a.name}</div>
        <div class="song-artist">Artist</div>
      </button>`
      )
      .join('');

    popularArtistsRow.innerHTML = cardsHtml;
  };

  const PLAY_SVG = `<svg viewBox="0 0 16 16"><path d="M3 1.713a.7.7 0 0 1 1.05-.607l10.89 6.288a.7.7 0 0 1 0 1.212L4.05 14.894A.7.7 0 0 1 3 14.288V1.713z"/></svg>`;

  const albumCache = new Map();

  const fetchAlbumsForArtist = async (artistName) => {
    if (albumCache.has(artistName)) return albumCache.get(artistName);
    let albums = [];
    if (isElectron && window.revifyBridge.getArtistAlbums) {
      const res = await window.revifyBridge.getArtistAlbums(artistName);
      albums = res?.albums || [];
    } else {
      try {
        const url = new URL('https://itunes.apple.com/search');
        url.searchParams.set('term', artistName);
        url.searchParams.set('entity', 'album');
        url.searchParams.set('limit', '6');
        const data = await fetch(url.toString()).then((r) => r.json());
        albums = (data.results || []).map((r) => ({
          id: String(r.collectionId),
          title: r.collectionName,
          artist: r.artistName,
          cover: (r.artworkUrl100 || '').replace('100x100bb', '400x400bb'),
        }));
      } catch {}
    }
    albumCache.set(artistName, albums);
    return albums;
  };

  const renderPopularAlbums = async (favNames) => {
    const targets = favNames && favNames.length > 0 ? favNames.slice(0, 5) : ARTISTS.slice(0, 4).map((a) => a.name);
    popularAlbumsRow.innerHTML = `<div class="lib-empty-sub">Loading albums...</div>`;
    const batches = await Promise.all(targets.map((n) => fetchAlbumsForArtist(n)));
    const albums = [];
    const seen = new Set();
    for (let i = 0; i < 3; i++) {
      for (const b of batches) {
        const a = b[i];
        if (a && !seen.has(a.title.toLowerCase())) {
          seen.add(a.title.toLowerCase());
          albums.push(a);
        }
      }
    }
    popularAlbumsRow.innerHTML = albums
      .slice(0, 10)
      .map(
        (a) => `
      <div class="song-card" data-album-artist="${a.artist.split(',')[0].trim()}">
        <div class="song-cover-wrap">
          <img src="${a.cover}" alt="${a.title}" loading="lazy" />
          <button type="button" class="card-play-fab" aria-label="Open ${a.title}">${PLAY_SVG}</button>
        </div>
        <div class="song-title">${a.title}</div>
        <div class="song-artist">${a.artist}</div>
      </div>`
      )
      .join('');
  };

  const offlineBgQueue = [];
  const offlineBgSeen = new Set();
  let offlineBgRunning = false;

  const enqueueOfflineCache = (tracks) => {
    if (!isElectron || !window.revifyBridge.cacheTrack || !navigator.onLine) return;
    for (const t of (tracks || [])) {
      if (!t || !t.title) continue;
      const k = `${t.title}::${(t.artist || '').split(/[,&]/)[0]}`.toLowerCase().trim();
      if (offlineBgSeen.has(k)) continue;
      offlineBgSeen.add(k);
      offlineBgQueue.push(t);
    }
    if (offlineBgRunning) return;
    offlineBgRunning = true;
    (async () => {
      while (offlineBgQueue.length > 0) {
        if (!navigator.onLine) {
          await new Promise((r) => setTimeout(r, 3000));
          continue;
        }
        const next = offlineBgQueue.shift();
        await window.revifyBridge.cacheTrack(next).catch(() => {});
        await new Promise((r) => setTimeout(r, 350));
      }
      offlineBgRunning = false;
    })();
  };

  const renderTrendingFeed = async (favNames) => {
    const targets = favNames && favNames.length > 0 ? favNames.slice(0, 5) : [];
    if (targets.length === 0) {
      trendingRow.innerHTML = `<div class="lib-empty-sub">Select your favorite artists to see trending songs.</div>`;
      return;
    }

    trendingRow.innerHTML = `<div class="lib-empty-sub">Loading trending songs...</div>`;
    let batches = await Promise.all(targets.map((name) => fetchTracksForArtist(name).catch(() => [])));
    let combined = [];
    const seen = new Set();
    for (let round = 0; round < 3; round++) {
      for (const list of batches) {
        const t = list[round];
        if (t && !seen.has(t.title.toLowerCase())) {
          seen.add(t.title.toLowerCase());
          combined.push(t);
        }
      }
    }
    if (combined.length === 0 && isElectron && window.revifyBridge.getOfflineTracks) {
      const offRes = await window.revifyBridge.getOfflineTracks().catch(() => null);
      if (offRes?.ok && offRes.tracks?.length > 0) combined = offRes.tracks;
    }
    enqueueOfflineCache(combined.slice(0, 16));

    const cardsHtml = combined
      .slice(0, 16)
      .map(
        (t) => `
      <div class="song-card ${playingTrackId === t.id ? 'playing' : ''}" data-play-json='${JSON.stringify(t).replace(/'/g, '&#39;')}'>
        <div class="song-cover-wrap">
          <img src="${t.cover}" alt="${t.title}" loading="lazy" decoding="async" />
          <button type="button" class="card-play-fab" aria-label="Play ${t.title}">${PLAY_SVG || '<svg viewBox="0 0 16 16"><path d="M3 1.713a.7.7 0 0 1 1.05-.607l10.89 6.288a.7.7 0 0 1 0 1.212L4.05 14.894A.7.7 0 0 1 3 14.288V1.713z"/></svg>'}</button>
        </div>
        <div class="song-title">${t.title}</div>
        <div class="song-artist">${t.artist}</div>
      </div>`
      )
      .join('');

    trendingRow.innerHTML = `<div class="marquee-track">${cardsHtml}${combined.length >= 6 ? cardsHtml : ''}</div>`;

    // Populate Melo Suggested by analyzing user's listening history + liked songs + artists
    let meloSource = [];
    if (isElectron && window.revifyBridge.meloAnalyzeSuggestions) {
      const s = getSession();
      const analyzed = await window.revifyBridge.meloAnalyzeSuggestions({
        recentSongs: s?.history || [],
        likedSongs: s?.likedSongs || [],
        favoriteArtists: s?.favoriteArtists || [],
        languages: s?.languages || [],
      });
      if (analyzed?.ok && analyzed.tracks?.length > 0) {
        meloSource = analyzed.tracks;
      }
    }
    if (meloSource.length === 0) {
      const meloPicks = [];
      for (let round = 3; round < 7; round++) {
        for (const list of batches) {
          const t = list[round];
          if (t && !seen.has(t.title.toLowerCase())) {
            seen.add(t.title.toLowerCase());
            meloPicks.push(t);
          }
        }
      }
      meloSource = meloPicks.length > 0 ? meloPicks : combined.slice().reverse();
    }
    const meloHtml = meloSource
      .slice(0, 16)
      .map(
        (t) => `
      <div class="song-card ${playingTrackId === t.id ? 'playing' : ''}" data-play-json='${JSON.stringify(t).replace(/'/g, '&#39;')}'>
        <div class="song-cover-wrap">
          <img src="${t.cover}" alt="${t.title}" loading="lazy" decoding="async" />
          <button type="button" class="card-play-fab" aria-label="Play ${t.title}">${PLAY_SVG}</button>
        </div>
        <div class="song-title">${t.title}</div>
        <div class="song-artist">${t.artist}</div>
      </div>`
      )
      .join('');
    meloSuggestedRow.innerHTML = `<div class="marquee-track">${meloHtml}${meloSource.length >= 6 ? meloHtml : ''}</div>`;
  };

  const renderArtistTracks = (tracks) => {
    if (!artistTrackList || !tracks) return;
    const s = getSession();
    const hasPlaylists = (s?.playlists || []).length > 0;
    artistTrackList.innerHTML = tracks
      .slice(0, artistVisibleCount)
      .map(
        (t, idx) => `
      <div class="track-row ${playingTrackId === t.id ? 'playing' : ''}" data-track-idx="${idx}">
        <span class="track-num-col">
          <span class="track-num">${idx + 1}</span>
          <span class="track-row-play">${PLAY_SVG}</span>
        </span>
        <img class="track-thumb" src="${t.cover}" alt="" loading="lazy" />
        <div class="track-info">
          <div class="track-title">${t.title}</div>
          <div class="track-sub">${t.artist}</div>
        </div>
        ${hasPlaylists ? `<button type="button" class="track-add-btn" data-add-track-idx="${idx}">+ Playlist</button>` : '<span></span>'}
        <span class="track-dur">${formatMs(t.durationMs)}</span>
      </div>`
      )
      .join('');

    if (tracks.length > 10) {
      artistSeeMoreBtn.hidden = false;
      artistSeeMoreBtn.textContent = artistVisibleCount >= tracks.length ? 'Show less' : 'See more';
    } else {
      artistSeeMoreBtn.hidden = true;
    }
  };

  const artistViewCache = new Map();
  const openArtistView = async (artistName) => {
    const s = getSession();
    if (!s) return;
    currentArtistName = artistName;
    artistVisibleCount = 10;
    artistSeeMoreBtn.hidden = true;
    const info = ARTISTS.find((a) => a.name === artistName);
    onboarding.hidden = true;
    homeFeed.hidden = true;
    sectionView.hidden = true;
    playlistView.hidden = true;
    meloView.hidden = true;
    artistView.hidden = false;
    setActiveNav('');

    artistHeroName.textContent = artistName;
    artistHeroSub.textContent = info?.lang ? `${info.lang} • Artist` : 'Artist';
    artistHeroBg.style.backgroundImage = info?.img ? `url(${info.img})` : (info?.grad || AVATAR_GRADIENTS[0]);
    const isFollowed = (s.favoriteArtists || []).includes(artistName);
    artistFollowBtn.textContent = isFollowed ? 'Following' : 'Follow';

    const cached = artistViewCache.get(artistName);
    if (cached && Date.now() - cached.at < 5 * 60 * 1000 && cached.tracks.length > 0) {
      currentArtistTracks = cached.tracks;
      renderArtistTracks(currentArtistTracks);
      return;
    }

    artistTrackList.innerHTML = `<div class="lib-empty-sub" style="padding:12px 0">Loading popular songs...</div>`;

    try {
      currentArtistTracks = await fetchTracksForArtist(artistName);
      if (currentArtistTracks.length > 0) {
        artistViewCache.set(artistName, { tracks: currentArtistTracks, at: Date.now() });
      }
    } catch {
      currentArtistTracks = [];
    }
    enqueueOfflineCache(currentArtistTracks.slice(0, 12));
    renderArtistTracks(currentArtistTracks);
  };

  const openOnboarding = (session) => {
    selectedLangs = new Set(session.languages || []);
    selectedArtists = new Set(session.favoriteArtists || []);
    stepLang.hidden = false;
    stepArtists.hidden = true;
    stepIndicator.textContent = 'Step 1 of 2';
    onboardFill.style.width = '50%';
    artistSearchInput.value = '';
    renderLanguages();
    homeFeed.hidden = true;
    artistView.hidden = true;
    sectionView.hidden = true;
    playlistView.hidden = true;
    meloView.hidden = true;
    onboarding.hidden = false;
  };

  const TRASH_SVG = `<svg viewBox="0 0 16 16"><path d="M5.5 5.5A.5.5 0 0 1 6 6v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5zm2.5 0a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5zm3 .5a.5.5 0 0 0-1 0v6a.5.5 0 0 0 1 0V6z"/><path d="M14.5 3a1 1 0 0 1-1 1H13v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4h-.5a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1H6a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1h3.5a1 1 0 0 1 1 1v1zM4.118 4 4 4.059V13a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V4.059L11.882 4H4.118zM2.5 3V2h11v1h-11z"/></svg>`;

  const renderLibrary = () => {
    const s = getSession();
    if (!s) return;
    const history = s.history || [];
    const playlists = (s.playlists || []).map((p, idx) => ({
      id: p.id || `pl_${idx}`,
      ...p,
    }));

    if (sideBottomTab === 'playlists') {
      if (playlists.length === 0) {
        sideBottomList.innerHTML = `
          <div class="lib-empty">
            <div class="lib-empty-title">Nothing to show here</div>
            <div class="lib-empty-sub">Create a playlist using + above.</div>
          </div>`;
      } else {
        sideBottomList.innerHTML = playlists
          .map(
            (p) => `
          <div class="lib-row ${p.id === activePlaylistId ? 'active' : ''}" data-playlist-id="${p.id}">
            <div class="lib-thumb" style="background:#000000">
              <img src="${getPlaylistCover(p)}" alt="${p.name}" />
            </div>
            <div class="lib-meta">
              <div class="lib-name">${p.name}</div>
              <div class="lib-sub">Playlist • ${(p.songs || []).length} Songs</div>
            </div>
            <button type="button" class="lib-delete-btn" data-delete-playlist="${p.id}" aria-label="Delete ${p.name}" title="Delete playlist">${TRASH_SVG}</button>
          </div>`
          )
          .join('');
      }
      return;
    }

    if (history.length === 0) {
      sideBottomList.innerHTML = `
        <div class="lib-empty">
          <div class="lib-empty-title">Nothing to show here</div>
          <div class="lib-empty-sub">Songs you play will appear here.</div>
        </div>`;
    } else {
      sideBottomList.innerHTML = history
        .map(
          (h, idx) => `
        <div class="lib-row" data-recent-idx="${idx}">
          <div class="lib-thumb" style="background:${h.grad || AVATAR_GRADIENTS[0]}">
            ${h.img ? `<img src="${h.img}" alt="${h.name}" onerror="this.remove()" />` : initials(h.name)}
            <span class="lib-play-overlay">${PLAY_SVG}</span>
          </div>
          <div class="lib-meta">
            <div class="lib-name">${h.name}</div>
            <div class="lib-sub">${h.sub || 'Song'}</div>
          </div>
        </div>`
        )
        .join('');
    }
  };

  const renderApp = () => {
    const session = getSession();
    if (session) {
      authPage.hidden = true;
      workspace.hidden = false;

      const displayName = session.name || session.username || session.email.split('@')[0];
      const colorIdx = session.colorIdx ?? 0;

      applyAvatar(sideProfileAvatar, displayName, colorIdx, session.photo);
      sideProfileName.textContent = displayName;
      rememberAccount(session);
      applyPrefs();
      renderLibrary();

      if (!session.onboardingDone) {
        openOnboarding(session);
      } else {
        onboarding.hidden = true;
        if (artistView.hidden && sectionView.hidden && playlistView.hidden && meloView.hidden) {
          homeFeed.hidden = false;
        }
        renderPopularArtists(session.favoriteArtists || []);
        renderPopularAlbums(session.favoriteArtists || []);
        renderTrendingFeed(session.favoriteArtists || []);
      }
    } else {
      workspace.hidden = true;
      authPage.hidden = false;
      setMode('login');
      playAuthIntro();
    }
  };

  const rememberAccount = (user) => {
    if (!user?.email) return;
    const list = readJSON(SWITCH_ACCOUNTS_KEY, []);
    const idx = list.findIndex((a) => a.email.toLowerCase() === user.email.toLowerCase() && a.provider === user.provider);
    if (idx !== -1) list[idx] = user;
    else list.unshift(user);
    writeJSON(SWITCH_ACCOUNTS_KEY, list.slice(0, 6));
  };

  const resetWorkspaceForAccountSwitch = () => {
    activePlaylistId = null;
    currentArtistName = null;
    meloHistory = [];
    meloMessages.innerHTML = '';
    meloHero.classList.remove('compact');
    meloView.hidden = true;
    artistView.hidden = true;
    sectionView.hidden = true;
    playlistView.hidden = true;
    homeFeed.hidden = true;
    onboarding.hidden = true;
    setActiveNav('home');
    if (currentAudio) {
      currentAudio.pause();
      currentAudio = null;
      playingTrackId = null;
      currentTrackObj = null;
      syncPlayerUI(false);
    }
  };

  const setSession = async (user, syncBridge = true) => {
    const prevEmail = cachedSession?.email?.toLowerCase();
    if (user) {
      let normalized = {
        colorIdx: Math.floor(Math.random() * AVATAR_GRADIENTS.length),
        bio: '',
        photo: null,
        ...user,
      };
      if (isElectron && syncBridge && window.revifyBridge.switchAccount) {
        const res = await window.revifyBridge.switchAccount(normalized);
        if (res?.ok && res.user) normalized = res.user;
      }
      const switchedUser = prevEmail !== normalized.email?.toLowerCase();
      cachedSession = normalized;
      writeJSON(SESSION_KEY, normalized);
      rememberAccount(normalized);
      if (switchedUser) resetWorkspaceForAccountSwitch();
    } else {
      // Remove the current account that is logging out; if another signed-in account exists, switch to it!
      const prev = cachedSession;
      let list = readJSON(SWITCH_ACCOUNTS_KEY, []);
      if (prev?.email) {
        list = list.filter((a) => !(a.email.toLowerCase() === prev.email.toLowerCase() && a.provider === prev.provider));
        writeJSON(SWITCH_ACCOUNTS_KEY, list);
      }

      if (list.length > 0) {
        const nextUser = list[0];
        if (isElectron && syncBridge && window.revifyBridge.switchAccount) {
          const res = await window.revifyBridge.switchAccount(nextUser);
          cachedSession = res?.ok && res.user ? res.user : nextUser;
        } else {
          cachedSession = nextUser;
        }
        writeJSON(SESSION_KEY, cachedSession);
        resetWorkspaceForAccountSwitch();
        renderApp();
        return;
      }

      cachedSession = null;
      localStorage.removeItem(SESSION_KEY);
      resetWorkspaceForAccountSwitch();
      if (isElectron && syncBridge) await window.revifyBridge.logout();
    }
    renderApp();
  };

  const playAuthIntro = () => {
    stage.classList.remove('revealed');
    void stage.offsetWidth;
    setTimeout(() => stage.classList.add('revealed'), 750);
  };
  const setMode = (nextMode) => {
    mode = nextMode;
    const isRegister = mode === 'register';
    tabLogin.classList.toggle('active', !isRegister);
    tabLogin.setAttribute('aria-selected', String(!isRegister));
    tabRegister.classList.toggle('active', isRegister);
    tabRegister.setAttribute('aria-selected', String(isRegister));

    usernameField.hidden = !isRegister;
    emailLabel.textContent = isRegister ? 'Email' : 'Email or username';
    emailInput.placeholder = isRegister ? 'name@domain.com' : 'Email or username';
    passwordInput.autocomplete = isRegister ? 'new-password' : 'current-password';
    submitBtn.textContent = isRegister ? 'Register' : 'Log In';
    switchPrompt.textContent = isRegister ? 'Already have an account?' : "Don't have an account?";
    switchLink.textContent = isRegister ? 'Log In' : 'Register';
    showError(formMsg, '');
  };

  tabLogin.addEventListener('click', () => setMode('login'));
  tabRegister.addEventListener('click', () => setMode('register'));
  switchLink.addEventListener('click', () => setMode(mode === 'login' ? 'register' : 'login'));

  togglePw.addEventListener('click', () => {
    const isHidden = passwordInput.type === 'password';
    passwordInput.type = isHidden ? 'text' : 'password';
    togglePw.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
  });

  // Email / Username Register & Login
  authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    showError(formMsg, '');
    const identifier = emailInput.value.trim();
    const password = passwordInput.value;

    if (mode === 'register') {
      const username = usernameInput.value.trim();
      if (username.length < 2) return showError(formMsg, 'Enter a username (at least 2 characters).');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)) return showError(formMsg, 'Enter a valid email address.');
      if (password.length < 6) return showError(formMsg, 'Password must be at least 6 characters.');

      if (isElectron) {
        submitBtn.disabled = true;
        try {
          const res = await window.revifyBridge.register({ username, email: identifier, password });
          if (!res.ok) return showError(formMsg, res.error || 'Registration failed.');
          await setSession(res.user, false);
          authForm.reset();
        } finally {
          submitBtn.disabled = false;
        }
        return;
      }

      const users = getUsers();
      const exists = users.some(
        (u) => u.email.toLowerCase() === identifier.toLowerCase() || (u.username && u.username.toLowerCase() === username.toLowerCase())
      );
      if (exists) return showError(formMsg, 'An account with this email or username already exists.');

      const newUser = {
        username,
        name: username,
        email: identifier,
        password,
        provider: 'email',
        colorIdx: Math.floor(Math.random() * AVATAR_GRADIENTS.length),
      };
      users.push(newUser);
      saveUsers(users);
      setSession(newUser);
      authForm.reset();
      return;
    }

    if (!identifier || !password) return showError(formMsg, 'Enter your email/username and password.');

    if (isElectron) {
      submitBtn.disabled = true;
      try {
        const res = await window.revifyBridge.login({ identifier, password });
        if (!res.ok) return showError(formMsg, res.error || 'Invalid credentials.');
        await setSession(res.user, false);
        authForm.reset();
      } finally {
        submitBtn.disabled = false;
      }
      return;
    }

    const users = getUsers();
    const found = users.find(
      (u) =>
        u.provider === 'email' &&
        (u.email.toLowerCase() === identifier.toLowerCase() || (u.username && u.username.toLowerCase() === identifier.toLowerCase())) &&
        u.password === password
    );
    if (!found) return showError(formMsg, 'Invalid credentials. Register first or check your password.');

    setSession(found);
    authForm.reset();
  });

  // Google & Apple ID Modal
  const openOAuth = (provider) => {
    activeProvider = provider;
    const isGoogle = provider === 'google';
    oauthNameInput.closest('.field').querySelector('label').textContent = 'Full name';
    oauthNameInput.placeholder = 'Your name';
    oauthEmailInput.type = 'email';
    oauthEmailInput.required = true;
    modalIcon.innerHTML = isGoogle ? GOOGLE_SVG : APPLE_SVG;
    modalTitle.textContent = isGoogle ? 'Sign in with Google' : 'Sign in with Apple';
    modalSub.textContent = isGoogle ? 'Choose or add a Google account for Revify' : 'Use your Apple ID to continue to Revify';
    oauthEmailLabel.textContent = isGoogle ? 'Google email' : 'Apple ID email';
    oauthEmailInput.placeholder = isGoogle ? 'name@gmail.com' : 'name@icloud.com';
    showError(oauthMsg, '');

    const providerAccounts = getUsers().filter((u) => u.provider === provider);
    savedAccounts.innerHTML = providerAccounts
      .map(
        (u, idx) => `
      <button type="button" class="saved-account-btn" data-idx="${idx}">
        <span class="saved-avatar">${(u.name || u.email)[0].toUpperCase()}</span>
        <span>
          <div class="saved-meta-name">${u.name}</div>
          <div class="saved-meta-email">${u.email}</div>
        </span>
      </button>`
      )
      .join('');

    savedAccounts.querySelectorAll('.saved-account-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const picked = providerAccounts[Number(btn.dataset.idx)];
        setSession(picked);
        oauthModal.hidden = true;
      });
    });

    oauthForm.reset();
    oauthModal.hidden = false;
    oauthNameInput.focus();
  };

  googleBtn.addEventListener('click', async () => {
    if (window.revifyBridge?.isElectron) {
      googleBtn.disabled = true;
      showError(formMsg, '');
      try {
        const res = await window.revifyBridge.loginWithGoogle();
        if (res.ok && res.user) {
          setSession(res.user);
          return;
        }
        if (res.needsConfig) {
          openGoogleSetup();
          return;
        }
        if (res.error) showError(formMsg, res.error);
      } finally {
        googleBtn.disabled = false;
      }
      return;
    }

    // Browser mode: use real Google OAuth2 if config.json or localStorage has googleClientId
    try {
      const cfg = await fetch('./config.json', { cache: 'no-store' }).then((r) => r.json());
      const clientId = cfg.googleClientId || localStorage.getItem('revify_google_client_id') || '';
      if (clientId) {
        const redirectUri = `${window.location.origin}${window.location.pathname}`;
        const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
        authUrl.searchParams.set('client_id', clientId);
        authUrl.searchParams.set('redirect_uri', redirectUri);
        authUrl.searchParams.set('response_type', 'token');
        authUrl.searchParams.set('scope', 'openid email profile');
        authUrl.searchParams.set('prompt', 'select_account');
        window.location.href = authUrl.toString();
        return;
      }
    } catch {}

    openGoogleSetup();
  });

  appleBtn.addEventListener('click', async () => {
    if (window.revifyBridge?.isElectron) {
      const res = await window.revifyBridge.loginWithApple();
      if (res.externalOpened) return;
    }
    openOAuth('apple');
  });

  const openGoogleSetup = () => {
    activeProvider = 'google_setup';
    modalIcon.innerHTML = GOOGLE_SVG;
    modalTitle.textContent = 'Connect Google Login';
    modalSub.textContent = 'Google requires a Client ID from console.cloud.google.com';
    savedAccounts.innerHTML = `
      <a class="saved-account-btn" href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener" style="text-decoration:none">
        <span class="saved-avatar">G</span>
        <span>
          <div class="saved-meta-name">Open Google Cloud Console</div>
          <div class="saved-meta-email">Create OAuth Client ID (Desktop app) &amp; paste below</div>
        </span>
      </a>`;
    oauthNameInput.closest('.field').querySelector('label').textContent = 'Google Client ID';
    oauthNameInput.placeholder = '123456789-xxxx.apps.googleusercontent.com';
    oauthEmailLabel.textContent = 'Client Secret (optional for Desktop)';
    oauthEmailInput.type = 'text';
    oauthEmailInput.required = false;
    oauthEmailInput.placeholder = 'GOCSPX-... (optional)';
    showError(oauthMsg, '');
    oauthForm.reset();
    oauthModal.hidden = false;
    oauthNameInput.focus();
  };

  oauthForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (activeProvider === 'google_setup') {
      const clientId = oauthNameInput.value.trim();
      const clientSecret = oauthEmailInput.value.trim();
      if (!clientId.includes('.apps.googleusercontent.com')) {
        return showError(oauthMsg, 'Enter a valid Google Client ID (*.apps.googleusercontent.com).');
      }
      if (window.revifyBridge?.isElectron) {
        await window.revifyBridge.saveOAuthConfig({ googleClientId: clientId, googleClientSecret: clientSecret });
      } else {
        localStorage.setItem('revify_google_client_id', clientId);
      }
      oauthModal.hidden = true;
      oauthNameInput.closest('.field').querySelector('label').textContent = 'Full name';
      oauthEmailInput.type = 'email';
      oauthEmailInput.required = true;
      googleBtn.click();
      return;
    }

    const name = oauthNameInput.value.trim();
    const email = oauthEmailInput.value.trim();
    if (!name) return showError(oauthMsg, 'Enter your name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showError(oauthMsg, 'Enter a valid email address.');

    const users = getUsers();
    let user = users.find((u) => u.provider === activeProvider && u.email.toLowerCase() === email.toLowerCase());
    if (!user) {
      user = {
        name,
        email,
        provider: activeProvider,
        colorIdx: Math.floor(Math.random() * AVATAR_GRADIENTS.length),
      };
      users.push(user);
      saveUsers(users);
    }
    setSession(user);
    oauthModal.hidden = true;
  });

  // Account & Settings Modals (opened from bottom-left switcher menu)

  // Edit Profile Modal
  const renderSwatches = () => {
    swatchRow.innerHTML = AVATAR_GRADIENTS.map(
      (g, i) => `<button type="button" class="swatch ${i === draftColorIdx ? 'active' : ''}" data-c="${i}" style="background: ${g}" aria-label="Color ${i + 1}"></button>`
    ).join('');
  };

  const openProfileModal = () => {
    const s = getSession();
    if (!s) return;
    draftColorIdx = s.colorIdx ?? 0;
    draftPhoto = s.photo ?? null;
    editNameInput.value = s.name || s.username || '';
    editBioInput.value = s.bio || '';
    applyAvatar(editAvatarPreview, editNameInput.value, draftColorIdx, draftPhoto);
    renderSwatches();
    profileModal.hidden = false;
  };

  swatchRow.addEventListener('click', (e) => {
    const sw = e.target.closest('[data-c]');
    if (!sw) return;
    draftColorIdx = Number(sw.dataset.c);
    draftPhoto = null;
    renderSwatches();
    applyAvatar(editAvatarPreview, editNameInput.value, draftColorIdx, null);
  });

  editNameInput.addEventListener('input', () => {
    if (!draftPhoto) applyAvatar(editAvatarPreview, editNameInput.value, draftColorIdx, null);
  });

  avatarFileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      draftPhoto = reader.result;
      applyAvatar(editAvatarPreview, editNameInput.value, draftColorIdx, draftPhoto);
    };
    reader.readAsDataURL(file);
  });

  profileForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const s = getSession();
    if (!s) return;
    const updated = {
      ...s,
      name: editNameInput.value.trim() || s.name,
      bio: editBioInput.value.trim(),
      colorIdx: draftColorIdx,
      photo: draftPhoto,
      customProfile: true,
    };
    cachedSession = updated;
    writeJSON(SESSION_KEY, updated);

    if (isElectron) {
      await window.revifyBridge.updateProfile(updated);
    } else {
      const users = getUsers();
      const idx = users.findIndex((u) => u.email === s.email && u.provider === s.provider);
      if (idx !== -1) {
        users[idx] = { ...users[idx], name: updated.name, bio: updated.bio, colorIdx: updated.colorIdx, photo: updated.photo };
        saveUsers(users);
      }
    }

    profileModal.hidden = true;
    renderApp();
  });

  // Account Modal
  const openAccountModal = () => {
    const s = getSession();
    if (!s) return;
    const labels = { google: 'Google', apple: 'Apple ID', email: 'Revify Email' };
    accProvider.textContent = labels[s.provider] || 'Revify';
    accEmail.textContent = s.email;
    accUsername.textContent = s.name || s.username || '—';
    accountModal.hidden = false;
  };

  accLogoutBtn.addEventListener('click', () => {
    accountModal.hidden = true;
    setSession(null);
  });

  // Settings Toggles
  settingPrivate.addEventListener('change', () => {
    const prefs = getPrefs();
    prefs.privateSession = settingPrivate.checked;
    savePrefs(prefs);
    applyPrefs();
  });

  settingMotion.addEventListener('change', () => {
    const prefs = getPrefs();
    prefs.reduceMotion = settingMotion.checked;
    savePrefs(prefs);
    applyPrefs();
  });

  const openSettingsModal = async () => {
    showError(spConfigMsg, '');
    if (isElectron && window.revifyBridge.spotifyStatus) {
      const st = await window.revifyBridge.spotifyStatus();
      spClientIdInput.value = st.clientId || '';
      spSaveBtn.textContent = st.configured ? 'Connected (Update)' : 'Connect Spotify API';
    }
    settingsModal.hidden = false;
  };

  spotifyConfigForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    showError(spConfigMsg, '');
    if (!isElectron || !window.revifyBridge.spotifySaveAndTest) {
      return showError(spConfigMsg, 'Run in the Electron app to connect Spotify API.');
    }
    spSaveBtn.disabled = true;
    spSaveBtn.textContent = 'Connecting...';
    try {
      const res = await window.revifyBridge.spotifySaveAndTest({
        clientId: spClientIdInput.value,
        clientSecret: spClientSecretInput.value,
      });
      if (!res.ok) {
        showError(spConfigMsg, res.error || 'Connection failed.');
        spSaveBtn.textContent = 'Connect Spotify API';
      } else {
        spConfigMsg.style.color = '#4ade80';
        showError(spConfigMsg, 'Spotify API connected.');
        spSaveBtn.textContent = 'Connected (Update)';
        spClientSecretInput.value = '';
      }
    } finally {
      spSaveBtn.disabled = false;
    }
  });

  // Generic Modal Close
  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById(btn.dataset.close).hidden = true;
    });
  });

  document.querySelectorAll('.modal-backdrop').forEach((bd) => {
    let downOnBd = false;
    bd.addEventListener('mousedown', (e) => {
      downOnBd = e.target === bd;
    });
    bd.addEventListener('click', (e) => {
      if (downOnBd && e.target === bd) bd.hidden = true;
      downOnBd = false;
    });
  });

  // Handle browser Google OAuth hash callback (#access_token=...)
  if (window.location.hash.includes('access_token=')) {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const token = params.get('access_token');
    history.replaceState(null, '', window.location.pathname);
    if (token) {
      fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((r) => r.json())
        .then((profile) => {
          if (profile?.email) {
            setSession({
              name: profile.name || profile.email.split('@')[0],
              email: profile.email,
              photo: profile.picture || null,
              provider: 'google',
            });
          }
        })
        .catch(() => {});
    }
  }

  // Onboarding Event Listeners
  langGrid.addEventListener('click', (e) => {
    const card = e.target.closest('[data-lang]');
    if (!card) return;
    const lang = card.dataset.lang;
    if (selectedLangs.has(lang)) selectedLangs.delete(lang);
    else selectedLangs.add(lang);
    card.classList.toggle('selected', selectedLangs.has(lang));
    langNextBtn.disabled = selectedLangs.size === 0;
  });

  langNextBtn.addEventListener('click', () => {
    stepLang.hidden = true;
    stepArtists.hidden = false;
    stepIndicator.textContent = 'Step 2 of 2';
    onboardFill.style.width = '100%';
    renderArtists(artistSearchInput.value);
  });

  artistsBackBtn.addEventListener('click', () => {
    stepArtists.hidden = true;
    stepLang.hidden = false;
    stepIndicator.textContent = 'Step 1 of 2';
    onboardFill.style.width = '50%';
  });

  artistsGrid.addEventListener('click', (e) => {
    const card = e.target.closest('[data-artist]');
    if (!card) return;
    const name = card.dataset.artist;
    if (selectedArtists.has(name)) selectedArtists.delete(name);
    else selectedArtists.add(name);
    card.classList.toggle('selected', selectedArtists.has(name));

    const count = selectedArtists.size;
    artistCounter.textContent = count >= 5
      ? `${count} artists selected — ready`
      : `Select at least 5 artists you like (${count}/5)`;
    artistsDoneBtn.disabled = count < 5;
    artistsDoneBtn.textContent = count >= 5 ? `Done (${count})` : `Done (${count}/5)`;
  });

  artistSearchInput.addEventListener('input', (e) => {
    renderArtists(e.target.value);
  });

  artistsDoneBtn.addEventListener('click', async () => {
    const s = getSession();
    if (!s || selectedArtists.size < 5) return;
    const updated = {
      ...s,
      languages: Array.from(selectedLangs),
      favoriteArtists: Array.from(selectedArtists),
      onboardingDone: true,
    };
    cachedSession = updated;
    writeJSON(SESSION_KEY, updated);
    if (isElectron) {
      await window.revifyBridge.updateProfile(updated);
    } else {
      const users = getUsers();
      const idx = users.findIndex((u) => u.email === s.email && u.provider === s.provider);
      if (idx !== -1) {
        users[idx] = { ...users[idx], ...updated };
        saveUsers(users);
      }
    }
    renderApp();
  });

  // Top-Bar Home, Global Search & Browse Artists
  const setActiveNav = (section) => {
    sideHomeBtn.classList.toggle('active', section === 'home');
    meloNavBtn.classList.remove('active');
    document.querySelectorAll('[data-side-section]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.sideSection === section);
    });
  };

  const goHome = () => {
    const s = getSession();
    if (!s) return;
    activePlaylistId = null;
    globalSearchInput.value = '';
    searchDropdown.hidden = true;
    playlistView.hidden = true;
    sectionView.hidden = true;
    artistView.hidden = true;
    meloView.hidden = true;
    setActiveNav('home');
    if (s.onboardingDone) {
      onboarding.hidden = true;
      homeFeed.hidden = false;
    }
    renderLibrary();
  };

  homeBtn.addEventListener('click', goHome);
  topBrand.addEventListener('click', goHome);
  sideHomeBtn.addEventListener('click', goHome);

  const downloadedKeys = new Set();
  const dlTrackKey = (t) => `${t?.title || ''}::${(t?.artist || '').split(/[,&]/)[0]}`.toLowerCase().trim();
  const isTrackDownloaded = (t) => Boolean(t && downloadedKeys.has(dlTrackKey(t)));

  const refreshDownloadedKeys = async () => {
    if (!isElectron || !window.revifyBridge.getOfflineTracks) return [];
    const res = await window.revifyBridge.getOfflineTracks().catch(() => null);
    downloadedKeys.clear();
    const list = res?.ok && Array.isArray(res.tracks) ? res.tracks : [];
    list.forEach((t) => downloadedKeys.add(dlTrackKey(t)));
    const dlBtn = document.getElementById('playerDownloadBtn');
    if (dlBtn && currentTrackObj) dlBtn.classList.toggle('active', isTrackDownloaded(currentTrackObj));
    return list;
  };
  refreshDownloadedKeys();

  const openSectionView = async (section) => {
    const s = getSession();
    if (!s) return;
    activePlaylistId = null;
    onboarding.hidden = true;
    homeFeed.hidden = true;
    artistView.hidden = true;
    playlistView.hidden = true;
    meloView.hidden = true;
    sectionView.hidden = false;
    setActiveNav(section);

    if (section === 'liked') {
      secTitle.textContent = 'Liked Songs';
      const liked = s.likedSongs || [];
      if (liked.length === 0) {
        secBody.innerHTML = `<div class="lib-empty"><div class="lib-empty-title">Nothing to show here</div><div class="lib-empty-sub">Songs you like will appear here.</div></div>`;
      } else {
        secBody.innerHTML = `<div class="track-list">${liked
          .map(
            (t, idx) => `
          <div class="track-row ${playingTrackId === t.id ? 'playing' : ''}" data-liked-idx="${idx}">
            <span class="track-num-col">
              <span class="track-num">${idx + 1}</span>
              <span class="track-row-play">${PLAY_SVG}</span>
            </span>
            <img class="track-thumb" src="${t.cover}" alt="" loading="lazy" />
            <div class="track-info">
              <div class="track-title">${t.title}</div>
              <div class="track-sub">${t.artist}</div>
            </div>
            <span></span>
            <span class="track-dur">${formatMs(t.durationMs)}</span>
          </div>`
          )
          .join('')}</div>`;
      }
    } else if (section === 'saved') {
      secTitle.textContent = 'Saved';
      secBody.innerHTML = `<div class="lib-empty"><div class="lib-empty-title">Nothing to show here</div><div class="lib-empty-sub">Saved items will appear here.</div></div>`;
    } else if (section === 'playlists') {
      secTitle.textContent = 'Playlists';
      const pls = s.playlists || [];
      if (pls.length === 0) {
        secBody.innerHTML = `<div class="lib-empty"><div class="lib-empty-title">Nothing to show here</div><div class="lib-empty-sub">Click + in Your Library to create a playlist.</div></div>`;
      } else {
        secBody.innerHTML = `<div class="sec-grid">${pls
          .map(
            (p, i) => `
          <button type="button" class="sec-card" data-open-pl="${p.id || `pl_${i}`}">
            <div class="sec-card-img" style="background:#000"><img src="${getPlaylistCover(p)}" alt="${p.name}" /></div>
            <div class="sec-card-name">${p.name}</div>
            <div class="sec-card-sub">${(p.songs || []).length} Songs</div>
          </button>`
          )
          .join('')}</div>`;
      }
    } else if (section === 'artists') {
      secTitle.textContent = 'Artists';
      const favs = s.favoriteArtists || [];
      if (favs.length === 0) {
        secBody.innerHTML = `<div class="lib-empty"><div class="lib-empty-title">Nothing to show here</div><div class="lib-empty-sub">Pick artists from Search or Browse.</div></div>`;
      } else {
        secBody.innerHTML = `<div class="sec-grid">${favs
          .map((name) => {
            const info = ARTISTS.find((a) => a.name === name);
            return `
            <button type="button" class="sec-card" data-open-artist="${name}">
              <div class="sec-card-img circle" style="background:${info?.grad || AVATAR_GRADIENTS[0]}">
                ${initials(name)}
                ${info?.img ? `<img src="${info.img}" alt="${name}" onerror="this.remove()" />` : ''}
              </div>
              <div class="sec-card-name">${name}</div>
              <div class="sec-card-sub">${info?.lang || 'Artist'}</div>
            </button>`;
          })
          .join('')}</div>`;
      }
    } else if (section === 'downloads') {
      secTitle.textContent = 'Downloads';
      const tracks = await refreshDownloadedKeys();
      if (tracks.length === 0) {
        secBody.innerHTML = `<div class="lib-empty"><div class="lib-empty-title">No downloads yet</div><div class="lib-empty-sub">Click the Download icon on the player or Save Offline on a playlist.</div></div>`;
      } else {
        secBody.innerHTML = `<div class="track-list">${tracks
          .map(
            (t, idx) => `
          <div class="track-row ${playingTrackId === t.id ? 'playing' : ''}" data-dl-idx="${idx}">
            <span class="track-num-col">
              <span class="track-num">${idx + 1}</span>
              <span class="track-row-play">${PLAY_SVG}</span>
            </span>
            <img class="track-thumb" src="${t.cover || 'assets/revify-logo.png'}" alt="" loading="lazy" />
            <div class="track-info">
              <div class="track-title">${t.title}</div>
              <div class="track-sub">${t.artist}</div>
            </div>
            <span class="track-dur">${t.durationMs ? formatMs(t.durationMs) : ''}</span>
            <button type="button" class="pl-track-remove" data-dl-del="${idx}" title="Remove download">&times;</button>
          </div>`
          )
          .join('')}</div>`;
      }
    }
    renderLibrary();
  };

  document.querySelectorAll('[data-side-section]').forEach((btn) => {
    btn.addEventListener('click', () => openSectionView(btn.dataset.sideSection));
  });

  // Handle Downloads click & delete
  secBody.addEventListener('click', async (e) => {
    const delBtn = e.target.closest('[data-dl-del]');
    if (delBtn) {
      e.stopPropagation();
      const tracks = await refreshDownloadedKeys();
      const t = tracks[Number(delBtn.dataset.dlDel)];
      if (t && isElectron && window.revifyBridge.deleteOfflineTrack) {
        await window.revifyBridge.deleteOfflineTrack({ title: t.title, artist: t.artist });
        openSectionView('downloads');
      }
      return;
    }
    const dlRow = e.target.closest('[data-dl-idx]');
    if (dlRow) {
      const tracks = await refreshDownloadedKeys();
      const idx = Number(dlRow.dataset.dlIdx);
      if (tracks[idx]) playSongItem(tracks[idx], tracks, idx);
      return;
    }
    const card = e.target.closest('[data-open-pl]');
    if (card) openPlaylistView(card.dataset.openPl);
  });

  const playerDownloadBtn = document.getElementById('playerDownloadBtn');
  if (playerDownloadBtn && isElectron && window.revifyBridge.cacheTrack) {
    playerDownloadBtn.addEventListener('click', async () => {
      if (!currentTrackObj) return;
      playerDownloadBtn.disabled = true;
      const res = await window.revifyBridge.cacheTrack(currentTrackObj).catch(() => null);
      playerDownloadBtn.disabled = false;
      if (res?.ok) {
        downloadedKeys.add(dlTrackKey(currentTrackObj));
        playerDownloadBtn.classList.add('active');
      }
    });
  }

  browseBtn.addEventListener('click', () => {
    const s = getSession();
    if (!s) return;
    searchDropdown.hidden = true;
    if (onboarding.hidden) {
      openOnboarding(s);
      // Jump straight to circular artist grid if languages already picked
      if ((s.languages || []).length > 0) {
        stepLang.hidden = true;
        stepArtists.hidden = false;
        stepIndicator.textContent = 'Step 2 of 2';
        onboardFill.style.width = '100%';
        renderArtists('');
      }
    } else {
      goHome();
    }
  });

  let searchDebounce = null;
  let searchSeq = 0;
  let lastSearchSongs = [];
  const clientSearchCache = new Map();

  const paintSearchDropdown = (q, songs, artists) => {
    lastSearchSongs = songs;
    if (songs.length === 0 && artists.length === 0) {
      searchDropdown.innerHTML = `<div class="search-empty">No results found for "${q}"</div>`;
    } else {
      const artistHtml = artists
        .map(
          (a) => `
          <button type="button" class="search-hit" data-search-artist="${a.name.replace(/"/g, '&quot;')}">
            <span class="search-hit-left">
              <span class="search-hit-avatar" style="background:#1a1a1f; border-radius:50%">
                ${a.img ? `<img src="${a.img}" alt="${a.name}" decoding="async" />` : initials(a.name)}
              </span>
              <span>
                <div class="search-hit-name">${a.name}</div>
                <div class="search-hit-sub">Artist</div>
              </span>
            </span>
            <span class="search-hit-tag">Artist</span>
          </button>`
        )
        .join('');

      const songsHtml = songs
        .map(
          (t, i) => `
          <button type="button" class="search-hit" data-search-play="${i}">
            <span class="search-hit-left">
              <span class="search-hit-avatar" style="background:#1a1a1f; border-radius:6px">
                ${t.cover ? `<img src="${t.cover}" alt="${t.title}" decoding="async" />` : initials(t.title)}
              </span>
              <span>
                <div class="search-hit-name">${t.title}</div>
                <div class="search-hit-sub">${t.artist}</div>
              </span>
            </span>
            <span class="search-hit-tag">${formatMs(t.durationMs)}</span>
          </button>`
        )
        .join('');
      searchDropdown.innerHTML = artistHtml + songsHtml;
    }
    searchDropdown.hidden = false;
  };

  const renderSearchDropdown = async (query) => {
    const q = query.trim();
    if (!q) {
      searchDropdown.hidden = true;
      return;
    }
    const cacheKey = q.toLowerCase();
    const cached = clientSearchCache.get(cacheKey);
    if (cached && Date.now() - cached.at < 2 * 60 * 1000) {
      paintSearchDropdown(q, cached.songs, cached.artists);
      return;
    }

    const mySeq = ++searchSeq;
    searchDropdown.innerHTML = `<div class="search-empty">Searching songs...</div>`;
    searchDropdown.hidden = false;

    let songs = [];
    let artists = [];
    if (isElectron && window.revifyBridge.searchSongs) {
      const [sRes, aRes] = await Promise.all([
        window.revifyBridge.searchSongs(q),
        window.revifyBridge.searchArtists ? window.revifyBridge.searchArtists(q) : Promise.resolve({ artists: [] }),
      ]);
      songs = sRes?.tracks || [];
      artists = (aRes?.artists || []).slice(0, 3);
    } else {
      try {
        const url = new URL('https://itunes.apple.com/search');
        url.searchParams.set('term', q);
        url.searchParams.set('entity', 'song');
        url.searchParams.set('limit', '8');
        const data = await fetch(url.toString()).then((r) => r.json());
        songs = (data.results || []).map((r) => ({
          id: String(r.trackId),
          title: r.trackName,
          artist: r.artistName,
          cover: (r.artworkUrl100 || '').replace('100x100bb', '400x400bb'),
          durationMs: r.trackTimeMillis || 0,
          previewUrl: r.previewUrl || '',
        }));
      } catch {}
    }

    if (mySeq !== searchSeq || globalSearchInput.value.trim() !== q) return;
    clientSearchCache.set(cacheKey, { songs, artists, at: Date.now() });
    if (songs.length > 0 && navigator.onLine) enqueueOfflineCache(songs.slice(0, 3));
    paintSearchDropdown(q, songs, artists);
  };

  globalSearchInput.addEventListener('input', (e) => {
    clearTimeout(searchDebounce);
    const val = e.target.value;
    if (!val.trim()) {
      searchDropdown.hidden = true;
      return;
    }
    searchDebounce = setTimeout(() => renderSearchDropdown(val), 100);
  });

  globalSearchInput.addEventListener('focus', () => {
    if (globalSearchInput.value.trim()) renderSearchDropdown(globalSearchInput.value);
  });

  searchDropdown.addEventListener('click', (e) => {
    const aBtn = e.target.closest('[data-search-artist]');
    if (aBtn) {
      searchDropdown.hidden = true;
      openArtistView(aBtn.dataset.searchArtist);
      return;
    }
    const btn = e.target.closest('[data-search-play]');
    if (!btn) return;
    const idx = Number(btn.dataset.searchPlay);
    const track = lastSearchSongs[idx];
    if (track) {
      searchDropdown.hidden = true;
      playSongItem(track, lastSearchSongs, idx);
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#globalSearchWrap')) searchDropdown.hidden = true;
  });

  // Left Sidebar Bottom Tabs (Recents / Playlists) & Playlist Click/Delete
  document.querySelectorAll('[data-side-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-side-tab]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      sideBottomTab = btn.dataset.sideTab;
      renderLibrary();
    });
  });

  sideBottomList.addEventListener('click', (e) => {
    const delBtn = e.target.closest('[data-delete-playlist]');
    if (delBtn) {
      e.stopPropagation();
      deletePlaylistById(delBtn.dataset.deletePlaylist);
      return;
    }
    const row = e.target.closest('[data-playlist-id]');
    if (row) {
      openPlaylistView(row.dataset.playlistId);
      return;
    }
    const recentRow = e.target.closest('[data-recent-idx]');
    if (recentRow) {
      const s = getSession();
      const history = s?.history || [];
      const idx = Number(recentRow.dataset.recentIdx);
      const h = history[idx];
      if (h) {
        const queue = history.map((x) => ({
          id: x.id,
          title: x.name,
          artist: x.sub,
          cover: x.img,
          streamUrl: x.streamUrl || '',
          previewUrl: x.previewUrl || '',
          durationMs: x.durationMs || 0,
        }));
        playSongItem(queue[idx], queue, idx);
      }
    }
  });

  // Bottom-Left Profile Dock & Account Switcher
  const renderAccountSwitcher = () => {
    const cur = getSession();
    const prefs = getPrefs();
    const list = readJSON(SWITCH_ACCOUNTS_KEY, []);
    accountSwitcher.innerHTML = `
      ${list
        .map((a, i) => {
          const isCur = cur && a.email.toLowerCase() === cur.email.toLowerCase() && a.provider === cur.provider;
          const name = a.name || a.username || a.email.split('@')[0];
          const bg = AVATAR_GRADIENTS[(a.colorIdx ?? 0) % AVATAR_GRADIENTS.length];
          return `
            <button type="button" class="acct-row" data-switch-idx="${i}">
              <span class="acct-avatar" style="background:${bg}">${initials(name)}${a.photo ? `<img src="${a.photo}" alt="" referrerpolicy="no-referrer" onerror="this.remove()" />` : ''}</span>
              <span class="acct-meta">
                <div class="acct-name">${name}</div>
                <div class="acct-email">${a.email}</div>
              </span>
              ${isCur ? '<span class="acct-active-dot" aria-label="Active"></span>' : ''}
            </button>`;
        })
        .join('')}
      <div class="menu-sep"></div>
      <button type="button" class="menu-item" data-switch-action="profile"><span>Edit profile</span></button>
      <button type="button" class="menu-item" data-switch-action="account"><span>Account</span></button>
      <button type="button" class="menu-item menu-item-toggle" role="menuitemcheckbox" aria-checked="${!!prefs.privateSession}" data-switch-action="private">
        <span>Private session</span>
        <span class="menu-switch"></span>
      </button>
      <button type="button" class="menu-item" data-switch-action="settings"><span>Settings</span></button>
      <div class="menu-sep"></div>
      <button type="button" class="menu-item" data-switch-action="add">
        <span>+ Switch / Add account</span>
      </button>
    `;
  };

  const toggleSwitcher = (open) => {
    const next = open ?? accountSwitcher.hidden;
    if (next) renderAccountSwitcher();
    accountSwitcher.hidden = !next;
    sideProfileDock.setAttribute('aria-expanded', String(next));
  };

  sideProfileDock.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleSwitcher();
  });

  accountSwitcher.addEventListener('click', async (e) => {
    const row = e.target.closest('[data-switch-idx]');
    if (row) {
      const list = readJSON(SWITCH_ACCOUNTS_KEY, []);
      const picked = list[Number(row.dataset.switchIdx)];
      if (picked) {
        toggleSwitcher(false);
        await setSession(picked);
      }
      return;
    }
    const act = e.target.closest('[data-switch-action]')?.dataset.switchAction;
    if (!act) return;
    if (act === 'private') {
      const prefs = getPrefs();
      prefs.privateSession = !prefs.privateSession;
      await savePrefs(prefs);
      applyPrefs();
      renderAccountSwitcher();
      return;
    }
    toggleSwitcher(false);
    if (act === 'profile') openProfileModal();
    if (act === 'account') openAccountModal();
    if (act === 'settings') openSettingsModal();
    if (act === 'add') {
      showError(swFormMsg, '');
      switchAuthForm.reset();
      switchAuthModal.hidden = false;
    }
  });

  dockLogoutBtn.addEventListener('click', () => setSession(null));

  swGoogleBtn.addEventListener('click', () => {
    switchAuthModal.hidden = true;
    googleBtn.click();
  });

  swAppleBtn.addEventListener('click', () => {
    switchAuthModal.hidden = true;
    appleBtn.click();
  });

  switchAuthForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    showError(swFormMsg, '');
    const identifier = swEmailInput.value.trim();
    const password = swPasswordInput.value;
    if (!identifier || !password) return showError(swFormMsg, 'Enter your email/username and password.');

    if (isElectron) {
      const res = await window.revifyBridge.login({ identifier, password });
      if (!res.ok) return showError(swFormMsg, res.error || 'Invalid credentials.');
      switchAuthModal.hidden = true;
      await setSession(res.user, false);
      return;
    }

    const users = getUsers();
    const found = users.find(
      (u) =>
        u.provider === 'email' &&
        (u.email.toLowerCase() === identifier.toLowerCase() || (u.username && u.username.toLowerCase() === identifier.toLowerCase())) &&
        u.password === password
    );
    if (!found) return showError(swFormMsg, 'Invalid credentials.');
    switchAuthModal.hidden = true;
    await setSession(found);
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#sideProfileWrap')) toggleSwitcher(false);
  });

  const openPlaylistView = (id) => {
    const s = getSession();
    if (!s) return;
    const pl = (s.playlists || []).find((p, i) => (p.id || `pl_${i}`) === id);
    if (!pl) return;
    activePlaylistId = id;
    onboarding.hidden = true;
    homeFeed.hidden = true;
    artistView.hidden = true;
    sectionView.hidden = true;
    meloView.hidden = true;
    playlistView.hidden = false;
    setActiveNav('playlists');

    plCover.style.backgroundImage = `url(${getPlaylistCover(pl)})`;
    plCover.textContent = '';
    plTitle.textContent = pl.name;
    plDesc.textContent = pl.desc || 'No description';

    const songs = pl.songs || [];
    plEmptyState.hidden = songs.length > 0;
    plTrackList.innerHTML = songs
      .map(
        (t, idx) => `
      <div class="track-row ${playingTrackId === t.id ? 'playing' : ''}" data-pl-track-idx="${idx}">
        <span class="track-num-col">
          <span class="track-num">${idx + 1}</span>
          <span class="track-row-play">${PLAY_SVG}</span>
        </span>
        <img class="track-thumb" src="${t.cover}" alt="" loading="lazy" />
        <div class="track-info">
          <div class="track-title">${t.title}</div>
          <div class="track-sub">${t.artist}</div>
        </div>
        <span></span>
        <span class="track-dur">${formatMs(t.durationMs)}</span>
      </div>`
      )
      .join('');
    renderLibrary();
  };

  const deletePlaylistById = async (id) => {
    const s = getSession();
    if (!s) return;
    const playlists = (s.playlists || []).filter((p, i) => (p.id || `pl_${i}`) !== id);
    const updated = { ...s, playlists };
    cachedSession = updated;
    writeJSON(SESSION_KEY, updated);
    if (isElectron) await window.revifyBridge.updateProfile(updated);
    if (activePlaylistId === id) {
      goHome();
    } else {
      renderLibrary();
    }
  };

  const syncPlModalCover = (plSongs = []) => {
    const coverSrc = plSongs?.[0]?.cover || EMPTY_PLAYLIST_IMG;
    plModalCover.style.backgroundImage = `url(${coverSrc})`;
    plModalCover.textContent = '';
  };

  const openPlaylistModal = (editId = null) => {
    const s = getSession();
    if (!s) return;
    editingPlaylistId = editId;
    let songs = [];
    if (editId) {
      const pl = (s.playlists || []).find((p, i) => (p.id || `pl_${i}`) === editId);
      if (!pl) return;
      playlistModalTitle.textContent = 'Edit details';
      plSaveBtn.textContent = 'Save';
      plNameInput.value = pl.name;
      plDescInput.value = pl.desc || '';
      songs = pl.songs || [];
    } else {
      playlistModalTitle.textContent = 'Create playlist';
      plSaveBtn.textContent = 'Create';
      plNameInput.value = '';
      plDescInput.value = '';
    }
    syncPlModalCover(songs);
    playlistModal.hidden = false;
    plNameInput.focus();
  };

  createPlaylistBtn.addEventListener('click', () => openPlaylistModal(null));

  let addSongsDebounce = null;
  let addSongsPool = [];

  const renderAddSongsList = (tracks) => {
    const s = getSession();
    const pl = (s?.playlists || []).find((p, i) => (p.id || `pl_${i}`) === activePlaylistId);
    const existingIds = new Set((pl?.songs || []).map((x) => x.id));
    addSongsPool = tracks;
    if (!tracks.length) {
      addSongsResults.innerHTML = `<div class="search-empty">No songs found</div>`;
      return;
    }
    addSongsResults.innerHTML = tracks
      .map((t, i) => {
        const added = existingIds.has(t.id);
        return `
          <div class="search-hit">
            <span class="search-hit-left">
              <span class="search-hit-avatar" style="background:#1a1a1f; border-radius:6px">
                ${t.cover ? `<img src="${t.cover}" alt="" />` : initials(t.title)}
              </span>
              <span>
                <div class="search-hit-name">${t.title}</div>
                <div class="search-hit-sub">${t.artist}</div>
              </span>
            </span>
            <button type="button" class="search-hit-tag ${added ? 'fav' : ''}" data-add-modal-idx="${i}" ${added ? 'disabled' : ''}>
              ${added ? 'Added' : 'Add'}
            </button>
          </div>`;
      })
      .join('');
  };

  plAddSongsBtn.addEventListener('click', async () => {
    if (!activePlaylistId) return;
    addSongsSearch.value = '';
    addSongsResults.innerHTML = `<div class="search-empty">Type to search any song...</div>`;
    addSongsModal.hidden = false;
    addSongsSearch.focus();
    const s = getSession();
    const fav = s?.favoriteArtists?.[0];
    if (fav) {
      const initial = await fetchTracksForArtist(fav);
      if (!addSongsSearch.value.trim()) renderAddSongsList(initial.slice(0, 8));
    }
  });

  addSongsSearch.addEventListener('input', () => {
    clearTimeout(addSongsDebounce);
    const q = addSongsSearch.value.trim();
    if (!q) return;
    addSongsResults.innerHTML = `<div class="search-empty">Searching...</div>`;
    addSongsDebounce = setTimeout(async () => {
      let tracks = [];
      if (isElectron && window.revifyBridge.searchSongs) {
        const res = await window.revifyBridge.searchSongs(q);
        tracks = res?.tracks || [];
      }
      if (addSongsSearch.value.trim() === q) renderAddSongsList(tracks);
    }, 240);
  });

  addSongsResults.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-add-modal-idx]');
    if (!btn || !activePlaylistId) return;
    const track = addSongsPool[Number(btn.dataset.addModalIdx)];
    const s = getSession();
    if (!track || !s) return;
    const playlists = [...(s.playlists || [])];
    const idx = playlists.findIndex((p, i) => (p.id || `pl_${i}`) === activePlaylistId);
    if (idx === -1) return;
    const pl = { ...playlists[idx], songs: [...(playlists[idx].songs || []), track] };
    playlists[idx] = pl;
    const updated = { ...s, playlists };
    cachedSession = updated;
    writeJSON(SESSION_KEY, updated);
    if (isElectron) await window.revifyBridge.updateProfile(updated);
    renderAddSongsList(addSongsPool);
    openPlaylistView(activePlaylistId);
  });

  playlistForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const s = getSession();
    if (!s) return;
    const playlists = [...(s.playlists || [])];
    const fallbackName = `My Playlist #${playlists.length + 1}`;
    const name = plNameInput.value.trim() || fallbackName;
    const desc = plDescInput.value.trim();
    let targetId = editingPlaylistId;

    if (editingPlaylistId) {
      const idx = playlists.findIndex((p, i) => (p.id || `pl_${i}`) === editingPlaylistId);
      if (idx !== -1) {
        playlists[idx] = { ...playlists[idx], id: editingPlaylistId, name, desc };
      }
    } else {
      targetId = `pl_${Date.now()}`;
      playlists.unshift({ id: targetId, name, desc, songs: [] });
    }

    const updated = { ...s, playlists };
    cachedSession = updated;
    writeJSON(SESSION_KEY, updated);
    if (isElectron) await window.revifyBridge.updateProfile(updated);
    playlistModal.hidden = true;
    sideBottomTab = 'playlists';
    document.querySelectorAll('[data-side-tab]').forEach((b) => b.classList.toggle('active', b.dataset.sideTab === 'playlists'));
    openPlaylistView(targetId);
  });

  // Boot: Instant logo on frame 0, then sync Redis session without resetting login

  // Silky 120fps Infinite Loop Carousel (Zero per-frame layout thrash + dt-independent lerp)
  const setupInfiniteMarquee = (container, pxPerSec) => {
    if (!container) return;
    let hovered = false;
    let offset = 0;
    let targetOffset = 0;
    let lastDrawn = -1;
    let lastTime = performance.now();
    let track = null;
    let half = 0;
    let clientW = 0;
    let childCount = 0;

    const measure = () => {
      track = container.querySelector('.marquee-track');
      if (!track) {
        half = 0;
        childCount = 0;
        return;
      }
      childCount = track.children.length;
      half = track.scrollWidth / 2;
      clientW = container.clientWidth;
    };

    measure();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    if (ro) ro.observe(container);
    const mo = typeof MutationObserver === 'function' ? new MutationObserver(() => {
      measure();
      if (track && ro) {
        try { ro.observe(track); } catch {}
      }
    }) : null;
    if (mo) mo.observe(container, { childList: true });

    container.addEventListener('mouseenter', () => { hovered = true; });
    container.addEventListener('mouseleave', () => {
      hovered = false;
      targetOffset = offset;
    });
    container.addEventListener('wheel', (e) => {
      if (!track || half <= clientW) return;
      e.preventDefault();
      targetOffset += (e.deltaY + e.deltaX) * 0.9;
    }, { passive: false });

    const frame = (now) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (
        track &&
        !homeFeed.hidden &&
        !document.hidden &&
        !document.body.classList.contains('reduce-motion') &&
        childCount >= 12 &&
        half > clientW
      ) {
        if (!hovered) {
          offset += pxPerSec * dt;
          targetOffset = offset;
        } else {
          const delta = targetOffset - offset;
          if (Math.abs(delta) > 0.04) {
            offset += delta * (1 - Math.exp(-22 * dt));
          } else {
            offset = targetOffset;
          }
        }
        offset = ((offset % half) + half) % half;
        if (!hovered) targetOffset = offset;
        if (Math.abs(offset - lastDrawn) > 0.04) {
          lastDrawn = offset;
          track.style.transform = `translate3d(${-offset.toFixed(2)}px, 0, 0)`;
        }
      }
      requestAnimationFrame(frame);
    };

    requestAnimationFrame(frame);
  };

  setupInfiniteMarquee(trendingRow, 42);
  setupInfiniteMarquee(meloSuggestedRow, 36);

  // Playlist Play Button
  plPlayBtn.addEventListener('click', () => {
    const s = getSession();
    const pl = (s?.playlists || []).find((p, i) => (p.id || `pl_${i}`) === activePlaylistId);
    if (pl?.songs?.length > 0) {
      playingTrackId = null;
      playSongItem(pl.songs[0], pl.songs, 0);
    }
  });

  // Save Playlist Offline Button
  const plOfflineBtn = document.getElementById('plOfflineBtn');
  if (plOfflineBtn && isElectron && window.revifyBridge.cacheTrack) {
    plOfflineBtn.addEventListener('click', async () => {
      const s = getSession();
      const pl = (s?.playlists || []).find((p, i) => (p.id || `pl_${i}`) === activePlaylistId);
      const songs = pl?.songs || [];
      if (songs.length === 0) return;
      plOfflineBtn.disabled = true;
      let done = 0;
      for (const song of songs) {
        done++;
        plOfflineBtn.textContent = `Saving ${done}/${songs.length}...`;
        await window.revifyBridge.cacheTrack(song).catch(() => {});
      }
      plOfflineBtn.textContent = 'Saved Offline';
      setTimeout(() => {
        plOfflineBtn.disabled = false;
        plOfflineBtn.textContent = 'Save Offline';
      }, 2200);
    });
  }

  // Offline Mode indicator
  const offlinePill = document.getElementById('offlinePill');
  const syncOnlineBadge = () => {
    if (offlinePill) offlinePill.hidden = navigator.onLine;
  };
  syncOnlineBadge();
  window.addEventListener('online', syncOnlineBadge);
  window.addEventListener('offline', syncOnlineBadge);

  popularAlbumsRow.addEventListener('click', (e) => {
    const card = e.target.closest('[data-album-artist]');
    if (card) openArtistView(card.dataset.albumArtist);
  });

  meloSuggestedRow.addEventListener('click', (e) => {
    const card = e.target.closest('[data-play-json]');
    if (!card) return;
    try {
      const track = JSON.parse(card.dataset.playJson);
      playSongItem(track, [track], 0);
    } catch {}
  });

  // Floating Player Dock Controls
  playerPlayBtn.addEventListener('click', () => {
    if (!currentTrackObj) return;
    if (currentAudio) {
      if (currentAudio.paused) {
        currentAudio.play().catch(() => {});
        syncPlayerUI(true);
      } else {
        currentAudio.pause();
        syncPlayerUI(false);
      }
    }
  });

  playerNextBtn.addEventListener('click', playNextInQueue);
  playerPrevBtn.addEventListener('click', playPrevInQueue);

  playerShuffleBtn.addEventListener('click', () => {
    isShuffle = !isShuffle;
    playerShuffleBtn.classList.toggle('active', isShuffle);
  });

  playerRepeatBtn.addEventListener('click', () => {
    isRepeat = !isRepeat;
    playerRepeatBtn.classList.toggle('active', isRepeat);
  });

  let isSeeking = false;

  const bindSmoothSlider = (trackEl, onRatio, onStart = null, onEnd = null) => {
    let dragging = false;
    let lastRatio = 0;
    const updateFromEvent = (e) => {
      const rect = trackEl.getBoundingClientRect();
      lastRatio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      onRatio(lastRatio, dragging);
    };
    trackEl.addEventListener('pointerdown', (e) => {
      dragging = true;
      trackEl.classList.add('dragging');
      trackEl.setPointerCapture(e.pointerId);
      if (onStart) onStart();
      updateFromEvent(e);
    });
    trackEl.addEventListener('pointermove', (e) => {
      if (dragging) updateFromEvent(e);
    });
    const stopDrag = () => {
      if (!dragging) return;
      dragging = false;
      trackEl.classList.remove('dragging');
      if (onEnd) onEnd(lastRatio);
    };
    trackEl.addEventListener('pointerup', stopDrag);
    trackEl.addEventListener('pointercancel', stopDrag);
  };

  bindSmoothSlider(
    playerSeekTrack,
    (ratio) => {
      if (!currentAudio || !currentAudio.duration) return;
      const previewTime = ratio * currentAudio.duration;
      playerCurTime.textContent = formatSec(previewTime);
      playerSeekFill.style.width = `${ratio * 100}%`;
    },
    () => {
      isSeeking = true;
      if (currentAudio) currentAudio.muted = true;
    },
    (ratio) => {
      if (currentAudio && currentAudio.duration) {
        currentAudio.currentTime = ratio * currentAudio.duration;
        currentAudio.muted = false;
      }
      isSeeking = false;
    }
  );

  bindSmoothSlider(playerVolTrack, (ratio) => {
    playerVol = ratio;
    playerVolFill.style.width = `${playerVol * 100}%`;
    if (currentAudio) currentAudio.volume = playerVol;
  });

  artistSeeMoreBtn.addEventListener('click', () => {
    if (artistVisibleCount >= currentArtistTracks.length) {
      artistVisibleCount = 10;
    } else {
      artistVisibleCount = Math.min(currentArtistTracks.length, artistVisibleCount + 10);
    }
    renderArtistTracks(currentArtistTracks);
  });

  popularArtistsRow.addEventListener('click', (e) => {
    const card = e.target.closest('[data-open-artist]');
    if (card) openArtistView(card.dataset.openArtist);
  });

  secBody.addEventListener('click', (e) => {
    const likedRow = e.target.closest('[data-liked-idx]');
    if (likedRow) {
      const s = getSession();
      const liked = s?.likedSongs || [];
      const idx = Number(likedRow.dataset.likedIdx);
      if (liked[idx]) playSongItem(liked[idx], liked, idx);
      return;
    }
    const artistCard = e.target.closest('[data-open-artist]');
    if (artistCard) {
      openArtistView(artistCard.dataset.openArtist);
      return;
    }
    const card = e.target.closest('[data-open-pl]');
    if (card) openPlaylistView(card.dataset.openPl);
  });

  trendingRow.addEventListener('click', (e) => {
    const card = e.target.closest('[data-play-json]');
    if (!card) return;
    try {
      const track = JSON.parse(card.dataset.playJson);
      playSongItem(track);
    } catch {}
  });

  artistTrackList.addEventListener('click', async (e) => {
    const addBtn = e.target.closest('[data-add-track-idx]');
    if (addBtn) {
      e.stopPropagation();
      const track = currentArtistTracks[Number(addBtn.dataset.addTrackIdx)];
      const s = getSession();
      if (!track || !s?.playlists?.length) return;
      const playlists = [...s.playlists];
      const pl = { ...playlists[0], songs: [...(playlists[0].songs || []), track] };
      playlists[0] = pl;
      const updated = { ...s, playlists };
      cachedSession = updated;
      writeJSON(SESSION_KEY, updated);
      if (isElectron) await window.revifyBridge.updateProfile(updated);
      addBtn.textContent = 'Added';
      renderLibrary();
      return;
    }

    const row = e.target.closest('[data-track-idx]');
    if (row) {
      const idx = Number(row.dataset.trackIdx);
      const track = currentArtistTracks[idx];
      if (track) playSongItem(track, currentArtistTracks, idx);
    }
  });

  artistPlayBtn.addEventListener('click', () => {
    if (currentArtistTracks.length > 0) playSongItem(currentArtistTracks[0]);
  });

  artistFollowBtn.addEventListener('click', async () => {
    const s = getSession();
    if (!s || !currentArtistName) return;
    const favs = new Set(s.favoriteArtists || []);
    if (favs.has(currentArtistName)) favs.delete(currentArtistName);
    else favs.add(currentArtistName);
    const updated = { ...s, favoriteArtists: Array.from(favs) };
    cachedSession = updated;
    writeJSON(SESSION_KEY, updated);
    if (isElectron) await window.revifyBridge.updateProfile(updated);
    artistFollowBtn.textContent = favs.has(currentArtistName) ? 'Following' : 'Follow';
    renderPopularArtists(updated.favoriteArtists);
  });

  // Melo AI View & Chat Logic
  const setActiveNavMelo = () => {
    sideHomeBtn.classList.remove('active');
    document.querySelectorAll('[data-side-section]').forEach((b) => b.classList.remove('active'));
    meloNavBtn.classList.add('active');
  };

  const openMeloView = () => {
    const s = getSession();
    if (!s) return;
    activePlaylistId = null;
    onboarding.hidden = true;
    homeFeed.hidden = true;
    artistView.hidden = true;
    sectionView.hidden = true;
    playlistView.hidden = true;
    meloView.hidden = false;
    setActiveNavMelo();
    meloInput.focus();
  };

  meloNavBtn.addEventListener('click', openMeloView);

  plTrackList.addEventListener('click', (e) => {
    const row = e.target.closest('[data-pl-track-idx]');
    if (!row || !activePlaylistId) return;
    const s = getSession();
    const pl = (s?.playlists || []).find((p, i) => (p.id || `pl_${i}`) === activePlaylistId);
    const track = pl?.songs?.[Number(row.dataset.plTrackIdx)];
    if (track) playSongItem(track, pl.songs, Number(row.dataset.plTrackIdx));
  });

  const appendMeloBubble = (role, text, createdPl = null) => {
    meloHero.classList.add('compact');
    const wrap = document.createElement('div');
    wrap.className = `melo-msg ${role}`;
    if (role === 'model') {
      const av = document.createElement('img');
      av.src = 'assets/melo-logo.png';
      av.alt = 'Melo';
      av.className = 'melo-msg-avatar';
      wrap.appendChild(av);
    }
    const bubble = document.createElement('div');
    bubble.className = 'melo-bubble';
    bubble.textContent = text;

    if (createdPl) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'melo-playlist-card';
      card.innerHTML = `
        <img src="${getPlaylistCover(createdPl)}" alt="${createdPl.name}" />
        <span>
          <div class="melo-pl-name">${createdPl.name}</div>
          <div class="melo-pl-sub">Playlist created • ${createdPl.songs.length} songs — Click to open</div>
        </span>`;
      card.addEventListener('click', () => openPlaylistView(createdPl.id));
      bubble.appendChild(card);
    }

    wrap.appendChild(bubble);
    meloMessages.appendChild(wrap);
    meloMessages.scrollTop = meloMessages.scrollHeight;
    return wrap;
  };

  const sendToMelo = async (promptText) => {
    const text = promptText.trim();
    if (!text) return;
    meloInput.value = '';
    appendMeloBubble('user', text);
    meloHistory.push({ role: 'user', text });

    const typingNode = appendMeloBubble('model', 'Thinking...');
    meloSendBtn.disabled = true;

    try {
      const s = getSession();
      const res = await window.revifyBridge.meloChat({
        messages: meloHistory,
        userContext: {
          name: s?.name || s?.username || 'friend',
          languages: s?.languages || [],
          favoriteArtists: s?.favoriteArtists || [],
          recentSongs: s?.history || [],
          likedSongs: s?.likedSongs || [],
          playlists: (s?.playlists || []).map((p, i) => ({
            id: p.id || `pl_${i}`,
            name: p.name,
            songCount: (p.songs || []).length,
          })),
        },
      });
      typingNode.remove();

      if (!res?.ok) {
        appendMeloBubble('model', res?.error || 'Could not reach Melo right now.');
        return;
      }

      let savedPl = null;
      const act = res.playlistAction;
      if (act && s) {
        let playlists = [...(s.playlists || [])];
        if (act.action === 'edit' && playlists.length > 0) {
          let idx = playlists.findIndex((p, i) => (p.id || `pl_${i}`) === act.targetPlaylistId);
          if (idx === -1) idx = 0; // Fallback to most recent playlist
          const existing = playlists[idx];
          const mergedSongs =
            act.mode === 'append'
              ? [...(existing.songs || []), ...act.songs]
              : act.songs;
          const updatedPl = {
            ...existing,
            id: existing.id || `pl_${idx}`,
            name: act.name || existing.name,
            desc: act.desc || existing.desc,
            songs: mergedSongs,
          };
          playlists[idx] = updatedPl;
          savedPl = updatedPl;
        } else {
          const newPl = {
            id: `pl_${Date.now()}`,
            name: act.name,
            desc: act.desc,
            songs: act.songs || [],
          };
          playlists = [newPl, ...playlists];
          savedPl = newPl;
        }

        const updated = { ...s, playlists };
        cachedSession = updated;
        writeJSON(SESSION_KEY, updated);
        if (isElectron) await window.revifyBridge.updateProfile(updated);
        sideBottomTab = 'playlists';
        document.querySelectorAll('[data-side-tab]').forEach((b) => b.classList.toggle('active', b.dataset.sideTab === 'playlists'));
        renderLibrary();
      }

      meloHistory.push({ role: 'model', text: res.reply });
      appendMeloBubble('model', res.reply, savedPl);
    } finally {
      meloSendBtn.disabled = false;
      meloInput.focus();
    }
  };

  meloForm.addEventListener('submit', (e) => {
    e.preventDefault();
    sendToMelo(meloInput.value);
  });

  meloChips.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-melo-prompt]');
    if (chip) sendToMelo(chip.dataset.meloPrompt);
  });

  npCloseBtn.addEventListener('click', () => {
    npPanelDismissed = true;
    nowPlayingPanel.hidden = true;
    playerLyricsBtn.classList.remove('active');
  });

  playerLyricsBtn.addEventListener('click', () => {
    if (!currentTrackObj) return;
    npPanelDismissed = !nowPlayingPanel.hidden;
    nowPlayingPanel.hidden = npPanelDismissed;
    playerLyricsBtn.classList.toggle('active', !npPanelDismissed);
  });

  npLyricsScroll.addEventListener('click', (e) => {
    const line = e.target.closest('[data-lyric-idx]');
    if (!line || !currentAudio) return;
    const item = syncedLines[Number(line.dataset.lyricIdx)];
    if (item && isFinite(item.timeSec)) {
      currentAudio.currentTime = item.timeSec;
      updateSyncedLyrics(item.timeSec);
    }
  });

  // Boot: Play launch splash animation on every start, then reveal workspace or auth
  const launchSplash = document.getElementById('launchSplash');
  applyPrefs();
  renderApp();

  if (isElectron) {
    window.revifyBridge.getAuthState().then(({ session, prefs }) => {
      if (prefs) {
        cachedPrefs = prefs;
        writeJSON(PREFS_KEY, prefs);
      }
      if (session) {
        cachedSession = session;
        writeJSON(SESSION_KEY, session);
      }
      applyPrefs();
      renderApp();
      if (session) {
        const libTracks = [
          ...(session.history || []),
          ...(session.likedSongs || []),
          ...(session.savedSongs || []),
          ...((session.playlists || []).flatMap((p) => p.songs || [])),
        ];
        enqueueOfflineCache(libTracks);
      }
    });
  }

  // Dedicated Update Check + Clean Progress Modal
  if (isElectron && window.revifyBridge.checkUpdate && updateBtn) {
    const updateModal = document.getElementById('updateModal');
    const umLogoRing = document.getElementById('umLogoRing');
    const umTitle = document.getElementById('umTitle');
    const umCommitMsg = document.getElementById('umCommitMsg');
    const umTotalSize = document.getElementById('umTotalSize');
    const umFileCount = document.getElementById('umFileCount');
    const umPhase = document.getElementById('umPhase');
    const umPct = document.getElementById('umPct');
    const umBarFill = document.getElementById('umBarFill');
    const umDownloaded = document.getElementById('umDownloaded');
    const umSpeed = document.getElementById('umSpeed');
    const umError = document.getElementById('umError');
    const umLaterBtn = document.getElementById('umLaterBtn');
    const umStartBtn = document.getElementById('umStartBtn');

    const fmtSize = (bytes) => {
      const b = Number(bytes) || 0;
      if (b <= 0) return '0.00 MB';
      const mb = b / (1024 * 1024);
      if (mb >= 0.01) return `${mb.toFixed(2)} MB`;
      return `${Math.max(1, Math.round(b / 1024))} KB`;
    };

    let lastCheckAt = 0;
    let isUpdating = false;
    let pendingUpdate = null;
    let unlistenProgress = null;

    const cleanErrorMsg = (raw) => {
      const s = String(raw || '').replace(/github/gi, 'update server');
      return s || 'Update failed. Please try again.';
    };

    const populateUpdateModal = (info) => {
      if (!updateModal || !info) return;
      const sizeText = info.totalBytes ? fmtSize(info.totalBytes) : (info.totalMb ? `${Number(info.totalMb).toFixed(2)} MB` : '~0.75 MB');
      const note = info.commitMessage && !/github/i.test(info.commitMessage)
        ? info.commitMessage
        : 'Performance improvements and latest fixes.';
      if (umTitle) umTitle.textContent = 'Update available';
      if (umCommitMsg) umCommitMsg.textContent = note;
      if (umTotalSize) umTotalSize.textContent = sizeText;
      if (umFileCount) umFileCount.textContent = info.fileCount ? `${info.fileCount}` : '—';
      if (!isUpdating) {
        if (umPhase) umPhase.textContent = 'Ready to install';
        if (umPct) { umPct.textContent = '0%'; umPct.classList.remove('done'); }
        if (umBarFill) { umBarFill.style.width = '0%'; umBarFill.classList.remove('active', 'done'); }
        if (umDownloaded) umDownloaded.textContent = `0.00 MB of ${sizeText}`;
        if (umSpeed) umSpeed.textContent = '';
        if (umError) { umError.hidden = true; umError.textContent = ''; }
        if (umLogoRing) umLogoRing.classList.remove('downloading', 'done');
        if (umLaterBtn) umLaterBtn.disabled = false;
        if (umStartBtn) { umStartBtn.disabled = false; umStartBtn.textContent = `Update Now`; }
      }
    };

    const applyProgressPayload = (p) => {
      if (!p) return;
      const total = Number(p.totalBytes) || pendingUpdate?.totalBytes || 0;
      const done = Number(p.downloadedBytes) || 0;
      const pct = Math.max(0, Math.min(100, Number(p.percent) || 0));

      if (umTotalSize && total > 0) umTotalSize.textContent = fmtSize(total);
      if (umFileCount && p.filesTotal > 0) umFileCount.textContent = `${p.filesDone || 0} / ${p.filesTotal}`;
      if (umPct) umPct.textContent = `${pct}%`;
      if (umBarFill) umBarFill.style.width = `${pct}%`;
      if (umDownloaded) umDownloaded.textContent = `${fmtSize(done)} of ${total > 0 ? fmtSize(total) : '-- MB'}`;
      if (umSpeed) umSpeed.textContent = p.speedKbps > 0 ? (p.speedKbps >= 1024 ? `${(p.speedKbps / 1024).toFixed(1)} MB/s` : `${p.speedKbps} KB/s`) : '';

      if (p.phase === 'downloading') {
        if (umTitle) umTitle.textContent = 'Updating Revify';
        if (umPhase) umPhase.textContent = 'Downloading update…';
        if (umBarFill) { umBarFill.classList.add('active'); umBarFill.classList.remove('done'); }
        if (umLogoRing) { umLogoRing.classList.add('downloading'); umLogoRing.classList.remove('done'); }
      } else if (p.phase === 'preparing') {
        if (umTitle) umTitle.textContent = 'Updating Revify';
        if (umPhase) umPhase.textContent = 'Preparing…';
        if (umBarFill) { umBarFill.classList.add('active'); umBarFill.classList.remove('done'); }
        if (umLogoRing) { umLogoRing.classList.add('downloading'); umLogoRing.classList.remove('done'); }
      } else if (p.phase === 'installing') {
        if (umTitle) umTitle.textContent = 'Installing update';
        if (umPhase) umPhase.textContent = 'Finalizing…';
        if (umBarFill) { umBarFill.classList.add('active'); umBarFill.classList.remove('done'); }
        if (umLogoRing) { umLogoRing.classList.add('downloading'); umLogoRing.classList.remove('done'); }
      } else if (p.phase === 'restarting' || p.phase === 'done') {
        if (umTitle) umTitle.textContent = 'Update complete';
        if (umPhase) umPhase.textContent = 'Restarting Revify…';
        if (umPct) umPct.classList.add('done');
        if (umBarFill) { umBarFill.style.width = '100%'; umBarFill.classList.remove('active'); umBarFill.classList.add('done'); }
        if (umLogoRing) { umLogoRing.classList.remove('downloading'); umLogoRing.classList.add('done'); }
        if (umSpeed) umSpeed.textContent = '';
        if (umStartBtn) umStartBtn.textContent = 'Restarting…';
      } else if (p.phase === 'error') {
        if (umTitle) umTitle.textContent = 'Update failed';
        if (umPhase) umPhase.textContent = 'Interrupted';
        if (umBarFill) umBarFill.classList.remove('active');
        if (umLogoRing) umLogoRing.classList.remove('downloading');
        if (umError) { umError.textContent = cleanErrorMsg(p.message); umError.hidden = false; }
      }
    };

    const startUpdateFlow = async () => {
      if (isUpdating) return;
      isUpdating = true;
      updateBtn.disabled = true;
      updateBtn.textContent = 'Updating…';
      if (umLaterBtn) umLaterBtn.disabled = true;
      if (umStartBtn) { umStartBtn.disabled = true; umStartBtn.textContent = 'Downloading…'; }
      if (umError) { umError.hidden = true; umError.textContent = ''; }
      if (umBarFill) umBarFill.classList.add('active');
      if (umLogoRing) umLogoRing.classList.add('downloading');
      if (umPhase) umPhase.textContent = 'Preparing…';

      let fallbackTimer = null;
      let gotRealEvent = false;
      if (window.revifyBridge.onUpdateProgress) {
        try {
          if (unlistenProgress) unlistenProgress();
          unlistenProgress = await window.revifyBridge.onUpdateProgress((p) => {
            gotRealEvent = true;
            if (fallbackTimer) { clearInterval(fallbackTimer); fallbackTimer = null; }
            applyProgressPayload(p);
          });
        } catch {}
      }

      let fakePct = 5;
      fallbackTimer = setInterval(() => {
        if (gotRealEvent || !isUpdating) {
          clearInterval(fallbackTimer);
          fallbackTimer = null;
          return;
        }
        fakePct = Math.min(90, fakePct + 8);
        const estTotal = pendingUpdate?.totalBytes || 750000;
        applyProgressPayload({
          phase: 'downloading',
          downloadedBytes: Math.round((fakePct / 100) * estTotal),
          totalBytes: estTotal,
          percent: fakePct,
          filesDone: 0,
          filesTotal: pendingUpdate?.fileCount || 0,
          speedKbps: 0,
        });
      }, 280);

      try {
        const res = await window.revifyBridge.applyUpdate();
        if (fallbackTimer) { clearInterval(fallbackTimer); fallbackTimer = null; }
        if (res?.ok) {
          applyProgressPayload({
            phase: 'restarting',
            downloadedBytes: res.downloadedBytes || pendingUpdate?.totalBytes || 0,
            totalBytes: res.downloadedBytes || pendingUpdate?.totalBytes || 0,
            percent: 100,
            filesDone: pendingUpdate?.fileCount || 0,
            filesTotal: pendingUpdate?.fileCount || 0,
          });
          updateBtn.textContent = 'Restarting…';
        } else {
          isUpdating = false;
          updateBtn.disabled = false;
          updateBtn.textContent = 'Retry Update';
          updateBtn.title = cleanErrorMsg(res?.error);
          applyProgressPayload({ phase: 'error', message: res?.error });
          if (umLaterBtn) umLaterBtn.disabled = false;
          if (umStartBtn) { umStartBtn.disabled = false; umStartBtn.textContent = 'Retry'; }
        }
      } catch (err) {
        if (fallbackTimer) { clearInterval(fallbackTimer); fallbackTimer = null; }
        isUpdating = false;
        updateBtn.disabled = false;
        updateBtn.textContent = 'Retry Update';
        applyProgressPayload({ phase: 'error', message: err?.message });
        if (umLaterBtn) umLaterBtn.disabled = false;
        if (umStartBtn) { umStartBtn.disabled = false; umStartBtn.textContent = 'Retry'; }
      }
    };

    const openUpdateModal = () => {
      if (!updateModal) {
        startUpdateFlow();
        return;
      }
      if (pendingUpdate) populateUpdateModal(pendingUpdate);
      updateModal.hidden = false;
    };

    if (umLaterBtn) {
      umLaterBtn.addEventListener('click', () => {
        if (isUpdating || !updateModal) return;
        updateModal.hidden = true;
      });
    }
    if (umStartBtn) {
      umStartBtn.addEventListener('click', startUpdateFlow);
    }
    if (updateModal) {
      updateModal.addEventListener('click', (e) => {
        if (e.target === updateModal && !isUpdating) updateModal.hidden = true;
      });
    }

    const pollUpdate = async (force = false) => {
      if (isUpdating) return;
      const now = Date.now();
      if (!force && now - lastCheckAt < 10 * 1000) return;
      lastCheckAt = now;
      try {
        const res = await window.revifyBridge.checkUpdate();
        if (res?.updateAvailable) {
          pendingUpdate = res;
          updateBtn.hidden = false;
          const sizeLabel = res.totalBytes ? ` · ${fmtSize(res.totalBytes)}` : '';
          updateBtn.textContent = `Update${sizeLabel}`;
          updateBtn.title = 'A new Revify update is available';
          if (updateModal && !updateModal.hidden) populateUpdateModal(res);
        }
      } catch {}
    };
    pollUpdate(true);
    setInterval(() => pollUpdate(true), 30 * 1000);
    window.addEventListener('focus', () => pollUpdate(false));
    window.addEventListener('online', () => pollUpdate(true));

    updateBtn.addEventListener('click', openUpdateModal);
  }

  setTimeout(() => {
    if (launchSplash) launchSplash.classList.add('done');
  }, 950);
})();
