(() => {
  const WISHLIST_KEY = 'steam:wishlist:v1';
  const HISTORY_KEY = 'steam:history:v1';
  const HISTORY_MAX = 100;
  const RESUME_REFRESH_MS = 3 * 60 * 1000;
  const FEED_FRESH_MS = 2 * 60 * 1000;
  const DETAIL_FRESH_MS = 5 * 60 * 1000;

  const FEEDS = [
    { id: 'specials', key: 'feed.specials' },
    { id: 'top_sellers', key: 'feed.top_sellers' },
    { id: 'new_releases', key: 'feed.new_releases' },
    { id: 'coming_soon', key: 'feed.coming_soon' },
  ];

  const POPULAR_SEARCHES = [
    "Baldur's Gate 3",
    'Cyberpunk 2077',
    'Elden Ring',
    'Portal 2',
    'Dota 2',
    'Hollow Knight',
  ];

  const ICONS = {
    store: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16l-1.5 11.5a2 2 0 0 1-2 1.5H7.5a2 2 0 0 1-2-1.5L4 7Z"/><path d="M8 7V5a4 4 0 0 1 8 0v2"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg>',
    heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20.4s-7.5-4.8-9.3-9.3C1.4 7.8 3.6 4.5 7 4.5c2 0 3.5 1.1 5 2.8 1.5-1.7 3-2.8 5-2.8 3.4 0 5.6 3.3 4.3 6.6-1.8 4.5-9.3 9.3-9.3 9.3Z"/></svg>',
    heartFill: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20.4s-7.5-4.8-9.3-9.3C1.4 7.8 3.6 4.5 7 4.5c2 0 3.5 1.1 5 2.8 1.5-1.7 3-2.8 5-2.8 3.4 0 5.6 3.3 4.3 6.6-1.8 4.5-9.3 9.3-9.3 9.3Z"/></svg>',
    history: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3.5 2"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
    next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 4.5v15l13-7.5L6 4.5Z"/></svg>',
    external: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6"/><path d="M10 14 20 4"/><path d="M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6"/></svg>',
    warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4m0 4h.01"/><path d="M10.3 3.9 2.6 17.3A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.7L13.7 3.9a2 2 0 0 0-3.4 0Z"/></svg>',
    chevronDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
    globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18"/><path d="M12 3a14 14 0 0 0 0 18"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg>',
    win: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M2 5.4 10.2 4v7.6H2V5.4Zm9.2-1.6L22 2v9.6H11.2V3.8ZM2 12.6h8.2v7.6L2 18.8v-6.2Zm9.2 0H22v9.4l-10.8-1.6v-7.8Z"/></svg>',
    mac: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.4 12.6c0-2 1.6-3 1.7-3.1-1-1.4-2.4-1.6-2.9-1.6-1.2-.1-2.4.7-3 .7-.6 0-1.6-.7-2.6-.7-1.3 0-2.6.8-3.3 2-1.4 2.5-.4 6.1 1 8.1.7 1 1.5 2.1 2.6 2 1 0 1.4-.7 2.7-.7 1.2 0 1.6.7 2.7.7 1.1 0 1.8-1 2.5-2 .8-1.1 1.1-2.2 1.1-2.3-.1-.1-2.5-1-2.5-3ZM14.5 6.4c.6-.7 1-1.7.9-2.7-.9 0-1.9.6-2.5 1.3-.5.6-1 1.6-.9 2.6 1 .1 1.9-.5 2.5-1.2Z"/></svg>',
    linux: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M7.5 19c0-3.2 2-6 4.5-6s4.5 2.8 4.5 6"/><path d="M9 19h6"/></svg>',
  };

  const state = {
    tab: 'store',
    feed: 'specials',
    featured: null,
    storeSeq: 0,
    reviewsMap: {},
    searchTerm: '',
    searchResults: null,
    searchSeq: 0,
    searchTimer: null,
    stack: [],
    modalOpen: false,
    modalClose: null,
    lightbox: null,
    toastTimer: null,
  };

  const tabsEl = document.getElementById('tabs');
  const stackEl = document.getElementById('stack');
  const barEl = document.getElementById('bar');
  const modalRoot = document.getElementById('modal-root');
  const lightboxEl = document.getElementById('lightbox');
  const toastEl = document.getElementById('toast');

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function loadJsonStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJsonStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore quota errors
    }
  }

  function getWishlist() {
    return loadJsonStorage(WISHLIST_KEY, []);
  }

  function isWishlisted(id) {
    const num = Number(id);
    return getWishlist().some(item => Number(item.id) === num);
  }

  function toggleWishlist(game) {
    const list = getWishlist();
    const id = Number(game.id);
    const idx = list.findIndex(it => Number(it.id) === id);
    let added = false;
    if (idx >= 0) {
      list.splice(idx, 1);
    } else {
      list.unshift({
        id,
        name: game.name,
        image: game.headerImage || game.capsuleImage || game.image || '',
        currency: game.currency || Site.region().currency,
        discounted: Boolean(game.discounted),
        discountPercent: Number(game.discountPercent) || 0,
        originalFormatted: game.originalFormatted || '',
        finalFormatted: game.finalFormatted || '',
        isFree: Boolean(game.isFree),
        isComingSoon: Boolean(game.isComingSoon),
        platforms: game.platforms || { windows: false, mac: false, linux: false },
        savedAt: Date.now(),
      });
      added = true;
    }
    saveJsonStorage(WISHLIST_KEY, list);
    renderWishlistTab();
    return added;
  }

  function removeWishlistItem(id) {
    const list = getWishlist().filter(it => Number(it.id) !== Number(id));
    saveJsonStorage(WISHLIST_KEY, list);
    renderWishlistTab();
    toast(tide.t('wishlist.removed'));
  }

  function clearWishlist() {
    saveJsonStorage(WISHLIST_KEY, []);
    renderWishlistTab();
    toast(tide.t('wishlist.cleared'));
  }

  function getHistory() {
    return loadJsonStorage(HISTORY_KEY, []);
  }

  function recordHistory(game) {
    const id = Number(game.id);
    const list = getHistory().filter(it => Number(it.id) !== id);
    list.unshift({
      id,
      name: game.name,
      image: game.headerImage || game.capsuleImage || game.image || '',
      currency: game.currency || Site.region().currency,
      discounted: Boolean(game.discounted),
      discountPercent: Number(game.discountPercent) || 0,
      originalFormatted: game.originalFormatted || '',
      finalFormatted: game.finalFormatted || '',
      isFree: Boolean(game.isFree),
      isComingSoon: Boolean(game.isComingSoon),
      platforms: game.platforms || { windows: false, mac: false, linux: false },
      visitedAt: Date.now(),
    });
    saveJsonStorage(HISTORY_KEY, list.slice(0, HISTORY_MAX));
    renderHistoryTab();
  }

  function removeHistoryItem(id) {
    const list = getHistory().filter(it => Number(it.id) !== Number(id));
    saveJsonStorage(HISTORY_KEY, list);
    renderHistoryTab();
    toast(tide.t('history.removed'));
  }

  function clearHistory() {
    saveJsonStorage(HISTORY_KEY, []);
    renderHistoryTab();
    toast(tide.t('history.cleared'));
  }

  function toast(msg) {
    toastEl.textContent = String(msg || '');
    toastEl.classList.add('on');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => toastEl.classList.remove('on'), 2200);
  }

  function relTime(ts) {
    const diff = Math.max(0, Date.now() - Number(ts || 0));
    const min = Math.floor(diff / 60000);
    if (min < 1) return tide.t('ago.now');
    if (min < 60) return tide.t('ago.minutes', { n: min });
    const hr = Math.floor(min / 60);
    if (hr < 24) return tide.t('ago.hours', { n: hr });
    return tide.t('ago.days', { n: Math.floor(hr / 24) });
  }

  function sentimentClass(pct, count = 10, score = 1) {
    if (!Number.isFinite(pct) || Number(count) <= 0 || Number(score) === 0) return 'neutral';
    if (pct >= 70) return 'pos';
    if (pct >= 40) return 'mix';
    return 'neg';
  }

  function metascoreClass(score) {
    if (score >= 75) return 'good';
    if (score >= 50) return 'mid';
    return 'bad';
  }

  function platformsHtml(p) {
    if (!p) return '';
    const bits = [];
    if (p.windows) bits.push(`<span title="${esc(tide.t('platform.windows'))}">${ICONS.win}</span>`);
    if (p.mac) bits.push(`<span title="${esc(tide.t('platform.mac'))}">${ICONS.mac}</span>`);
    if (p.linux) bits.push(`<span title="${esc(tide.t('platform.linux'))}">${ICONS.linux}</span>`);
    if (!bits.length) return '';
    return `<span class="platforms">${bits.join('')}</span>`;
  }

  function priceHtml(item, large = false) {
    const lg = large ? ' lg' : '';
    if (item.isComingSoon && !item.finalFormatted) {
      return `<div class="price-box"><span class="price-now muted${lg}">${esc(tide.t('price.coming_soon'))}</span></div>`;
    }
    if (item.isFree && !item.finalFormatted) {
      return `<div class="price-box"><span class="price-now muted${lg}">${esc(tide.t('price.free'))}</span></div>`;
    }
    if (item.discounted && item.discountPercent > 0 && item.finalFormatted) {
      return `<div class="price-box">
        <span class="disc-badge${lg}">-${item.discountPercent}%</span>
        <span class="price-stack">
          ${item.originalFormatted ? `<span class="price-orig${lg}">${esc(item.originalFormatted)}</span>` : ''}
          <span class="price-now sale${lg}">${esc(item.finalFormatted)}</span>
        </span>
      </div>`;
    }
    if (item.finalFormatted) {
      return `<div class="price-box"><span class="price-now${lg}">${esc(item.finalFormatted)}</span></div>`;
    }
    return `<div class="price-box"><span class="price-now muted${lg}">${esc(tide.t('price.unknown'))}</span></div>`;
  }

  function reviewBadgeHtml(appId) {
    const summary = state.reviewsMap[Number(appId)]?.overall;
    if (!summary) return '';
    const cls = sentimentClass(summary.pct, summary.count, summary.score);
    const label = summary.label || (summary.pct !== null && summary.count > 0 ? `${summary.pct}%` : '');
    if (!label) return '';
    const pctText = summary.pct !== null && summary.count >= 10 && summary.score > 0 ? ` ${summary.pct}%` : '';
    return `<span class="rev-pill ${cls}">${esc(label + pctText)}</span>`;
  }

  function heroCardHtml(item) {
    const expiry = item.discountExpiration ? Site.formatExpiry(item.discountExpiration) : '';
    return `<button class="hero-card" type="button" data-open-app="${item.id}" data-feed-card="hero">
      <div class="hero-cover">
        ${item.image ? `<img src="${esc(item.image)}" alt="${esc(item.name)}" loading="eager">` : ''}
      </div>
      <div class="hero-body">
        <div class="hero-title">${esc(item.name)}</div>
        <div class="hero-bottom">
          <div class="hero-meta-col">
            <div class="game-sub">
              ${platformsHtml(item.platforms)}
              ${reviewBadgeHtml(item.id)}
            </div>
            ${expiry ? `<span class="expiry-tag">${esc(tide.t('discount.until', { date: expiry }))}</span>` : ''}
          </div>
          ${priceHtml(item)}
        </div>
      </div>
    </button>`;
  }

  function gameCardHtml(item, opts = {}) {
    const thumbCls = opts.tiny ? 'game-thumb tiny' : 'game-thumb';
    const subBits = [platformsHtml(item.platforms)];
    if (opts.showReview !== false) subBits.push(reviewBadgeHtml(item.id));
    if (opts.metascore && item.metascore) {
      subBits.push(`<span class="meta-score ${metascoreClass(item.metascore)}">${item.metascore}</span>`);
    }
    if (opts.timeText) {
      subBits.push(`<span class="time-label">${esc(opts.timeText)}</span>`);
    }

    const inner = `<button class="game-card${opts.deletable ? '' : ' standalone-card'}" type="button" data-open-app="${item.id}">
      <div class="${thumbCls}">
        ${item.image ? `<img src="${esc(item.image)}" alt="${esc(item.name)}" loading="lazy">` : ''}
      </div>
      <div class="game-info">
        <div class="game-title">${esc(item.name)}</div>
        <div class="game-bottom">
          <div class="game-sub">${subBits.filter(Boolean).join('')}</div>
          ${priceHtml(item)}
        </div>
      </div>
    </button>`;

    if (opts.deletable) {
      return `<div class="item-shell">
        ${inner}
        <button class="del-btn" type="button" data-del-kind="${esc(opts.deletable)}" data-del-id="${item.id}" aria-label="${esc(tide.t('item.delete'))}">${ICONS.trash}</button>
      </div>`;
    }
    return inner;
  }

  function skeletonHtml(count = 6) {
    const rows = Array.from({ length: count }, () => `
      <div class="ghost-row ghost">
        <div class="g-thumb shimmer"></div>
        <div class="g-lines">
          <div class="g-line w90 shimmer"></div>
          <div class="g-line w65 shimmer"></div>
          <div class="g-line w45 shimmer"></div>
        </div>
      </div>`).join('');
    return `<div class="ghost-hero ghost">
      <div class="g-cover shimmer"></div>
      <div class="g-pad">
        <div class="g-line w65 shimmer"></div>
        <div class="g-line w45 shimmer"></div>
      </div>
    </div><div class="list">${rows}</div>`;
  }

  function stateBlockHtml({ kind, title, text, retryAction }) {
    const isVerify = kind === 'verify';
    const icon = isVerify ? ICONS.warn : ICONS.store;
    return `<div class="state" data-state="${esc(kind)}">
      ${icon}
      <strong>${esc(title)}</strong>
      <p>${esc(text)}</p>
      ${retryAction ? `<button class="btn primary" type="button" data-retry="${esc(retryAction)}">${esc(tide.t('retry'))}</button>` : ''}
    </div>`;
  }

  function errorStateHtml(err, titleKey, retryAction) {
    if (err?.code === 'verification') {
      return stateBlockHtml({
        kind: 'verify',
        title: tide.t('verify.title'),
        text: tide.t('verify.text'),
        retryAction,
      });
    }
    return stateBlockHtml({
      kind: 'error',
      title: tide.t(titleKey),
      text: err?.message || tide.t('error.format'),
      retryAction,
    });
  }

  function markLoadedImages(root) {
    if (!root) return;
    root.querySelectorAll('img').forEach(img => {
      if (img.complete && img.naturalWidth > 0) {
        img.classList.add('loaded');
      }
    });
  }

  // Smooth fade-in for all images (capture phase because load/error do not bubble)
  document.addEventListener('load', e => {
    if (e.target.tagName === 'IMG') {
      e.target.classList.add('loaded');
      e.target.classList.remove('failed');
    }
  }, true);
  document.addEventListener('error', e => {
    if (e.target.tagName === 'IMG') {
      e.target.classList.add('failed');
    }
  }, true);

  // Build Tab Pages
  const storePage = document.createElement('section');
  storePage.className = 'page on';
  storePage.dataset.tab = 'store';
  storePage.innerHTML = `
    <header class="big">
      <div class="title-row">
        <h1>${esc(tide.t('name'))}</h1>
        <button class="region-btn" type="button" data-open-region aria-haspopup="dialog" aria-label="${esc(tide.t('region.switch_label'))}">
          <span class="region-pill-inner">
            <span data-region-label>${esc(Site.regionBadgeText())}</span>
            <span class="region-chevron" aria-hidden="true">${ICONS.chevronDown}</span>
          </span>
        </button>
      </div>
    </header>
    <div class="chips" role="tablist">
      ${FEEDS.map(f => `<button class="chip${f.id === state.feed ? ' on' : ''}" type="button" role="tab" data-feed="${f.id}">${esc(tide.t(f.key))}</button>`).join('')}
    </div>
    <div id="store-body">${skeletonHtml(5)}</div>
  `;

  const searchPage = document.createElement('section');
  searchPage.className = 'page';
  searchPage.dataset.tab = 'search';
  searchPage.innerHTML = `
    <header class="big">
      <h1>${esc(tide.t('search.title'))}</h1>
    </header>
    <div class="search-sticky">
      <div class="search-wrap">
        <span class="s-icon">${ICONS.search}</span>
        <input id="search-input" type="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" placeholder="${esc(tide.t('search.placeholder'))}">
        <button id="search-clear" class="search-clear" type="button" hidden aria-label="${esc(tide.t('search.clear'))}">${ICONS.close}</button>
      </div>
    </div>
    <div id="search-body"></div>
  `;

  const wishlistPage = document.createElement('section');
  wishlistPage.className = 'page';
  wishlistPage.dataset.tab = 'wishlist';

  const historyPage = document.createElement('section');
  historyPage.className = 'page';
  historyPage.dataset.tab = 'history';

  tabsEl.append(storePage, searchPage, wishlistPage, historyPage);

  const storeBody = storePage.querySelector('#store-body');
  const searchInput = searchPage.querySelector('#search-input');
  const searchClear = searchPage.querySelector('#search-clear');
  const searchBody = searchPage.querySelector('#search-body');

  // Build Bottom Navigation Bar
  const TABS = [
    { id: 'store', label: 'tab.store', icon: ICONS.store },
    { id: 'search', label: 'tab.search', icon: ICONS.search },
    { id: 'wishlist', label: 'tab.wishlist', icon: ICONS.heart },
    { id: 'history', label: 'tab.history', icon: ICONS.history },
  ];
  barEl.innerHTML = TABS.map(t => `
    <button type="button" data-tab-btn="${t.id}" class="${t.id === state.tab ? 'on' : ''}">
      ${t.icon}
      <span>${esc(tide.t(t.label))}</span>
    </button>
  `).join('');

  function switchTab(tabId) {
    state.tab = tabId;
    tabsEl.querySelectorAll('.page').forEach(p => p.classList.toggle('on', p.dataset.tab === tabId));
    barEl.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.tabBtn === tabId));
    if (tabId === 'wishlist') renderWishlistTab();
    if (tabId === 'history') renderHistoryTab();
  }

  function renderStoreFeed() {
    if (!state.featured) return;
    const items = state.featured.feeds?.[state.feed] || [];
    if (!items.length) {
      storeBody.innerHTML = stateBlockHtml({
        kind: 'empty',
        title: tide.t('empty.title'),
        text: tide.t('empty.text'),
        retryAction: 'store',
      });
      return;
    }
    const showHero = state.feed === 'specials' || state.feed === 'top_sellers';
    let html = '';
    if (showHero && items.length > 0) {
      html += `<div class="section-bar"><span class="section-label">${esc(state.feed === 'specials' ? tide.t('section.featured') : tide.t('feed.top_sellers'))}</span></div>`;
      html += heroCardHtml(items[0]);
      if (items.length > 1) {
        html += `<div class="section-bar"><span class="section-label">${esc(tide.t('section.more'))}</span></div>`;
        html += `<div class="list">${items.slice(1).map(it => gameCardHtml(it)).join('')}</div>`;
      }
    } else {
      html += `<div class="list">${items.map(it => gameCardHtml(it)).join('')}</div>`;
    }
    storeBody.innerHTML = html;
    markLoadedImages(storeBody);
  }

  async function enrichReviewsForFeed(featured, reqSeq = state.storeSeq, reqCC = Site.region().cc) {
    const items = featured?.feeds?.[state.feed] || [];
    const missingIds = items.map(it => it.id).filter(id => !state.reviewsMap[id]);
    if (!missingIds.length) return;
    try {
      const map = await Site.loadReviewSummaries(missingIds);
      if (reqSeq !== state.storeSeq || Site.region().cc !== reqCC) return;
      Object.assign(state.reviewsMap, map);
      if (state.tab === 'store' && state.stack.length === 0 && state.featured === featured) {
        const y = storePage.scrollTop;
        renderStoreFeed();
        storePage.scrollTop = y;
      }
    } catch {
      // Quiet degradation: cards still look great without review badges
    }
  }

  async function loadStore({ quiet = false } = {}) {
    const reqSeq = ++state.storeSeq;
    const reqCC = Site.region().cc;
    const key = Site.cacheKey('featured');
    if (!quiet && !state.featured) {
      storeBody.innerHTML = skeletonHtml(5);
    }
    try {
      await tide.cache.show(
        key,
        () => Site.loadFeatured(),
        (data, info) => {
          if (reqSeq !== state.storeSeq || Site.region().cc !== reqCC) return;
          if (info.error) {
            if (info.error.code === 'verification') {
              toast(tide.t('verify.toast'));
            } else if (!quiet) {
              toast(tide.t('error.refresh'));
            }
            return;
          }
          const y = storePage.scrollTop;
          state.featured = data;
          renderStoreFeed();
          storePage.scrollTop = y;
          enrichReviewsForFeed(data, reqSeq, reqCC);
        },
        { fresh: quiet ? 0 : FEED_FRESH_MS },
      );
    } catch (err) {
      if (reqSeq !== state.storeSeq || Site.region().cc !== reqCC) return;
      if (!state.featured) {
        storeBody.innerHTML = errorStateHtml(err, 'error.title', 'store');
      } else if (err?.code === 'verification') {
        toast(tide.t('verify.toast'));
      } else if (!quiet) {
        toast(tide.t('error.refresh'));
      }
    }
  }

  function updateRegionLabels() {
    const text = Site.regionBadgeText();
    document.querySelectorAll('[data-region-label]').forEach(el => {
      el.textContent = text;
    });
  }

  function handleRegionChanged(silentToast = false) {
    updateRegionLabels();
    if (!silentToast) {
      toast(tide.t('region.switched', { label: Site.regionBadgeText() }));
    }
    state.reviewsMap = {};
    state.featured = null;
    loadStore();
    if (state.searchTerm) {
      runSearch(state.searchTerm);
    }
    for (const view of state.stack) {
      view.refreshForRegion?.();
    }
  }

  function openRegionModal() {
    if (state.modalOpen) return;
    state.modalOpen = true;
    const current = Site.region();
    const defaultCC = Site.defaultRegionCode();

    const rowsHtml = Site.REGIONS.map(r => {
      const selected = r.cc === current.cc;
      const isDefault = r.cc === defaultCC;
      return `<button class="region-option${selected ? ' on' : ''}" type="button" data-select-region="${esc(r.cc)}" aria-pressed="${selected ? 'true' : 'false'}">
        <span class="region-opt-left">
          <span class="region-opt-name">${esc(Site.regionName(r))}</span>
          ${isDefault ? `<span class="region-default-pill">${esc(tide.t('region.default_tag'))}</span>` : ''}
        </span>
        <span class="region-opt-right">
          <span class="region-cur">${esc(r.currency)} · ${esc(r.symbol.trim())}</span>
          <span class="region-check" aria-hidden="true">${selected ? ICONS.check : ''}</span>
        </span>
      </button>`;
    }).join('');

    modalRoot.classList.add('sheet-mode');
    modalRoot.innerHTML = `
      <div class="modal-backdrop" data-modal-cancel></div>
      <div class="region-sheet" role="dialog" aria-modal="true" aria-labelledby="region-sheet-title">
        <div class="sheet-handle" aria-hidden="true"></div>
        <div class="sheet-head">
          <div class="sheet-title-wrap">
            <h2 id="region-sheet-title">${esc(tide.t('region.sheet.title'))}</h2>
            <p>${esc(tide.t('region.sheet.desc'))}</p>
          </div>
          <button class="sheet-close" type="button" data-modal-cancel aria-label="${esc(tide.t('close'))}">${ICONS.close}</button>
        </div>
        <div class="region-list" role="list">
          ${rowsHtml}
        </div>
        <div class="sheet-foot">
          <button class="btn sheet-reset-btn" type="button" data-region-reset${current.isCustom ? '' : ' disabled'}>${esc(tide.t('region.reset'))}</button>
        </div>
      </div>
    `;
    modalRoot.hidden = false;

    const closeSheet = () => {
      modalRoot.hidden = true;
      modalRoot.classList.remove('sheet-mode');
      modalRoot.innerHTML = '';
      state.modalOpen = false;
      state.modalClose = null;
    };
    state.modalClose = closeSheet;

    modalRoot.querySelectorAll('[data-modal-cancel]').forEach(el => {
      el.addEventListener('click', closeSheet);
    });

    modalRoot.querySelectorAll('[data-select-region]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextCC = btn.dataset.selectRegion;
        const prevCC = Site.region().cc;
        closeSheet();
        Site.setRegion(nextCC);
        if (Site.region().cc !== prevCC) {
          handleRegionChanged(false);
        }
      });
    });

    modalRoot.querySelector('[data-region-reset]')?.addEventListener('click', () => {
      const prevCC = Site.region().cc;
      closeSheet();
      Site.resetRegion();
      toast(tide.t('region.reset_done', { label: Site.regionBadgeText() }));
      if (Site.region().cc !== prevCC) {
        handleRegionChanged(true);
      } else {
        updateRegionLabels();
      }
    });
  }

  function renderSearchIdle() {
    searchBody.innerHTML = `
      <div class="section-bar"><span class="section-label">${esc(tide.t('search.popular'))}</span></div>
      <div class="tag-grid">
        ${POPULAR_SEARCHES.map(tag => `<button class="tag-chip" type="button" data-search-tag="${esc(tag)}">${esc(tag)}</button>`).join('')}
      </div>
      ${stateBlockHtml({
        kind: 'empty',
        title: tide.t('search.hint.title'),
        text: tide.t('search.hint.text'),
      })}
    `;
  }

  async function runSearch(term) {
    const q = String(term || '').trim();
    state.searchTerm = q;
    searchClear.hidden = !q;
    if (!q) {
      renderSearchIdle();
      return;
    }
    const seq = ++state.searchSeq;
    searchBody.innerHTML = `<div class="list">${Array.from({ length: 5 }, () => `
      <div class="ghost-row ghost">
        <div class="g-thumb shimmer"></div>
        <div class="g-lines">
          <div class="g-line w90 shimmer"></div>
          <div class="g-line w45 shimmer"></div>
        </div>
      </div>`).join('')}</div>`;
    try {
      const cacheKey = Site.cacheKey('search', q.toLowerCase().slice(0, 64));
      let results = null;
      const cached = await tide.cache.get(cacheKey).catch(() => null);
      if (cached && Date.now() - cached.savedAt < FEED_FRESH_MS) {
        results = cached.value;
      } else {
        results = await Site.search(q);
        tide.cache.set(cacheKey, results).catch(() => {});
      }
      if (seq !== state.searchSeq) return;
      state.searchResults = results;
      if (!results.length) {
        searchBody.innerHTML = stateBlockHtml({
          kind: 'empty',
          title: tide.t('search.empty.title'),
          text: tide.t('search.empty.text'),
        });
        return;
      }
      searchBody.innerHTML = `
        <div class="section-bar"><span class="section-label">${esc(tide.t('search.count', { n: results.length }))}</span></div>
        <div class="list">${results.map(it => gameCardHtml(it, { tiny: true, metascore: true, showReview: false })).join('')}</div>
      `;
    } catch (err) {
      if (seq !== state.searchSeq) return;
      searchBody.innerHTML = errorStateHtml(err, 'error.search', 'search');
    }
  }

  function renderWishlistTab() {
    const items = getWishlist();
    const clearBtn = items.length
      ? `<button class="action-pill" type="button" data-clear-kind="wishlist">${ICONS.trash}<span>${esc(tide.t('wishlist.clear'))}</span></button>`
      : '';
    let body = '';
    if (!items.length) {
      body = stateBlockHtml({
        kind: 'empty',
        title: tide.t('wishlist.empty.title'),
        text: tide.t('wishlist.empty.text'),
      });
    } else {
      body = `<div class="list">${items.map(it => gameCardHtml(it, {
        deletable: 'wishlist',
        showReview: false,
        timeText: relTime(it.savedAt),
      })).join('')}</div>`;
    }
    wishlistPage.innerHTML = `
      <header class="big">
        <h1>${esc(tide.t('wishlist.title'))}</h1>
        <p class="subtitle">${esc(tide.t('wishlist.subtitle', { n: items.length }))}</p>
      </header>
      ${items.length ? `<div class="section-bar"><span class="section-label">${esc(tide.t('wishlist.title'))}</span>${clearBtn}</div>` : ''}
      ${body}
    `;
  }

  function renderHistoryTab() {
    const items = getHistory();
    const clearBtn = items.length
      ? `<button class="action-pill" type="button" data-clear-kind="history">${ICONS.trash}<span>${esc(tide.t('history.clear'))}</span></button>`
      : '';
    let body = '';
    if (!items.length) {
      body = stateBlockHtml({
        kind: 'empty',
        title: tide.t('history.empty.title'),
        text: tide.t('history.empty.text'),
      });
    } else {
      body = `<div class="list">${items.map(it => gameCardHtml(it, {
        deletable: 'history',
        showReview: false,
        timeText: relTime(it.visitedAt),
      })).join('')}</div>`;
    }
    historyPage.innerHTML = `
      <header class="big">
        <h1>${esc(tide.t('history.title'))}</h1>
        <p class="subtitle">${esc(tide.t('history.subtitle', { n: items.length }))}</p>
      </header>
      ${items.length ? `<div class="section-bar"><span class="section-label">${esc(tide.t('history.title'))}</span>${clearBtn}</div>` : ''}
      ${body}
    `;
  }

  // Custom in-app two-step confirm modal
  function openConfirmModal({ title, desc, confirmLabel, onConfirm }) {
    if (state.modalOpen) return;
    state.modalOpen = true;
    modalRoot.classList.remove('sheet-mode');
    modalRoot.innerHTML = `
      <div class="modal-backdrop" data-modal-cancel></div>
      <div class="modal-card" role="dialog" aria-modal="true">
        <h2>${esc(title)}</h2>
        <p>${esc(desc)}</p>
        <div class="modal-actions">
          <button class="btn" type="button" data-modal-cancel>${esc(tide.t('confirm.cancel'))}</button>
          <button class="btn danger" type="button" data-modal-confirm>${esc(confirmLabel || tide.t('confirm.ok'))}</button>
        </div>
      </div>
    `;
    modalRoot.hidden = false;
    state.modalClose = () => {
      modalRoot.hidden = true;
      modalRoot.innerHTML = '';
      state.modalOpen = false;
      state.modalClose = null;
    };
    modalRoot.querySelector('[data-modal-confirm]').addEventListener('click', () => {
      state.modalClose?.();
      onConfirm?.();
    });
    modalRoot.querySelectorAll('[data-modal-cancel]').forEach(el => {
      el.addEventListener('click', () => state.modalClose?.());
    });
  }

  // Full-screen Screenshot Lightbox
  function renderLightbox() {
    if (!state.lightbox) {
      lightboxEl.hidden = true;
      lightboxEl.innerHTML = '';
      return;
    }
    const { shots, index } = state.lightbox;
    const shot = shots[index];
    lightboxEl.hidden = false;
    lightboxEl.innerHTML = `
      <div class="lb-top">
        <button class="lb-close" type="button" data-lb="close" aria-label="${esc(tide.t('close'))}">${ICONS.close}</button>
        <span class="lb-count">${index + 1} / ${shots.length}</span>
      </div>
      <div class="lb-stage">
        <img src="${esc(shot.full)}" alt="${esc(tide.t('detail.screenshots'))} ${index + 1}">
      </div>
      <div class="lb-controls">
        <button class="lb-nav" type="button" data-lb="prev"${index === 0 ? ' disabled' : ''}>${ICONS.back}<span>${esc(tide.t('prev'))}</span></button>
        <button class="lb-nav" type="button" data-lb="next"${index >= shots.length - 1 ? ' disabled' : ''}><span>${esc(tide.t('next'))}</span>${ICONS.next}</button>
      </div>
    `;
  }

  function openLightbox(shots, index) {
    if (!shots?.length) return;
    clearTimeout(state.toastTimer);
    toastEl.classList.remove('on');
    state.lightbox = { shots, index: Math.max(0, Math.min(shots.length - 1, index)) };
    renderLightbox();
  }

  function closeLightbox() {
    state.lightbox = null;
    renderLightbox();
  }

  lightboxEl.addEventListener('click', e => {
    const btn = e.target.closest('[data-lb]');
    if (!btn || !state.lightbox) return;
    const act = btn.dataset.lb;
    if (act === 'close') closeLightbox();
    if (act === 'prev' && state.lightbox.index > 0) {
      state.lightbox.index--;
      renderLightbox();
    }
    if (act === 'next' && state.lightbox.index < state.lightbox.shots.length - 1) {
      state.lightbox.index++;
      renderLightbox();
    }
  });

  // Safe DOM rendering for Steam rich description blocks (NO innerHTML)
  function buildRichAboutNode(blocks) {
    const wrap = document.createElement('div');
    wrap.className = 'rich-about';
    for (const block of blocks || []) {
      if (block.type === 'h') {
        const h = document.createElement('h3');
        h.textContent = block.text;
        wrap.appendChild(h);
      } else if (block.type === 'list') {
        const ul = document.createElement('ul');
        for (const text of block.items || []) {
          const li = document.createElement('li');
          li.textContent = text;
          ul.appendChild(li);
        }
        wrap.appendChild(ul);
      } else {
        const p = document.createElement('p');
        p.textContent = block.text;
        wrap.appendChild(p);
      }
    }
    return wrap;
  }

  function buildRequirementsNode(requirements) {
    const platforms = Object.keys(requirements || {});
    if (!platforms.length) return null;
    const wrap = document.createElement('div');
    wrap.className = 'detail-card';

    const title = document.createElement('div');
    title.className = 'detail-card-title';
    title.textContent = tide.t('detail.requirements');
    wrap.appendChild(title);

    const tabs = document.createElement('div');
    tabs.className = 'req-tabs';
    const content = document.createElement('div');
    let active = platforms[0];

    function platLabel(key) {
      if (key === 'windows') return tide.t('platform.windows');
      if (key === 'mac') return tide.t('platform.mac');
      return tide.t('platform.linux');
    }

    function platIcon(key) {
      if (key === 'windows') return ICONS.win;
      if (key === 'mac') return ICONS.mac;
      return ICONS.linux;
    }

    function renderGroup(groupKey, rows) {
      if (!rows?.length) return null;
      const g = document.createElement('div');
      g.className = 'req-group';
      const gt = document.createElement('div');
      gt.className = 'req-group-title';
      gt.textContent = tide.t(groupKey);
      g.appendChild(gt);
      for (const r of rows) {
        const row = document.createElement('div');
        row.className = 'req-row';
        if (r.label) {
          const st = document.createElement('strong');
          st.textContent = `${r.label}:`;
          row.appendChild(st);
        }
        row.appendChild(document.createTextNode(r.value));
        g.appendChild(row);
      }
      return g;
    }

    function drawActive() {
      tabs.querySelectorAll('.req-tab').forEach(b => {
        b.classList.toggle('on', b.dataset.reqPlat === active);
      });
      content.innerHTML = '';
      const data = requirements[active];
      const minNode = renderGroup('detail.req.min', data?.min);
      const recNode = renderGroup('detail.req.rec', data?.rec);
      if (minNode) content.appendChild(minNode);
      if (recNode) content.appendChild(recNode);
    }

    if (platforms.length > 1) {
      platforms.forEach(p => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'req-tab';
        btn.dataset.reqPlat = p;
        btn.innerHTML = `${platIcon(p)}<span>${esc(platLabel(p))}</span>`;
        btn.addEventListener('click', () => {
          active = p;
          drawActive();
        });
        tabs.appendChild(btn);
      });
      wrap.appendChild(tabs);
    }

    wrap.appendChild(content);
    drawActive();
    return wrap;
  }

  function reviewCardHtml(reviews) {
    const overall = reviews?.overall;
    const local = reviews?.local;
    if (!overall && !local) {
      return `<div class="detail-card">
        <div class="detail-card-title">${esc(tide.t('detail.reviews'))}</div>
        <p class="review-meta">${esc(tide.t('detail.reviews.none'))}</p>
      </div>`;
    }
    function block(scopeKey, data) {
      if (!data) return '';
      const cls = sentimentClass(data.pct, data.count, data.score);
      const countFmt = Site.formatCount(data.count);
      const hasScore = data.pct !== null && data.count > 0 && data.score > 0;
      const meta = hasScore
        ? tide.t('detail.reviews.meta', { pct: data.pct, count: countFmt })
        : tide.t('detail.reviews.count_only', { count: countFmt });
      const label = data.label || meta;
      return `<div class="review-block">
        <div class="review-head">
          <span class="review-label ${cls}">${esc(label)}</span>
          <span class="review-scope">${esc(tide.t(scopeKey))}</span>
        </div>
        <div class="review-meta">${esc(meta)}</div>
        ${hasScore ? `<div class="review-meter"><span class="${cls}" style="width:${Math.max(2, Math.min(100, data.pct))}%"></span></div>` : ''}
      </div>`;
    }
    const showLocal = local && overall && local.count > 0 && local.count !== overall.count;
    return `<div class="detail-card">
      <div class="detail-card-title">${esc(tide.t('detail.reviews'))}</div>
      ${block('detail.reviews.overall', overall)}
      ${showLocal ? block('detail.reviews.local', local) : ''}
    </div>`;
  }

  function openExternalStorePage(url) {
    try {
      if (typeof tide.openPage !== 'function' || tide.version < 7) {
        return tide.openURL(url);
      }
      Promise.resolve(tide.openPage(url)).catch(err => {
        if (err?.code !== 'limit') toast(tide.t('error.open'));
      });
    } catch {
      toast(tide.t('error.open'));
    }
  }

  async function playTrailer(game, index) {
    const movies = game.movies?.list || [];
    if (!movies.length) return;
    if (!tide.player || typeof tide.player.open !== 'function') {
      toast(tide.t('error.player_old'));
      return;
    }
    try {
      tide.player.onchange = info => {
        if (info?.state === 'failed') {
          toast(info.message || tide.t('error.player'));
        }
      };
      await tide.player.open({
        title: game.name,
        episodes: movies.map(m => ({ title: m.name })),
        index,
        position: 0,
        source: async idx => {
          const m = movies[idx];
          if (!m?.url) throw new Error(tide.t('error.player'));
          return { url: m.url };
        },
      });
    } catch (err) {
      toast(err?.message || tide.t('error.player'));
    }
  }

  function renderDetailView(bodyEl, headerTitleEl, game) {
    headerTitleEl.textContent = game.name;
    const saved = isWishlisted(game.id);
    const platItems = [];
    if (game.platforms.windows) platItems.push(`<span class="plat-badge">${ICONS.win}<span>${esc(tide.t('platform.windows'))}</span></span>`);
    if (game.platforms.mac) platItems.push(`<span class="plat-badge">${ICONS.mac}<span>${esc(tide.t('platform.mac'))}</span></span>`);
    if (game.platforms.linux) platItems.push(`<span class="plat-badge">${ICONS.linux}<span>${esc(tide.t('platform.linux'))}</span></span>`);

    const subline = [];
    if (game.releaseDate) subline.push(esc(game.releaseDate));
    if (game.metacritic) subline.push(`<span class="meta-score ${metascoreClass(game.metacritic)}">MC ${game.metacritic}</span>`);

    const trailersHtml = game.movies.list.length
      ? `<div class="detail-card">
          <div class="detail-card-title">
            <span>${esc(tide.t('detail.trailers'))}</span>
            <small>${esc(tide.t('detail.trailers.count', { n: game.movies.list.length }))}</small>
          </div>
          <div class="media-strip">
            ${game.movies.list.map((m, i) => `
              <button class="trailer-card" type="button" data-play-trailer="${i}">
                <div class="trailer-thumb">
                  ${m.thumb ? `<img src="${esc(m.thumb)}" alt="${esc(m.name)}" loading="lazy">` : ''}
                  <span class="play-overlay"><span class="play-circle">${ICONS.play}</span></span>
                </div>
                <span class="trailer-title">${esc(m.name)}</span>
              </button>
            `).join('')}
          </div>
        </div>`
      : (game.movies.unavailable
        ? `<div class="detail-card">
            <div class="detail-card-title">${esc(tide.t('detail.trailers'))}</div>
            <p class="review-meta">${esc(tide.t('detail.trailers.unavailable'))}</p>
          </div>`
        : '');

    const shotsHtml = game.screenshots.length
      ? `<div class="detail-card">
          <div class="detail-card-title">
            <span>${esc(tide.t('detail.screenshots'))}</span>
            <small>${esc(tide.t('detail.screenshots.count', { n: game.screenshots.length }))}</small>
          </div>
          <div class="media-strip">
            ${game.screenshots.map((s, i) => `
              <button class="shot-card" type="button" data-open-shot="${i}" aria-label="${esc(tide.t('detail.screenshots.view'))} ${i + 1}">
                <img src="${esc(s.thumb)}" alt="${esc(game.name)} ${i + 1}" loading="lazy">
              </button>
            `).join('')}
          </div>
        </div>`
      : '';

    const kvRows = [];
    if (game.developers.length) kvRows.push(`<div class="kv-row"><span class="k">${esc(tide.t('detail.developer'))}</span><span class="v">${esc(game.developers.join(', '))}</span></div>`);
    if (game.publishers.length) kvRows.push(`<div class="kv-row"><span class="k">${esc(tide.t('detail.publisher'))}</span><span class="v">${esc(game.publishers.join(', '))}</span></div>`);
    if (game.releaseDate) kvRows.push(`<div class="kv-row"><span class="k">${esc(tide.t('detail.release_date'))}</span><span class="v">${esc(game.releaseDate)}</span></div>`);

    const infoCardHtml = `<div class="detail-card">
      ${kvRows.length ? `<div class="kv-list">${kvRows.join('')}</div>` : ''}
      ${platItems.length ? `<div class="section-bar" style="margin-top:${kvRows.length ? 12 : 0}px"><span class="section-label">${esc(tide.t('detail.platforms'))}</span></div><div class="plat-badges">${platItems.join('')}</div>` : ''}
      ${game.genres.length ? `<div class="section-bar"><span class="section-label">${esc(tide.t('detail.genres'))}</span></div><div class="pill-row">${game.genres.map(g => `<span class="info-pill">${esc(g)}</span>`).join('')}</div>` : ''}
      ${game.categories.length ? `<div class="section-bar"><span class="section-label">${esc(tide.t('detail.categories'))}</span></div><div class="pill-row">${game.categories.map(c => `<span class="info-pill">${esc(c)}</span>`).join('')}</div>` : ''}
    </div>`;

    const langItems = game.languages?.list || [];
    const showLangToggle = langItems.length > 8;
    const langHtml = langItems.length
      ? `<div class="detail-card" id="lang-card">
          <div class="detail-card-title">${esc(tide.t('detail.languages'))}</div>
          <div class="lang-list" data-lang-text></div>
          ${game.languages.hasAudioNote ? `<div class="lang-note">${esc(tide.t('detail.languages.audio_note'))}</div>` : ''}
          ${showLangToggle ? `<button class="btn subtle" type="button" data-lang-toggle>${esc(tide.t('detail.languages.expand'))}</button>` : ''}
        </div>`
      : '';

    bodyEl.innerHTML = `
      <div class="detail-cover-wrap">
        ${game.headerImage ? `<img src="${esc(game.headerImage)}" alt="${esc(game.name)}">` : ''}
      </div>
      <div class="detail-head">
        <h1>${esc(game.name)}</h1>
        ${subline.length ? `<div class="detail-subline">${subline.join('')}</div>` : ''}
      </div>
      <div class="detail-card">
        <div class="buy-bar">
          <div class="buy-price-wrap" data-detail-price-wrap>
            ${priceHtml(game, true)}
          </div>
          <button class="region-btn detail-region-btn" type="button" data-open-region aria-haspopup="dialog" aria-label="${esc(tide.t('region.switch_label'))}">
            <span class="region-pill-inner">
              ${ICONS.globe}
              <span data-region-label>${esc(Site.regionBadgeText())}</span>
              <span class="region-chevron" aria-hidden="true">${ICONS.chevronDown}</span>
            </span>
          </button>
        </div>
        <div class="detail-acts">
          <button class="btn${saved ? ' saved' : ''}" type="button" data-wish-toggle>
            ${saved ? ICONS.heartFill : ICONS.heart}
            <span>${esc(saved ? tide.t('detail.wishlist.saved') : tide.t('detail.wishlist.add'))}</span>
          </button>
          <button class="btn primary" type="button" data-open-store>
            ${ICONS.external}
            <span>${esc(tide.t('detail.open_store'))}</span>
          </button>
        </div>
      </div>
      ${reviewCardHtml(game.reviews)}
      ${trailersHtml}
      ${shotsHtml}
      ${infoCardHtml}
      ${langHtml}
      <div data-about-slot></div>
      <div data-req-slot></div>
    `;
    markLoadedImages(bodyEl);

    // Bind Wishlist toggle
    const wishBtn = bodyEl.querySelector('[data-wish-toggle]');
    wishBtn?.addEventListener('click', () => {
      const nowSaved = toggleWishlist(game);
      wishBtn.classList.toggle('saved', nowSaved);
      wishBtn.innerHTML = `${nowSaved ? ICONS.heartFill : ICONS.heart}<span>${esc(nowSaved ? tide.t('detail.wishlist.saved') : tide.t('detail.wishlist.add'))}</span>`;
      toast(tide.t(nowSaved ? 'wishlist.added' : 'wishlist.removed'));
    });

    // Bind Open Store Page (synchronous call inside tap handler!)
    bodyEl.querySelector('[data-open-store]')?.addEventListener('click', () => {
      openExternalStorePage(game.storeUrl);
    });

    // Bind Trailers
    bodyEl.querySelectorAll('[data-play-trailer]').forEach(btn => {
      btn.addEventListener('click', () => {
        playTrailer(game, Number(btn.dataset.playTrailer));
      });
    });

    // Bind Screenshot Lightbox
    bodyEl.querySelectorAll('[data-open-shot]').forEach(btn => {
      btn.addEventListener('click', () => {
        openLightbox(game.screenshots, Number(btn.dataset.openShot));
      });
    });

    // Bind Languages
    if (langItems.length) {
      let expanded = false;
      const langTextEl = bodyEl.querySelector('[data-lang-text]');
      const langToggleBtn = bodyEl.querySelector('[data-lang-toggle]');
      const drawLangs = () => {
        langTextEl.textContent = (expanded || !showLangToggle ? langItems : langItems.slice(0, 8)).join(' · ');
        if (langToggleBtn) {
          langToggleBtn.textContent = tide.t(expanded ? 'detail.languages.collapse' : 'detail.languages.expand');
        }
      };
      drawLangs();
      langToggleBtn?.addEventListener('click', () => {
        expanded = !expanded;
        drawLangs();
      });
    }

    // Safely mount About blocks (DOMParser -> createElement)
    const aboutSlot = bodyEl.querySelector('[data-about-slot]');
    if (game.aboutBlocks?.length && aboutSlot) {
      const card = document.createElement('div');
      card.className = 'detail-card';
      const title = document.createElement('div');
      title.className = 'detail-card-title';
      title.textContent = tide.t('detail.about');
      card.appendChild(title);

      const rich = buildRichAboutNode(game.aboutBlocks);
      const isLong = game.aboutBlocks.length > 5 || (game.aboutBlocks.map(b => b.text || '').join('').length > 380);
      if (isLong) rich.classList.add('clamped');
      card.appendChild(rich);

      if (isLong) {
        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'btn subtle';
        toggle.textContent = tide.t('detail.show_more');
        toggle.addEventListener('click', () => {
          const clamped = rich.classList.toggle('clamped');
          toggle.textContent = tide.t(clamped ? 'detail.show_more' : 'detail.show_less');
        });
        card.appendChild(toggle);
      }
      aboutSlot.appendChild(card);
    }

    // Safely mount Requirements
    const reqSlot = bodyEl.querySelector('[data-req-slot]');
    const reqNode = buildRequirementsNode(game.requirements);
    if (reqNode && reqSlot) {
      reqSlot.appendChild(reqNode);
    }
  }

  function popView() {
    const view = state.stack.pop();
    if (!view) return;
    view.el.classList.remove('on');
    setTimeout(() => view.el.remove(), 300);
  }

  async function openGameDetail(appId) {
    const id = Number(appId);
    if (!Number.isInteger(id) || id <= 0) return;

    const el = document.createElement('section');
    el.className = 'page push';
    el.dataset.detailId = String(id);
    el.innerHTML = `
      <header class="bar">
        <button class="back" type="button" data-go-back aria-label="${esc(tide.t('back'))}">${ICONS.back}</button>
        <strong>${esc(tide.t('detail.title'))}</strong>
      </header>
      <div class="detail-body-wrap">${skeletonHtml(3)}</div>
    `;
    stackEl.appendChild(el);
    requestAnimationFrame(() => el.classList.add('on'));

    const view = { id, el, currentGame: null, fetchSeq: 0, refreshForRegion: null };
    state.stack.push(view);
    history.pushState({ depth: state.stack.length }, '');

    const headerTitleEl = el.querySelector('header.bar strong');
    const bodyEl = el.querySelector('.detail-body-wrap');

    el.querySelector('[data-go-back]').addEventListener('click', () => history.back());
    el.addEventListener('click', e => {
      if (e.target.closest('[data-open-region]')) {
        openRegionModal();
      }
    });

    async function fetchDetail({ preserveView = false } = {}) {
      const seq = ++view.fetchSeq;
      const reqCC = Site.region().cc;
      const key = Site.cacheKey('detail', String(id));

      if (preserveView && view.currentGame) {
        const priceWrap = bodyEl.querySelector('[data-detail-price-wrap]');
        if (priceWrap) {
          priceWrap.classList.add('updating');
          if (!priceWrap.querySelector('.region-updating-tag')) {
            const tag = document.createElement('span');
            tag.className = 'region-updating-tag';
            tag.textContent = tide.t('region.updating');
            priceWrap.appendChild(tag);
          }
        }
      }

      try {
        await tide.cache.show(
          key,
          () => Site.loadAppDetail(id),
          (game, info) => {
            if (!state.stack.includes(view) || seq !== view.fetchSeq || Site.region().cc !== reqCC) return;
            if (info.error) {
              const priceWrap = bodyEl.querySelector('[data-detail-price-wrap]');
              priceWrap?.classList.remove('updating');
              priceWrap?.querySelector('.region-updating-tag')?.remove();
              if (info.error.code === 'verification') toast(tide.t('verify.toast'));
              return;
            }
            view.currentGame = game;
            const y = el.scrollTop;
            renderDetailView(bodyEl, headerTitleEl, game);
            el.scrollTop = y;
            recordHistory(game);
          },
          { fresh: DETAIL_FRESH_MS },
        );
      } catch (err) {
        if (!state.stack.includes(view) || seq !== view.fetchSeq || Site.region().cc !== reqCC) return;
        if (preserveView && view.currentGame) {
          const priceWrap = bodyEl.querySelector('[data-detail-price-wrap]');
          if (priceWrap) {
            priceWrap.classList.remove('updating');
            priceWrap.innerHTML = `<span class="region-unavailable-msg">${esc(tide.t('region.unavailable'))}</span>`;
          }
          toast(err?.message || tide.t('error.detail'));
          return;
        }
        bodyEl.innerHTML = `
          ${errorStateHtml(err, 'error.detail', `detail:${id}`)}
          <div class="error-region-wrap">
            <button class="region-btn detail-region-btn" type="button" data-open-region aria-haspopup="dialog" aria-label="${esc(tide.t('region.switch_label'))}">
              <span class="region-pill-inner">
                ${ICONS.globe}
                <span data-region-label>${esc(Site.regionBadgeText())}</span>
                <span class="region-chevron" aria-hidden="true">${ICONS.chevronDown}</span>
              </span>
            </button>
          </div>
        `;
        bodyEl.querySelector('[data-retry]')?.addEventListener('click', () => {
          bodyEl.innerHTML = skeletonHtml(3);
          fetchDetail();
        });
      }
    }

    view.refreshForRegion = () => fetchDetail({ preserveView: Boolean(view.currentGame) });
    fetchDetail();
  }

  // Global delegated events
  barEl.addEventListener('click', e => {
    const btn = e.target.closest('[data-tab-btn]');
    if (!btn) return;
    const nextTab = btn.dataset.tabBtn;
    if (state.stack.length > 0) {
      history.go(-state.stack.length);
    }
    switchTab(nextTab);
  });

  storePage.addEventListener('click', e => {
    if (e.target.closest('[data-open-region]')) {
      openRegionModal();
      return;
    }
    const chip = e.target.closest('[data-feed]');
    if (chip) {
      const feedId = chip.dataset.feed;
      if (feedId !== state.feed) {
        state.feed = feedId;
        storePage.querySelectorAll('[data-feed]').forEach(c => c.classList.toggle('on', c.dataset.feed === feedId));
        storePage.scrollTop = 0;
        renderStoreFeed();
        if (state.featured) enrichReviewsForFeed(state.featured);
      }
      return;
    }
    const retry = e.target.closest('[data-retry="store"]');
    if (retry) {
      loadStore();
      return;
    }
    const appBtn = e.target.closest('[data-open-app]');
    if (appBtn) openGameDetail(appBtn.dataset.openApp);
  });

  searchInput.addEventListener('input', () => {
    const val = searchInput.value;
    searchClear.hidden = !val;
    clearTimeout(state.searchTimer);
    if (!val.trim()) {
      state.searchSeq++;
      renderSearchIdle();
      return;
    }
    state.searchTimer = setTimeout(() => runSearch(val), 350);
  });

  searchInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      clearTimeout(state.searchTimer);
      searchInput.blur();
      runSearch(searchInput.value);
    }
  });

  searchClear.addEventListener('click', () => {
    searchInput.value = '';
    searchClear.hidden = true;
    clearTimeout(state.searchTimer);
    state.searchSeq++;
    renderSearchIdle();
    searchInput.focus();
  });

  searchPage.addEventListener('click', e => {
    const tag = e.target.closest('[data-search-tag]');
    if (tag) {
      const q = tag.dataset.searchTag;
      searchInput.value = q;
      searchClear.hidden = false;
      runSearch(q);
      return;
    }
    const retry = e.target.closest('[data-retry="search"]');
    if (retry) {
      runSearch(searchInput.value);
      return;
    }
    const appBtn = e.target.closest('[data-open-app]');
    if (appBtn) openGameDetail(appBtn.dataset.openApp);
  });

  function handleCollectionClick(e, kind) {
    const delBtn = e.target.closest('[data-del-id]');
    if (delBtn) {
      if (kind === 'wishlist') removeWishlistItem(delBtn.dataset.delId);
      else removeHistoryItem(delBtn.dataset.delId);
      return;
    }
    const clearBtn = e.target.closest('[data-clear-kind]');
    if (clearBtn) {
      const items = kind === 'wishlist' ? getWishlist() : getHistory();
      if (!items.length) return;
      openConfirmModal({
        title: tide.t(kind === 'wishlist' ? 'wishlist.clear.title' : 'history.clear.title'),
        desc: tide.t(kind === 'wishlist' ? 'wishlist.clear.desc' : 'history.clear.desc', { n: items.length }),
        confirmLabel: tide.t('confirm.ok'),
        onConfirm: () => {
          if (kind === 'wishlist') clearWishlist();
          else clearHistory();
        },
      });
      return;
    }
    const appBtn = e.target.closest('[data-open-app]');
    if (appBtn) openGameDetail(appBtn.dataset.openApp);
  }

  wishlistPage.addEventListener('click', e => handleCollectionClick(e, 'wishlist'));
  historyPage.addEventListener('click', e => handleCollectionClick(e, 'history'));

  window.addEventListener('popstate', e => {
    if (state.lightbox) {
      closeLightbox();
      history.pushState({ depth: state.stack.length }, '');
      return;
    }
    if (state.modalOpen) {
      state.modalClose?.();
      history.pushState({ depth: state.stack.length }, '');
      return;
    }
    const targetDepth = e.state?.depth || 0;
    while (state.stack.length > targetDepth) {
      popView();
    }
  });

  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (state.lightbox) closeLightbox();
      else if (state.modalOpen) state.modalClose?.();
    }
  });

  if (tide.app) {
    tide.app.onresume = ({ away }) => {
      if (away > RESUME_REFRESH_MS && state.tab === 'store' && state.stack.length === 0) {
        loadStore({ quiet: true });
      }
    };
  }

  // Boot
  document.documentElement.lang = tide.locale || 'zh-Hans';
  history.replaceState({ depth: 0 }, '');
  renderSearchIdle();
  renderWishlistTab();
  renderHistoryTab();
  loadStore();
})();
