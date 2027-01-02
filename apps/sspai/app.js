(function () {
  'use strict';

  const STORAGE_SAVED = 'sspai_saved_v1';
  const STORAGE_HISTORY = 'sspai_history_v1';
  const STORAGE_FONT = 'sspai_font_v1';
  const FONT_SIZES = ['sm', 'md', 'lg', 'xl'];
  const RESUME_REFRESH_MS = 3 * 60 * 1000;
  const MAX_HISTORY = 120;

  const ICONS = {
    home: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/></svg>',
    channels: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.8"/><rect x="14" y="3" width="7" height="7" rx="1.8"/><rect x="3" y="14" width="7" height="7" rx="1.8"/><rect x="14" y="14" width="7" height="7" rx="1.8"/></svg>',
    saved: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4h12a1 1 0 0 1 1 1v15l-7-4-7 4V5a1 1 0 0 1 1-1Z"/></svg>',
    history: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>',
    search: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    back: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg>',
    trash: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/></svg>'
  };

  const state = {
    tab: 'home',
    homeFeed: 'home', // 'home' | 'matrix'
    channelId: SSPAI.CHANNELS[0].id,
    feeds: {
      home: { items: [], offset: 0, hasMore: true, loading: false, error: null },
      matrix: { items: [], offset: 0, hasMore: true, loading: false, error: null }
    },
    channelFeeds: {},
    loadedIndex: new Map(), // id -> normalized article for local search
    fontSize: loadFontSize(),
    saved: loadList(STORAGE_SAVED),
    history: loadList(STORAGE_HISTORY),
    overlayStack: [], // [{ type: 'reader'|'search', el, cleanup }]
    confirmHandler: null,
    historyDepth: 0
  };

  const $tabs = document.getElementById('tabs');
  const $stack = document.getElementById('stack');
  const $bar = document.getElementById('bar');
  const $toast = document.getElementById('toast');
  const $lightbox = document.getElementById('lightbox');
  const $lbStage = document.getElementById('lb-stage');
  const $lbImg = document.getElementById('lb-img');
  const $lbCaption = document.getElementById('lb-caption');
  const $lbZoom = document.getElementById('lb-zoom');
  const $lbClose = document.getElementById('lb-close');
  const $confirmModal = document.getElementById('confirm-modal');
  const $confirmTitle = document.getElementById('confirm-title');
  const $confirmDesc = document.getElementById('confirm-desc');
  const $confirmCancel = document.getElementById('confirm-cancel');
  const $confirmOk = document.getElementById('confirm-ok');

  let toastTimer = 0;

  function loadList(key) {
    try {
      const raw = localStorage.getItem(key);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function saveList(key, arr) {
    try {
      localStorage.setItem(key, JSON.stringify(arr));
    } catch (e) {
      // Ignore quota errors
    }
  }

  function loadFontSize() {
    try {
      const v = localStorage.getItem(STORAGE_FONT);
      return FONT_SIZES.includes(v) ? v : 'md';
    } catch (e) {
      return 'md';
    }
  }

  function setFontSize(size) {
    if (!FONT_SIZES.includes(size)) return;
    state.fontSize = size;
    try { localStorage.setItem(STORAGE_FONT, size); } catch (e) {}
    document.querySelectorAll('.reader-body').forEach(el => {
      FONT_SIZES.forEach(s => el.classList.remove('size-' + s));
      el.classList.add('size-' + size);
    });
    document.querySelectorAll('.font-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.size === size);
    });
  }

  function formatLikes(n) {
    return n === 1 ? tide.t('meta.likeOne', { n }) : tide.t('meta.likes', { n });
  }

  function formatComments(n) {
    return n === 1 ? tide.t('meta.commentOne', { n }) : tide.t('meta.comments', { n });
  }

  function showToast(msg) {
    $toast.textContent = msg;
    $toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $toast.classList.remove('show'), 1800);
  }

  function syncThemeMeta() {
    const dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#0f0f12' : '#f7f7f8');
  }

  function formatRelativeTime(unixSec) {
    if (!unixSec) return '';
    const diffSec = Math.max(0, Math.floor(Date.now() / 1000 - unixSec));
    if (diffSec < 60) return tide.t('time.justNow');
    if (diffSec < 3600) return tide.t('time.minutesAgo', { n: Math.floor(diffSec / 60) });
    if (diffSec < 86400) return tide.t('time.hoursAgo', { n: Math.floor(diffSec / 3600) });
    if (diffSec < 86400 * 7) return tide.t('time.daysAgo', { n: Math.floor(diffSec / 86400) });
    try {
      return new Date(unixSec * 1000).toLocaleDateString(tide.locale, { month: 'short', day: 'numeric' });
    } catch (e) {
      return '';
    }
  }

  function formatError(err) {
    if (!err) return tide.t('error.network');
    if (err.code === 'verification') return tide.t('error.verification');
    if (err.code === 'timeout') return tide.t('error.timeout');
    if (err.code === 'http' && err.status) return tide.t('error.http', { status: err.status });
    if (err.code === 'parse') return tide.t('error.parse');
    return tide.t('error.network');
  }

  function openExternal(url) {
    if (!url) return;
    try {
      if (!tide.openPage || tide.version < 7) {
        return tide.openURL(url);
      }
      return tide.openPage(url).catch(err => {
        if (err && err.code !== 'limit') showToast(tide.t('error.open'));
      });
    } catch (err) {
      if (err && err.code !== 'limit') showToast(tide.t('error.open'));
    }
  }

  function indexArticles(items) {
    for (const item of items) {
      if (item && item.id) state.loadedIndex.set(item.id, item);
    }
  }

  function dedupeMerge(existing, incoming) {
    const seen = new Set(existing.map(x => x.id));
    const merged = existing.slice();
    for (const item of incoming) {
      if (item && !seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
      }
    }
    return merged;
  }

  function isSaved(id) {
    return state.saved.some(x => x.id === Number(id));
  }

  function toggleSave(article) {
    const id = Number(article.id);
    if (isSaved(id)) {
      state.saved = state.saved.filter(x => x.id !== id);
      saveList(STORAGE_SAVED, state.saved);
      showToast(tide.t('toast.unsaved'));
    } else {
      const entry = {
        id,
        title: article.title,
        summary: article.summary || '',
        banner: article.banner || '',
        authorName: article.authorName || 'SSPAI',
        releasedAt: article.releasedAt || 0,
        free: article.free !== false,
        member: Boolean(article.member),
        slug: article.slug || '',
        savedAt: Math.floor(Date.now() / 1000)
      };
      state.saved = [entry, ...state.saved.filter(x => x.id !== id)];
      saveList(STORAGE_SAVED, state.saved);
      showToast(tide.t('toast.saved'));
    }
    renderSavedPane();
    return isSaved(id);
  }

  function recordHistory(article) {
    const id = Number(article.id);
    const entry = {
      id,
      title: article.title,
      summary: article.summary || '',
      banner: article.banner || '',
      authorName: article.authorName || 'SSPAI',
      releasedAt: article.releasedAt || 0,
      free: article.free !== false,
      member: Boolean(article.member),
      slug: article.slug || '',
      readAt: Math.floor(Date.now() / 1000)
    };
    state.history = [entry, ...state.history.filter(x => x.id !== id)].slice(0, MAX_HISTORY);
    saveList(STORAGE_HISTORY, state.history);
    renderHistoryPane();
  }

  function svgEl(markup) {
    const span = document.createElement('span');
    span.className = 'svg-holder';
    const doc = new DOMParser().parseFromString(markup, 'image/svg+xml');
    if (doc.documentElement && doc.documentElement.tagName === 'svg') {
      return document.importNode(doc.documentElement, true);
    }
    return span;
  }

  function makeIconBtn(svgMarkup, label, onClick, cls) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'icon-btn' + (cls ? ' ' + cls : '');
    btn.setAttribute('aria-label', label);
    btn.appendChild(svgEl(svgMarkup));
    if (onClick) btn.addEventListener('click', onClick);
    return btn;
  }

  function makeImg(rawUrl, kind, cls, alt) {
    const img = document.createElement('img');
    img.className = cls || '';
    img.alt = alt || '';
    img.setAttribute('loading', 'lazy');
    img.setAttribute('decoding', 'async');
    const src = SSPAI.imageSrc(rawUrl, kind);
    if (src) {
      img.src = src;
      if (img.complete && img.naturalWidth > 0) {
        img.classList.add('loaded');
      }
    } else {
      img.classList.add('failed');
    }
    return img;
  }

  function makeSkeletonList(count) {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < count; i++) {
      const card = document.createElement('div');
      card.className = 'card ghost';
      const media = document.createElement('div');
      media.className = 'card-media ghost-block';
      const body = document.createElement('div');
      body.className = 'card-body';
      const l1 = document.createElement('div');
      l1.className = 'ghost-block ghost-line';
      const l2 = document.createElement('div');
      l2.className = 'ghost-block ghost-line short';
      const l3 = document.createElement('div');
      l3.className = 'ghost-block ghost-line tiny';
      body.append(l1, l2, l3);
      card.append(media, body);
      frag.appendChild(card);
    }
    return frag;
  }

  function makeStateBox(iconText, title, desc, actionText, onAction) {
    const box = document.createElement('div');
    box.className = 'state-box';
    const ic = document.createElement('div');
    ic.className = 'state-icon';
    ic.textContent = iconText;
    const h = document.createElement('h3');
    h.className = 'state-title';
    h.textContent = title;
    box.append(ic, h);
    if (desc) {
      const p = document.createElement('p');
      p.className = 'state-desc';
      p.textContent = desc;
      box.appendChild(p);
    }
    if (actionText && onAction) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-primary';
      btn.textContent = actionText;
      btn.addEventListener('click', onAction);
      box.appendChild(btn);
    }
    return box;
  }

  function makeArticleCard(item) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'card';
    btn.dataset.id = String(item.id);
    if (item.banner) {
      const media = document.createElement('div');
      media.className = 'card-media';
      media.appendChild(makeImg(item.banner, 'banner', '', item.title));
      if (!item.free || item.member) {
        const badge = document.createElement('span');
        badge.className = 'card-badge-corner paid';
        badge.textContent = tide.t('badge.paid');
        media.appendChild(badge);
      } else if (item.podcast) {
        const badge = document.createElement('span');
        badge.className = 'card-badge-corner';
        badge.textContent = tide.t('badge.podcast');
        media.appendChild(badge);
      } else if (item.corner) {
        const badge = document.createElement('span');
        badge.className = 'card-badge-corner';
        badge.textContent = item.corner;
        media.appendChild(badge);
      }
      btn.appendChild(media);
    }

    const body = document.createElement('div');
    body.className = 'card-body';

    const title = document.createElement('h3');
    title.className = 'card-title';
    title.textContent = item.title;
    body.appendChild(title);

    if (item.summary) {
      const sum = document.createElement('p');
      sum.className = 'card-summary';
      sum.textContent = item.summary;
      body.appendChild(sum);
    }

    const meta = document.createElement('div');
    meta.className = 'card-meta';

    const authorWrap = document.createElement('span');
    authorWrap.className = 'meta-author';
    if (item.authorAvatar) {
      authorWrap.appendChild(makeImg(item.authorAvatar, 'avatar', 'meta-avatar', item.authorName));
    }
    const name = document.createElement('span');
    name.className = 'meta-name';
    name.textContent = item.authorName;
    authorWrap.appendChild(name);
    meta.appendChild(authorWrap);

    if (!item.banner && (!item.free || item.member)) {
      const pill = document.createElement('span');
      pill.className = 'inline-pill';
      pill.textContent = tide.t('badge.paid');
      meta.appendChild(pill);
    }

    if (item.releasedAt) {
      const tm = document.createElement('span');
      tm.textContent = formatRelativeTime(item.releasedAt);
      meta.appendChild(tm);
    }

    const stats = document.createElement('span');
    stats.className = 'meta-stats';
    const statParts = [];
    if (item.likeCount > 0) statParts.push(formatLikes(item.likeCount));
    if (item.commentCount > 0) statParts.push(formatComments(item.commentCount));
    if (statParts.length) {
      stats.textContent = statParts.join(' · ');
      meta.appendChild(stats);
    }

    body.appendChild(meta);
    btn.appendChild(body);
    btn.addEventListener('click', () => openReader(item));
    return btn;
  }

  function makeCompactRow(item, opts) {
    const options = opts || {};
    const row = document.createElement('div');
    row.className = 'compact-item';
    row.dataset.id = String(item.id);

    const main = document.createElement('button');
    main.type = 'button';
    main.className = 'compact-main';

    if (item.banner) {
      const thumb = document.createElement('div');
      thumb.className = 'compact-thumb';
      thumb.appendChild(makeImg(item.banner, 'banner', '', item.title));
      main.appendChild(thumb);
    }

    const textWrap = document.createElement('div');
    textWrap.className = 'compact-text';
    const title = document.createElement('h3');
    title.className = 'compact-title';
    title.textContent = item.title;
    const sub = document.createElement('div');
    sub.className = 'compact-sub';
    const parts = [item.authorName || 'SSPAI'];
    if (options.subText) {
      parts.push(options.subText);
    } else if (item.releasedAt) {
      parts.push(formatRelativeTime(item.releasedAt));
    }
    sub.textContent = parts.join(' · ');
    textWrap.append(title, sub);
    main.appendChild(textWrap);
    main.addEventListener('click', () => openReader(item));
    row.appendChild(main);

    if (options.onDelete) {
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'compact-del';
      del.setAttribute('aria-label', tide.t('action.delete'));
      del.appendChild(svgEl(ICONS.trash));
      del.addEventListener('click', options.onDelete);
      row.appendChild(del);
    }
    return row;
  }

  // Global image fade-in/error listener (capture phase because load/error don't bubble)
  document.addEventListener('load', ev => {
    const el = ev.target;
    if (el && el.tagName === 'IMG') {
      el.classList.add('loaded');
      el.classList.remove('failed');
    }
  }, true);

  document.addEventListener('error', ev => {
    const el = ev.target;
    if (el && el.tagName === 'IMG') {
      el.classList.add('failed');
      if (el.classList.contains('article-img') && el.parentElement) {
        const fb = document.createElement('div');
        fb.className = 'img-fallback';
        fb.textContent = tide.t('reader.imageFail');
        el.replaceWith(fb);
      }
    }
  }, true);

  // Confirm modal
  function openConfirm(title, desc, confirmLabel, onConfirm) {
    $confirmTitle.textContent = title;
    $confirmDesc.textContent = desc;
    $confirmCancel.textContent = tide.t('action.cancel');
    $confirmOk.textContent = confirmLabel;
    state.confirmHandler = onConfirm;
    $confirmModal.hidden = false;
  }

  function closeConfirm() {
    $confirmModal.hidden = true;
    state.confirmHandler = null;
  }

  $confirmCancel.addEventListener('click', closeConfirm);
  $confirmModal.addEventListener('click', ev => {
    if (ev.target === $confirmModal) closeConfirm();
  });
  $confirmOk.addEventListener('click', () => {
    const fn = state.confirmHandler;
    closeConfirm();
    if (fn) fn();
  });

  // Lightbox
  function openLightbox(src, caption) {
    if (!src) return;
    $lbStage.classList.remove('zoomed');
    $lbZoom.textContent = '1x';
    $lbImg.src = src;
    $lbImg.alt = caption || '';
    if (caption) {
      $lbCaption.textContent = caption;
      $lbCaption.hidden = false;
    } else {
      $lbCaption.hidden = true;
    }
    $lightbox.hidden = false;
  }

  function closeLightbox() {
    $lightbox.hidden = true;
    $lbStage.classList.remove('zoomed');
    $lbImg.removeAttribute('src');
  }

  $lbClose.addEventListener('click', closeLightbox);
  $lbZoom.addEventListener('click', () => {
    const z = $lbStage.classList.toggle('zoomed');
    $lbZoom.textContent = z ? '2x' : '1x';
  });
  $lbImg.addEventListener('click', () => {
    const z = $lbStage.classList.toggle('zoomed');
    $lbZoom.textContent = z ? '2x' : '1x';
  });

  // Build Tab Panes
  const panes = {};
  let homeListEl, homeMoreEl, homeSegBtns = {};
  let chStripEl, chListEl, chMoreEl;
  let savedListEl, savedClearBtn;
  let historyListEl, historyClearBtn;

  function buildTopHeader(titleText, extraNode) {
    const h = document.createElement('header');
    h.className = 'top-header';
    const icon = document.createElement('img');
    icon.src = 'icon.png';
    icon.alt = '';
    icon.className = 'brand-mark';
    const t = document.createElement('h1');
    t.className = 'header-title';
    t.textContent = titleText;
    const sp = document.createElement('div');
    sp.className = 'header-spacer';
    h.append(icon, t, sp);
    if (extraNode) h.appendChild(extraNode);
    return h;
  }

  function buildHomePane() {
    const pane = document.createElement('section');
    pane.className = 'tab-pane';
    pane.dataset.tab = 'home';

    pane.appendChild(buildTopHeader(tide.t('name')));

    const toolbar = document.createElement('div');
    toolbar.className = 'sub-toolbar';

    const seg = document.createElement('div');
    seg.className = 'seg-control';
    ['home', 'matrix'].forEach(kind => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'seg-btn' + (state.homeFeed === kind ? ' active' : '');
      b.dataset.feed = kind;
      b.textContent = tide.t(kind === 'home' ? 'feed.featured' : 'feed.matrix');
      b.addEventListener('click', () => switchHomeFeed(kind));
      homeSegBtns[kind] = b;
      seg.appendChild(b);
    });

    const spacer = document.createElement('div');
    spacer.className = 'header-spacer';

    const searchBtn = document.createElement('button');
    searchBtn.type = 'button';
    searchBtn.className = 'toolbar-search-btn';
    searchBtn.setAttribute('aria-label', tide.t('action.search'));
    searchBtn.appendChild(svgEl(ICONS.search));
    const st = document.createElement('span');
    st.textContent = tide.t('action.search');
    searchBtn.appendChild(st);
    searchBtn.addEventListener('click', openSearch);

    toolbar.append(seg, spacer, searchBtn);
    pane.appendChild(toolbar);

    homeListEl = document.createElement('div');
    homeListEl.className = 'feed-list';
    homeMoreEl = document.createElement('div');
    homeMoreEl.className = 'load-more-wrap';
    pane.append(homeListEl, homeMoreEl);
    return pane;
  }

  function buildChannelsPane() {
    const pane = document.createElement('section');
    pane.className = 'tab-pane';
    pane.dataset.tab = 'channels';
    pane.hidden = true;

    const searchIconBtn = makeIconBtn(ICONS.search, tide.t('action.search'), openSearch);
    pane.appendChild(buildTopHeader(tide.t('tab.channels'), searchIconBtn));

    chStripEl = document.createElement('div');
    chStripEl.className = 'channel-strip';
    for (const ch of SSPAI.CHANNELS) {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'pill-btn' + (ch.id === state.channelId ? ' active' : '');
      pill.dataset.channel = ch.id;
      pill.textContent = tide.t(ch.labelKey);
      pill.addEventListener('click', () => switchChannel(ch.id));
      chStripEl.appendChild(pill);
    }
    pane.appendChild(chStripEl);

    chListEl = document.createElement('div');
    chListEl.className = 'feed-list';
    chMoreEl = document.createElement('div');
    chMoreEl.className = 'load-more-wrap';
    pane.append(chListEl, chMoreEl);
    return pane;
  }

  function buildSavedPane() {
    const pane = document.createElement('section');
    pane.className = 'tab-pane';
    pane.dataset.tab = 'saved';
    pane.hidden = true;

    savedClearBtn = document.createElement('button');
    savedClearBtn.type = 'button';
    savedClearBtn.className = 'text-action-btn';
    savedClearBtn.textContent = tide.t('action.clearAll');
    savedClearBtn.addEventListener('click', () => {
      if (!state.saved.length) return;
      openConfirm(
        tide.t('confirm.clearSavedTitle'),
        tide.t('confirm.clearSavedDesc', { n: state.saved.length }),
        tide.t('action.confirmClear'),
        () => {
          state.saved = [];
          saveList(STORAGE_SAVED, state.saved);
          renderSavedPane();
          showToast(tide.t('toast.cleared'));
        }
      );
    });
    pane.appendChild(buildTopHeader(tide.t('tab.saved'), savedClearBtn));

    savedListEl = document.createElement('div');
    savedListEl.className = 'compact-list';
    pane.appendChild(savedListEl);
    return pane;
  }

  function buildHistoryPane() {
    const pane = document.createElement('section');
    pane.className = 'tab-pane';
    pane.dataset.tab = 'history';
    pane.hidden = true;

    historyClearBtn = document.createElement('button');
    historyClearBtn.type = 'button';
    historyClearBtn.className = 'text-action-btn';
    historyClearBtn.textContent = tide.t('action.clearAll');
    historyClearBtn.addEventListener('click', () => {
      if (!state.history.length) return;
      openConfirm(
        tide.t('confirm.clearHistoryTitle'),
        tide.t('confirm.clearHistoryDesc', { n: state.history.length }),
        tide.t('action.confirmClear'),
        () => {
          state.history = [];
          saveList(STORAGE_HISTORY, state.history);
          renderHistoryPane();
          showToast(tide.t('toast.cleared'));
        }
      );
    });
    pane.appendChild(buildTopHeader(tide.t('tab.history'), historyClearBtn));

    historyListEl = document.createElement('div');
    historyListEl.className = 'compact-list';
    pane.appendChild(historyListEl);
    return pane;
  }

  function renderSavedPane() {
    savedClearBtn.disabled = state.saved.length === 0;
    savedListEl.replaceChildren();
    if (!state.saved.length) {
      savedListEl.appendChild(makeStateBox('★', tide.t('empty.saved'), tide.t('empty.savedHint')));
      return;
    }
    for (const item of state.saved) {
      savedListEl.appendChild(makeCompactRow(item, {
        onDelete: () => {
          state.saved = state.saved.filter(x => x.id !== item.id);
          saveList(STORAGE_SAVED, state.saved);
          renderSavedPane();
          showToast(tide.t('toast.deleted'));
        }
      }));
    }
  }

  function renderHistoryPane() {
    historyClearBtn.disabled = state.history.length === 0;
    historyListEl.replaceChildren();
    if (!state.history.length) {
      historyListEl.appendChild(makeStateBox('↺', tide.t('empty.history'), tide.t('empty.historyHint')));
      return;
    }
    for (const item of state.history) {
      historyListEl.appendChild(makeCompactRow(item, {
        subText: item.readAt ? tide.t('meta.readAt', { time: formatRelativeTime(item.readAt) }) : '',
        onDelete: () => {
          state.history = state.history.filter(x => x.id !== item.id);
          saveList(STORAGE_HISTORY, state.history);
          renderHistoryPane();
          showToast(tide.t('toast.deleted'));
        }
      }));
    }
  }

  function renderFeedBucket(listEl, moreEl, bucket, onRetry, onLoadMore) {
    listEl.replaceChildren();
    moreEl.replaceChildren();
    if (bucket.loading && !bucket.items.length) {
      listEl.appendChild(makeSkeletonList(4));
      return;
    }
    if (bucket.error && !bucket.items.length) {
      listEl.appendChild(makeStateBox('!', tide.t('error.title'), formatError(bucket.error), tide.t('action.retry'), onRetry));
      return;
    }
    if (!bucket.items.length) {
      listEl.appendChild(makeStateBox('∅', tide.t('empty.feed'), '', tide.t('action.retry'), onRetry));
      return;
    }
    for (const item of bucket.items) {
      listEl.appendChild(makeArticleCard(item));
    }
    if (bucket.hasMore) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'load-more-btn';
      btn.disabled = bucket.loading;
      btn.textContent = bucket.loading ? tide.t('action.loadingMore') : tide.t('action.loadMore');
      btn.addEventListener('click', onLoadMore);
      moreEl.appendChild(btn);
    } else {
      const end = document.createElement('div');
      end.className = 'no-more-note';
      end.textContent = tide.t('action.noMore');
      moreEl.appendChild(end);
    }
  }

  function isHomeFeedVisible(kind) {
    return state.tab === 'home' && state.homeFeed === kind && state.overlayStack.length === 0;
  }

  function isChannelVisible(channelId) {
    return state.tab === 'channels' && state.channelId === channelId && state.overlayStack.length === 0;
  }

  async function loadHomeFeed(kind, opts) {
    const options = opts || {};
    const bucket = state.feeds[kind];
    if (bucket.loading) return;

    if (options.more) {
      bucket.loading = true;
      if (state.homeFeed === kind) {
        renderFeedBucket(homeListEl, homeMoreEl, bucket, () => loadHomeFeed(kind), () => loadHomeFeed(kind, { more: true }));
      }
      try {
        const res = await SSPAI.getFeed(kind, bucket.offset);
        indexArticles(res.items);
        bucket.items = dedupeMerge(bucket.items, res.items);
        bucket.offset += res.items.length;
        bucket.hasMore = res.hasMore && res.items.length > 0;
        bucket.error = null;
      } catch (err) {
        showToast(formatError(err));
      } finally {
        bucket.loading = false;
        if (state.homeFeed === kind) {
          const y = panes.home.scrollTop;
          renderFeedBucket(homeListEl, homeMoreEl, bucket, () => loadHomeFeed(kind), () => loadHomeFeed(kind, { more: true }));
          panes.home.scrollTop = y;
        }
      }
      return;
    }

    bucket.loading = !bucket.items.length;
    bucket.error = null;
    if (state.homeFeed === kind && !options.quiet) {
      renderFeedBucket(homeListEl, homeMoreEl, bucket, () => loadHomeFeed(kind), () => loadHomeFeed(kind, { more: true }));
    }

    const cacheKey = 'feed:' + kind;
    try {
      await tide.cache.show(
        cacheKey,
        () => SSPAI.getFeed(kind, 0),
        (res, info) => {
          if (info && info.error) {
            if (!bucket.items.length) bucket.error = info.error;
            if (!options.quiet && state.homeFeed === kind && !isHomeFeedVisible(kind)) return;
            if (options.quiet) return;
            showToast(formatError(info.error));
            return;
          }
          if (!res || !Array.isArray(res.items)) return;
          indexArticles(res.items);
          const preserve = state.homeFeed === kind && panes.home.scrollTop > 0;
          const prevY = panes.home.scrollTop;
          bucket.items = res.items;
          bucket.offset = res.items.length;
          bucket.hasMore = res.hasMore;
          bucket.error = null;
          bucket.loading = false;
          if (state.homeFeed === kind) {
            if (info && !info.cached && !isHomeFeedVisible(kind) && state.tab !== 'home') return;
            renderFeedBucket(homeListEl, homeMoreEl, bucket, () => loadHomeFeed(kind), () => loadHomeFeed(kind, { more: true }));
            if (preserve) panes.home.scrollTop = prevY;
          }
        },
        { fresh: options.quiet ? 0 : 60_000 }
      );
    } catch (err) {
      bucket.error = err;
      bucket.loading = false;
      if (state.homeFeed === kind) {
        renderFeedBucket(homeListEl, homeMoreEl, bucket, () => loadHomeFeed(kind), () => loadHomeFeed(kind, { more: true }));
      }
    }
  }

  function getChannelBucket(channelId) {
    if (!state.channelFeeds[channelId]) {
      state.channelFeeds[channelId] = { items: [], offset: 0, hasMore: true, loading: false, error: null };
    }
    return state.channelFeeds[channelId];
  }

  async function loadChannelFeed(channelId, opts) {
    const options = opts || {};
    const bucket = getChannelBucket(channelId);
    if (bucket.loading) return;

    if (options.more) {
      bucket.loading = true;
      if (state.channelId === channelId) {
        renderFeedBucket(chListEl, chMoreEl, bucket, () => loadChannelFeed(channelId), () => loadChannelFeed(channelId, { more: true }));
      }
      try {
        const res = await SSPAI.getChannel(channelId, bucket.offset);
        indexArticles(res.items);
        bucket.items = dedupeMerge(bucket.items, res.items);
        bucket.offset += res.items.length;
        bucket.hasMore = res.hasMore && res.items.length > 0;
        bucket.error = null;
      } catch (err) {
        showToast(formatError(err));
      } finally {
        bucket.loading = false;
        if (state.channelId === channelId) {
          const y = panes.channels.scrollTop;
          renderFeedBucket(chListEl, chMoreEl, bucket, () => loadChannelFeed(channelId), () => loadChannelFeed(channelId, { more: true }));
          panes.channels.scrollTop = y;
        }
      }
      return;
    }

    bucket.loading = !bucket.items.length;
    bucket.error = null;
    if (state.channelId === channelId && !options.quiet) {
      renderFeedBucket(chListEl, chMoreEl, bucket, () => loadChannelFeed(channelId), () => loadChannelFeed(channelId, { more: true }));
    }

    const cacheKey = 'channel:' + channelId;
    try {
      await tide.cache.show(
        cacheKey,
        () => SSPAI.getChannel(channelId, 0),
        (res, info) => {
          if (info && info.error) {
            if (!bucket.items.length) bucket.error = info.error;
            if (options.quiet) return;
            showToast(formatError(info.error));
            return;
          }
          if (!res || !Array.isArray(res.items)) return;
          indexArticles(res.items);
          const preserve = state.channelId === channelId && panes.channels.scrollTop > 0;
          const prevY = panes.channels.scrollTop;
          bucket.items = res.items;
          bucket.offset = res.items.length;
          bucket.hasMore = res.hasMore;
          bucket.error = null;
          bucket.loading = false;
          if (state.channelId === channelId) {
            if (info && !info.cached && !isChannelVisible(channelId) && state.tab !== 'channels') return;
            renderFeedBucket(chListEl, chMoreEl, bucket, () => loadChannelFeed(channelId), () => loadChannelFeed(channelId, { more: true }));
            if (preserve) panes.channels.scrollTop = prevY;
          }
        },
        { fresh: options.quiet ? 0 : 60_000 }
      );
    } catch (err) {
      bucket.error = err;
      bucket.loading = false;
      if (state.channelId === channelId) {
        renderFeedBucket(chListEl, chMoreEl, bucket, () => loadChannelFeed(channelId), () => loadChannelFeed(channelId, { more: true }));
      }
    }
  }

  function switchHomeFeed(kind) {
    if (state.homeFeed === kind) return;
    state.homeFeed = kind;
    Object.keys(homeSegBtns).forEach(k => homeSegBtns[k].classList.toggle('active', k === kind));
    panes.home.scrollTop = 0;
    const bucket = state.feeds[kind];
    renderFeedBucket(homeListEl, homeMoreEl, bucket, () => loadHomeFeed(kind), () => loadHomeFeed(kind, { more: true }));
    if (!bucket.items.length && !bucket.loading) {
      loadHomeFeed(kind);
    }
  }

  function switchChannel(channelId) {
    if (state.channelId === channelId) return;
    state.channelId = channelId;
    chStripEl.querySelectorAll('.pill-btn').forEach(p => {
      p.classList.toggle('active', p.dataset.channel === channelId);
    });
    panes.channels.scrollTop = 0;
    const bucket = getChannelBucket(channelId);
    renderFeedBucket(chListEl, chMoreEl, bucket, () => loadChannelFeed(channelId), () => loadChannelFeed(channelId, { more: true }));
    if (!bucket.items.length && !bucket.loading) {
      loadChannelFeed(channelId);
    }
  }

  function switchTab(tab) {
    state.tab = tab;
    Object.keys(panes).forEach(k => { panes[k].hidden = k !== tab; });
    $bar.querySelectorAll('.bar-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    if (tab === 'channels') {
      const b = getChannelBucket(state.channelId);
      if (!b.items.length && !b.loading) loadChannelFeed(state.channelId);
    } else if (tab === 'saved') {
      renderSavedPane();
    } else if (tab === 'history') {
      renderHistoryPane();
    }
  }

  function buildTabBar() {
    const defs = [
      { id: 'home', icon: ICONS.home, label: tide.t('tab.home') },
      { id: 'channels', icon: ICONS.channels, label: tide.t('tab.channels') },
      { id: 'saved', icon: ICONS.saved, label: tide.t('tab.saved') },
      { id: 'history', icon: ICONS.history, label: tide.t('tab.history') }
    ];
    for (const d of defs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'bar-btn' + (d.id === state.tab ? ' active' : '');
      b.dataset.tab = d.id;
      b.appendChild(svgEl(d.icon));
      const span = document.createElement('span');
      span.textContent = d.label;
      b.appendChild(span);
      b.addEventListener('click', () => switchTab(d.id));
      $bar.appendChild(b);
    }
  }

  // History stack / overlay management
  function pushOverlay(type, el) {
    $stack.appendChild(el);
    state.overlayStack.push({ type, el });
    state.historyDepth += 1;
    history.pushState({ depth: state.historyDepth }, '');
  }

  function popOverlayUI() {
    const entry = state.overlayStack.pop();
    if (entry && entry.el && entry.el.parentElement) {
      entry.el.remove();
    }
  }

  function requestBack() {
    if (!$lightbox.hidden) {
      closeLightbox();
      return;
    }
    if (!$confirmModal.hidden) {
      closeConfirm();
      return;
    }
    if (state.overlayStack.length > 0) {
      if (state.historyDepth > 0) {
        history.back();
      } else {
        popOverlayUI();
      }
    }
  }

  window.addEventListener('popstate', ev => {
    const nextDepth = ev.state && typeof ev.state.depth === 'number' ? ev.state.depth : 0;
    while (state.overlayStack.length > nextDepth) {
      popOverlayUI();
    }
    state.historyDepth = nextDepth;
  });

  // Search Overlay
  function openSearch() {
    const page = document.createElement('section');
    page.className = 'overlay-page search-page';

    const header = document.createElement('header');
    header.className = 'overlay-header';
    header.appendChild(makeIconBtn(ICONS.back, tide.t('action.back'), requestBack));
    const hTitle = document.createElement('h1');
    hTitle.className = 'overlay-header-title';
    hTitle.textContent = tide.t('action.search');
    header.appendChild(hTitle);

    const barWrap = document.createElement('form');
    barWrap.className = 'search-bar-wrap';
    const inputBox = document.createElement('div');
    inputBox.className = 'search-input-box';
    const input = document.createElement('input');
    input.type = 'search';
    input.className = 'search-input';
    input.placeholder = tide.t('search.placeholder');
    input.setAttribute('aria-label', tide.t('search.placeholder'));
    inputBox.appendChild(input);

    const submitBtn = document.createElement('button');
    submitBtn.type = 'submit';
    submitBtn.className = 'btn btn-primary';
    submitBtn.textContent = tide.t('search.submit');
    barWrap.append(inputBox, submitBtn);

    const scroller = document.createElement('div');
    scroller.className = 'overlay-scroll';

    const content = document.createElement('div');
    content.appendChild(makeStateBox('⌕', tide.t('action.search'), tide.t('search.hint')));
    scroller.appendChild(content);

    let lastQuery = '';
    let remoteItems = [];
    let remoteOffset = 0;
    let remoteHasMore = false;
    let remoteLoading = false;
    let remoteError = null;
    let seq = 0;

    function getLocalMatches(q) {
      const needle = q.toLowerCase();
      const out = [];
      for (const item of state.loadedIndex.values()) {
        if (
          (item.title && item.title.toLowerCase().includes(needle)) ||
          (item.summary && item.summary.toLowerCase().includes(needle)) ||
          (item.authorName && item.authorName.toLowerCase().includes(needle))
        ) {
          out.push(item);
        }
      }
      return out.slice(0, 15);
    }

    function renderResults(q) {
      content.replaceChildren();
      if (!q) {
        content.appendChild(makeStateBox('⌕', tide.t('action.search'), tide.t('search.hint')));
        return;
      }

      const webBar = document.createElement('div');
      webBar.className = 'search-web-bar';
      const webBtn = document.createElement('button');
      webBtn.type = 'button';
      webBtn.className = 'btn btn-secondary';
      webBtn.style.width = '100%';
      webBtn.textContent = tide.t('action.searchSspai') + ' "' + q + '"';
      webBtn.addEventListener('click', () => openExternal(SSPAI.searchPageUrl(q)));
      webBar.appendChild(webBtn);
      content.appendChild(webBar);

      const locals = getLocalMatches(q);
      if (locals.length) {
        const sh = document.createElement('div');
        sh.className = 'search-section-head';
        const st = document.createElement('h3');
        st.className = 'search-section-title';
        st.textContent = tide.t('search.localTitle') + ' (' + locals.length + ')';
        sh.appendChild(st);
        content.appendChild(sh);

        const list = document.createElement('div');
        list.className = 'compact-list';
        for (const item of locals) list.appendChild(makeCompactRow(item));
        content.appendChild(list);
      }

      const rh = document.createElement('div');
      rh.className = 'search-section-head';
      const rt = document.createElement('h3');
      rt.className = 'search-section-title';
      rt.textContent = tide.t('search.remoteTitle');
      rh.appendChild(rt);
      content.appendChild(rh);

      const note = document.createElement('p');
      note.className = 'search-note';
      note.textContent = tide.t('search.remoteNote');
      content.appendChild(note);

      if (remoteLoading && !remoteItems.length) {
        const sk = document.createElement('div');
        sk.className = 'feed-list';
        sk.appendChild(makeSkeletonList(2));
        content.appendChild(sk);
        return;
      }
      if (remoteError && !remoteItems.length) {
        content.appendChild(makeStateBox('!', tide.t('error.title'), formatError(remoteError), tide.t('action.retry'), () => runSearch(q, false)));
        return;
      }
      if (!remoteItems.length && !locals.length) {
        content.appendChild(makeStateBox('∅', tide.t('search.empty'), ''));
        return;
      }
      if (remoteItems.length) {
        const list = document.createElement('div');
        list.className = 'compact-list';
        for (const item of remoteItems) list.appendChild(makeCompactRow(item));
        content.appendChild(list);

        if (remoteHasMore) {
          const mw = document.createElement('div');
          mw.className = 'load-more-wrap';
          const mb = document.createElement('button');
          mb.type = 'button';
          mb.className = 'load-more-btn';
          mb.disabled = remoteLoading;
          mb.textContent = remoteLoading ? tide.t('action.loadingMore') : tide.t('action.loadMore');
          mb.addEventListener('click', () => runSearch(q, true));
          mw.appendChild(mb);
          content.appendChild(mw);
        }
      }
    }

    async function runSearch(q, more) {
      const trimmed = String(q || '').trim();
      lastQuery = trimmed;
      if (!trimmed) {
        remoteItems = [];
        remoteHasMore = false;
        remoteError = null;
        renderResults('');
        return;
      }
      const mySeq = ++seq;
      if (!more) {
        remoteItems = [];
        remoteOffset = 0;
        remoteHasMore = false;
        remoteError = null;
      }
      remoteLoading = true;
      renderResults(trimmed);
      try {
        const res = await SSPAI.searchArticles(trimmed, more ? remoteOffset : 0);
        if (mySeq !== seq) return;
        indexArticles(res.items);
        remoteItems = more ? dedupeMerge(remoteItems, res.items) : res.items;
        remoteOffset += res.items.length;
        remoteHasMore = res.hasMore && res.items.length > 0;
        remoteError = null;
      } catch (err) {
        if (mySeq !== seq) return;
        remoteError = err;
      } finally {
        if (mySeq === seq) {
          remoteLoading = false;
          renderResults(trimmed);
        }
      }
    }

    barWrap.addEventListener('submit', ev => {
      ev.preventDefault();
      input.blur();
      runSearch(input.value, false);
    });
    input.addEventListener('input', () => {
      const val = input.value.trim();
      if (!val && lastQuery) {
        runSearch('', false);
      } else if (val && !remoteLoading) {
        renderResults(val);
      }
    });

    page.append(header, barWrap, scroller);
    pushOverlay('search', page);
    setTimeout(() => { try { input.focus(); } catch (e) {} }, 120);
  }

  // Reader Overlay
  function openReader(summaryItem) {
    const id = Number(summaryItem.id);
    const page = document.createElement('section');
    page.className = 'overlay-page reader-page';

    const header = document.createElement('header');
    header.className = 'overlay-header';
    header.appendChild(makeIconBtn(ICONS.back, tide.t('action.back'), requestBack));
    const hTitle = document.createElement('h1');
    hTitle.className = 'overlay-header-title';
    hTitle.textContent = summaryItem.title || tide.t('name');
    header.appendChild(hTitle);

    const actionsBar = document.createElement('div');
    actionsBar.className = 'reader-actions-bar';

    const fontGroup = document.createElement('div');
    fontGroup.className = 'font-group';
    fontGroup.setAttribute('aria-label', tide.t('action.fontSize'));
    FONT_SIZES.forEach(sz => {
      const fb = document.createElement('button');
      fb.type = 'button';
      fb.className = 'font-btn' + (state.fontSize === sz ? ' active' : '');
      fb.dataset.size = sz;
      fb.textContent = tide.t('font.' + sz);
      fb.addEventListener('click', () => setFontSize(sz));
      fontGroup.appendChild(fb);
    });

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'reader-action-chip';
    saveBtn.dataset.action = 'save';
    function syncSaveBtn() {
      const saved = isSaved(id);
      saveBtn.classList.toggle('saved', saved);
      saveBtn.textContent = saved ? '★ ' + tide.t('action.saved') : '☆ ' + tide.t('action.save');
    }
    syncSaveBtn();

    let currentArticle = Object.assign({}, summaryItem);
    saveBtn.addEventListener('click', () => {
      toggleSave(currentArticle);
      syncSaveBtn();
    });

    const origBtn = document.createElement('button');
    origBtn.type = 'button';
    origBtn.className = 'reader-action-chip';
    origBtn.dataset.action = 'original';
    origBtn.textContent = tide.t('action.openOriginal') + ' ↗';
    origBtn.addEventListener('click', () => {
      openExternal(SSPAI.articleUrl(id, currentArticle.slug, currentArticle.member && !currentArticle.free));
    });

    actionsBar.append(fontGroup, saveBtn, origBtn);

    const scroller = document.createElement('div');
    scroller.className = 'overlay-scroll';

    const heroWrap = document.createElement('div');
    const articleWrap = document.createElement('article');
    articleWrap.className = 'reader-article';

    const commentsSection = document.createElement('section');
    commentsSection.className = 'comments-section';
    const cHead = document.createElement('div');
    cHead.className = 'comments-header';
    const cTitle = document.createElement('h2');
    cTitle.className = 'comments-title';
    cTitle.textContent = tide.t('reader.comments');
    const cSeg = document.createElement('div');
    cSeg.className = 'comments-seg';
    let commentSort = 'hot';
    const hotBtn = document.createElement('button');
    hotBtn.type = 'button';
    hotBtn.className = 'active';
    hotBtn.textContent = tide.t('reader.commentsHot');
    const newBtn = document.createElement('button');
    newBtn.type = 'button';
    newBtn.textContent = tide.t('reader.commentsNew');
    hotBtn.addEventListener('click', () => {
      if (commentSort === 'hot') return;
      commentSort = 'hot';
      hotBtn.classList.add('active');
      newBtn.classList.remove('active');
      loadComments();
    });
    newBtn.addEventListener('click', () => {
      if (commentSort === 'new') return;
      commentSort = 'new';
      newBtn.classList.add('active');
      hotBtn.classList.remove('active');
      loadComments();
    });
    cSeg.append(hotBtn, newBtn);
    cHead.append(cTitle, cSeg);
    const cList = document.createElement('div');
    commentsSection.append(cHead, cList);

    scroller.append(heroWrap, articleWrap, commentsSection);
    page.append(header, actionsBar, scroller);

    // Record reading history immediately on open
    recordHistory(currentArticle);

    function renderArticle(detail) {
      const merged = Object.assign({}, summaryItem, detail || {});
      currentArticle = merged;
      if (merged.title) hTitle.textContent = merged.title;

      heroWrap.replaceChildren();
      if (merged.banner) {
        const hero = document.createElement('div');
        hero.className = 'reader-hero';
        const heroImg = makeImg(merged.banner, 'hero', '', merged.title);
        hero.appendChild(heroImg);
        hero.addEventListener('click', () => openLightbox(SSPAI.originalImageUrl(merged.banner), merged.title));
        heroWrap.appendChild(hero);
      }

      articleWrap.replaceChildren();
      const titleEl = document.createElement('h1');
      titleEl.className = 'reader-title';
      titleEl.textContent = merged.title || '';
      articleWrap.appendChild(titleEl);

      const meta = document.createElement('div');
      meta.className = 'reader-meta';
      if (merged.authorAvatar) {
        meta.appendChild(makeImg(merged.authorAvatar, 'avatar', 'reader-avatar', merged.authorName));
      }
      const metaInfo = document.createElement('div');
      metaInfo.className = 'reader-meta-info';
      const aName = document.createElement('div');
      aName.className = 'reader-author-name';
      aName.textContent = merged.authorName || 'SSPAI';
      const subMeta = document.createElement('div');
      subMeta.className = 'reader-sub-meta';
      const parts = [];
      if ((tide.locale || '').startsWith('zh') && merged.dateLabel) parts.push(merged.dateLabel);
      else if (merged.releasedAt) parts.push(formatRelativeTime(merged.releasedAt));
      else if (merged.dateLabel) parts.push(merged.dateLabel);
      if (merged.likeCount > 0) parts.push(formatLikes(merged.likeCount));
      if (merged.commentCount > 0) parts.push(formatComments(merged.commentCount));
      subMeta.textContent = parts.join(' · ');
      metaInfo.append(aName, subMeta);
      meta.appendChild(metaInfo);

      if (merged.paywalled || merged.free === false) {
        const pill = document.createElement('span');
        pill.className = 'inline-pill';
        pill.textContent = tide.t('badge.paid');
        meta.appendChild(pill);
      }
      articleWrap.appendChild(meta);

      if (Array.isArray(merged.tags) && merged.tags.length) {
        const tagsRow = document.createElement('div');
        tagsRow.className = 'reader-tags';
        for (const tg of merged.tags) {
          const chip = document.createElement('span');
          chip.className = 'tag-chip';
          chip.textContent = '#' + tg;
          tagsRow.appendChild(chip);
        }
        articleWrap.appendChild(tagsRow);
      }

      if (merged.paywalled || (merged.free === false && !merged.body)) {
        if (merged.summary) {
          const p = document.createElement('p');
          p.className = 'reader-body size-' + state.fontSize;
          p.textContent = merged.summary;
          articleWrap.appendChild(p);
        }
        const pw = document.createElement('div');
        pw.className = 'paywall-card';
        const pt = document.createElement('h3');
        pt.className = 'paywall-title';
        pt.textContent = tide.t('reader.paywallTitle');
        const pd = document.createElement('p');
        pd.className = 'paywall-desc';
        pd.textContent = tide.t('reader.paywallDesc');
        const pb = document.createElement('button');
        pb.type = 'button';
        pb.className = 'btn btn-primary';
        pb.textContent = tide.t('action.openSspai');
        pb.addEventListener('click', () => {
          openExternal(SSPAI.articleUrl(id, merged.slug, true));
        });
        pw.append(pt, pd, pb);
        articleWrap.appendChild(pw);
        return;
      }

      if (merged.body) {
        const bodyEl = document.createElement('div');
        bodyEl.className = 'reader-body size-' + state.fontSize;
        const frag = SSPAI.renderSanitizedBody(merged.body, {
          articleUrl: SSPAI.articleUrl(id, merged.slug, false),
          videoLabel: tide.t('action.openVideo'),
          imgFailLabel: tide.t('reader.imageFail'),
          oldTideLabel: tide.t('reader.oldTideImage')
        });
        bodyEl.appendChild(frag);
        bodyEl.addEventListener('click', ev => {
          const target = ev.target;
          if (!target) return;
          if (target.tagName === 'IMG' && target.classList.contains('article-img')) {
            openLightbox(target.dataset.full || target.src, target.dataset.caption || '');
            return;
          }
          const ext = target.closest('[data-external]');
          if (ext) {
            ev.preventDefault();
            openExternal(ext.dataset.external);
          }
        });
        articleWrap.appendChild(bodyEl);
      } else {
        const emp = document.createElement('p');
        emp.className = 'state-desc';
        emp.textContent = tide.t('reader.bodyEmpty');
        articleWrap.appendChild(emp);
      }
    }

    function renderArticleLoading() {
      articleWrap.replaceChildren();
      const t = document.createElement('h1');
      t.className = 'reader-title';
      t.textContent = summaryItem.title || '';
      articleWrap.appendChild(t);
      for (let i = 0; i < 4; i++) {
        const l = document.createElement('div');
        l.className = 'ghost ghost-block ghost-line' + (i === 3 ? ' short' : '');
        l.style.marginBottom = '12px';
        articleWrap.appendChild(l);
      }
    }

    async function loadDetail() {
      renderArticleLoading();
      try {
        await tide.cache.show(
          'detail:' + id,
          () => SSPAI.getArticle(id),
          (detail, info) => {
            if (!page.isConnected) return;
            if (info && info.error) {
              articleWrap.replaceChildren(
                makeStateBox('!', tide.t('error.title'), formatError(info.error), tide.t('action.retry'), loadDetail)
              );
              return;
            }
            if (detail) {
              renderArticle(detail);
              syncSaveBtn();
            }
          },
          { fresh: 120_000 }
        );
      } catch (err) {
        if (!page.isConnected) return;
        articleWrap.replaceChildren(
          makeStateBox('!', tide.t('error.title'), formatError(err), tide.t('action.retry'), loadDetail)
        );
      }
    }

    function renderComments(items, err) {
      cList.replaceChildren();
      if (err) {
        cList.appendChild(makeStateBox('!', tide.t('reader.commentsError'), formatError(err), tide.t('action.retry'), loadComments));
        return;
      }
      if (!items.length) {
        const empty = document.createElement('p');
        empty.className = 'state-desc';
        empty.style.padding = '16px 0';
        empty.textContent = tide.t('reader.commentsEmpty');
        cList.appendChild(empty);
        return;
      }
      for (const c of items) {
        const itemEl = document.createElement('div');
        itemEl.className = 'comment-item';

        const head = document.createElement('div');
        head.className = 'comment-head';
        if (c.userAvatar) {
          head.appendChild(makeImg(c.userAvatar, 'avatar', 'comment-avatar', c.userName));
        }
        const u = document.createElement('span');
        u.className = 'comment-user';
        u.textContent = c.userName;
        head.appendChild(u);
        if (c.isAuthor) {
          const ap = document.createElement('span');
          ap.className = 'inline-pill accent';
          ap.textContent = tide.t('badge.author');
          head.appendChild(ap);
        }
        const tm = document.createElement('span');
        tm.className = 'comment-time';
        tm.textContent = formatRelativeTime(c.createdAt);
        head.appendChild(tm);
        itemEl.appendChild(head);

        const body = document.createElement('p');
        body.className = 'comment-text';
        body.textContent = c.text;
        itemEl.appendChild(body);

        if (c.likes > 0 || c.replies.length > 0) {
          const foot = document.createElement('div');
          foot.className = 'comment-foot';
          const fParts = [];
          if (c.likes > 0) fParts.push(formatLikes(c.likes));
          if (c.replies.length > 0) fParts.push(tide.t('reader.replyCount', { n: c.replies.length }));
          foot.textContent = fParts.join(' · ');
          itemEl.appendChild(foot);
        }

        if (c.replies.length > 0) {
          const rList = document.createElement('div');
          rList.className = 'reply-list';
          for (const r of c.replies) {
            const rEl = document.createElement('div');
            rEl.className = 'reply-item';
            const ra = document.createElement('span');
            ra.className = 'reply-author';
            ra.textContent = r.userName;
            rEl.appendChild(ra);
            if (r.replyTo) {
              const to = document.createElement('span');
              to.className = 'reply-meta';
              to.textContent = tide.t('meta.replyTo', { name: r.replyTo });
              rEl.appendChild(to);
            }
            const rt = document.createElement('span');
            rt.textContent = ((tide.locale || '').startsWith('zh') ? '：' : ': ') + r.text;
            rEl.appendChild(rt);
            rList.appendChild(rEl);
          }
          itemEl.appendChild(rList);
        }

        cList.appendChild(itemEl);
      }
    }

    async function loadComments() {
      cList.replaceChildren();
      const sk = document.createElement('div');
      sk.className = 'ghost ghost-block ghost-line';
      sk.style.margin = '12px 0';
      cList.appendChild(sk);
      try {
        const res = await SSPAI.getComments(id, commentSort, 0);
        if (!page.isConnected) return;
        cTitle.textContent = tide.t('reader.comments') + (res.total > 0 ? ' (' + res.total + ')' : '');
        renderComments(res.items, null);
      } catch (err) {
        if (!page.isConnected) return;
        renderComments([], err);
      }
    }

    pushOverlay('reader', page);
    loadDetail();
    loadComments();
  }

  // Resume refresh
  if (typeof tide !== 'undefined' && tide.app) {
    tide.app.onresume = info => {
      const away = info && typeof info.away === 'number' ? info.away : 0;
      if (away > RESUME_REFRESH_MS) {
        if (state.tab === 'home' && state.overlayStack.length === 0) {
          loadHomeFeed(state.homeFeed, { quiet: true });
        } else if (state.tab === 'channels' && state.overlayStack.length === 0) {
          loadChannelFeed(state.channelId, { quiet: true });
        }
      }
    };
  }

  // Boot
  function init() {
    document.documentElement.lang = tide.locale || 'zh-Hans';
    document.title = tide.t('name');
    $lbZoom.setAttribute('aria-label', tide.t('action.zoom'));
    $lbClose.setAttribute('aria-label', tide.t('action.close'));
    syncThemeMeta();
    if (window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (mq.addEventListener) mq.addEventListener('change', syncThemeMeta);
    }

    panes.home = buildHomePane();
    panes.channels = buildChannelsPane();
    panes.saved = buildSavedPane();
    panes.history = buildHistoryPane();
    $tabs.append(panes.home, panes.channels, panes.saved, panes.history);
    buildTabBar();
    renderSavedPane();
    renderHistoryPane();

    // Seed initial history state for clean back popping
    history.replaceState({ depth: 0 }, '');

    loadHomeFeed('home');
  }

  init();
})();
