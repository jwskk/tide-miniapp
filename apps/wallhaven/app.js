'use strict';

(() => {
  const STORE_FAVS = 'wh:favs:v1';
  const STORE_HIST = 'wh:hist:v1';
  const STORE_FILTERS = 'wh:filters:v1';
  const MAX_HISTORY = 120;
  const MAX_FAVS = 300;
  const LIST_FRESH_MS = 120_000;
  const DETAIL_FRESH_MS = 600_000;

  const t = (key, vals) => (typeof tide !== 'undefined' && tide.t ? tide.t(key, vals) : key);

  const ICONS = {
    explore: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
    library: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    filter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="7" y1="12" x2="17" y2="12"/><line x1="10" y1="18" x2="14" y2="18"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
    heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/></svg>',
    heartFill: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
    expand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    external: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
    image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>',
    shuffle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.5 15a9 9 0 1 1-2.1-9.4L23 10"/></svg>',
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
      const parsed = JSON.parse(raw);
      return parsed == null ? fallback : parsed;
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

  function isLightColor(hex) {
    const h = Site.normalizeHex(hex);
    if (!h) return false;
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 165;
  }

  function shortRes(item) {
    const dx = Number(item.dimensionX) || 0;
    const dy = Number(item.dimensionY) || 0;
    if (dx >= 3840 && dy >= 2160) return '4K';
    if (dx >= 2560 && dy >= 1440) return '2K';
    if (item.resolution) return item.resolution;
    return dx && dy ? `${dx}×${dy}` : '';
  }

  function categoryLabel(cat) {
    if (cat === 'anime') return t('cat.anime');
    if (cat === 'people') return t('cat.people');
    return t('cat.general');
  }

  function cardAspectPercent(ratio) {
    const r = Number(ratio) || 1.6;
    const clamped = Math.max(0.66, Math.min(1.85, r));
    return (100 / clamped).toFixed(2);
  }

  function errorMessage(err) {
    if (!err) return t('error.network');
    switch (err.kind) {
      case 'ratelimit': return t('error.ratelimit');
      case 'server': return t('error.server', { status: err.status || 502 });
      case 'timeout': return t('error.timeout');
      case 'verification': return t('error.verification');
      case 'unsafe': return t('error.unsafe');
      case 'http': return t('error.http', { status: err.status || 'ERR' });
      default: return t('error.network');
    }
  }

  function supportsNativeSaveImage() {
    return typeof tide !== 'undefined' && typeof tide.saveImage === 'function';
  }

  function openExternal(url) {
    if (!url || !/^https?:\/\//i.test(url)) return;
    if (typeof tide.openPage === 'function' && tide.version >= 7) {
      tide.openPage(url).catch(err => {
        if (err && err.code !== 'limit') toast(err.message || t('error.network'));
      });
    } else if (typeof tide.openURL === 'function') {
      tide.openURL(url).catch(err => {
        if (err) toast(err.message || t('error.network'));
      });
    }
  }

  // ---------- Global State ----------

  const savedFilters = loadJson(STORE_FILTERS, null);
  const state = {
    tab: 'explore',
    libTab: 'favs',
    sorting: Site.normalizeSort(savedFilters?.sorting || 'toplist'),
    categories: {
      general: savedFilters?.categories?.general !== false,
      anime: savedFilters?.categories?.anime !== false,
      people: savedFilters?.categories?.people !== false,
    },
    atleast: typeof savedFilters?.atleast === 'string' ? savedFilters.atleast : '',
    color: Site.normalizeHex(savedFilters?.color || ''),
    q: '',
    items: [],
    page: 1,
    lastPage: 1,
    total: 0,
    seed: null,
    loading: false,
    loadingMore: false,
    error: null,
    reqToken: 0,
    favs: loadJson(STORE_FAVS, []).filter(x => x && x.id && x.purity === 'sfw'),
    history: loadJson(STORE_HIST, []).filter(x => x && x.id && x.purity === 'sfw'),
    detailStack: [],
    lightbox: null,
    sheetDraft: null,
    savingImage: false,
  };

  if (!state.categories.general && !state.categories.anime && !state.categories.people) {
    state.categories = { general: true, anime: true, people: true };
  }

  // ---------- DOM Refs ----------

  const tabsEl = document.getElementById('tabs');
  const barEl = document.getElementById('bar');
  const stackEl = document.getElementById('stack');
  const sheetEl = document.getElementById('sheet');
  const lightboxEl = document.getElementById('lightbox');
  const dialogEl = document.getElementById('dialog');
  const toastEl = document.getElementById('toast');
  const themeMeta = document.getElementById('theme-color');

  let explorePane, libPane, exploreScroll, feedBody, searchInput, clearSearchBtn;
  let toastTimer = null;
  let lastDepth = 0;

  function updateThemeColor(color) {
    if (!themeMeta) return;
    if (color) {
      themeMeta.setAttribute('content', color);
      return;
    }
    const dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    themeMeta.setAttribute('content', dark ? '#0d0f14' : '#f4f5f7');
  }

  function toast(msg, duration = 2600) {
    if (!msg) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), duration);
  }

  function syncDownloadButtons() {
    const busy = state.savingImage;
    const spinner = '<span class="btn-spinner" aria-hidden="true"></span>';

    state.detailStack.forEach(entry => {
      const btn = entry.el?.querySelector('#detail-download-btn');
      if (!btn) return;
      btn.disabled = busy;
      btn.classList.toggle('is-saving', busy);
      if (busy) btn.setAttribute('aria-busy', 'true');
      else btn.removeAttribute('aria-busy');
      btn.innerHTML = `${busy ? spinner : ICONS.download}<span>${esc(busy ? t('download.saving') : t('detail.download'))}</span>`;
    });

    const lbBtn = document.getElementById('lb-download-btn');
    if (lbBtn) {
      lbBtn.disabled = busy;
      lbBtn.classList.toggle('is-saving', busy);
      if (busy) lbBtn.setAttribute('aria-busy', 'true');
      else lbBtn.removeAttribute('aria-busy');
      lbBtn.innerHTML = `${busy ? spinner : ICONS.download}<span>${esc(busy ? t('download.saving') : t('lightbox.download'))}</span>`;
    }
  }

  async function saveWallpaper(item) {
    if (!item || item.purity !== 'sfw') return;
    const url = item.path || '';
    if (!url || !/^https:\/\//i.test(url)) {
      toast(t('download.err.failed'), 3000);
      return;
    }

    if (!supportsNativeSaveImage()) {
      openExternal(url);
      toast(t('download.legacyHint'), 3200);
      return;
    }

    if (state.savingImage) {
      toast(t('download.err.limit'), 2400);
      return;
    }

    state.savingImage = true;
    clearTimeout(toastTimer);
    toastEl.classList.remove('show');
    toastEl.textContent = '';
    syncDownloadButtons();

    try {
      await tide.saveImage(url);
      toast(t('download.success'), 2800);
    } catch (err) {
      const code = err && err.code;
      if (code === 'cancelled') {
        // Silent when mini app closes, reloads, or parks
      } else if (code === 'denied') {
        toast(t('download.err.denied'), 3600);
      } else if (code === 'verification') {
        toast(t('download.err.verification'), 3400);
      } else if (code === 'too_large') {
        toast(t('download.err.tooLarge'), 3600);
      } else if (code === 'timeout' || code === 'network') {
        toast(t('download.err.network'), 3200);
      } else if (code === 'limit') {
        toast(t('download.err.limit'), 2600);
      } else {
        toast(t('download.err.failed'), 3000);
      }
    } finally {
      state.savingImage = false;
      syncDownloadButtons();
    }
  }

  function persistFilters() {
    saveJson(STORE_FILTERS, {
      sorting: state.sorting,
      categories: state.categories,
      atleast: state.atleast,
      color: state.color,
    });
  }

  function isFav(id) {
    return state.favs.some(x => x.id === id);
  }

  function compactItem(item) {
    return {
      id: item.id,
      url: item.url,
      views: item.views || 0,
      favorites: item.favorites || 0,
      source: item.source || '',
      purity: 'sfw',
      category: item.category || 'general',
      dimensionX: item.dimensionX || 0,
      dimensionY: item.dimensionY || 0,
      resolution: item.resolution || '',
      ratio: item.ratio || 1.6,
      fileSize: item.fileSize || 0,
      fileType: item.fileType || '',
      createdAt: item.createdAt || '',
      colors: Array.isArray(item.colors) ? item.colors.slice(0, 6) : [],
      path: item.path,
      thumbs: item.thumbs,
      savedAt: Date.now(),
    };
  }

  function toggleFav(item) {
    if (!item || item.purity !== 'sfw') return false;
    const idx = state.favs.findIndex(x => x.id === item.id);
    let saved = false;
    if (idx >= 0) {
      state.favs.splice(idx, 1);
      toast(t('toast.removed'));
    } else {
      state.favs.unshift(compactItem(item));
      if (state.favs.length > MAX_FAVS) state.favs.length = MAX_FAVS;
      saved = true;
      toast(t('toast.saved'));
    }
    saveJson(STORE_FAVS, state.favs);
    syncFavBadges();
    if (state.tab === 'library') renderLibrary();
    return saved;
  }

  function recordHistory(item) {
    if (!item || item.purity !== 'sfw') return;
    state.history = state.history.filter(x => x.id !== item.id);
    state.history.unshift(compactItem(item));
    if (state.history.length > MAX_HISTORY) state.history.length = MAX_HISTORY;
    saveJson(STORE_HIST, state.history);
    if (state.tab === 'library') renderLibrary();
  }

  function deleteFav(id) {
    state.favs = state.favs.filter(x => x.id !== id);
    saveJson(STORE_FAVS, state.favs);
    syncFavBadges();
    renderLibrary();
    toast(t('toast.removed'));
  }

  function deleteHistory(id) {
    state.history = state.history.filter(x => x.id !== id);
    saveJson(STORE_HIST, state.history);
    renderLibrary();
    toast(t('toast.removed'));
  }

  function syncFavBadges() {
    if (!feedBody) return;
    const cards = feedBody.querySelectorAll('.card[data-id]');
    cards.forEach(card => {
      const id = card.dataset.id;
      const badge = card.querySelector('.fav-corner-badge');
      if (isFav(id) && !badge) {
        const el = document.createElement('span');
        el.className = 'fav-corner-badge';
        el.innerHTML = ICONS.heartFill;
        card.appendChild(el);
      } else if (!isFav(id) && badge) {
        badge.remove();
      }
    });
  }

  function countActiveFilters() {
    let n = 0;
    const bits = Site.sanitizeCategories(state.categories);
    if (bits !== '111') n++;
    if (state.atleast) n++;
    if (state.color) n++;
    return n;
  }

  // ---------- Initial Chrome ----------

  function initShell() {
    document.documentElement.lang = (typeof tide !== 'undefined' && tide.locale) || 'zh-Hans';
    document.documentElement.classList.toggle('legacy-save-fallback', !supportsNativeSaveImage());
    document.title = t('name');
    updateThemeColor();

    if (window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        if (!state.lightbox) updateThemeColor();
      });
    }

    tabsEl.innerHTML = `
      <section class="tab-pane active" id="pane-explore" data-tab="explore">
        <header class="top-header">
          <div class="brand-row">
            <h1 class="brand-title">${esc(t('name'))}</h1>
            <span class="sfw-pill" aria-label="${esc(t('sfw.note'))}">${esc(t('sfw.badge'))}</span>
          </div>
        </header>
        <div class="controls" id="explore-controls"></div>
        <div class="meta-strip" id="explore-meta"></div>
        <div id="feed-body"></div>
      </section>
      <section class="tab-pane" id="pane-library" data-tab="library">
        <header class="top-header">
          <div class="brand-row">
            <h1 class="brand-title">${esc(t('tab.library'))}</h1>
            <span class="sfw-pill">${esc(t('sfw.badge'))}</span>
          </div>
        </header>
        <div id="lib-body"></div>
      </section>
    `;

    explorePane = document.getElementById('pane-explore');
    libPane = document.getElementById('pane-library');
    exploreScroll = explorePane;
    feedBody = document.getElementById('feed-body');

    renderTabBar();
    renderExploreControls();
    renderLibrary();
  }

  function renderTabBar() {
    barEl.innerHTML = `
      <button type="button" class="tab-btn ${state.tab === 'explore' ? 'active' : ''}" data-action="tab" data-tab="explore" aria-selected="${state.tab === 'explore'}">
        ${ICONS.explore}
        <span>${esc(t('tab.explore'))}</span>
      </button>
      <button type="button" class="tab-btn ${state.tab === 'library' ? 'active' : ''}" data-action="tab" data-tab="library" aria-selected="${state.tab === 'library'}">
        ${ICONS.library}
        <span>${esc(t('tab.library'))}</span>
      </button>
    `;
  }

  function switchTab(tab) {
    if (state.tab === tab) {
      if (tab === 'explore') explorePane.scrollTop = 0;
      else libPane.scrollTop = 0;
      return;
    }
    state.tab = tab;
    explorePane.classList.toggle('active', tab === 'explore');
    libPane.classList.toggle('active', tab === 'library');
    renderTabBar();
    if (tab === 'library') renderLibrary();
  }

  // ---------- Explore Controls ----------

  function renderExploreControls() {
    const wrap = document.getElementById('explore-controls');
    const activeCount = countActiveFilters();

    const chips = [];
    if (state.q) {
      chips.push(`<button type="button" class="active-chip" data-action="clear-q">${esc(state.q)} ×</button>`);
    }
    const bits = Site.sanitizeCategories(state.categories);
    if (bits !== '111') {
      const names = [];
      if (state.categories.general) names.push(t('cat.general'));
      if (state.categories.anime) names.push(t('cat.anime'));
      if (state.categories.people) names.push(t('cat.people'));
      chips.push(`<button type="button" class="active-chip" data-action="open-filters">${esc(names.join(' / '))}</button>`);
    }
    if (state.atleast) {
      const opt = Site.RES_OPTIONS.find(o => o.value === state.atleast);
      const label = opt ? t(opt.labelKey) : `${state.atleast}+`;
      chips.push(`<button type="button" class="active-chip" data-action="clear-res">${esc(label)} ×</button>`);
    }
    if (state.color) {
      chips.push(`<button type="button" class="active-chip" data-action="clear-color"><span class="chip-dot" style="background:#${esc(state.color)}"></span>#${esc(state.color.toUpperCase())} ×</button>`);
    }
    if (chips.length > 0) {
      chips.push(`<button type="button" class="active-chip reset-chip" data-action="reset-all">${esc(t('filter.reset'))}</button>`);
    }

    wrap.innerHTML = `
      <form class="search-row" id="search-form" role="search">
        <div class="search-box">
          <span class="search-icon">${ICONS.search}</span>
          <input type="search" class="search-input" id="search-input" value="${esc(state.q)}" placeholder="${esc(t('search.placeholder'))}" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" aria-label="${esc(t('search.submit'))}">
          <button type="button" class="icon-btn search-clear-btn" id="clear-q-btn" data-action="clear-q" aria-label="${esc(t('search.clear'))}" ${state.q ? '' : 'hidden'}>${ICONS.close}</button>
        </div>
        <button type="button" class="filter-btn ${activeCount > 0 ? 'has-filters' : ''}" data-action="open-filters" aria-label="${esc(t('filter.button'))}">
          ${ICONS.filter}
          <span class="filter-btn-label">${esc(activeCount > 0 ? t('filter.active', { n: activeCount }) : t('filter.button'))}</span>
        </button>
      </form>
      <div class="sort-row" role="tablist">
        ${Site.SORT_OPTIONS.map(s => `
          <button type="button" role="tab" class="sort-pill ${state.sorting === s ? 'active' : ''}" data-action="sort" data-sort="${esc(s)}" aria-selected="${state.sorting === s}">${esc(t(`sort.${s}`))}</button>
        `).join('')}
      </div>
      ${chips.length ? `<div class="active-chips">${chips.join('')}</div>` : ''}
    `;

    searchInput = document.getElementById('search-input');
    clearSearchBtn = document.getElementById('clear-q-btn');
    const form = document.getElementById('search-form');
    form.addEventListener('submit', e => {
      e.preventDefault();
      state.q = (searchInput.value || '').trim();
      searchInput.blur();
      renderExploreControls();
      fetchExplore({ page: 1 });
    });
    searchInput.addEventListener('input', () => {
      if (clearSearchBtn) clearSearchBtn.hidden = !searchInput.value;
    });
    renderExploreMeta();
  }

  function renderExploreMeta() {
    const metaEl = document.getElementById('explore-meta');
    if (!metaEl) return;
    const text = state.total > 0
      ? t('count.results', { n: Site.formatNumber(state.total) })
      : t('sfw.note');
    const isRand = state.sorting === 'random';
    metaEl.innerHTML = `
      <span class="meta-strip-text">${esc(text)}</span>
      <button type="button" class="mini-action-btn" data-action="${isRand ? 'shuffle' : 'refresh'}">
        ${isRand ? ICONS.shuffle : ICONS.refresh}
        <span>${esc(isRand ? t('action.shuffle') : t('action.refresh'))}</span>
      </button>
    `;
  }

  // ---------- Skeleton / Feed Rendering ----------

  function renderSkeleton() {
    const heights = [142, 68, 72, 128, 60, 118];
    const colA = [];
    const colB = [];
    heights.forEach((pad, i) => {
      const html = `<div class="card ghost" aria-hidden="true"><div class="card-media" style="padding-bottom:${pad}%"></div></div>`;
      if (i % 2 === 0) colA.push(html);
      else colB.push(html);
    });
    feedBody.innerHTML = `
      <div class="gallery-wrap" aria-busy="true" aria-label="${esc(t('loading'))}">
        <div class="masonry">
          <div class="masonry-col">${colA.join('')}</div>
          <div class="masonry-col">${colB.join('')}</div>
        </div>
      </div>
    `;
  }

  function cardHtml(item) {
    const pad = cardAspectPercent(item.ratio);
    const res = shortRes(item);
    const favCount = Site.formatNumber(item.favorites);
    const saved = isFav(item.id);
    return `
      <button type="button" class="card" data-action="open-detail" data-id="${esc(item.id)}" aria-label="${esc(t('card.open', { res: res || item.id }))}">
        <div class="card-media" style="padding-bottom:${pad}%">
          <img class="card-img" src="${esc(item.thumbs.large)}" alt="${esc(item.resolution || item.id)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">
        </div>
        ${saved ? `<span class="fav-corner-badge" aria-hidden="true">${ICONS.heartFill}</span>` : ''}
        <div class="card-scrim">
          ${res ? `<span class="pill-badge">${esc(res)}</span>` : '<span></span>'}
          <span class="pill-badge">${ICONS.heartFill}${esc(favCount)}</span>
        </div>
      </button>
    `;
  }

  function renderFeed() {
    renderExploreMeta();

    if (state.loading && state.items.length === 0) {
      renderSkeleton();
      return;
    }

    if (state.error && state.items.length === 0) {
      feedBody.innerHTML = `
        <div class="state-box" role="alert">
          <div class="state-icon err">${ICONS.alert}</div>
          <h2 class="state-title">${esc(t('error.title'))}</h2>
          <p class="state-desc">${esc(errorMessage(state.error))}</p>
          <button type="button" class="btn btn-primary" data-action="retry-explore">${esc(t('error.retry'))}</button>
        </div>
      `;
      return;
    }

    if (state.items.length === 0) {
      feedBody.innerHTML = `
        <div class="state-box">
          <div class="state-icon">${ICONS.image}</div>
          <h2 class="state-title">${esc(t('empty.title'))}</h2>
          <p class="state-desc">${esc(t('empty.desc'))}</p>
          <button type="button" class="btn btn-secondary" data-action="reset-all">${esc(t('empty.reset'))}</button>
        </div>
      `;
      return;
    }

    const colA = [];
    const colB = [];
    let hA = 0;
    let hB = 0;
    for (const item of state.items) {
      const h = parseFloat(cardAspectPercent(item.ratio)) || 62;
      if (hA <= hB) {
        colA.push(cardHtml(item));
        hA += h + 6;
      } else {
        colB.push(cardHtml(item));
        hB += h + 6;
      }
    }

    const hasMore = state.page < state.lastPage;
    let footerHtml = '';
    if (state.error && state.items.length > 0) {
      footerHtml = `
        <div class="list-footer">
          <span class="end-text">${esc(errorMessage(state.error))}</span>
          <button type="button" class="btn btn-secondary" data-action="load-more">${esc(t('error.retry'))}</button>
        </div>
      `;
    } else if (hasMore) {
      footerHtml = `
        <div class="list-footer">
          <button type="button" class="btn btn-secondary btn-block" data-action="load-more" ${state.loadingMore ? 'disabled' : ''}>
            ${esc(state.loadingMore ? t('loading.more') : t('loadMore'))}
          </button>
        </div>
      `;
    } else {
      footerHtml = `<div class="list-footer"><span class="end-text">${esc(t('noMore'))}</span></div>`;
    }

    feedBody.innerHTML = `
      <div class="gallery-wrap">
        <div class="masonry">
          <div class="masonry-col">${colA.join('')}</div>
          <div class="masonry-col">${colB.join('')}</div>
        </div>
      </div>
      ${footerHtml}
    `;
  }

  // ---------- Fetching Explore ----------

  function currentQueryOpts(page = 1) {
    return {
      sorting: state.sorting,
      categories: state.categories,
      atleast: state.atleast,
      color: state.color,
      q: state.q,
      page,
      seed: state.sorting === 'random' && page > 1 ? state.seed : null,
    };
  }

  async function fetchExplore({ page = 1, force = false, quiet = false } = {}) {
    const token = ++state.reqToken;
    const isFirst = page === 1;
    const opts = currentQueryOpts(page);

    if (isFirst) {
      state.error = null;
      if (!quiet) {
        state.loading = true;
        state.items = [];
        state.page = 1;
        state.lastPage = 1;
        if (force) state.seed = null;
        renderFeed();
      }
    } else {
      state.loadingMore = true;
      state.error = null;
      renderFeed();
    }

    // Random shuffle bypasses cache so users get fresh wallpapers
    const useCache = isFirst && !(state.sorting === 'random' && force) && typeof tide.cache?.show === 'function';

    if (useCache) {
      try {
        const key = Site.cacheKeyForSearch(opts);
        const fresh = force ? 0 : LIST_FRESH_MS;
        await tide.cache.show(
          key,
          () => Site.search(opts),
          (data, info) => {
            if (token !== state.reqToken) return;
            if (info && info.error) {
              state.loading = false;
              if (state.items.length > 0) {
                toast(t('stale.toast'));
                renderExploreMeta();
              } else {
                state.error = info.error;
                renderFeed();
              }
              return;
            }
            const y = exploreScroll ? exploreScroll.scrollTop : 0;
            state.items = Array.isArray(data?.items) ? data.items : [];
            state.page = data?.meta?.currentPage || 1;
            state.lastPage = data?.meta?.lastPage || 1;
            state.total = data?.meta?.total || state.items.length;
            state.seed = data?.meta?.seed || null;
            state.loading = false;
            state.error = null;
            renderFeed();
            if (quiet && exploreScroll) exploreScroll.scrollTop = y;
          },
          { fresh },
        );
      } catch (err) {
        if (token !== state.reqToken) return;
        state.loading = false;
        state.error = err;
        renderFeed();
      }
      return;
    }

    try {
      const data = await Site.search(opts);
      if (token !== state.reqToken) return;
      if (isFirst) {
        state.items = data.items;
      } else {
        const seen = new Set(state.items.map(x => x.id));
        for (const item of data.items) {
          if (!seen.has(item.id)) state.items.push(item);
        }
      }
      state.page = data.meta.currentPage || page;
      state.lastPage = data.meta.lastPage || page;
      state.total = data.meta.total || state.items.length;
      if (data.meta.seed) state.seed = data.meta.seed;
      state.loading = false;
      state.loadingMore = false;
      state.error = null;
      renderFeed();
    } catch (err) {
      if (token !== state.reqToken) return;
      state.loading = false;
      state.loadingMore = false;
      state.error = err;
      renderFeed();
    }
  }

  // ---------- Library Tab ----------

  function renderLibrary() {
    const body = document.getElementById('lib-body');
    if (!body) return;
    const isFavTab = state.libTab === 'favs';
    const list = isFavTab ? state.favs : state.history;

    const headerHtml = `
      <div class="lib-controls">
        <div class="segmented" role="tablist">
          <button type="button" role="tab" class="seg-btn ${isFavTab ? 'active' : ''}" data-action="lib-tab" data-lib="favs" aria-selected="${isFavTab}">
            ${esc(t('lib.favorites'))} <span class="seg-count">${state.favs.length}</span>
          </button>
          <button type="button" role="tab" class="seg-btn ${!isFavTab ? 'active' : ''}" data-action="lib-tab" data-lib="hist" aria-selected="${!isFavTab}">
            ${esc(t('lib.history'))} <span class="seg-count">${state.history.length}</span>
          </button>
        </div>
        <div class="lib-meta-row">
          <span class="lib-count">${esc(t('lib.count', { n: list.length }))}</span>
          ${list.length > 0 ? `<button type="button" class="mini-action-btn" data-action="lib-clear-all" style="color:var(--danger)">${ICONS.trash}<span>${esc(t('lib.clearAll'))}</span></button>` : ''}
        </div>
      </div>
    `;

    if (list.length === 0) {
      body.innerHTML = `
        ${headerHtml}
        <div class="state-box">
          <div class="state-icon">${isFavTab ? ICONS.heart : ICONS.library}</div>
          <h2 class="state-title">${esc(isFavTab ? t('lib.emptyFav.title') : t('lib.emptyHist.title'))}</h2>
          <p class="state-desc">${esc(isFavTab ? t('lib.emptyFav.desc') : t('lib.emptyHist.desc'))}</p>
          <button type="button" class="btn btn-primary" data-action="go-explore">${esc(t('lib.goExplore'))}</button>
        </div>
      `;
      return;
    }

    const cards = list.map(item => `
      <div class="lib-card" data-id="${esc(item.id)}">
        <button type="button" class="lib-card-open" data-action="open-detail" data-id="${esc(item.id)}" aria-label="${esc(t('card.open', { res: item.resolution || item.id }))}">
          <img src="${esc(item.thumbs?.large || item.path)}" alt="${esc(item.resolution || item.id)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">
        </button>
        <div class="lib-card-foot">
          <div class="lib-card-meta">
            <span class="lib-card-res">${esc(item.resolution || shortRes(item) || item.id)}</span>
            <span class="lib-card-cat">${esc(categoryLabel(item.category))}</span>
          </div>
          <button type="button" class="lib-del-btn" data-action="${isFavTab ? 'del-fav' : 'del-hist'}" data-id="${esc(item.id)}" aria-label="${esc(t('lib.delete'))}">
            ${ICONS.trash}
          </button>
        </div>
      </div>
    `).join('');

    body.innerHTML = `${headerHtml}<div class="lib-grid">${cards}</div>`;
  }

  // ---------- Filter Sheet ----------

  function openFilterSheet() {
    state.sheetDraft = {
      categories: { ...state.categories },
      atleast: state.atleast,
      color: state.color,
    };
    renderFilterSheet();
    sheetEl.hidden = false;
  }

  function closeFilterSheet() {
    sheetEl.hidden = true;
    sheetEl.innerHTML = '';
    state.sheetDraft = null;
  }

  function renderFilterSheet() {
    const d = state.sheetDraft;
    if (!d) return;

    const cats = [
      { key: 'general', label: t('cat.general') },
      { key: 'anime', label: t('cat.anime') },
      { key: 'people', label: t('cat.people') },
    ];

    sheetEl.innerHTML = `
      <div class="sheet-backdrop" data-action="close-filters"></div>
      <div class="sheet-panel" role="dialog" aria-modal="true" aria-label="${esc(t('filter.title'))}">
        <div class="sheet-head">
          <h2 class="sheet-title">${esc(t('filter.title'))}</h2>
          <button type="button" class="icon-btn" data-action="close-filters" aria-label="${esc(t('close'))}">${ICONS.close}</button>
        </div>
        <div class="sheet-body">
          <div>
            <div class="filter-group-head">
              <h3 class="filter-group-title">${esc(t('filter.categories'))}</h3>
              <span class="panel-hint">${esc(t('sfw.note'))}</span>
            </div>
            <div class="chip-group">
              ${cats.map(c => `
                <button type="button" class="opt-chip ${d.categories[c.key] ? 'selected' : ''}" data-action="draft-cat" data-cat="${c.key}" aria-pressed="${!!d.categories[c.key]}">${esc(c.label)}</button>
              `).join('')}
            </div>
          </div>

          <div>
            <div class="filter-group-head">
              <h3 class="filter-group-title">${esc(t('filter.resolution'))}</h3>
            </div>
            <div class="chip-group">
              ${Site.RES_OPTIONS.map(r => `
                <button type="button" class="opt-chip ${d.atleast === r.value ? 'selected' : ''}" data-action="draft-res" data-res="${esc(r.value)}" aria-pressed="${d.atleast === r.value}">${esc(t(r.labelKey))}</button>
              `).join('')}
            </div>
          </div>

          <div>
            <div class="filter-group-head">
              <h3 class="filter-group-title">${esc(t('filter.color'))}</h3>
              <button type="button" class="mini-action-btn" id="draft-color-clear" data-action="draft-color" data-color="" ${d.color ? '' : 'hidden'}>${esc(t('filter.color.clear'))}</button>
            </div>
            <div class="palette-grid">
              ${Site.PALETTE.map(hex => {
                const sel = d.color === hex;
                const checkColor = isLightColor(hex) ? '#111' : '#fff';
                return `<button type="button" class="pal-swatch ${sel ? 'selected' : ''}" style="background:#${hex};color:${checkColor}" data-action="draft-color" data-color="${hex}" aria-label="#${hex}" aria-pressed="${sel}">${sel ? ICONS.check : ''}</button>`;
              }).join('')}
            </div>
          </div>
        </div>
        <div class="sheet-foot">
          <button type="button" class="btn btn-secondary" data-action="draft-reset">${esc(t('filter.reset'))}</button>
          <button type="button" class="btn btn-primary" data-action="apply-filters">${esc(t('filter.apply'))}</button>
        </div>
      </div>
    `;
  }

  function syncFilterSheet() {
    const d = state.sheetDraft;
    if (!d || sheetEl.hidden) return;
    sheetEl.querySelectorAll('[data-action="draft-cat"]').forEach(el => {
      const on = !!d.categories[el.dataset.cat];
      el.classList.toggle('selected', on);
      el.setAttribute('aria-pressed', String(on));
    });
    sheetEl.querySelectorAll('[data-action="draft-res"]').forEach(el => {
      const on = (el.dataset.res || '') === d.atleast;
      el.classList.toggle('selected', on);
      el.setAttribute('aria-pressed', String(on));
    });
    sheetEl.querySelectorAll('.pal-swatch').forEach(el => {
      const on = (el.dataset.color || '') === d.color;
      el.classList.toggle('selected', on);
      el.setAttribute('aria-pressed', String(on));
      el.innerHTML = on ? ICONS.check : '';
    });
    const clearBtn = document.getElementById('draft-color-clear');
    if (clearBtn) clearBtn.hidden = !d.color;
  }

  // ---------- Confirm Dialog ----------

  function showConfirmDialog({ title, desc, onConfirm }) {
    dialogEl.innerHTML = `
      <div class="dialog-backdrop" data-action="close-dialog"></div>
      <div class="dialog-card" role="alertdialog" aria-modal="true" aria-labelledby="dlg-title" aria-describedby="dlg-desc">
        <h2 class="dialog-title" id="dlg-title">${esc(title)}</h2>
        <p class="dialog-desc" id="dlg-desc">${esc(desc)}</p>
        <div class="dialog-actions">
          <button type="button" class="btn btn-secondary" data-action="close-dialog">${esc(t('cancel'))}</button>
          <button type="button" class="btn btn-danger" data-action="confirm-dialog">${esc(t('confirm'))}</button>
        </div>
      </div>
    `;
    dialogEl.hidden = false;
    dialogEl._onConfirm = onConfirm;
  }

  function closeConfirmDialog() {
    dialogEl.hidden = true;
    dialogEl.innerHTML = '';
    dialogEl._onConfirm = null;
  }

  // ---------- Detail Stack & History ----------

  function findItemById(id) {
    return (
      state.items.find(x => x.id === id) ||
      state.favs.find(x => x.id === id) ||
      state.history.find(x => x.id === id) ||
      null
    );
  }

  function pushDetail(item) {
    if (!item || !item.id || item.purity !== 'sfw') return;
    const entry = {
      id: item.id,
      item: { ...item },
      loading: true,
      error: null,
      el: document.createElement('section'),
    };
    entry.el.className = 'detail-page';
    entry.el.dataset.detailId = item.id;
    stackEl.appendChild(entry.el);
    state.detailStack.push(entry);

    lastDepth = state.detailStack.length;
    try {
      history.pushState({ depth: lastDepth, id: item.id }, '');
    } catch {
      // ignore
    }

    recordHistory(item);
    renderDetail(entry);
    loadDetailData(entry);
  }

  function popDetailLocal() {
    if (!state.lightbox && state.detailStack.length === 0) return;
    const entry = state.detailStack.pop();
    if (entry && entry.el && entry.el.parentNode) {
      entry.el.parentNode.removeChild(entry.el);
    }
    lastDepth = state.detailStack.length;
  }

  function navigateBack() {
    if (state.lightbox) {
      closeLightbox();
      return;
    }
    if (!sheetEl.hidden) {
      closeFilterSheet();
      return;
    }
    if (!dialogEl.hidden) {
      closeConfirmDialog();
      return;
    }
    if (state.detailStack.length > 0) {
      if (history.state && history.state.depth > 0) {
        history.back();
      } else {
        popDetailLocal();
      }
    }
  }

  function clearDetailStackToRoot() {
    while (state.detailStack.length > 0) {
      const entry = state.detailStack.pop();
      entry.el?.remove();
    }
    lastDepth = 0;
  }

  async function loadDetailData(entry) {
    entry.loading = true;
    entry.error = null;
    renderDetailSections(entry);

    const key = Site.cacheKeyForDetail(entry.id);
    try {
      if (typeof tide.cache?.show === 'function') {
        await tide.cache.show(
          key,
          () => Site.detail(entry.id),
          (data, info) => {
            if (!state.detailStack.includes(entry)) return;
            if (info && info.error) {
              entry.loading = false;
              entry.error = info.error;
              renderDetailSections(entry);
              return;
            }
            if (data) {
              entry.item = { ...entry.item, ...data };
              entry.loading = false;
              entry.error = null;
              recordHistory(entry.item);
              renderDetailSections(entry);
            }
          },
          { fresh: DETAIL_FRESH_MS },
        );
      } else {
        const data = await Site.detail(entry.id);
        if (!state.detailStack.includes(entry)) return;
        entry.item = { ...entry.item, ...data };
        entry.loading = false;
        entry.error = null;
        renderDetailSections(entry);
      }
    } catch (err) {
      if (!state.detailStack.includes(entry)) return;
      entry.loading = false;
      entry.error = err;
      renderDetailSections(entry);
    }
  }

  function renderDetail(entry) {
    const item = entry.item;
    const saved = isFav(item.id);
    const clampedRatio = Math.max(0.75, Math.min(2.1, Number(item.ratio) || 1.6));
    const title = item.resolution ? `${t('detail.title')} · ${item.resolution}` : t('detail.title');

    entry.el.innerHTML = `
      <header class="detail-header">
        <button type="button" class="back-btn" data-action="back" aria-label="${esc(t('back'))}">
          ${ICONS.back}
          <span>${esc(t('back'))}</span>
        </button>
        <h2 class="detail-title">${esc(title)}</h2>
      </header>
      <div class="detail-scroll">
        <button type="button" class="preview-card" data-action="open-lightbox" data-id="${esc(item.id)}" aria-label="${esc(t('detail.tapZoom'))}">
          <div class="preview-stage" style="aspect-ratio:${clampedRatio.toFixed(3)}">
            <img class="preview-img" src="${esc(item.thumbs?.large || item.path)}" alt="${esc(item.resolution || item.id)}" referrerpolicy="no-referrer">
            ${item.path && item.path !== item.thumbs?.large ? `<img class="preview-img full" src="${esc(item.path)}" alt="${esc(item.resolution || item.id)}" decoding="async" referrerpolicy="no-referrer">` : ''}
          </div>
          <span class="preview-zoom-pill">${ICONS.expand}${esc(t('detail.tapZoom'))}</span>
        </button>

        <div class="action-row">
          <button type="button" class="btn btn-primary btn-full ${state.savingImage ? 'is-saving' : ''}" data-action="save-wallpaper" data-id="${esc(item.id)}" id="detail-download-btn" ${state.savingImage ? 'disabled aria-busy="true"' : ''}>
            ${state.savingImage ? '<span class="btn-spinner" aria-hidden="true"></span>' : ICONS.download}
            <span>${esc(state.savingImage ? t('download.saving') : t('detail.download'))}</span>
          </button>
          <button type="button" class="btn ${saved ? 'btn-fav-active' : 'btn-secondary'}" data-action="toggle-fav" data-id="${esc(item.id)}" id="detail-fav-btn">
            ${saved ? ICONS.heartFill : ICONS.heart}
            <span>${esc(saved ? t('detail.saved') : t('detail.save'))}</span>
          </button>
          <button type="button" class="btn btn-secondary" data-action="open-url" data-url="${esc(item.path || item.url)}">
            ${ICONS.external}
            <span>${esc(t('detail.openOriginal'))}</span>
          </button>
          <button type="button" class="btn btn-secondary btn-full" data-action="open-url" data-url="${esc(item.url)}">
            ${ICONS.external}
            <span>${esc(t('detail.openSite'))}</span>
          </button>
        </div>

        <div id="detail-sections-${esc(item.id)}"></div>
      </div>
    `;
    renderDetailSections(entry);
  }

  function renderDetailSections(entry) {
    const holder = entry.el.querySelector(`#detail-sections-${entry.id}`);
    if (!holder) return;
    const item = entry.item;

    const uploaderHtml = item.uploader && item.uploader.username
      ? `<div class="uploader-row">${item.uploader.avatar ? `<img class="uploader-avatar" src="${esc(item.uploader.avatar)}" alt="" referrerpolicy="no-referrer">` : ''}<span class="meta-value">${esc(item.uploader.username)}</span></div>`
      : `<span class="meta-value">${esc(entry.loading ? '…' : t('detail.unknown'))}</span>`;

    const swatchesHtml = Array.isArray(item.colors) && item.colors.length > 0
      ? `
        <section class="panel">
          <div class="panel-head">
            <h3 class="panel-title">${esc(t('detail.colors'))}</h3>
            <span class="panel-hint">${esc(t('detail.colors.hint'))}</span>
          </div>
          <div class="swatches-row">
            ${item.colors.map(c => {
              const hex = Site.normalizeHex(c);
              if (!hex) return '';
              const textColor = isLightColor(hex) ? '#11131a' : '#ffffff';
              return `<button type="button" class="swatch-btn" style="background:#${hex};color:${textColor}" data-action="pick-color" data-color="${hex}" aria-label="#${hex}">#${esc(hex.toUpperCase())}</button>`;
            }).join('')}
          </div>
        </section>
      `
      : '';

    let tagsContent = '';
    if (entry.loading && (!item.tags || item.tags.length === 0)) {
      tagsContent = `
        <div class="detail-status-line">${esc(t('detail.loading'))}</div>
        <div class="tags-wrap">
          <span class="tag-ghost"></span>
          <span class="tag-ghost" style="width:94px"></span>
          <span class="tag-ghost" style="width:68px"></span>
          <span class="tag-ghost" style="width:84px"></span>
        </div>
      `;
    } else if (entry.error && (!item.tags || item.tags.length === 0)) {
      tagsContent = `
        <button type="button" class="btn btn-secondary btn-block" data-action="retry-detail" data-id="${esc(item.id)}">
          ${ICONS.refresh}
          <span>${esc(t('detail.partialError'))}</span>
        </button>
      `;
    } else if (Array.isArray(item.tags) && item.tags.length > 0) {
      tagsContent = `
        <div class="tags-wrap">
          ${item.tags.slice(0, 36).map(tag => `<button type="button" class="tag-chip" data-action="pick-tag" data-tag="${esc(tag.name)}">${esc(tag.name)}</button>`).join('')}
        </div>
      `;
    } else {
      tagsContent = `<div class="panel-hint">${esc(t('detail.tags.empty'))}</div>`;
    }

    const sourceHtml = item.source
      ? `
        <button type="button" class="btn btn-secondary btn-block" data-action="open-url" data-url="${esc(item.source)}">
          ${ICONS.external}
          <span>${esc(t('detail.source'))}</span>
        </button>
      `
      : '';

    holder.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:12px">
        <section class="panel">
          <div class="meta-grid">
            <div class="meta-item">
              <span class="meta-label">${esc(t('detail.resolution'))}</span>
              <span class="meta-value">${esc(item.resolution || '—')}</span>
            </div>
            <div class="meta-item">
              <span class="meta-label">${esc(t('detail.size'))}</span>
              <span class="meta-value">${esc(Site.formatBytes(item.fileSize))}</span>
            </div>
            <div class="meta-item">
              <span class="meta-label">${esc(t('detail.category'))}</span>
              <span class="meta-value">${esc(categoryLabel(item.category))}</span>
            </div>
            <div class="meta-item">
              <span class="meta-label">${esc(t('detail.format'))}</span>
              <span class="meta-value">${esc(Site.formatFileType(item.fileType))}</span>
            </div>
            <div class="meta-item">
              <span class="meta-label">${esc(t('detail.views'))}</span>
              <span class="meta-value">${esc(Site.formatNumber(item.views))}</span>
            </div>
            <div class="meta-item">
              <span class="meta-label">${esc(t('detail.favorites'))}</span>
              <span class="meta-value">${esc(Site.formatNumber(item.favorites))}</span>
            </div>
            <div class="meta-item" style="grid-column:1 / -1">
              <span class="meta-label">${esc(t('detail.uploader'))}</span>
              ${uploaderHtml}
            </div>
          </div>
          ${sourceHtml}
        </section>

        ${swatchesHtml}

        <section class="panel">
          <div class="panel-head">
            <h3 class="panel-title">${esc(t('detail.tags'))}</h3>
            <span class="panel-hint">${esc(t('detail.tags.hint'))}</span>
          </div>
          ${tagsContent}
        </section>
      </div>
    `;
  }

  function updateDetailFavButton(entry) {
    const btn = entry.el.querySelector('#detail-fav-btn');
    if (!btn) return;
    const saved = isFav(entry.id);
    btn.className = `btn ${saved ? 'btn-fav-active' : 'btn-secondary'}`;
    btn.innerHTML = `${saved ? ICONS.heartFill : ICONS.heart}<span>${esc(saved ? t('detail.saved') : t('detail.save'))}</span>`;
  }

  // ---------- Jump to Search from Detail Swatch / Tag ----------

  function jumpToSearch({ color, tag }) {
    clearDetailStackToRoot();
    if (history.state && history.state.depth > 0) {
      try { history.replaceState({ depth: 0 }, ''); } catch { /* ignore */ }
    }
    state.tab = 'explore';
    explorePane.classList.add('active');
    libPane.classList.remove('active');
    renderTabBar();

    if (color) {
      state.color = Site.normalizeHex(color);
      state.q = '';
      toast(t('toast.filteredColor', { hex: `#${state.color.toUpperCase()}` }));
    }
    if (tag) {
      state.q = tag;
      toast(t('toast.filteredTag', { tag }));
    }
    persistFilters();
    renderExploreControls();
    explorePane.scrollTop = 0;
    fetchExplore({ page: 1 });
  }

  // ---------- Fullscreen Zoomable / Pannable Lightbox ----------

  function openLightbox(item) {
    if (!item) return;
    state.lightbox = {
      item,
      scale: 1,
      tx: 0,
      ty: 0,
      pointers: new Map(),
      startDist: 0,
      startScale: 1,
      lastTap: 0,
    };
    updateThemeColor('#000000');

    lightboxEl.innerHTML = `
      <div class="lb-top">
        <button type="button" class="lb-close" data-action="close-lightbox" aria-label="${esc(t('close'))}">
          ${ICONS.close}
          <span>${esc(t('close'))}</span>
        </button>
        <span class="lb-status" id="lb-status">${esc(t('lightbox.loadingFull'))}</span>
      </div>
      <div class="lb-stage" id="lb-stage">
        <div class="lb-canvas" id="lb-canvas">
          <img class="lb-img" src="${esc(item.thumbs?.large || item.path)}" alt="${esc(item.resolution || item.id)}" referrerpolicy="no-referrer">
          ${item.path ? `<img class="lb-img full" id="lb-full-img" src="${esc(item.path)}" alt="${esc(item.resolution || item.id)}" referrerpolicy="no-referrer">` : ''}
        </div>
      </div>
      <div class="lb-bottom">
        <div class="lb-bottom-row">
          <div class="lb-controls">
            <button type="button" class="lb-ctrl-btn" data-action="lb-zoom-out" aria-label="${esc(t('lightbox.zoomOut'))}">−</button>
            <button type="button" class="lb-ctrl-btn" data-action="lb-zoom-reset" id="lb-zoom-label" aria-label="${esc(t('lightbox.reset'))}">100%</button>
            <button type="button" class="lb-ctrl-btn" data-action="lb-zoom-in" aria-label="${esc(t('lightbox.zoomIn'))}">+</button>
          </div>
          <button type="button" class="lb-download-btn ${state.savingImage ? 'is-saving' : ''}" data-action="save-wallpaper" data-id="${esc(item.id)}" id="lb-download-btn" aria-label="${esc(t('detail.download'))}" ${state.savingImage ? 'disabled aria-busy="true"' : ''}>
            ${state.savingImage ? '<span class="btn-spinner" aria-hidden="true"></span>' : ICONS.download}
            <span>${esc(state.savingImage ? t('download.saving') : t('lightbox.download'))}</span>
          </button>
        </div>
        <span class="lb-hint">${esc(t('lightbox.hint'))}</span>
      </div>
    `;
    lightboxEl.hidden = false;
    document.body.classList.add('lightbox-open');

    const fullImg = document.getElementById('lb-full-img');
    const statusEl = document.getElementById('lb-status');
    if (fullImg) {
      if (fullImg.complete && fullImg.naturalWidth > 0) {
        fullImg.classList.add('loaded');
        if (statusEl) statusEl.textContent = item.resolution || t('lightbox.title');
      } else {
        fullImg.addEventListener('load', () => {
          fullImg.classList.add('loaded');
          if (statusEl) statusEl.textContent = item.resolution || t('lightbox.title');
        });
        fullImg.addEventListener('error', () => {
          if (statusEl) statusEl.textContent = t('lightbox.failedFull');
        });
      }
    } else if (statusEl) {
      statusEl.textContent = item.resolution || t('lightbox.title');
    }

    bindLightboxGestures();
  }

  function applyLightboxTransform() {
    const lb = state.lightbox;
    const canvas = document.getElementById('lb-canvas');
    const label = document.getElementById('lb-zoom-label');
    if (!lb || !canvas) return;
    if (lb.scale <= 1.01) {
      lb.scale = 1;
      lb.tx = 0;
      lb.ty = 0;
    } else {
      const maxX = ((lb.scale - 1) * lightboxEl.clientWidth) / 2;
      const maxY = ((lb.scale - 1) * lightboxEl.clientHeight) / 2;
      lb.tx = Math.max(-maxX, Math.min(maxX, lb.tx));
      lb.ty = Math.max(-maxY, Math.min(maxY, lb.ty));
    }
    canvas.style.transform = `translate3d(${lb.tx.toFixed(1)}px, ${lb.ty.toFixed(1)}px, 0) scale(${lb.scale.toFixed(3)})`;
    if (label) label.textContent = `${Math.round(lb.scale * 100)}%`;
  }

  function setLightboxZoom(nextScale) {
    const lb = state.lightbox;
    if (!lb) return;
    lb.scale = Math.max(1, Math.min(4, nextScale));
    applyLightboxTransform();
  }

  function bindLightboxGestures() {
    const stage = document.getElementById('lb-stage');
    if (!stage) return;

    let panStartX = 0;
    let panStartY = 0;
    let baseTx = 0;
    let baseTy = 0;

    stage.addEventListener('pointerdown', e => {
      const lb = state.lightbox;
      if (!lb) return;
      stage.setPointerCapture(e.pointerId);
      lb.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (lb.pointers.size === 1) {
        const now = Date.now();
        if (now - lb.lastTap < 280) {
          setLightboxZoom(lb.scale > 1.2 ? 1 : 2.2);
          lb.lastTap = 0;
        } else {
          lb.lastTap = now;
        }
        panStartX = e.clientX;
        panStartY = e.clientY;
        baseTx = lb.tx;
        baseTy = lb.ty;
      } else if (lb.pointers.size === 2) {
        const pts = [...lb.pointers.values()];
        lb.startDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        lb.startScale = lb.scale;
      }
    });

    stage.addEventListener('pointermove', e => {
      const lb = state.lightbox;
      if (!lb || !lb.pointers.has(e.pointerId)) return;
      lb.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (lb.pointers.size === 2) {
        const pts = [...lb.pointers.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (lb.startDist > 10) {
          setLightboxZoom(lb.startScale * (dist / lb.startDist));
        }
      } else if (lb.pointers.size === 1 && lb.scale > 1) {
        lb.tx = baseTx + (e.clientX - panStartX);
        lb.ty = baseTy + (e.clientY - panStartY);
        applyLightboxTransform();
      }
    });

    const endPointer = e => {
      const lb = state.lightbox;
      if (!lb) return;
      lb.pointers.delete(e.pointerId);
      if (lb.pointers.size < 2) lb.startDist = 0;
    };
    stage.addEventListener('pointerup', endPointer);
    stage.addEventListener('pointercancel', endPointer);
  }

  function closeLightbox() {
    state.lightbox = null;
    lightboxEl.hidden = true;
    lightboxEl.innerHTML = '';
    document.body.classList.remove('lightbox-open');
    updateThemeColor();
  }

  // ---------- Global Delegated Events ----------

  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;

    switch (action) {
      case 'tab':
        switchTab(btn.dataset.tab);
        break;
      case 'go-explore':
        switchTab('explore');
        break;
      case 'sort': {
        const s = btn.dataset.sort;
        if (s && s !== state.sorting) {
          state.sorting = Site.normalizeSort(s);
          state.seed = null;
          persistFilters();
          renderExploreControls();
          explorePane.scrollTop = 0;
          fetchExplore({ page: 1 });
        }
        break;
      }
      case 'refresh':
        fetchExplore({ page: 1, force: true });
        break;
      case 'shuffle':
        state.seed = null;
        explorePane.scrollTop = 0;
        fetchExplore({ page: 1, force: true });
        break;
      case 'clear-q':
        state.q = '';
        renderExploreControls();
        fetchExplore({ page: 1 });
        break;
      case 'clear-res':
        state.atleast = '';
        persistFilters();
        renderExploreControls();
        fetchExplore({ page: 1 });
        break;
      case 'clear-color':
        state.color = '';
        persistFilters();
        renderExploreControls();
        fetchExplore({ page: 1 });
        break;
      case 'reset-all':
        state.q = '';
        state.atleast = '';
        state.color = '';
        state.categories = { general: true, anime: true, people: true };
        state.seed = null;
        persistFilters();
        renderExploreControls();
        fetchExplore({ page: 1 });
        break;
      case 'retry-explore':
        fetchExplore({ page: 1, force: true });
        break;
      case 'load-more':
        if (!state.loadingMore && state.page < state.lastPage) {
          fetchExplore({ page: state.page + 1 });
        }
        break;
      case 'open-filters':
        openFilterSheet();
        break;
      case 'close-filters':
        closeFilterSheet();
        break;
      case 'draft-cat': {
        const d = state.sheetDraft;
        const k = btn.dataset.cat;
        if (!d || !k) break;
        const nextVal = !d.categories[k];
        const nextCats = { ...d.categories, [k]: nextVal };
        if (!nextCats.general && !nextCats.anime && !nextCats.people) {
          toast(t('cat.minOne'));
          break;
        }
        d.categories = nextCats;
        syncFilterSheet();
        break;
      }
      case 'draft-res':
        if (state.sheetDraft) {
          state.sheetDraft.atleast = btn.dataset.res || '';
          syncFilterSheet();
        }
        break;
      case 'draft-color':
        if (state.sheetDraft) {
          const hex = Site.normalizeHex(btn.dataset.color || '');
          state.sheetDraft.color = state.sheetDraft.color === hex ? '' : hex;
          syncFilterSheet();
        }
        break;
      case 'draft-reset':
        if (state.sheetDraft) {
          state.sheetDraft = {
            categories: { general: true, anime: true, people: true },
            atleast: '',
            color: '',
          };
          syncFilterSheet();
        }
        break;
      case 'apply-filters':
        if (state.sheetDraft) {
          state.categories = { ...state.sheetDraft.categories };
          state.atleast = state.sheetDraft.atleast;
          state.color = state.sheetDraft.color;
          state.seed = null;
          persistFilters();
          closeFilterSheet();
          renderExploreControls();
          explorePane.scrollTop = 0;
          fetchExplore({ page: 1 });
        }
        break;
      case 'open-detail': {
        const item = findItemById(btn.dataset.id);
        if (item) pushDetail(item);
        break;
      }
      case 'back':
        navigateBack();
        break;
      case 'toggle-fav': {
        const id = btn.dataset.id;
        const top = state.detailStack[state.detailStack.length - 1];
        const item = (top && top.id === id ? top.item : findItemById(id));
        if (item) {
          toggleFav(item);
          if (top && top.id === id) updateDetailFavButton(top);
        }
        break;
      }
      case 'save-wallpaper': {
        const id = btn.dataset.id;
        const top = state.detailStack[state.detailStack.length - 1];
        const item = (state.lightbox && state.lightbox.item && state.lightbox.item.id === id)
          ? state.lightbox.item
          : ((top && top.id === id) ? top.item : findItemById(id));
        if (item) saveWallpaper(item);
        break;
      }
      case 'open-url':
        openExternal(btn.dataset.url);
        break;
      case 'retry-detail': {
        const top = state.detailStack.find(x => x.id === btn.dataset.id);
        if (top) loadDetailData(top);
        break;
      }
      case 'pick-color':
        jumpToSearch({ color: btn.dataset.color });
        break;
      case 'pick-tag':
        jumpToSearch({ tag: btn.dataset.tag });
        break;
      case 'open-lightbox': {
        const top = state.detailStack.find(x => x.id === btn.dataset.id);
        const item = top ? top.item : findItemById(btn.dataset.id);
        if (item) openLightbox(item);
        break;
      }
      case 'close-lightbox':
        closeLightbox();
        break;
      case 'lb-zoom-in':
        if (state.lightbox) setLightboxZoom(state.lightbox.scale + 0.6);
        break;
      case 'lb-zoom-out':
        if (state.lightbox) setLightboxZoom(state.lightbox.scale - 0.6);
        break;
      case 'lb-zoom-reset':
        setLightboxZoom(1);
        break;
      case 'lib-tab':
        state.libTab = btn.dataset.lib === 'hist' ? 'hist' : 'favs';
        renderLibrary();
        break;
      case 'del-fav':
        deleteFav(btn.dataset.id);
        break;
      case 'del-hist':
        deleteHistory(btn.dataset.id);
        break;
      case 'lib-clear-all': {
        const isFavTab = state.libTab === 'favs';
        const n = isFavTab ? state.favs.length : state.history.length;
        if (!n) break;
        showConfirmDialog({
          title: t(isFavTab ? 'confirm.clearFav.title' : 'confirm.clearHist.title'),
          desc: t(isFavTab ? 'confirm.clearFav.desc' : 'confirm.clearHist.desc', { n }),
          onConfirm: () => {
            if (isFavTab) {
              state.favs = [];
              saveJson(STORE_FAVS, state.favs);
              syncFavBadges();
              toast(t('toast.clearedFav'));
            } else {
              state.history = [];
              saveJson(STORE_HIST, state.history);
              toast(t('toast.clearedHist'));
            }
            renderLibrary();
          },
        });
        break;
      }
      case 'close-dialog':
        closeConfirmDialog();
        break;
      case 'confirm-dialog': {
        const fn = dialogEl._onConfirm;
        closeConfirmDialog();
        if (typeof fn === 'function') fn();
        break;
      }
      default:
        break;
    }
  });

  // Global image fade-in & failure handling (capture phase since load/error don't bubble)
  document.addEventListener('load', e => {
    const img = e.target;
    if (img && img.tagName === 'IMG') {
      img.classList.add('loaded');
    }
  }, true);

  document.addEventListener('error', e => {
    const img = e.target;
    if (img && img.tagName === 'IMG') {
      img.classList.add('failed');
    }
  }, true);

  // Back swipe / history popstate handling
  window.addEventListener('popstate', e => {
    const depth = (e.state && Number(e.state.depth)) || 0;
    while (state.detailStack.length > depth) {
      popDetailLocal();
    }
    lastDepth = state.detailStack.length;
  });

  // Keyboard shortcuts (Escape closes overlays/lightbox)
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') navigateBack();
  });

  // Resume refresh hook
  if (typeof tide !== 'undefined' && tide.app) {
    tide.app.onresume = ({ away }) => {
      if (away > 3 * 60 * 1000 && state.tab === 'explore' && state.detailStack.length === 0 && !state.lightbox) {
        fetchExplore({ page: 1, quiet: true });
      }
    };
  }

  // Boot
  initShell();
  fetchExplore({ page: 1 });
})();
