/* Project Gutenberg mini app UI, navigation, reader, translation & persistence */
(() => {
  'use strict';

  const t = (key, vals) => (typeof tide !== 'undefined' && tide.t ? tide.t(key, vals) : key);
  const locale = (typeof tide !== 'undefined' && tide.locale) ? tide.locale : 'zh-Hans';
  document.documentElement.lang = locale;
  document.title = t('name');

  const STORAGE_KEYS = {
    saved: 'gut_saved_v1',
    history: 'gut_history_v1',
    prefs: 'gut_reader_prefs_v1',
  };

  const CACHE_MAX_BYTES = 1850000;
  const RESUME_REFRESH_MS = 5 * 60 * 1000;
  const DEFAULT_META_THEME_LIGHT = '#f7f3eb';
  const DEFAULT_META_THEME_DARK = '#121214';
  const READER_THEME_COLORS = {
    sepia: '#f4ecd8',
    light: '#fcfcfa',
    dark: '#17171a',
  };

  const FONT_SIZES = {
    S: '15px',
    M: '17px',
    L: '19px',
    XL: '22px',
  };
  const LINE_HEIGHTS = {
    compact: '1.55',
    normal: '1.8',
    relaxed: '2.1',
  };

  const LANG_OPTIONS = [
    { id: 'all', key: 'lang.all' },
    { id: 'en', key: 'lang.en' },
    { id: 'zh', key: 'lang.zh' },
    { id: 'fr', key: 'lang.fr' },
    { id: 'de', key: 'lang.de' },
    { id: 'ja', key: 'lang.ja' },
  ];

  const TOPIC_OPTIONS = [
    { id: 'all', key: 'topic.all', query: '' },
    { id: 'fiction', key: 'topic.fiction', query: 'fiction' },
    { id: 'science_fiction', key: 'topic.science_fiction', query: 'science fiction' },
    { id: 'detective', key: 'topic.detective', query: 'detective' },
    { id: 'history', key: 'topic.history', query: 'history' },
    { id: 'philosophy', key: 'topic.philosophy', query: 'philosophy' },
    { id: 'adventure', key: 'topic.adventure', query: 'adventure' },
    { id: 'poetry', key: 'topic.poetry', query: 'poetry' },
  ];

  const COVER_PALETTES = [
    ['#6b2737', '#3a121c'],
    ['#264653', '#152830'],
    ['#3d405b', '#222436'],
    ['#5f4b32', '#352818'],
    ['#2d5a4c', '#18332a'],
    ['#6c3b2a', '#3b1f15'],
    ['#4b3b60', '#291e36'],
    ['#36516c', '#1c2b3b'],
  ];

  const ICONS = {
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    compass: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
    shelf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
    next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>',
    bookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
    bookmarkFill: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="4" cy="6" r="1" fill="currentColor"/><circle cx="4" cy="12" r="1" fill="currentColor"/><circle cx="4" cy="18" r="1" fill="currentColor"/></svg>',
    translate: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 8l6 6"/><path d="M4 14l6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="M22 22l-5-10-5 10"/><path d="M14 18h6"/></svg>',
    type: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/></svg>',
    external: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="12"/><circle cx="12" cy="16" r=".8" fill="currentColor"/></svg>',
  };

  const tabsEl = document.getElementById('tabs');
  const stackEl = document.getElementById('stack');
  const barEl = document.getElementById('bar');
  const modalRoot = document.getElementById('modal-root');
  const toastEl = document.getElementById('toast');

  const state = {
    activeTab: 'discover',
    shelfTab: 'saved',
    lang: 'all',
    topic: 'all',
    search: '',
    page: 1,
    hasNext: false,
    totalCount: 0,
    books: [],
    loading: false,
    loadingMore: false,
    error: null,
    catalogReqId: 0,
    bookMap: new Map(), // id -> book object
    saved: loadJson(STORAGE_KEYS.saved, []),
    history: loadJson(STORAGE_KEYS.history, []),
    prefs: normalizePrefs(loadJson(STORAGE_KEYS.prefs, null)),
    stack: [], // [{ type: 'detail'|'reader', el, id, ... }]
    reader: null, // active reader controller
    lastToastTimer: null,
  };

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const val = JSON.parse(raw);
      return val == null ? fallback : val;
    } catch {
      return fallback;
    }
  }

  function saveJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Storage full or unavailable
    }
  }

  function normalizePrefs(p) {
    const d = { theme: 'sepia', fontSize: 'M', lineHeight: 'normal' };
    if (!p || typeof p !== 'object') return d;
    return {
      theme: ['sepia', 'light', 'dark'].includes(p.theme) ? p.theme : d.theme,
      fontSize: ['S', 'M', 'L', 'XL'].includes(p.fontSize) ? p.fontSize : d.fontSize,
      lineHeight: ['compact', 'normal', 'relaxed'].includes(p.lineHeight) ? p.lineHeight : d.lineHeight,
    };
  }

  function translateFromLangs(lang) {
    const c = String(lang || '').toLowerCase();
    if (!c) return null;
    if (c === 'zh') return ['zh-Hant', 'zh-Hans'];
    return [c];
  }

  function langName(code) {
    const c = String(code || '').toLowerCase().split('-')[0];
    const known = ['en', 'zh', 'fr', 'de', 'ja', 'es', 'it', 'pt', 'ru', 'la'];
    if (known.includes(c)) return t(`lang.${c}`);
    return c ? c.toUpperCase() : t('lang.other');
  }

  function formatNumber(n) {
    const num = Number(n || 0);
    try {
      return num.toLocaleString(locale);
    } catch {
      return String(num);
    }
  }

  function formatRelativeTime(ts) {
    const diff = Math.max(0, Date.now() - Number(ts || 0));
    const min = Math.floor(diff / 60000);
    if (min < 1) return t('time.justNow');
    if (min < 60) return t('time.minutesAgo', { n: min });
    const hr = Math.floor(min / 60);
    if (hr < 24) return t('time.hoursAgo', { n: hr });
    const day = Math.floor(hr / 24);
    return t('time.daysAgo', { n: day });
  }

  function toast(msg) {
    if (!msg) return;
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(state.lastToastTimer);
    state.lastToastTimer = setTimeout(() => toastEl.classList.remove('on'), 2200);
  }

  function setMetaTheme(color) {
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    meta.content = color;
  }

  function syncAppThemeColor() {
    if (state.reader) {
      setMetaTheme(READER_THEME_COLORS[state.prefs.theme] || READER_THEME_COLORS.sepia);
      return;
    }
    const dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    setMetaTheme(dark ? DEFAULT_META_THEME_DARK : DEFAULT_META_THEME_LIGHT);
  }

  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (mq.addEventListener) mq.addEventListener('change', syncAppThemeColor);
  }
  syncAppThemeColor();

  // Global image load/error listener (capture phase because img events don't bubble)
  document.addEventListener('load', e => {
    const img = e.target;
    if (img && img.tagName === 'IMG' && img.classList.contains('cover-img')) {
      img.classList.add('loaded');
    }
  }, true);
  document.addEventListener('error', e => {
    const img = e.target;
    if (img && img.tagName === 'IMG' && img.classList.contains('cover-img')) {
      img.remove();
    }
  }, true);

  function revealCachedCovers(root) {
    if (!root) return;
    root.querySelectorAll('img.cover-img').forEach(img => {
      if (img.complete) {
        if (img.naturalWidth > 0) img.classList.add('loaded');
        else img.remove();
      }
    });
  }

  function paletteForId(id) {
    const n = Math.abs(Number(id) || 0) % COVER_PALETTES.length;
    return COVER_PALETTES[n];
  }

  function renderCoverInner(book, showBadge = false) {
    const [a, b] = paletteForId(book.id);
    const author = book.authorLine || t('book.unknownAuthor');
    const langPill = showBadge && book.primaryLang
      ? `<span class="lang-badge">${esc(book.primaryLang.toUpperCase())}</span>`
      : '';
    const img = book.coverUrl
      ? `<img class="cover-img" src="${esc(book.coverUrl)}" alt="" loading="lazy" decoding="async">`
      : '';
    return `
      <div class="cover-fallback" style="--cover-a:${a};--cover-b:${b}">
        <span class="cf-ornament">PG</span>
        <span class="cf-title">${esc(book.title)}</span>
        <span class="cf-author">${esc(author)}</span>
      </div>
      ${img}
      ${langPill}
    `;
  }

  function errorMessageFor(err) {
    const code = err && err.code;
    if (code === 'verification') return t('error.verification');
    if (code === 'network') return t('error.network');
    if (code === 'timeout') return t('error.timeout');
    if (code === 'too_large') return t('error.tooLarge');
    return t('error.generic', { msg: (err && err.message) ? err.message : 'Error' });
  }

  function isBookSaved(id) {
    return state.saved.some(b => Number(b.id) === Number(id));
  }

  function getHistoryEntry(id) {
    return state.history.find(h => Number(h.id) === Number(id)) || null;
  }

  function compactBookSnapshot(book) {
    return {
      id: book.id,
      title: book.title,
      authorLine: book.authorLine || '',
      primaryLang: book.primaryLang || '',
      coverUrl: book.coverUrl || '',
      textUrl: book.textUrl || '',
      htmlUrl: book.htmlUrl || '',
      webUrl: book.webUrl || `${Site.WEB_BASE}/ebooks/${book.id}`,
      downloadCount: book.downloadCount || 0,
    };
  }

  function toggleSaveBook(book) {
    const idx = state.saved.findIndex(b => Number(b.id) === Number(book.id));
    if (idx >= 0) {
      state.saved.splice(idx, 1);
      saveJson(STORAGE_KEYS.saved, state.saved);
      toast(t('detail.removedToast'));
      renderShelf();
      return false;
    }
    state.saved.unshift({ ...compactBookSnapshot(book), savedAt: Date.now() });
    saveJson(STORAGE_KEYS.saved, state.saved);
    toast(t('detail.savedToast'));
    renderShelf();
    return true;
  }

  function recordReadingProgress(book, pageIndex, totalPages, chapterTitle) {
    const safeTotal = Math.max(1, Number(totalPages) || 1);
    const safeIdx = Math.max(0, Math.min(safeTotal - 1, Number(pageIndex) || 0));
    const pct = Math.round(((safeIdx + 1) / safeTotal) * 100);
    const entry = {
      ...compactBookSnapshot(book),
      pageIndex: safeIdx,
      totalPages: safeTotal,
      chapterTitle: chapterTitle || '',
      pct,
      lastReadAt: Date.now(),
    };
    const rest = state.history.filter(h => Number(h.id) !== Number(book.id));
    state.history = [entry, ...rest].slice(0, 60);
    saveJson(STORAGE_KEYS.history, state.history);
    renderShelf();
    // Update detail view button if sitting underneath
    updateDetailContinueButtons(book.id);
    return entry;
  }

  function updateDetailContinueButtons(bookId) {
    const entry = getHistoryEntry(bookId);
    stackEl.querySelectorAll(`[data-read-btn="${bookId}"]`).forEach(btn => {
      if (entry && entry.totalPages > 0) {
        btn.textContent = t('detail.continueReading', { p: entry.pageIndex + 1, t: entry.totalPages });
      } else {
        btn.textContent = t('detail.startReading');
      }
    });
  }

  /* ==================== TAB BAR & PRIMARY PAGES ==================== */
  const discoverPage = document.createElement('section');
  discoverPage.className = 'page on';
  discoverPage.id = 'page-discover';
  tabsEl.appendChild(discoverPage);

  const shelfPage = document.createElement('section');
  shelfPage.className = 'page';
  shelfPage.id = 'page-shelf';
  tabsEl.appendChild(shelfPage);

  function renderTabBar() {
    barEl.innerHTML = `
      <button type="button" class="tab-btn ${state.activeTab === 'discover' ? 'on' : ''}" data-tab="discover" aria-label="${esc(t('tab.discover'))}">
        ${ICONS.compass}
        <span>${esc(t('tab.discover'))}</span>
      </button>
      <button type="button" class="tab-btn ${state.activeTab === 'shelf' ? 'on' : ''}" data-tab="shelf" aria-label="${esc(t('tab.shelf'))}">
        ${ICONS.shelf}
        <span>${esc(t('tab.shelf'))}</span>
      </button>
    `;
    barEl.querySelectorAll('[data-tab]').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });
  }

  function switchTab(tab) {
    if (tab !== 'discover' && tab !== 'shelf') return;
    state.activeTab = tab;
    discoverPage.classList.toggle('on', tab === 'discover');
    shelfPage.classList.toggle('on', tab === 'shelf');
    renderTabBar();
    if (tab === 'shelf') renderShelf();
  }

  /* ==================== DISCOVER TAB ==================== */
  function buildDiscoverShell() {
    discoverPage.innerHTML = `
      <header class="big">
        <div class="title-row">
          <span class="brand-mark">${ICONS.book}</span>
          <h1>${esc(t('name'))}</h1>
        </div>
        <p class="subtitle">${esc(t('header.subtitle'))}</p>
      </header>
      <form class="search-wrap" id="search-form" role="search">
        <div class="search-box">
          <span class="search-ic">${ICONS.search}</span>
          <input id="search-input" type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" placeholder="${esc(t('search.placeholder'))}" aria-label="${esc(t('search.placeholder'))}">
          <button type="button" class="clear-btn" id="search-clear" aria-label="${esc(t('search.clear'))}" hidden>${ICONS.x}</button>
        </div>
      </form>
      <div class="chip-strip" id="lang-chips" role="group" aria-label="${esc(t('filter.langLabel'))}"></div>
      <div class="chip-strip" id="topic-chips" role="group" aria-label="${esc(t('filter.topicLabel'))}"></div>
      <div class="sec-head">
        <h2 id="catalog-heading">${esc(t('catalog.popular'))}</h2>
        <span class="meta" id="catalog-count"></span>
      </div>
      <div id="catalog-body"></div>
    `;

    const form = discoverPage.querySelector('#search-form');
    const input = discoverPage.querySelector('#search-input');
    const clearBtn = discoverPage.querySelector('#search-clear');

    input.addEventListener('input', () => {
      clearBtn.hidden = !input.value.trim();
    });
    clearBtn.addEventListener('click', () => {
      input.value = '';
      clearBtn.hidden = true;
      if (state.search !== '') {
        state.search = '';
        loadCatalog({ reset: true });
      }
      input.focus();
    });
    form.addEventListener('submit', e => {
      e.preventDefault();
      state.search = input.value.trim();
      input.blur();
      loadCatalog({ reset: true });
    });

    renderFilterChips();
  }

  function renderFilterChips() {
    const langWrap = discoverPage.querySelector('#lang-chips');
    const topicWrap = discoverPage.querySelector('#topic-chips');
    if (langWrap) {
      langWrap.innerHTML = LANG_OPTIONS.map(opt => `
        <button type="button" class="chip ${state.lang === opt.id ? 'on' : ''}" data-lang="${esc(opt.id)}">
          <span class="chip-pill">${esc(t(opt.key))}</span>
        </button>
      `).join('');
      langWrap.querySelectorAll('[data-lang]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (state.lang === btn.dataset.lang) return;
          state.lang = btn.dataset.lang;
          renderFilterChips();
          loadCatalog({ reset: true });
        });
      });
    }
    if (topicWrap) {
      topicWrap.innerHTML = TOPIC_OPTIONS.map(opt => `
        <button type="button" class="chip topic ${state.topic === opt.id ? 'on' : ''}" data-topic="${esc(opt.id)}">
          <span class="chip-pill">${esc(t(opt.key))}</span>
        </button>
      `).join('');
      topicWrap.querySelectorAll('[data-topic]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (state.topic === btn.dataset.topic) return;
          state.topic = btn.dataset.topic;
          renderFilterChips();
          loadCatalog({ reset: true });
        });
      });
    }
  }

  function currentTopicQuery() {
    const found = TOPIC_OPTIONS.find(o => o.id === state.topic);
    return found ? found.query : '';
  }

  function catalogCacheKey(page = 1) {
    return `cat:v1:${state.lang}:${state.topic}:${state.search.toLowerCase()}:${page}`;
  }

  function renderCatalogHeading() {
    const h = discoverPage.querySelector('#catalog-heading');
    const c = discoverPage.querySelector('#catalog-count');
    if (h) {
      if (state.search) h.textContent = t('catalog.searchResult', { q: state.search });
      else if (state.topic !== 'all') {
        const opt = TOPIC_OPTIONS.find(o => o.id === state.topic);
        h.textContent = opt ? t(opt.key) : t('catalog.popular');
      } else h.textContent = t('catalog.popular');
    }
    if (c) {
      c.textContent = state.totalCount > 0 ? t('catalog.count', { n: formatNumber(state.totalCount) }) : '';
    }
  }

  function renderSkeletonGrid() {
    return `<div class="book-grid">${Array.from({ length: 6 }, () => `
      <div class="book-card ghost" aria-hidden="true">
        <div class="ghost-cover"></div>
        <div class="book-info">
          <div class="ghost-line w-80"></div>
          <div class="ghost-line w-55"></div>
          <div class="ghost-line w-40"></div>
        </div>
      </div>
    `).join('')}</div>`;
  }

  function renderBookCard(book) {
    const author = book.authorLine || t('book.unknownAuthor');
    const dl = t('book.downloads', { n: formatNumber(book.downloadCount) });
    return `
      <button type="button" class="book-card" data-book-id="${esc(book.id)}">
        <div class="cover-frame">
          ${renderCoverInner(book, true)}
        </div>
        <div class="book-info">
          <span class="book-title">${esc(book.title)}</span>
          <span class="book-author">${esc(author)}</span>
          <span class="book-meta">${esc(dl)}</span>
        </div>
      </button>
    `;
  }

  function renderCatalogBody() {
    renderCatalogHeading();
    const box = discoverPage.querySelector('#catalog-body');
    if (!box) return;

    if (state.loading && state.books.length === 0) {
      box.innerHTML = renderSkeletonGrid();
      return;
    }

    if (state.error && state.books.length === 0) {
      box.innerHTML = `
        <div class="state-box">
          <div class="state-ic">${ICONS.alert}</div>
          <h3>${esc(t('error.title'))}</h3>
          <p>${esc(errorMessageFor(state.error))}</p>
          <div class="state-actions">
            <button type="button" class="btn btn-primary" id="cat-retry">${esc(t('error.retry'))}</button>
          </div>
        </div>
      `;
      box.querySelector('#cat-retry')?.addEventListener('click', () => loadCatalog({ reset: true }));
      return;
    }

    if (!state.books.length) {
      box.innerHTML = `
        <div class="state-box">
          <div class="state-ic">${ICONS.search}</div>
          <h3>${esc(t('catalog.emptyTitle'))}</h3>
          <p>${esc(t('catalog.emptyBody'))}</p>
          <div class="state-actions">
            <button type="button" class="btn btn-secondary" id="cat-reset">${esc(t('catalog.resetFilters'))}</button>
          </div>
        </div>
      `;
      box.querySelector('#cat-reset')?.addEventListener('click', () => {
        state.lang = 'all';
        state.topic = 'all';
        state.search = '';
        const input = discoverPage.querySelector('#search-input');
        const clearBtn = discoverPage.querySelector('#search-clear');
        if (input) input.value = '';
        if (clearBtn) clearBtn.hidden = true;
        renderFilterChips();
        loadCatalog({ reset: true });
      });
      return;
    }

    const moreHtml = state.hasNext
      ? `<div class="load-more-wrap">
          <button type="button" class="btn btn-secondary" id="load-more-btn" ${state.loadingMore ? 'disabled' : ''}>
            ${esc(state.loadingMore ? t('catalog.loadingMore') : t('catalog.loadMore'))}
          </button>
        </div>`
      : '';

    box.innerHTML = `<div class="book-grid">${state.books.map(renderBookCard).join('')}</div>${moreHtml}`;
    revealCachedCovers(box);
    box.querySelectorAll('[data-book-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const book = state.bookMap.get(Number(btn.dataset.bookId));
        if (book) openDetail(book);
      });
    });
    box.querySelector('#load-more-btn')?.addEventListener('click', () => loadCatalog({ reset: false }));
  }

  function applyCatalogResult(data, append = false) {
    if (!data || !Array.isArray(data.results)) return;
    const prevIds = new Set(append ? state.books.map(b => b.id) : []);
    const incoming = data.results.filter(b => {
      state.bookMap.set(b.id, b);
      if (append && prevIds.has(b.id)) return false;
      return true;
    });
    state.books = append ? [...state.books, ...incoming] : incoming;
    state.totalCount = Number(data.count || state.books.length);
    state.hasNext = Boolean(data.hasNext);
  }

  async function loadCatalog({ reset = true, quiet = false } = {}) {
    const targetPage = reset ? 1 : state.page + 1;
    const reqId = ++state.catalogReqId;
    const params = {
      sort: 'popular',
      languages: state.lang,
      topic: currentTopicQuery(),
      search: state.search,
      page: targetPage,
    };

    if (reset) {
      state.page = 1;
      state.error = null;
      if (!quiet) {
        state.books = [];
        state.totalCount = 0;
        state.hasNext = false;
        state.loading = true;
        renderCatalogBody();
      }
      const key = catalogCacheKey(1);
      try {
        await tide.cache.show(
          key,
          () => Site.fetchCatalog(params),
          (data, info) => {
            if (reqId !== state.catalogReqId) return;
            if (info && info.error) {
              if (quiet) return;
              toast(errorMessageFor(info.error));
              state.loading = false;
              return;
            }
            const y = discoverPage.scrollTop;
            applyCatalogResult(data, false);
            state.loading = false;
            state.error = null;
            renderCatalogBody();
            if (quiet || info.cached) discoverPage.scrollTop = y;
          },
          { fresh: quiet ? 0 : 120000 }
        );
      } catch (err) {
        if (reqId !== state.catalogReqId) return;
        state.loading = false;
        if (!quiet) {
          state.error = err;
          renderCatalogBody();
        }
      }
      return;
    }

    if (state.loadingMore || !state.hasNext) return;
    state.loadingMore = true;
    renderCatalogBody();
    try {
      const data = await Site.fetchCatalog(params);
      if (reqId !== state.catalogReqId) return;
      state.page = targetPage;
      const y = discoverPage.scrollTop;
      applyCatalogResult(data, true);
      state.loadingMore = false;
      renderCatalogBody();
      discoverPage.scrollTop = y;
    } catch (err) {
      if (reqId !== state.catalogReqId) return;
      state.loadingMore = false;
      renderCatalogBody();
      toast(errorMessageFor(err));
    }
  }

  function runKeywordSearch(query) {
    const q = String(query || '').trim();
    if (!q) return;
    // Clear stack back to tabs before showing search results
    while (state.stack.length) {
      popTopViewImmediate();
    }
    state.activeTab = 'discover';
    switchTab('discover');
    state.lang = 'all';
    state.topic = 'all';
    state.search = q;
    const input = discoverPage.querySelector('#search-input');
    const clearBtn = discoverPage.querySelector('#search-clear');
    if (input) input.value = q;
    if (clearBtn) clearBtn.hidden = false;
    renderFilterChips();
    discoverPage.scrollTop = 0;
    loadCatalog({ reset: true });
  }

  /* ==================== BOOKSHELF & HISTORY TAB ==================== */
  function renderShelf() {
    const isSaved = state.shelfTab === 'saved';
    const items = isSaved ? state.saved : state.history;

    const listHtml = !items.length
      ? `<div class="state-box">
          <div class="state-ic">${isSaved ? ICONS.bookmark : ICONS.book}</div>
          <h3>${esc(t(isSaved ? 'shelf.emptySavedTitle' : 'shelf.emptyHistoryTitle'))}</h3>
          <p>${esc(t(isSaved ? 'shelf.emptySavedBody' : 'shelf.emptyHistoryBody'))}</p>
          <div class="state-actions">
            <button type="button" class="btn btn-primary" id="shelf-go-discover">${esc(t('shelf.goDiscover'))}</button>
          </div>
        </div>`
      : `
        <div class="shelf-toolbar">
          <span class="count-label">${esc(t('catalog.count', { n: formatNumber(items.length) }))}</span>
          <button type="button" class="clear-all-btn" id="shelf-clear-all">
            ${ICONS.trash}
            <span>${esc(t('shelf.clearAll'))}</span>
          </button>
        </div>
        <div class="shelf-list">
          ${items.map(item => {
            const hist = isSaved ? getHistoryEntry(item.id) : item;
            const progHtml = hist && hist.totalPages > 0
              ? `<div class="shelf-progress">
                  <div class="mini-bar"><i style="width:${Math.max(2, Math.min(100, hist.pct || 0))}%"></i></div>
                  <span>${esc(t('shelf.progress', { p: (hist.pageIndex || 0) + 1, t: hist.totalPages, pct: hist.pct || 0 }))}${!isSaved && hist.lastReadAt ? ' · ' + esc(formatRelativeTime(hist.lastReadAt)) : ''}</span>
                </div>`
              : '';
            return `
              <div class="shelf-row">
                <button type="button" class="shelf-open" data-shelf-open="${esc(item.id)}">
                  <div class="shelf-thumb">${renderCoverInner(item, false)}</div>
                  <div class="shelf-meta">
                    <span class="stitle">${esc(item.title)}</span>
                    <span class="sauthor">${esc(item.authorLine || t('book.unknownAuthor'))}</span>
                    ${progHtml}
                  </div>
                </button>
                <button type="button" class="shelf-delete-btn" data-shelf-del="${esc(item.id)}" aria-label="${esc(t('shelf.delete'))}">
                  ${ICONS.trash}
                </button>
              </div>
            `;
          }).join('')}
        </div>
      `;

    shelfPage.innerHTML = `
      <header class="big">
        <div class="title-row">
          <span class="brand-mark">${ICONS.shelf}</span>
          <h1>${esc(t('shelf.title'))}</h1>
        </div>
      </header>
      <div class="segmented" role="tablist">
        <button type="button" class="seg-btn ${isSaved ? 'on' : ''}" role="tab" aria-selected="${isSaved}" data-shelf-tab="saved">
          <span>${esc(t('shelf.tabSaved'))}</span>
          <span class="seg-count">${state.saved.length}</span>
        </button>
        <button type="button" class="seg-btn ${!isSaved ? 'on' : ''}" role="tab" aria-selected="${!isSaved}" data-shelf-tab="history">
          <span>${esc(t('shelf.tabHistory'))}</span>
          <span class="seg-count">${state.history.length}</span>
        </button>
      </div>
      ${listHtml}
    `;
    revealCachedCovers(shelfPage);

    shelfPage.querySelectorAll('[data-shelf-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.shelfTab = btn.dataset.shelfTab;
        renderShelf();
      });
    });
    shelfPage.querySelector('#shelf-go-discover')?.addEventListener('click', () => switchTab('discover'));
    shelfPage.querySelector('#shelf-clear-all')?.addEventListener('click', () => {
      confirmClearShelf(isSaved ? 'saved' : 'history');
    });
    shelfPage.querySelectorAll('[data-shelf-open]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.shelfOpen);
        const found = state.bookMap.get(id) || items.find(i => Number(i.id) === id);
        if (found) openDetail(found);
      });
    });
    shelfPage.querySelectorAll('[data-shelf-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.shelfDel);
        if (isSaved) {
          state.saved = state.saved.filter(b => Number(b.id) !== id);
          saveJson(STORAGE_KEYS.saved, state.saved);
        } else {
          state.history = state.history.filter(h => Number(h.id) !== id);
          saveJson(STORAGE_KEYS.history, state.history);
        }
        toast(t('shelf.deletedToast'));
        renderShelf();
      });
    });
  }

  function confirmClearShelf(kind) {
    const count = kind === 'saved' ? state.saved.length : state.history.length;
    if (!count) return;
    const title = t(kind === 'saved' ? 'shelf.confirmClearSavedTitle' : 'shelf.confirmClearHistoryTitle');
    const body = t(kind === 'saved' ? 'shelf.confirmClearSavedBody' : 'shelf.confirmClearHistoryBody', { n: count });
    openAlertDialog({
      title,
      body,
      cancelLabel: t('shelf.confirmCancel'),
      confirmLabel: t('shelf.confirmDelete'),
      onConfirm: () => {
        if (kind === 'saved') {
          state.saved = [];
          saveJson(STORAGE_KEYS.saved, state.saved);
        } else {
          state.history = [];
          saveJson(STORAGE_KEYS.history, state.history);
        }
        toast(t('shelf.clearedToast'));
        renderShelf();
      },
    });
  }

  /* ==================== NAVIGATION STACK ==================== */
  function pushView(type, el, meta = {}) {
    stackEl.appendChild(el);
    const depth = state.stack.length + 1;
    const entry = { type, el, ...meta, depth };
    state.stack.push(entry);
    try {
      history.pushState({ depth }, '');
    } catch {
      // Ignore if restricted
    }
    requestAnimationFrame(() => el.classList.add('on'));
    return entry;
  }

  function popTopViewImmediate() {
    const top = state.stack.pop();
    if (!top) return;
    if (top.type === 'reader') {
      state.reader = null;
      syncAppThemeColor();
    }
    top.el.remove();
  }

  function cleanupPoppedEntry(top) {
    if (!top) return;
    if (top.type === 'reader') {
      state.reader = null;
      syncAppThemeColor();
    }
    top.el.classList.remove('on');
    setTimeout(() => top.el.remove(), 320);
  }

  function goBack() {
    if (!state.stack.length) return;
    closeModal();
    if (history.state && history.state.depth > 0) {
      history.back();
    } else {
      const top = state.stack.pop();
      cleanupPoppedEntry(top);
    }
  }

  window.addEventListener('popstate', e => {
    closeModal();
    const targetDepth = (e.state && typeof e.state.depth === 'number') ? e.state.depth : 0;
    while (state.stack.length > targetDepth) {
      const top = state.stack.pop();
      cleanupPoppedEntry(top);
    }
  });

  function openExternalPage(url) {
    if (!url) return;
    const fn = (typeof tide !== 'undefined' && typeof tide.openPage === 'function' && Number(tide.version || 0) >= 7)
      ? () => tide.openPage(url)
      : () => tide.openURL(url);
    fn().catch(err => {
      if (err && err.code !== 'limit' && err.code !== 'cancelled') {
        toast(errorMessageFor(err));
      }
    });
  }

  /* ==================== BOOK DETAIL VIEW ==================== */
  function openDetail(initialBook) {
    const el = document.createElement('section');
    el.className = 'page push';
    el.id = `detail-${initialBook.id}`;

    let book = { ...initialBook };
    const renderContent = () => {
      const saved = isBookSaved(book.id);
      const hist = getHistoryEntry(book.id);
      const readLabel = hist && hist.totalPages > 0
        ? t('detail.continueReading', { p: hist.pageIndex + 1, t: hist.totalPages })
        : t('detail.startReading');
      const authorLines = (Array.isArray(book.authors) && book.authors.length)
        ? book.authors.map(a => a.years ? `${a.name} (${a.years})` : a.name).join(' · ')
        : (book.authorLine || t('book.unknownAuthor'));
      const summary = Array.isArray(book.summaries) && book.summaries.length ? book.summaries[0] : '';
      const subjects = Array.isArray(book.subjects) ? book.subjects.slice(0, 12) : [];
      const shelves = Array.isArray(book.bookshelves) ? book.bookshelves.slice(0, 8) : [];

      el.innerHTML = `
        <header class="bar">
          <button type="button" class="icon-btn" data-back aria-label="${esc(t('detail.back'))}">${ICONS.back}</button>
          <span class="bar-title">${esc(book.title)}</span>
          <button type="button" class="icon-btn ${saved ? 'saved' : ''}" data-toggle-save aria-label="${esc(saved ? t('detail.saved') : t('detail.save'))}">
            ${saved ? ICONS.bookmarkFill : ICONS.bookmark}
          </button>
        </header>
        <div class="detail-hero">
          <div class="detail-cover">${renderCoverInner(book, false)}</div>
          <div class="detail-head">
            <h2 class="detail-title">${esc(book.title)}</h2>
            <p class="detail-authors">${esc(authorLines)}</p>
            <div class="detail-pills">
              ${book.primaryLang ? `<span class="info-pill">${esc(langName(book.primaryLang))}</span>` : ''}
              ${book.downloadCount ? `<span class="info-pill">${esc(t('book.downloads', { n: formatNumber(book.downloadCount) }))}</span>` : ''}
              <span class="info-pill">${esc(t('detail.ebookId', { id: book.id }))}</span>
            </div>
          </div>
        </div>
        <div class="detail-actions">
          <button type="button" class="btn btn-primary read-primary" data-read-btn="${esc(book.id)}">
            ${esc(readLabel)}
          </button>
          <div class="detail-sub-actions">
            <button type="button" class="btn btn-secondary ${saved ? 'saved' : ''}" data-save-btn>
              ${saved ? ICONS.bookmarkFill : ICONS.bookmark}
              <span>${esc(saved ? t('detail.saved') : t('detail.save'))}</span>
            </button>
            <button type="button" class="btn btn-secondary" data-open-web>
              ${ICONS.external}
              <span>${esc(t('detail.openWeb'))}</span>
            </button>
          </div>
        </div>
        ${summary ? `
          <div class="detail-card">
            <h3>${esc(t('detail.summary'))}</h3>
            <p class="detail-summary-text">${esc(summary)}</p>
          </div>
        ` : ''}
        ${subjects.length ? `
          <div class="detail-card">
            <h3>${esc(t('detail.subjects'))}</h3>
            <div class="tag-list">
              ${subjects.map(s => `<button type="button" class="tag-btn" data-search-tag="${esc(s.split(' -- ')[0])}"><span class="tag-pill">${esc(s)}</span></button>`).join('')}
            </div>
          </div>
        ` : ''}
        ${shelves.length ? `
          <div class="detail-card">
            <h3>${esc(t('detail.bookshelves'))}</h3>
            <div class="tag-list">
              ${shelves.map(s => `<button type="button" class="tag-btn" data-search-tag="${esc(s)}"><span class="tag-pill">${esc(s)}</span></button>`).join('')}
            </div>
          </div>
        ` : ''}
      `;

      el.querySelector('[data-back]')?.addEventListener('click', goBack);
      revealCachedCovers(el);
      el.querySelector('[data-toggle-save]')?.addEventListener('click', () => {
        toggleSaveBook(book);
        renderContent();
      });
      el.querySelector('[data-save-btn]')?.addEventListener('click', () => {
        toggleSaveBook(book);
        renderContent();
      });
      el.querySelector(`[data-read-btn="${book.id}"]`)?.addEventListener('click', () => openReader(book));
      el.querySelector('[data-open-web]')?.addEventListener('click', () => {
        openExternalPage(book.webUrl || `${Site.WEB_BASE}/ebooks/${book.id}`);
      });
      el.querySelectorAll('[data-search-tag]').forEach(btn => {
        btn.addEventListener('click', () => runKeywordSearch(btn.dataset.searchTag));
      });
    };

    renderContent();
    pushView('detail', el, { id: book.id });

    // Enrich full metadata (authors years, summary, subjects, formats) in background
    const needsEnrich = !Array.isArray(book.summaries) || !Array.isArray(book.subjects) || !book.authors;
    if (needsEnrich || !book.textUrl) {
      tide.cache.show(
        `detail:v1:${book.id}`,
        () => Site.fetchBookDetail(book.id),
        (fresh, info) => {
          if (!el.isConnected || !fresh) return;
          if (info && info.error) return;
          book = fresh;
          state.bookMap.set(book.id, book);
          const y = el.scrollTop;
          renderContent();
          el.scrollTop = y;
        },
        { fresh: 300000 }
      ).catch(() => {});
    }
  }

  /* ==================== NATIVE E-BOOK READER ==================== */
  function openReader(book) {
    const el = document.createElement('section');
    el.className = 'page push reader-page';
    el.dataset.readerTheme = state.prefs.theme;
    el.style.setProperty('--r-size', FONT_SIZES[state.prefs.fontSize] || FONT_SIZES.M);
    el.style.setProperty('--r-lh', LINE_HEIGHTS[state.prefs.lineHeight] || LINE_HEIGHTS.normal);

    const savedHist = getHistoryEntry(book.id);
    const reader = {
      book,
      el,
      data: null, // { chapters, pages, totalChars }
      loading: true,
      error: null,
      pageIndex: savedHist ? Number(savedHist.pageIndex || 0) : 0,
      trActive: false,
      trMode: 'bilingual', // 'bilingual' | 'only'
      trLoading: false,
      trCache: new Map(), // pageIndex -> { results, missingFrom, allSame, unavailable, error }
    };
    state.reader = reader;
    syncAppThemeColor();

    const applyReaderPrefs = () => {
      el.dataset.readerTheme = state.prefs.theme;
      el.style.setProperty('--r-size', FONT_SIZES[state.prefs.fontSize] || FONT_SIZES.M);
      el.style.setProperty('--r-lh', LINE_HEIGHTS[state.prefs.lineHeight] || LINE_HEIGHTS.normal);
      saveJson(STORAGE_KEYS.prefs, state.prefs);
      syncAppThemeColor();
    };

    const renderReaderSkeleton = () => `
      <div class="reader-skeleton" aria-label="${esc(t('reader.loading'))}">
        <div class="ghost-line title"></div>
        <div class="ghost-line"></div>
        <div class="ghost-line mid"></div>
        <div class="ghost-line"></div>
        <div class="ghost-line short"></div>
        <div style="height:8px"></div>
        <div class="ghost-line"></div>
        <div class="ghost-line mid"></div>
        <div class="ghost-line"></div>
        <div class="ghost-line short"></div>
      </div>
    `;

    const buildTranslationBannerHtml = (trState) => {
      if (!reader.trActive || !trState) return '';
      if (trState.unavailable) {
        return `
          <div class="tr-banner">
            <div class="tr-banner-row">
              <span class="tr-banner-msg">${esc(t('reader.trBannerUnavailable'))}</span>
              <button type="button" class="tr-pill-btn" data-tr-close>${esc(t('reader.trClose'))}</button>
            </div>
          </div>`;
      }
      if (reader.trLoading) {
        return `
          <div class="tr-banner">
            <div class="tr-banner-row">
              <span class="tr-banner-msg">${esc(t('reader.trBannerLoading'))}</span>
            </div>
          </div>`;
      }
      if (trState.error) {
        return `
          <div class="tr-banner">
            <div class="tr-banner-row">
              <span class="tr-banner-msg">${esc(t('reader.trBannerError'))}</span>
              <div class="tr-banner-actions">
                <button type="button" class="tr-pill-btn primary" data-tr-retry>${esc(t('error.retry'))}</button>
                <button type="button" class="tr-pill-btn" data-tr-close>${esc(t('reader.trClose'))}</button>
              </div>
            </div>
          </div>`;
      }
      if (trState.missingFrom) {
        return `
          <div class="tr-banner" id="tr-missing-banner">
            <div class="tr-banner-row">
              <span class="tr-banner-msg">${esc(t('reader.trBannerMissing', { lang: langName(trState.missingFrom) }))}</span>
              <div class="tr-banner-actions">
                <button type="button" class="tr-pill-btn primary" data-tr-download="${esc(trState.missingFrom)}">${esc(t('reader.trDownload'))}</button>
                <button type="button" class="tr-pill-btn" data-tr-close>${esc(t('reader.trClose'))}</button>
              </div>
            </div>
          </div>`;
      }
      if (trState.allSame) {
        return `
          <div class="tr-banner">
            <div class="tr-banner-row">
              <span class="tr-banner-msg">${esc(t('reader.trBannerSame'))}</span>
              <button type="button" class="tr-pill-btn" data-tr-close>${esc(t('reader.trClose'))}</button>
            </div>
          </div>`;
      }
      if (trState.allUnknown) {
        return `
          <div class="tr-banner">
            <div class="tr-banner-row">
              <span class="tr-banner-msg">${esc(t('reader.trBannerUnknown'))}</span>
              <button type="button" class="tr-pill-btn" data-tr-close>${esc(t('reader.trClose'))}</button>
            </div>
          </div>`;
      }
      return `
        <div class="tr-banner">
          <div class="tr-banner-row">
            <span class="tr-banner-msg">${esc(t('reader.trBannerDone'))}</span>
            <div class="tr-banner-actions">
              <button type="button" class="tr-pill-btn ${reader.trMode === 'bilingual' ? 'primary' : ''}" data-tr-mode="bilingual">${esc(t('reader.trModeBilingual'))}</button>
              <button type="button" class="tr-pill-btn ${reader.trMode === 'only' ? 'primary' : ''}" data-tr-mode="only">${esc(t('reader.trModeOnly'))}</button>
              <button type="button" class="tr-pill-btn" data-tr-close>${esc(t('reader.trClose'))}</button>
            </div>
          </div>
        </div>`;
    };

    const renderReader = ({ resetScroll = false } = {}) => {
      if (!el.isConnected) return;
      const totalPages = reader.data ? reader.data.pages.length : 0;
      const clampedIdx = totalPages > 0 ? Math.max(0, Math.min(totalPages - 1, reader.pageIndex)) : 0;
      reader.pageIndex = clampedIdx;
      const currentPage = totalPages > 0 ? reader.data.pages[clampedIdx] : null;
      const chapterLabel = currentPage && currentPage.chapterTitle
        ? currentPage.chapterTitle
        : t('reader.defaultChapter');
      const pct = totalPages > 0 ? Math.round(((clampedIdx + 1) / totalPages) * 100) : 0;
      const trState = reader.trCache.get(clampedIdx) || null;

      let mainHtml = '';
      if (reader.loading) {
        mainHtml = renderReaderSkeleton();
      } else if (reader.error) {
        mainHtml = `
          <div class="state-box" style="margin-top:24px">
            <div class="state-ic">${ICONS.alert}</div>
            <h3>${esc(t('reader.errorTitle'))}</h3>
            <p>${esc(errorMessageFor(reader.error))}</p>
            <div class="state-actions">
              <button type="button" class="btn btn-primary" data-reader-retry>${esc(t('error.retry'))}</button>
              <button type="button" class="btn btn-secondary" data-reader-web>${esc(t('reader.openWebFallback'))}</button>
            </div>
          </div>
        `;
      } else if (currentPage) {
        const banner = buildTranslationBannerHtml(reader.trLoading ? {} : trState);
        const paras = currentPage.paragraphs || [];
        const bodyParas = paras.map((p, idx) => {
          const trItem = (reader.trActive && trState && Array.isArray(trState.results))
            ? trState.results[idx]
            : null;
          const showTr = Boolean(trItem && trItem.status === 'translated' && trItem.text && trItem.text !== p.text);
          if (p.type === 'heading') {
            return `
              <h2 class="ch-heading">${esc(p.text)}</h2>
              ${showTr ? `<div class="reader-para-wrap"><p class="translated">${esc(trItem.text)}</p></div>` : ''}
            `;
          }
          if (showTr && reader.trMode === 'only') {
            return `<div class="reader-para-wrap only-tr"><p class="translated">${esc(trItem.text)}</p></div>`;
          }
          return `
            <div class="reader-para-wrap">
              <p class="orig">${esc(p.text)}</p>
              ${showTr ? `<p class="translated">${esc(trItem.text)}</p>` : ''}
            </div>
          `;
        }).join('');
        mainHtml = `${banner}<article class="reader-body">${bodyParas}</article>`;
      }

      const prevScroll = el.querySelector('.reader-scroll')?.scrollTop || 0;
      el.innerHTML = `
        <header class="reader-top">
          <button type="button" class="icon-btn" data-reader-back aria-label="${esc(t('reader.back'))}">${ICONS.back}</button>
          <div class="reader-top-titles">
            <strong>${esc(book.title)}</strong>
            <span>${esc(reader.loading ? t('reader.loading') : chapterLabel)}</span>
          </div>
        </header>
        <div class="reader-scroll">${mainHtml}</div>
        <footer class="reader-bottom">
          <div class="reader-prog-track"><i style="width:${pct}%"></i></div>
          <div class="reader-pager">
            <button type="button" class="pager-btn" data-prev ${!totalPages || clampedIdx <= 0 ? 'disabled' : ''}>
              ${ICONS.back}
              <span>${esc(t('reader.prev'))}</span>
            </button>
            <button type="button" class="page-ind-btn" data-open-settings-ind ${!totalPages ? 'disabled' : ''}>
              ${totalPages ? esc(t('reader.pageIndicator', { p: clampedIdx + 1, t: totalPages, pct })) : '—'}
            </button>
            <button type="button" class="pager-btn" data-next ${!totalPages || clampedIdx >= totalPages - 1 ? 'disabled' : ''}>
              <span>${esc(t('reader.next'))}</span>
              ${ICONS.next}
            </button>
          </div>
          <div class="reader-tools">
            <button type="button" class="tool-btn" data-open-toc ${!totalPages ? 'disabled' : ''}>
              ${ICONS.list}
              <span>${esc(t('reader.toc'))}</span>
            </button>
            <button type="button" class="tool-btn ${reader.trActive ? 'on' : ''}" data-toggle-tr ${!totalPages ? 'disabled' : ''}>
              ${ICONS.translate}
              <span>${esc(reader.trLoading ? t('reader.translating') : t('reader.translate'))}</span>
            </button>
            <button type="button" class="tool-btn" data-open-settings>
              ${ICONS.type}
              <span>${esc(t('reader.settings'))}</span>
            </button>
          </div>
        </footer>
      `;

      const scroller = el.querySelector('.reader-scroll');
      if (scroller) scroller.scrollTop = resetScroll ? 0 : prevScroll;

      el.querySelector('[data-reader-back]')?.addEventListener('click', goBack);
      el.querySelector('[data-reader-retry]')?.addEventListener('click', () => loadBookText());
      el.querySelector('[data-reader-web]')?.addEventListener('click', () => {
        openExternalPage(book.webUrl || `${Site.WEB_BASE}/ebooks/${book.id}`);
      });
      el.querySelector('[data-prev]')?.addEventListener('click', () => goToPage(reader.pageIndex - 1));
      el.querySelector('[data-next]')?.addEventListener('click', () => goToPage(reader.pageIndex + 1));
      el.querySelector('[data-open-toc]')?.addEventListener('click', () => openTocSheet(reader, goToPage));
      el.querySelector('[data-open-settings]')?.addEventListener('click', () => openSettingsSheet(reader, applyReaderPrefs, goToPage));
      el.querySelector('[data-open-settings-ind]')?.addEventListener('click', () => openSettingsSheet(reader, applyReaderPrefs, goToPage));
      el.querySelector('[data-toggle-tr]')?.addEventListener('click', () => {
        if (reader.trActive) {
          reader.trActive = false;
          renderReader();
        } else {
          reader.trActive = true;
          translateCurrentPage({ force: false });
        }
      });
      el.querySelector('[data-tr-close]')?.addEventListener('click', () => {
        reader.trActive = false;
        renderReader();
      });
      el.querySelector('[data-tr-retry]')?.addEventListener('click', () => translateCurrentPage({ force: true }));
      el.querySelectorAll('[data-tr-mode]').forEach(btn => {
        btn.addEventListener('click', () => {
          reader.trMode = btn.dataset.trMode;
          renderReader();
        });
      });
      el.querySelector('[data-tr-download]')?.addEventListener('click', async e => {
        const fromLang = e.currentTarget.dataset.trDownload;
        if (!fromLang || typeof tide.prepareTranslation !== 'function') return;
        e.currentTarget.disabled = true;
        e.currentTarget.textContent = t('reader.trDownloading');
        try {
          const ok = await tide.prepareTranslation({ from: fromLang });
          if (ok) {
            reader.trCache.delete(reader.pageIndex);
            translateCurrentPage({ force: true });
          } else {
            toast(t('reader.trDeclined'));
            renderReader();
          }
        } catch {
          toast(t('reader.trBannerError'));
          renderReader();
        }
      });
    };

    const goToPage = (targetIdx) => {
      if (!reader.data) return;
      const maxIdx = reader.data.pages.length - 1;
      if (targetIdx < 0) {
        toast(t('reader.firstPageToast'));
        return;
      }
      if (targetIdx > maxIdx) {
        toast(t('reader.lastPageToast'));
        return;
      }
      reader.pageIndex = targetIdx;
      const p = reader.data.pages[targetIdx];
      recordReadingProgress(book, targetIdx, reader.data.pages.length, p.chapterTitle);
      renderReader({ resetScroll: true });
      if (reader.trActive) {
        translateCurrentPage({ force: false });
      }
    };

    const translateCurrentPage = async ({ force = false } = {}) => {
      if (!reader.data) return;
      const idx = reader.pageIndex;
      const page = reader.data.pages[idx];
      if (!page || !page.paragraphs || !page.paragraphs.length) return;

      if (typeof tide === 'undefined' || typeof tide.translate !== 'function') {
        reader.trCache.set(idx, { unavailable: true });
        renderReader();
        return;
      }

      if (!force && reader.trCache.has(idx)) {
        const existing = reader.trCache.get(idx);
        if (!existing.error) {
          renderReader();
          return;
        }
      }

      const trCacheKey = `tr:v1:${book.id}:${idx}:${locale}`;
      if (!force) {
        try {
          const cached = await tide.cache.get(trCacheKey);
          if (cached && cached.value && Array.isArray(cached.value.results) && !cached.value.missingFrom) {
            reader.trCache.set(idx, cached.value);
            if (reader.pageIndex === idx && reader.trActive) renderReader();
            return;
          }
        } catch {
          // Ignore cache miss
        }
      }

      reader.trLoading = true;
      renderReader();

      try {
        const texts = page.paragraphs.map(p => p.text.slice(0, 4900));
        const fromList = translateFromLangs(book.primaryLang);
        const opts = fromList ? { from: fromList } : {};
        const results = await tide.translate(texts, opts);
        const missingItem = results.find(r => r && r.status === 'missing' && r.from);
        const allSame = results.length > 0 && results.every(r => r && r.status === 'same');
        const allUnknown = results.length > 0 && results.every(r => r && r.status === 'unknown');
        const trState = {
          results,
          missingFrom: missingItem ? missingItem.from : '',
          allSame,
          allUnknown,
        };
        reader.trCache.set(idx, trState);
        // Only cache completed translations (not missing packs or unknown)
        if (!trState.missingFrom && !allSame && !allUnknown) {
          tide.cache.set(trCacheKey, trState).catch(() => {});
        }
      } catch {
        reader.trCache.set(idx, { error: true });
      } finally {
        reader.trLoading = false;
        if (reader.pageIndex === idx && el.isConnected) {
          renderReader();
        }
      }
    };

    const loadBookText = async () => {
      reader.loading = true;
      reader.error = null;
      renderReader();

      const cacheKey = `book:v1:${book.id}`;
      try {
        const cached = await tide.cache.get(cacheKey);
        if (cached && cached.value && Array.isArray(cached.value.pages) && cached.value.pages.length) {
          reader.data = cached.value;
          reader.loading = false;
          const p = reader.data.pages[Math.min(reader.pageIndex, reader.data.pages.length - 1)];
          recordReadingProgress(book, reader.pageIndex, reader.data.pages.length, p.chapterTitle);
          renderReader({ resetScroll: true });
          return;
        }
      } catch {
        // Proceed to network fetch
      }

      try {
        const parsed = await Site.fetchBookText(book, t('reader.defaultChapter'));
        if (!el.isConnected) return;
        reader.data = parsed;
        reader.loading = false;
        const p = parsed.pages[Math.min(reader.pageIndex, parsed.pages.length - 1)];
        recordReadingProgress(book, reader.pageIndex, parsed.pages.length, p.chapterTitle);
        renderReader({ resetScroll: true });

        // Cache only if safely below 2 MB Tide cache entry limit
        try {
          const json = JSON.stringify(parsed);
          const bytes = typeof TextEncoder === 'function' ? new TextEncoder().encode(json).length : json.length * 2;
          if (bytes < CACHE_MAX_BYTES) {
            tide.cache.set(cacheKey, parsed).catch(() => {});
          }
        } catch {
          // Guard too_large cleanly
        }
      } catch (err) {
        if (!el.isConnected) return;
        reader.loading = false;
        reader.error = err;
        renderReader();
      }
    };

    renderReader();
    pushView('reader', el, { id: book.id });
    loadBookText();
  }

  /* ==================== MODALS / SHEETS / ALERTDIALOG ==================== */
  function closeModal() {
    modalRoot.hidden = true;
    modalRoot.classList.remove('center');
    modalRoot.innerHTML = '';
  }

  function openSheet({ title, bodyHtml, onMount }) {
    modalRoot.classList.remove('center');
    modalRoot.hidden = false;
    modalRoot.innerHTML = `
      <div class="modal-backdrop" data-modal-close></div>
      <div class="sheet-panel" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="sheet-head">
          <h3>${esc(title)}</h3>
          <button type="button" class="icon-btn" data-modal-close aria-label="${esc(t('reader.closeSheet'))}">${ICONS.x}</button>
        </div>
        <div class="sheet-body">${bodyHtml}</div>
      </div>
    `;
    modalRoot.querySelectorAll('[data-modal-close]').forEach(el => {
      el.addEventListener('click', closeModal);
    });
    if (onMount) onMount(modalRoot);
  }

  function openTocSheet(reader, goToPage) {
    const chapters = reader.data ? reader.data.chapters : [];
    const currentPage = reader.data ? reader.data.pages[reader.pageIndex] : null;
    const currentChIdx = currentPage ? currentPage.chapterIndex : -1;

    const bodyHtml = chapters.length
      ? `<div class="toc-list">
          ${chapters.map((ch, i) => `
            <button type="button" class="toc-row ${i === currentChIdx ? 'current' : ''}" data-toc-page="${ch.pageIndex}">
              <span class="toc-title">${esc(ch.title)}</span>
              <span class="toc-pg">${esc(t('reader.tocPage', { p: ch.pageIndex + 1 }))}</span>
            </button>
          `).join('')}
        </div>`
      : `<p style="padding:20px 4px;text-align:center;color:var(--dim);font-size:14px">${esc(t('reader.tocEmpty'))}</p>`;

    openSheet({
      title: `${t('reader.tocTitle')} (${t('reader.tocPagesCount', { n: reader.data ? reader.data.pages.length : 0 })})`,
      bodyHtml,
      onMount: root => {
        root.querySelectorAll('[data-toc-page]').forEach(btn => {
          btn.addEventListener('click', () => {
            const p = Number(btn.dataset.tocPage);
            closeModal();
            goToPage(p);
          });
        });
        root.querySelector('.toc-row.current')?.scrollIntoView({ block: 'center' });
      },
    });
  }

  function openSettingsSheet(reader, applyReaderPrefs, goToPage) {
    const totalPages = reader.data ? reader.data.pages.length : 0;
    const bodyHtml = `
      <div class="set-group">
        <div class="set-label">${esc(t('reader.theme'))}</div>
        <div class="opt-row cols-3">
          ${['sepia', 'light', 'dark'].map(theme => `
            <button type="button" class="opt-btn ${state.prefs.theme === theme ? 'on' : ''}" data-set-theme="${theme}">
              <span class="theme-swatch ${theme}"></span>
              <span>${esc(t('reader.theme' + theme.charAt(0).toUpperCase() + theme.slice(1)))}</span>
            </button>
          `).join('')}
        </div>
      </div>
      <div class="set-group">
        <div class="set-label">${esc(t('reader.fontSize'))}</div>
        <div class="opt-row cols-4">
          ${['S', 'M', 'L', 'XL'].map(sz => `
            <button type="button" class="opt-btn ${state.prefs.fontSize === sz ? 'on' : ''}" data-set-size="${sz}">${sz}</button>
          `).join('')}
        </div>
      </div>
      <div class="set-group">
        <div class="set-label">${esc(t('reader.lineHeight'))}</div>
        <div class="opt-row cols-3">
          ${[
            { id: 'compact', key: 'reader.lhCompact' },
            { id: 'normal', key: 'reader.lhNormal' },
            { id: 'relaxed', key: 'reader.lhRelaxed' },
          ].map(opt => `
            <button type="button" class="opt-btn ${state.prefs.lineHeight === opt.id ? 'on' : ''}" data-set-lh="${opt.id}">
              ${esc(t(opt.key))}
            </button>
          `).join('')}
        </div>
      </div>
      ${totalPages > 1 ? `
        <div class="set-group">
          <div class="set-label">${esc(t('reader.jumpPage'))}</div>
          <div class="jump-row">
            <input type="range" id="jump-range" min="1" max="${totalPages}" value="${reader.pageIndex + 1}" aria-label="${esc(t('reader.jumpPage'))}">
            <span id="jump-label">${reader.pageIndex + 1} / ${totalPages}</span>
          </div>
        </div>
      ` : ''}
    `;

    openSheet({
      title: t('reader.settingsTitle'),
      bodyHtml,
      onMount: root => {
        const refreshButtons = () => {
          root.querySelectorAll('[data-set-theme]').forEach(b => b.classList.toggle('on', b.dataset.setTheme === state.prefs.theme));
          root.querySelectorAll('[data-set-size]').forEach(b => b.classList.toggle('on', b.dataset.setSize === state.prefs.fontSize));
          root.querySelectorAll('[data-set-lh]').forEach(b => b.classList.toggle('on', b.dataset.setLh === state.prefs.lineHeight));
        };
        root.querySelectorAll('[data-set-theme]').forEach(b => {
          b.addEventListener('click', () => {
            state.prefs.theme = b.dataset.setTheme;
            applyReaderPrefs();
            refreshButtons();
          });
        });
        root.querySelectorAll('[data-set-size]').forEach(b => {
          b.addEventListener('click', () => {
            state.prefs.fontSize = b.dataset.setSize;
            applyReaderPrefs();
            refreshButtons();
          });
        });
        root.querySelectorAll('[data-set-lh]').forEach(b => {
          b.addEventListener('click', () => {
            state.prefs.lineHeight = b.dataset.setLh;
            applyReaderPrefs();
            refreshButtons();
          });
        });
        const range = root.querySelector('#jump-range');
        const label = root.querySelector('#jump-label');
        if (range && label) {
          range.addEventListener('input', () => {
            label.textContent = `${range.value} / ${totalPages}`;
          });
          range.addEventListener('change', () => {
            const target = Number(range.value) - 1;
            goToPage(target);
          });
        }
      },
    });
  }

  function openAlertDialog({ title, body, cancelLabel, confirmLabel, onConfirm }) {
    modalRoot.classList.add('center');
    modalRoot.hidden = false;
    modalRoot.innerHTML = `
      <div class="modal-backdrop" data-modal-close></div>
      <div class="alert-dialog" role="alertdialog" aria-modal="true" aria-labelledby="alert-title" aria-describedby="alert-body">
        <h3 id="alert-title">${esc(title)}</h3>
        <p id="alert-body">${esc(body)}</p>
        <div class="alert-actions">
          <button type="button" class="btn btn-secondary" data-modal-close>${esc(cancelLabel)}</button>
          <button type="button" class="btn btn-danger" data-alert-confirm>${esc(confirmLabel)}</button>
        </div>
      </div>
    `;
    modalRoot.querySelectorAll('[data-modal-close]').forEach(el => {
      el.addEventListener('click', closeModal);
    });
    modalRoot.querySelector('[data-alert-confirm]')?.addEventListener('click', () => {
      closeModal();
      if (onConfirm) onConfirm();
    });
  }

  /* ==================== RESUME HOOK & BOOT ==================== */
  if (typeof tide !== 'undefined' && tide.app) {
    tide.app.onresume = ({ away }) => {
      if (away > RESUME_REFRESH_MS && state.stack.length === 0 && state.activeTab === 'discover') {
        loadCatalog({ reset: true, quiet: true });
      }
    };
  }

  // Ensure initial history state depth is 0
  try {
    history.replaceState({ depth: 0 }, '');
  } catch {
    // Ignore
  }

  buildDiscoverShell();
  renderTabBar();
  renderShelf();
  loadCatalog({ reset: true });
})();
