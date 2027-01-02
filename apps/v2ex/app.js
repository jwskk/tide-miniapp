/* V2EX Tide Mini App — UI, navigation stack, cache, storage */
(function () {
  'use strict';

  const STORAGE_BOOKMARKS = 'v2ex.bookmarks.v1';
  const STORAGE_HISTORY = 'v2ex.history.v1';
  const MAX_HISTORY = 200;
  const RESUME_REFRESH_MS = 3 * 60 * 1000;
  const FEED_FRESH_MS = 45 * 1000;
  const NODES_FRESH_MS = 24 * 60 * 60 * 1000;
  const DETAIL_FRESH_MS = 60 * 1000;

  const appRoot = document.getElementById('app');
  const modalRoot = document.getElementById('modal-root');
  const lightboxRoot = document.getElementById('lightbox');
  const toastEl = document.getElementById('toast');

  const state = {
    activeTab: 'home',
    homeFeed: 'hot',
    savedMode: 'bookmarks',
    searchQuery: '',
    searchSort: 'created',
    searchSubmitted: '',
    searchRemote: { items: [], total: 0, from: 0, hasMore: false, loading: false, error: null },
    nodeFilter: '',
    nodes: [],
    nodeMap: {},
    nodesLoaded: false,
    loadedTopics: new Map(), // id -> summary item
    bookmarks: [],
    history: [],
    stack: [], // pushed views: { type: 'node' | 'topic', ... }
    toastTimer: 0,
    confirmCancelFocus: null,
  };

  /* Apply Tide locale */
  if (typeof tide !== 'undefined' && tide.locale) {
    document.documentElement.lang = tide.locale;
  }

  /* Helpers */
  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = String(v);
        else if (k === 'hidden') node.hidden = Boolean(v);
        else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
        else if (k === 'dataset' && typeof v === 'object') {
          for (const [dk, dv] of Object.entries(v)) {
            if (dv !== undefined && dv !== null) node.dataset[dk] = String(dv);
          }
        } else {
          node.setAttribute(k, v === true ? '' : String(v));
        }
      }
    }
    if (children) {
      for (const child of Array.isArray(children) ? children : [children]) {
        if (child === undefined || child === null || child === false) continue;
        node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
      }
    }
    return node;
  }

  function svgEl(tag, attrs) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    }
    return node;
  }

  function icon(name) {
    const svg = svgEl('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.9', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
    const shapes = {
      home: [['path', { d: 'M3 10.5L12 3l9 7.5' }], ['path', { d: 'M5 9.5V20a1 1 0 001 1h12a1 1 0 001-1V9.5' }]],
      nodes: [['rect', { x: 3, y: 3, width: 7, height: 7, rx: 1.5 }], ['rect', { x: 14, y: 3, width: 7, height: 7, rx: 1.5 }], ['rect', { x: 3, y: 14, width: 7, height: 7, rx: 1.5 }], ['rect', { x: 14, y: 14, width: 7, height: 7, rx: 1.5 }]],
      search: [['circle', { cx: 11, cy: 11, r: 7 }], ['path', { d: 'M20 20l-4.2-4.2' }]],
      saved: [['path', { d: 'M6 4a1 1 0 011-1h10a1 1 0 011 1v17l-6-3.8L6 21V4z' }]],
      savedFilled: [['path', { d: 'M6 4a1 1 0 011-1h10a1 1 0 011 1v17l-6-3.8L6 21V4z', fill: 'currentColor' }]],
      back: [['path', { d: 'M15 5l-7 7 7 7' }]],
      refresh: [['path', { d: 'M20 11a8 8 0 10-2.3 5.7' }], ['path', { d: 'M20 4v7h-7' }]],
      external: [['path', { d: 'M14 4h6v6' }], ['path', { d: 'M10 14L20 4' }], ['path', { d: 'M20 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1h5' }]],
      trash: [['path', { d: 'M4 7h16' }], ['path', { d: 'M9 7V5a1 1 0 011-1h4a1 1 0 011 1v2' }], ['path', { d: 'M6 7l1 13a1 1 0 001 1h8a1 1 0 001-1l1-13' }]],
      close: [['path', { d: 'M6 6l12 12' }], ['path', { d: 'M18 6L6 18' }]],
      reply: [['path', { d: 'M21 11.5a8.5 8.5 0 01-12.6 7.5L3 20l1.2-5.1A8.5 8.5 0 1121 11.5z' }]],
    };
    for (const [tag, attrs] of shapes[name] || []) svg.appendChild(svgEl(tag, attrs));
    return svg;
  }

  function showToast(msg) {
    if (!msg) return;
    clearTimeout(state.toastTimer);
    toastEl.textContent = msg;
    toastEl.hidden = false;
    state.toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2200);
  }

  function openOriginal(url) {
    if (!url) return;
    try {
      if (typeof tide.openPage !== 'function' || tide.version < 7) {
        tide.openURL(url).catch(() => showToast(tide.t('error.open')));
        return;
      }
      tide.openPage(url).catch(err => {
        if (err && err.code === 'limit') return;
        showToast(tide.t('error.open'));
      });
    } catch (_) {
      showToast(tide.t('error.open'));
    }
  }

  function formatTime(unixSec, fallbackText) {
    if (unixSec && unixSec > 0) {
      const diff = Math.max(0, Math.floor(Date.now() / 1000) - unixSec);
      if (diff < 60) return tide.t('time.now');
      if (diff < 3600) return tide.t('time.minutes', { n: Math.floor(diff / 60) });
      if (diff < 86400) return tide.t('time.hours', { n: Math.floor(diff / 3600) });
      const days = Math.floor(diff / 86400);
      if (days < 30) return tide.t('time.days', { n: days });
      try {
        return new Date(unixSec * 1000).toLocaleDateString(tide.locale || 'zh-Hans');
      } catch (_) {
        return tide.t('time.days', { n: days });
      }
    }
    return fallbackText || '';
  }

  function friendlyError(err) {
    const code = err && err.code;
    if (code === 'verification') return tide.t('error.verification');
    if (code === 'network') return tide.t('error.network');
    if (code === 'timeout') return tide.t('error.timeout');
    if (code === 'rate') return tide.t('error.rate');
    if (code === 'missing') return tide.t('error.missing');
    if (code === 'forbidden') return tide.t('error.forbidden');
    if (code === 'denied') return tide.t('error.denied');
    if (code === 'too_large') return tide.t('error.large');
    if (code === 'changed') return tide.t('error.changed');
    if (code === 'http') return tide.t('error.http', { code: (err && err.status) || '' });
    return tide.t('error.other');
  }

  /* Local Storage: Bookmarks & History */
  function loadStorageArray(key) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(it => it && it.id && it.title) : [];
    } catch (_) {
      return [];
    }
  }

  function saveStorageArray(key, arr) {
    try {
      localStorage.setItem(key, JSON.stringify(arr));
    } catch (_) {}
  }

  function summarizeTopic(item, extra) {
    return Object.assign(
      {
        id: String(item.id),
        title: String(item.title || ''),
        url: item.url || Site.topicUrl(item.id),
        nodeName: String(item.nodeName || ''),
        nodeTitle: String(item.nodeTitle || item.nodeName || ''),
        author: String(item.author || ''),
        avatar: String(item.avatar || ''),
        replies: Number(item.repliesCount !== undefined ? item.repliesCount : (item.replies || 0)),
        created: Number(item.created || 0),
        timeText: String(item.timeText || ''),
        savedAt: Date.now(),
      },
      extra || {}
    );
  }

  function isBookmarked(id) {
    const sid = String(id);
    return state.bookmarks.some(b => b.id === sid);
  }

  function toggleBookmark(item) {
    const sid = String(item.id);
    const idx = state.bookmarks.findIndex(b => b.id === sid);
    if (idx >= 0) {
      state.bookmarks.splice(idx, 1);
      saveStorageArray(STORAGE_BOOKMARKS, state.bookmarks);
      showToast(tide.t('topic.removed'));
      return false;
    }
    state.bookmarks.unshift(summarizeTopic(item, { savedAt: Date.now() }));
    saveStorageArray(STORAGE_BOOKMARKS, state.bookmarks);
    showToast(tide.t('topic.saved'));
    return true;
  }

  function deleteBookmark(id) {
    const sid = String(id);
    state.bookmarks = state.bookmarks.filter(b => b.id !== sid);
    saveStorageArray(STORAGE_BOOKMARKS, state.bookmarks);
    showToast(tide.t('saved.deleted'));
    refreshSavedView();
  }

  function recordHistory(item) {
    if (!item || !item.id || !item.title) return;
    const sid = String(item.id);
    state.history = state.history.filter(h => h.id !== sid);
    state.history.unshift(summarizeTopic(item, { viewedAt: Date.now() }));
    if (state.history.length > MAX_HISTORY) state.history.length = MAX_HISTORY;
    saveStorageArray(STORAGE_HISTORY, state.history);
  }

  function deleteHistoryItem(id) {
    const sid = String(id);
    state.history = state.history.filter(h => h.id !== sid);
    saveStorageArray(STORAGE_HISTORY, state.history);
    showToast(tide.t('saved.deleted'));
    refreshSavedView();
  }

  function rememberTopics(items) {
    if (!Array.isArray(items)) return;
    for (const it of items) {
      if (it && it.id && it.title) {
        state.loadedTopics.set(String(it.id), it);
      }
    }
  }

  /* Custom Accessible Two-Step Confirmation Modal */
  function closeModal() {
    modalRoot.hidden = true;
    modalRoot.textContent = '';
    const prev = state.confirmCancelFocus;
    state.confirmCancelFocus = null;
    if (prev && typeof prev.focus === 'function') {
      try { prev.focus(); } catch (_) {}
    }
  }

  function openConfirmModal(opts) {
    state.confirmCancelFocus = document.activeElement;
    modalRoot.textContent = '';
    const cancelBtn = el('button', {
      type: 'button',
      class: 'secondary-btn',
      dataset: { act: 'modal-cancel' },
      text: tide.t('confirm.cancel'),
      onclick: closeModal,
    });
    const confirmBtn = el('button', {
      type: 'button',
      class: 'danger-btn',
      dataset: { act: 'modal-confirm' },
      text: tide.t('confirm.confirm'),
      onclick: () => {
        closeModal();
        if (typeof opts.onConfirm === 'function') opts.onConfirm();
      },
    });
    const card = el(
      'div',
      {
        class: 'modal-card',
        role: 'alertdialog',
        'aria-modal': 'true',
        'aria-labelledby': 'confirm-title',
        'aria-describedby': 'confirm-desc',
        onclick: ev => ev.stopPropagation(),
      },
      [
        el('h2', { id: 'confirm-title', class: 'modal-title', text: opts.title }),
        el('p', { id: 'confirm-desc', class: 'modal-desc', text: opts.desc }),
        el('div', { class: 'modal-actions' }, [cancelBtn, confirmBtn]),
      ]
    );
    modalRoot.appendChild(card);
    modalRoot.hidden = false;
    setTimeout(() => cancelBtn.focus(), 20);
  }

  modalRoot.addEventListener('click', closeModal);

  /* Image Lightbox */
  function closeLightbox() {
    lightboxRoot.hidden = true;
    lightboxRoot.textContent = '';
  }

  function openLightbox(src) {
    if (!src) return;
    lightboxRoot.textContent = '';
    const closeBtn = el('button', {
      type: 'button',
      class: 'lightbox-btn',
      text: tide.t('topic.closeImage'),
      onclick: closeLightbox,
    });
    const openBtn = el('button', {
      type: 'button',
      class: 'lightbox-btn',
      text: tide.t('topic.openImageSite'),
      onclick: () => openOriginal(src),
    });
    const img = el('img', { src, alt: '' });
    lightboxRoot.appendChild(el('div', { class: 'lightbox-bar' }, [closeBtn, openBtn]));
    lightboxRoot.appendChild(el('div', { class: 'lightbox-stage', onclick: closeLightbox }, [img]));
    lightboxRoot.hidden = false;
  }

  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape') {
      if (!lightboxRoot.hidden) closeLightbox();
      else if (!modalRoot.hidden) closeModal();
    }
  });

  /* Reusable UI Builders */
  function countLabel(n) {
    return n === 1 ? tide.t('saved.countOne') : tide.t('saved.count', { n });
  }

  function repliesLabel(n) {
    return n === 1 ? tide.t('topic.replyOne') : tide.t('topic.replies', { n });
  }

  function avatarEl(url, username, sizeClass) {
    const initial = (username || '?').trim().charAt(0) || '?';
    const wrap = el('div', { class: 'avatar-wrap' + (sizeClass ? ' ' + sizeClass : '') }, [
      el('span', { 'aria-hidden': 'true', text: initial }),
    ]);
    if (url) {
      const img = el('img', { src: url, alt: username || '', decoding: 'async' });
      img.addEventListener('load', () => img.classList.add('loaded'));
      img.addEventListener('error', () => img.remove());
      wrap.appendChild(img);
    }
    return wrap;
  }

  function skeletonList(count) {
    const box = el('div', { class: 'list' });
    for (let i = 0; i < (count || 6); i++) {
      box.appendChild(
        el('div', { class: 'card ghost' }, [
          el('div', { class: 'card-main' }, [
            el('div', { class: 'ghost-dot' }),
            el('div', { class: 'card-body' }, [
              el('div', { class: 'ghost-line w90' }),
              el('div', { class: 'ghost-line w60' }),
              el('div', { class: 'ghost-line w40' }),
            ]),
          ]),
        ])
      );
    }
    return box;
  }

  function skeletonDetail() {
    return el('div', {}, [
      el('div', { class: 'article ghost' }, [
        el('div', { class: 'article-meta-top' }, [
          el('div', { class: 'ghost-dot' }),
          el('div', { class: 'card-body' }, [
            el('div', { class: 'ghost-line w40' }),
          ]),
        ]),
        el('div', { class: 'ghost-line w90' }),
        el('div', { class: 'ghost-line w75' }),
        el('div', { class: 'ghost-line w90' }),
        el('div', { class: 'ghost-line w60' }),
      ]),
    ]);
  }

  function stateBox(title, desc, actions) {
    return el('div', { class: 'state-box' }, [
      el('h3', { class: 'state-title', text: title }),
      desc ? el('p', { class: 'state-desc', text: desc }) : null,
      actions && actions.length ? el('div', { class: 'state-actions' }, actions) : null,
    ]);
  }

  function topicCard(item, opts) {
    const showDelete = opts && opts.onDelete;
    const metaParts = [];
    if (item.nodeTitle) metaParts.push(el('span', { class: 'node-chip', text: item.nodeTitle }));
    if (item.author) metaParts.push(el('span', { class: 'author-name', text: item.author }));
    const timeLabel = formatTime(item.created, item.timeText);
    if (timeLabel) metaParts.push(el('span', { text: timeLabel }));
    if (item.viewsText) metaParts.push(el('span', { text: tide.t('topic.views', { n: item.viewsText }) }));

    const mainBtn = el(
      'button',
      {
        type: 'button',
        class: 'card-main topic-card',
        dataset: { topicId: item.id },
        onclick: () => pushTopic(item),
      },
      [
        avatarEl(item.avatar, item.author),
        el('div', { class: 'card-body' }, [
          el('h3', { class: 'card-title', text: item.title }),
          opts && opts.showExcerpt && item.excerpt ? el('p', { class: 'card-excerpt', text: item.excerpt }) : null,
          el('div', { class: 'card-meta' }, metaParts),
        ]),
        item.replies > 0 ? el('span', { class: 'reply-count', text: String(item.replies) }) : null,
      ]
    );

    const children = [mainBtn];
    if (showDelete) {
      children.push(
        el(
          'button',
          {
            type: 'button',
            class: 'card-delete-btn',
            'aria-label': tide.t('saved.deleteItem'),
            dataset: { act: 'delete-item', topicId: item.id },
            onclick: ev => {
              ev.stopPropagation();
              opts.onDelete(item.id);
            },
          },
          [icon('trash')]
        )
      );
    }

    return el('article', { class: 'card' }, children);
  }

  /* Navigation & History */
  function isTopView(name) {
    return state.stack.length === 0 && state.activeTab === name;
  }

  function syncBodyTabbar() {
    tabbarEl.hidden = state.stack.length > 0;
    for (const btn of tabbarEl.querySelectorAll('.tab-btn')) {
      btn.classList.toggle('active', btn.dataset.tab === state.activeTab);
    }
  }

  function pushStackEntry(entry) {
    state.stack.push(entry);
    try {
      history.pushState({ depth: state.stack.length }, '');
    } catch (_) {}
    renderStackTop(true);
    syncBodyTabbar();
  }

  function popView() {
    if (state.stack.length === 0) return;
    if (history.state && history.state.depth > 0) {
      history.back();
    } else {
      state.stack.pop();
      removeTopStackEl();
      syncBodyTabbar();
    }
  }

  function removeTopStackEl() {
    const views = appRoot.querySelectorAll('.view.pushed');
    if (views.length) views[views.length - 1].remove();
  }

  window.addEventListener('popstate', ev => {
    const targetDepth = (ev.state && ev.state.depth) || 0;
    while (state.stack.length > targetDepth) {
      state.stack.pop();
      removeTopStackEl();
    }
    syncBodyTabbar();
    // Refresh saved view if returning to it so bookmark/history updates show immediately
    if (state.stack.length === 0 && state.activeTab === 'saved') {
      refreshSavedView();
    }
  });

  function switchTab(tab) {
    if (state.activeTab === tab && state.stack.length === 0) {
      // Tap active tab again scrolls to top
      const scroller = rootViews[tab] && rootViews[tab].querySelector('.scroll');
      if (scroller) scroller.scrollTop = 0;
      return;
    }
    state.activeTab = tab;
    for (const [k, v] of Object.entries(rootViews)) {
      v.hidden = k !== tab;
    }
    syncBodyTabbar();
    if (tab === 'home' && !homeBooted) {
      homeBooted = true;
      loadHomeFeed(state.homeFeed, false);
    } else if (tab === 'nodes' && !nodesBooted) {
      nodesBooted = true;
      loadAllNodes(false);
    } else if (tab === 'saved') {
      refreshSavedView();
    } else if (tab === 'search') {
      renderSearchResults();
    }
  }

  /* ===================== ROOT VIEW: HOME ===================== */
  let homeBooted = false;
  const homeScroll = el('div', { class: 'scroll home-scroll' });
  const homeStrip = el('div', { class: 'strip' });
  const homeView = el('section', { class: 'view home-view' }, [
    el('header', { class: 'header no-border' }, [
      el('div', { class: 'brand-mark header-title' }, [
        el('span', { class: 'brand-badge', text: 'V' }),
        el('span', { text: tide.t('name') }),
      ]),
      el('button', {
        type: 'button',
        class: 'icon-btn',
        'aria-label': tide.t('action.refresh'),
        dataset: { act: 'refresh-home' },
        onclick: () => loadHomeFeed(state.homeFeed, true),
      }, [icon('refresh')]),
    ]),
    homeStrip,
    homeScroll,
  ]);

  function renderHomeStrip() {
    homeStrip.textContent = '';
    for (const feed of Site.HOME_FEEDS) {
      homeStrip.appendChild(
        el('button', {
          type: 'button',
          class: 'pill' + (state.homeFeed === feed.id ? ' active' : ''),
          dataset: { feed: feed.id },
          text: tide.t(feed.labelKey),
          onclick: () => {
            if (state.homeFeed === feed.id) return;
            state.homeFeed = feed.id;
            renderHomeStrip();
            homeScroll.scrollTop = 0;
            loadHomeFeed(feed.id, false);
          },
        })
      );
    }
  }

  function fetchFeedById(feedId) {
    const def = Site.HOME_FEEDS.find(f => f.id === feedId) || Site.HOME_FEEDS[0];
    if (def.id === 'hot') return Site.hotTopics();
    if (def.id === 'latest') return Site.latestTopics();
    if (def.type === 'tab') return Site.tabTopics(def.id);
    return Site.nodeTopics(def.id, 1, tide.t(def.labelKey));
  }

  function drawHomeItems(feedId, payload, warningMsg) {
    const items = (payload && payload.items) || [];
    rememberTopics(items);
    homeScroll.textContent = '';
    if (warningMsg) {
      homeScroll.appendChild(el('div', { class: 'banner-warn', text: warningMsg }));
    }
    if (!items.length) {
      homeScroll.appendChild(
        stateBox(tide.t('state.empty'), tide.t('state.emptyTip'), [
          el('button', { type: 'button', class: 'secondary-btn', text: tide.t('action.retry'), onclick: () => loadHomeFeed(feedId, true) }),
          el('button', { type: 'button', class: 'primary-btn', text: tide.t('topic.openSite'), onclick: () => openOriginal(Site.BASE) }),
        ])
      );
      return;
    }
    const listEl = el('div', { class: 'list home-list' });
    for (const it of items) listEl.appendChild(topicCard(it));
    homeScroll.appendChild(listEl);

    const def = Site.HOME_FEEDS.find(f => f.id === feedId);
    if (def && def.type === 'node') {
      homeScroll.appendChild(
        el('div', { class: 'load-more-wrap' }, [
          el('button', {
            type: 'button',
            class: 'secondary-btn',
            text: tide.t('nodes.all') + ' · ' + tide.t(def.labelKey),
            onclick: () => pushNode(def.id, tide.t(def.labelKey)),
          }),
        ])
      );
    }
  }

  async function loadHomeFeed(feedId, force) {
    const cacheKey = 'feed:' + feedId;
    if (force) {
      try { await tide.cache.delete(cacheKey); } catch (_) {}
    }
    homeScroll.textContent = '';
    homeScroll.appendChild(skeletonList(7));

    try {
      await tide.cache.show(
        cacheKey,
        () => fetchFeedById(feedId),
        (data, info) => {
          if (state.homeFeed !== feedId) return;
          const prevY = homeScroll.scrollTop;
          if (info && info.error) {
            drawHomeItems(feedId, data, tide.t('state.cache'));
          } else {
            drawHomeItems(feedId, data, null);
          }
          if (info && !info.cached) {
            homeScroll.scrollTop = prevY;
            if (force) showToast(tide.t('state.refreshed'));
          }
        },
        { fresh: force ? 0 : FEED_FRESH_MS }
      );
    } catch (err) {
      if (state.homeFeed !== feedId) return;
      homeScroll.textContent = '';
      homeScroll.appendChild(
        stateBox(tide.t('error.title'), friendlyError(err), [
          el('button', { type: 'button', class: 'primary-btn', text: tide.t('action.retry'), onclick: () => loadHomeFeed(feedId, true) }),
          el('button', { type: 'button', class: 'secondary-btn', text: tide.t('topic.openSite'), onclick: () => openOriginal(Site.BASE) }),
        ])
      );
    }
  }

  /* ===================== ROOT VIEW: NODES ===================== */
  let nodesBooted = false;
  const nodesScroll = el('div', { class: 'scroll nodes-scroll' });
  const nodeFilterInput = el('input', {
    type: 'search',
    placeholder: tide.t('nodes.filter'),
    'aria-label': tide.t('nodes.filter'),
    dataset: { role: 'node-filter' },
    oninput: ev => {
      state.nodeFilter = ev.target.value;
      nodeFilterClear.hidden = !state.nodeFilter;
      renderNodesDirectory();
    },
  });
  const nodeFilterClear = el('button', {
    type: 'button',
    class: 'search-clear',
    hidden: true,
    'aria-label': tide.t('search.clear'),
    onclick: () => {
      state.nodeFilter = '';
      nodeFilterInput.value = '';
      nodeFilterClear.hidden = true;
      renderNodesDirectory();
    },
  }, [icon('close')]);

  const nodesView = el('section', { class: 'view nodes-view', hidden: true }, [
    el('header', { class: 'header no-border' }, [
      el('h1', { class: 'header-title', text: tide.t('nodes.title') }),
      el('button', {
        type: 'button',
        class: 'icon-btn',
        'aria-label': tide.t('action.refresh'),
        onclick: () => loadAllNodes(true),
      }, [icon('refresh')]),
    ]),
    el('div', { class: 'search-bar' }, [
      el('div', { class: 'search-field' }, [icon('search'), nodeFilterInput, nodeFilterClear]),
    ]),
    nodesScroll,
  ]);

  function indexNodes(list) {
    state.nodes = Array.isArray(list) ? list : [];
    const map = {};
    for (const n of state.nodes) {
      if (n && n.id) map[n.id] = n;
    }
    state.nodeMap = map;
    state.nodesLoaded = state.nodes.length > 0;
  }

  function renderNodesDirectory() {
    nodesScroll.textContent = '';
    const q = state.nodeFilter.trim().toLowerCase();

    if (!q) {
      nodesScroll.appendChild(
        el('div', { class: 'section-bar' }, [
          el('h2', { class: 'section-title', text: tide.t('nodes.featured') }),
        ])
      );
      const grid = el('div', { class: 'featured-grid' });
      for (const qn of Site.QUICK_NODES) {
        const match = state.nodes.find(n => n.name === qn.name);
        const title = match ? match.title : qn.title;
        grid.appendChild(
          el('button', {
            type: 'button',
            class: 'node-pill-card',
            dataset: { nodeName: qn.name },
            onclick: () => pushNode(qn.name, title),
          }, [
            el('span', { class: 'node-pill-title', text: title }),
            el('span', { class: 'node-pill-slug', text: qn.name }),
          ])
        );
      }
      nodesScroll.appendChild(grid);
    }

    const filtered = q
      ? state.nodes.filter(n =>
          n.name.toLowerCase().includes(q) ||
          n.title.toLowerCase().includes(q) ||
          (n.alt && n.alt.toLowerCase().includes(q))
        )
      : state.nodes;

    nodesScroll.appendChild(
      el('div', { class: 'section-bar' }, [
        el('h2', { class: 'section-title', text: tide.t('nodes.all') }),
        el('span', { class: 'section-count', text: tide.t('nodes.count', { n: filtered.length }) }),
      ])
    );

    if (!filtered.length) {
      nodesScroll.appendChild(
        stateBox(tide.t('nodes.empty'), tide.t('nodes.emptyTip'), [
          el('button', {
            type: 'button',
            class: 'secondary-btn',
            text: tide.t('nodes.clearFilter'),
            onclick: () => {
              state.nodeFilter = '';
              nodeFilterInput.value = '';
              nodeFilterClear.hidden = true;
              renderNodesDirectory();
            },
          }),
        ])
      );
      return;
    }

    const displayLimit = q ? 120 : 100;
    const slice = filtered.slice(0, displayLimit);
    const listBox = el('div', { class: 'node-list' });
    for (const n of slice) {
      listBox.appendChild(
        el('button', {
          type: 'button',
          class: 'node-row',
          dataset: { nodeName: n.name },
          onclick: () => pushNode(n.name, n.title),
        }, [
          avatarEl(n.avatar, n.name, 'sm'),
          el('div', { class: 'node-row-info' }, [
            el('div', { class: 'node-row-title', text: n.title }),
            el('div', { class: 'node-row-sub', text: n.name + (n.alt && n.alt !== n.title ? ' · ' + n.alt : '') }),
          ]),
          el('span', { class: 'node-row-count', text: tide.t('nodes.topicsCount', { n: n.topics }) }),
        ])
      );
    }
    nodesScroll.appendChild(listBox);

    if (filtered.length > displayLimit) {
      nodesScroll.appendChild(el('p', { class: 'hint-note', text: tide.t('nodes.filter') }));
    }
  }

  async function loadAllNodes(force) {
    const cacheKey = 'nodes:all:v1';
    if (force) {
      try { await tide.cache.delete(cacheKey); } catch (_) {}
    }
    if (!state.nodesLoaded) {
      nodesScroll.textContent = '';
      nodesScroll.appendChild(skeletonList(6));
    }
    try {
      await tide.cache.show(
        cacheKey,
        () => Site.allNodes(),
        (list, info) => {
          indexNodes(list);
          if (state.activeTab === 'nodes' && state.stack.length === 0) {
            const y = nodesScroll.scrollTop;
            renderNodesDirectory();
            if (info && !info.cached) nodesScroll.scrollTop = y;
          }
          if (info && info.error) showToast(tide.t('state.cache'));
        },
        { fresh: force ? 0 : NODES_FRESH_MS }
      );
    } catch (err) {
      if (!state.nodesLoaded) {
        nodesScroll.textContent = '';
        nodesScroll.appendChild(
          stateBox(tide.t('error.title'), friendlyError(err), [
            el('button', { type: 'button', class: 'primary-btn', text: tide.t('action.retry'), onclick: () => loadAllNodes(true) }),
          ])
        );
      } else {
        showToast(friendlyError(err));
      }
    }
  }

  /* ===================== ROOT VIEW: SEARCH ===================== */
  const searchScroll = el('div', { class: 'scroll search-scroll' });
  const searchInput = el('input', {
    type: 'search',
    placeholder: tide.t('search.placeholder'),
    'aria-label': tide.t('search.placeholder'),
    dataset: { role: 'global-search' },
    oninput: ev => {
      state.searchQuery = ev.target.value;
      searchClearBtn.hidden = !state.searchQuery;
      renderSearchResults();
    },
    onkeydown: ev => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        runRemoteSearch(0, false);
      }
    },
  });
  const searchClearBtn = el('button', {
    type: 'button',
    class: 'search-clear',
    hidden: true,
    'aria-label': tide.t('search.clear'),
    onclick: () => {
      state.searchQuery = '';
      state.searchSubmitted = '';
      state.searchRemote = { items: [], total: 0, from: 0, hasMore: false, loading: false, error: null };
      searchInput.value = '';
      searchClearBtn.hidden = true;
      renderSearchResults();
    },
  }, [icon('close')]);

  const searchView = el('section', { class: 'view search-view', hidden: true }, [
    el('header', { class: 'header no-border' }, [
      el('h1', { class: 'header-title', text: tide.t('search.title') }),
    ]),
    el('div', { class: 'search-bar' }, [
      el('div', { class: 'search-field' }, [icon('search'), searchInput, searchClearBtn]),
      el('button', {
        type: 'button',
        class: 'primary-btn',
        dataset: { act: 'run-search' },
        text: tide.t('search.submit'),
        onclick: () => runRemoteSearch(0, false),
      }),
    ]),
    searchScroll,
  ]);

  async function runRemoteSearch(from, append) {
    const q = state.searchQuery.trim();
    if (!q) {
      renderSearchResults();
      return;
    }
    if (!state.nodesLoaded) {
      tide.cache.get('nodes:all:v1').then(res => {
        if (res && res.value) indexNodes(res.value);
      }).catch(() => {});
    }
    state.searchSubmitted = q;
    state.searchRemote.loading = true;
    state.searchRemote.error = null;
    if (!append) {
      state.searchRemote.items = [];
      state.searchRemote.total = 0;
      state.searchRemote.from = 0;
      state.searchRemote.hasMore = false;
    }
    renderSearchResults();

    try {
      const res = await Site.searchTopics(q, {
        from: from || 0,
        size: 20,
        sort: state.searchSort,
        nodeMap: state.nodeMap,
      });
      if (state.searchSubmitted !== q) return;
      state.searchRemote.loading = false;
      state.searchRemote.total = res.total;
      state.searchRemote.from = res.from;
      state.searchRemote.hasMore = res.hasMore;
      state.searchRemote.items = append ? state.searchRemote.items.concat(res.items) : res.items;
      rememberTopics(res.items);
      renderSearchResults();
    } catch (err) {
      if (state.searchSubmitted !== q) return;
      state.searchRemote.loading = false;
      state.searchRemote.error = err;
      renderSearchResults();
    }
  }

  function renderSearchResults() {
    searchScroll.textContent = '';
    const q = state.searchQuery.trim();
    const ql = q.toLowerCase();

    if (!q) {
      searchScroll.appendChild(
        stateBox(tide.t('search.title'), tide.t('search.hint'), [
          el('button', { type: 'button', class: 'secondary-btn', text: tide.t('search.openSov2ex'), onclick: () => openOriginal(Site.SOV2EX) }),
        ])
      );
      return;
    }

    // Matching nodes
    const matchedNodes = state.nodes
      .filter(n => n.name.toLowerCase().includes(ql) || n.title.toLowerCase().includes(ql))
      .slice(0, 6);

    if (matchedNodes.length) {
      searchScroll.appendChild(
        el('div', { class: 'section-bar' }, [
          el('h2', { class: 'section-title', text: tide.t('search.nodesTitle') }),
        ])
      );
      const grid = el('div', { class: 'featured-grid' });
      for (const n of matchedNodes) {
        grid.appendChild(
          el('button', {
            type: 'button',
            class: 'node-pill-card',
            onclick: () => pushNode(n.name, n.title),
          }, [
            el('span', { class: 'node-pill-title', text: n.title }),
            el('span', { class: 'node-pill-slug', text: n.name }),
          ])
        );
      }
      searchScroll.appendChild(grid);
    }

    // Remote Sov2ex section first when user submitted a search
    if (state.searchSubmitted === q) {
      const sortSeg = el('div', { class: 'seg-inline' }, [
        el('button', {
          type: 'button',
          class: 'seg-btn' + (state.searchSort === 'created' ? ' active' : ''),
          text: tide.t('search.sortLatest'),
          onclick: () => {
            if (state.searchSort === 'created') return;
            state.searchSort = 'created';
            runRemoteSearch(0, false);
          },
        }),
        el('button', {
          type: 'button',
          class: 'seg-btn' + (state.searchSort === 'sumup' ? ' active' : ''),
          text: tide.t('search.sortRelevance'),
          onclick: () => {
            if (state.searchSort === 'sumup') return;
            state.searchSort = 'sumup';
            runRemoteSearch(0, false);
          },
        }),
      ]);

      searchScroll.appendChild(
        el('div', { class: 'section-bar' }, [
          el('h2', { class: 'section-title', text: tide.t('search.remoteTitle') }),
          sortSeg,
        ])
      );

      if (state.searchRemote.loading && !state.searchRemote.items.length) {
        searchScroll.appendChild(skeletonList(5));
      } else if (state.searchRemote.error) {
        searchScroll.appendChild(
          stateBox(tide.t('error.title'), friendlyError(state.searchRemote.error), [
            el('button', { type: 'button', class: 'primary-btn', text: tide.t('action.retry'), onclick: () => runRemoteSearch(0, false) }),
            el('button', { type: 'button', class: 'secondary-btn', text: tide.t('search.openV2ex'), onclick: () => openOriginal(Site.searchV2exUrl(q)) }),
          ])
        );
      } else if (!state.searchRemote.items.length) {
        searchScroll.appendChild(
          stateBox(tide.t('search.empty'), tide.t('search.emptyTip'), [
            el('button', { type: 'button', class: 'secondary-btn', text: tide.t('search.openV2ex'), onclick: () => openOriginal(Site.searchV2exUrl(q)) }),
          ])
        );
      } else {
        searchScroll.appendChild(
          el('p', { class: 'hint-note', text: tide.t('search.total', { n: state.searchRemote.total }) })
        );
        const remoteList = el('div', { class: 'list search-remote-list' });
        for (const it of state.searchRemote.items) remoteList.appendChild(topicCard(it, { showExcerpt: true }));
        searchScroll.appendChild(remoteList);

        if (state.searchRemote.hasMore) {
          searchScroll.appendChild(
            el('div', { class: 'load-more-wrap' }, [
              el('button', {
                type: 'button',
                class: 'secondary-btn',
                disabled: state.searchRemote.loading,
                text: state.searchRemote.loading ? tide.t('state.loading') : tide.t('search.loadMore'),
                onclick: () => runRemoteSearch(state.searchRemote.items.length, true),
              }),
            ])
          );
        }
      }
      searchScroll.appendChild(el('p', { class: 'hint-note', text: tide.t('search.remoteNote') }));
    }

    // Local filter across loaded topics
    const localHits = [];
    for (const item of state.loadedTopics.values()) {
      if (
        (item.title && item.title.toLowerCase().includes(ql)) ||
        (item.author && item.author.toLowerCase().includes(ql)) ||
        (item.nodeTitle && item.nodeTitle.toLowerCase().includes(ql)) ||
        (item.nodeName && item.nodeName.toLowerCase().includes(ql))
      ) {
        localHits.push(item);
      }
    }

    if (localHits.length) {
      searchScroll.appendChild(
        el('div', { class: 'section-bar' }, [
          el('h2', { class: 'section-title', text: tide.t('search.localTitle') }),
          el('span', { class: 'section-count', text: countLabel(localHits.length) }),
        ])
      );
      const localList = el('div', { class: 'list' });
      for (const it of localHits.slice(0, state.searchSubmitted === q ? 5 : 15)) localList.appendChild(topicCard(it));
      searchScroll.appendChild(localList);
    }

    // Always offer direct site search links
    searchScroll.appendChild(
      el('div', { class: 'external-actions' }, [
        el('button', {
          type: 'button',
          class: 'secondary-btn',
          text: tide.t('search.openV2ex'),
          onclick: () => openOriginal(Site.searchV2exUrl(q)),
        }),
        el('button', {
          type: 'button',
          class: 'secondary-btn',
          text: tide.t('search.openSov2ex'),
          onclick: () => openOriginal(Site.searchSov2exUrl(q)),
        }),
      ])
    );
  }

  /* ===================== ROOT VIEW: SAVED & HISTORY ===================== */
  const savedScroll = el('div', { class: 'scroll saved-scroll' });
  const savedSegBookmarks = el('button', {
    type: 'button',
    class: 'seg-btn active',
    dataset: { savedTab: 'bookmarks' },
    text: tide.t('saved.bookmarks'),
    onclick: () => {
      state.savedMode = 'bookmarks';
      refreshSavedView();
    },
  });
  const savedSegHistory = el('button', {
    type: 'button',
    class: 'seg-btn',
    dataset: { savedTab: 'history' },
    text: tide.t('saved.history'),
    onclick: () => {
      state.savedMode = 'history';
      refreshSavedView();
    },
  });

  const savedView = el('section', { class: 'view saved-view', hidden: true }, [
    el('header', { class: 'header no-border' }, [
      el('h1', { class: 'header-title', text: tide.t('saved.title') }),
    ]),
    el('div', { class: 'seg' }, [savedSegBookmarks, savedSegHistory]),
    savedScroll,
  ]);

  function refreshSavedView() {
    const isBookmarks = state.savedMode === 'bookmarks';
    savedSegBookmarks.classList.toggle('active', isBookmarks);
    savedSegHistory.classList.toggle('active', !isBookmarks);

    const items = isBookmarks ? state.bookmarks : state.history;
    savedScroll.textContent = '';

    if (!items.length) {
      savedScroll.appendChild(
        stateBox(
          isBookmarks ? tide.t('saved.emptyBookmarks') : tide.t('saved.emptyHistory'),
          isBookmarks ? tide.t('saved.emptyBookmarksTip') : tide.t('saved.emptyHistoryTip'),
          [
            el('button', {
              type: 'button',
              class: 'primary-btn',
              text: tide.t('saved.goHome'),
              onclick: () => switchTab('home'),
            }),
          ]
        )
      );
      savedScroll.appendChild(el('p', { class: 'hint-note', text: tide.t('saved.localTip') }));
      return;
    }

    savedScroll.appendChild(
      el('div', { class: 'saved-toolbar' }, [
        el('span', { class: 'saved-toolbar-text', text: countLabel(items.length) }),
        el('button', {
          type: 'button',
          class: 'link-btn danger',
          dataset: { act: 'clear-all' },
          text: tide.t('saved.clearAll'),
          onclick: () => {
            openConfirmModal({
              title: isBookmarks ? tide.t('confirm.clearBookmarksTitle') : tide.t('confirm.clearHistoryTitle'),
              desc: isBookmarks
                ? tide.t('confirm.clearBookmarksDesc', { n: state.bookmarks.length })
                : tide.t('confirm.clearHistoryDesc', { n: state.history.length }),
              onConfirm: () => {
                if (isBookmarks) {
                  state.bookmarks = [];
                  saveStorageArray(STORAGE_BOOKMARKS, state.bookmarks);
                  showToast(tide.t('saved.clearedBookmarks'));
                } else {
                  state.history = [];
                  saveStorageArray(STORAGE_HISTORY, state.history);
                  showToast(tide.t('saved.clearedHistory'));
                }
                refreshSavedView();
              },
            });
          },
        }),
      ])
    );

    const listEl = el('div', { class: 'list saved-list' });
    for (const item of items) {
      listEl.appendChild(
        topicCard(item, {
          onDelete: id => (isBookmarks ? deleteBookmark(id) : deleteHistoryItem(id)),
        })
      );
    }
    savedScroll.appendChild(listEl);
    savedScroll.appendChild(el('p', { class: 'hint-note', text: tide.t('saved.localTip') }));
  }

  /* ===================== PUSHED VIEW: NODE TOPICS ===================== */
  function pushNode(nodeName, nodeTitle) {
    if (!nodeName) return;
    pushStackEntry({
      type: 'node',
      nodeName,
      nodeTitle: nodeTitle || nodeName,
      items: [],
      page: 1,
      totalPages: 1,
      nodeHeader: '',
      nodeTopicsCount: 0,
      loadingMore: false,
    });
  }

  function renderNodeView(entry, viewEl) {
    const titleEl = el('h1', { class: 'header-title compact', text: entry.nodeTitle || entry.nodeName });
    const scroll = el('div', { class: 'scroll no-tabs node-topics-scroll' });
    const header = el('header', { class: 'header' }, [
      el('button', {
        type: 'button',
        class: 'icon-btn header-back',
        'aria-label': tide.t('action.back'),
        dataset: { act: 'back' },
        onclick: popView,
      }, [icon('back')]),
      titleEl,
      el('button', {
        type: 'button',
        class: 'icon-btn',
        'aria-label': tide.t('topic.openSite'),
        onclick: () => openOriginal(Site.nodeUrl(entry.nodeName)),
      }, [icon('external')]),
    ]);

    viewEl.appendChild(header);
    viewEl.appendChild(scroll);

    function draw(warningMsg) {
      scroll.textContent = '';
      if (warningMsg) scroll.appendChild(el('div', { class: 'banner-warn', text: warningMsg }));
      if (entry.nodeHeader || entry.nodeTopicsCount > 0) {
        scroll.appendChild(
          el('div', { class: 'node-banner' }, [
            entry.nodeHeader ? el('p', { class: 'node-banner-desc', text: entry.nodeHeader }) : null,
            el('div', { class: 'node-banner-meta' }, [
              el('span', { text: '/go/' + entry.nodeName }),
              entry.nodeTopicsCount > 0
                ? el('span', { text: tide.t('nodes.topicsCount', { n: entry.nodeTopicsCount }) })
                : null,
            ]),
          ])
        );
      }

      if (!entry.items.length) {
        scroll.appendChild(
          stateBox(tide.t('state.empty'), tide.t('state.emptyTip'), [
            el('button', { type: 'button', class: 'primary-btn', text: tide.t('action.retry'), onclick: () => loadPage(1, false, true) }),
          ])
        );
        return;
      }

      const listEl = el('div', { class: 'list node-topics-list' });
      for (const it of entry.items) listEl.appendChild(topicCard(it));
      scroll.appendChild(listEl);

      if (entry.page < entry.totalPages) {
        scroll.appendChild(
          el('div', { class: 'load-more-wrap' }, [
            el('button', {
              type: 'button',
              class: 'secondary-btn',
              disabled: entry.loadingMore,
              text: entry.loadingMore
                ? tide.t('state.loading')
                : tide.t('nodes.loadMore') + ' (' + tide.t('nodes.page', { p: entry.page, total: entry.totalPages }) + ')',
              onclick: () => loadPage(entry.page + 1, true, false),
            }),
          ])
        );
      }
    }

    async function loadPage(page, append, force) {
      if (append) {
        entry.loadingMore = true;
        draw(null);
        try {
          const data = await Site.nodeTopics(entry.nodeName, page, entry.nodeTitle);
          if (!viewEl.isConnected) return;
          const seen = new Set(entry.items.map(i => i.id));
          for (const it of data.items) {
            if (!seen.has(it.id)) entry.items.push(it);
          }
          rememberTopics(data.items);
          entry.page = data.page || page;
          entry.totalPages = data.totalPages || entry.totalPages;
          entry.loadingMore = false;
          draw(null);
        } catch (err) {
          entry.loadingMore = false;
          showToast(friendlyError(err));
          draw(null);
        }
        return;
      }

      const cacheKey = 'node:' + entry.nodeName;
      if (force) {
        try { await tide.cache.delete(cacheKey); } catch (_) {}
      }
      scroll.textContent = '';
      scroll.appendChild(skeletonList(6));
      try {
        await tide.cache.show(
          cacheKey,
          () => Site.nodeTopics(entry.nodeName, 1, entry.nodeTitle),
          (data, info) => {
            if (!viewEl.isConnected) return;
            const prevY = scroll.scrollTop;
            entry.items = data.items || [];
            entry.page = data.page || 1;
            entry.totalPages = data.totalPages || 1;
            entry.nodeHeader = data.nodeHeader || entry.nodeHeader;
            entry.nodeTopicsCount = data.nodeTopicsCount || entry.nodeTopicsCount;
            rememberTopics(entry.items);
            draw(info && info.error ? tide.t('state.cache') : null);
            if (info && !info.cached) scroll.scrollTop = prevY;
          },
          { fresh: force ? 0 : FEED_FRESH_MS }
        );
      } catch (err) {
        if (!viewEl.isConnected) return;
        scroll.textContent = '';
        scroll.appendChild(
          stateBox(tide.t('error.title'), friendlyError(err), [
            el('button', { type: 'button', class: 'primary-btn', text: tide.t('action.retry'), onclick: () => loadPage(1, false, true) }),
            el('button', { type: 'button', class: 'secondary-btn', text: tide.t('topic.openSite'), onclick: () => openOriginal(Site.nodeUrl(entry.nodeName)) }),
          ])
        );
      }
    }

    loadPage(1, false, false);
  }

  /* ===================== PUSHED VIEW: TOPIC DETAIL ===================== */
  function pushTopic(summary) {
    if (!summary || !summary.id) return;
    recordHistory(summary);
    pushStackEntry({
      type: 'topic',
      topicId: String(summary.id),
      summary: summarizeTopic(summary),
      detail: null,
      loadingMore: false,
    });
  }

  function wireContentInteractions(container) {
    container.addEventListener('click', ev => {
      const img = ev.target.closest('img[data-preview]');
      if (img) {
        ev.preventDefault();
        openLightbox(img.dataset.preview);
        return;
      }
      const link = ev.target.closest('a');
      if (!link) return;
      ev.preventDefault();
      if (link.dataset.topicId) {
        pushTopic({ id: link.dataset.topicId, title: link.textContent.trim() || '#' + link.dataset.topicId });
      } else if (link.dataset.nodeName) {
        pushNode(link.dataset.nodeName, link.textContent.trim() || link.dataset.nodeName);
      } else {
        openOriginal(link.dataset.external || link.href);
      }
    });
  }

  function renderTopicView(entry, viewEl) {
    const titleEl = el('h1', { class: 'header-title compact', text: tide.t('topic.title') });
    const scroll = el('div', { class: 'scroll with-actionbar detail-scroll' });
    const header = el('header', { class: 'header' }, [
      el('button', {
        type: 'button',
        class: 'icon-btn header-back',
        'aria-label': tide.t('action.back'),
        dataset: { act: 'back' },
        onclick: popView,
      }, [icon('back')]),
      titleEl,
    ]);

    const saveBtnLabel = el('span', { text: isBookmarked(entry.topicId) ? tide.t('topic.saved') : tide.t('topic.save') });
    const saveBtn = el('button', {
      type: 'button',
      class: 'action-btn' + (isBookmarked(entry.topicId) ? ' active' : ''),
      dataset: { act: 'toggle-save' },
      onclick: () => {
        const target = entry.detail || entry.summary;
        const saved = toggleBookmark(target);
        saveBtn.classList.toggle('active', saved);
        saveBtn.textContent = '';
        saveBtn.appendChild(icon(saved ? 'savedFilled' : 'saved'));
        saveBtnLabel.textContent = saved ? tide.t('topic.saved') : tide.t('topic.save');
        saveBtn.appendChild(saveBtnLabel);
      },
    }, [icon(isBookmarked(entry.topicId) ? 'savedFilled' : 'saved'), saveBtnLabel]);

    const openBtn = el('button', {
      type: 'button',
      class: 'action-btn primary',
      dataset: { act: 'open-site' },
      onclick: () => openOriginal(Site.topicUrl(entry.topicId)),
    }, [icon('external'), el('span', { text: tide.t('topic.openSite') })]);

    const actionBar = el('div', { class: 'action-bar' }, [saveBtn, openBtn]);

    viewEl.appendChild(header);
    viewEl.appendChild(scroll);
    viewEl.appendChild(actionBar);
    wireContentInteractions(scroll);

    function drawDetail(d, warningMsg) {
      scroll.textContent = '';
      if (d.nodeTitle) titleEl.textContent = d.nodeTitle;
      if (warningMsg) scroll.appendChild(el('div', { class: 'banner-warn', text: warningMsg }));

      // Main article
      const metaSubParts = [];
      const timeStr = formatTime(d.created, d.timeText);
      if (timeStr) metaSubParts.push(el('span', { text: timeStr }));
      if (d.viewsText) metaSubParts.push(el('span', { text: tide.t('topic.views', { n: d.viewsText }) }));
      if (d.repliesCount > 0) metaSubParts.push(el('span', { text: repliesLabel(d.repliesCount) }));

      const bodyNode = el('div', { class: 'prose' });
      if (d.contentHtml || d.contentText) {
        bodyNode.appendChild(Site.renderRichContent(d.contentHtml, d.contentText));
      } else {
        bodyNode.appendChild(el('p', { class: 'hint-note', text: tide.t('topic.noBody') }));
      }

      const article = el('article', { class: 'article' }, [
        el('div', { class: 'article-meta-top' }, [
          avatarEl(d.avatar, d.author),
          el('div', { class: 'article-author-box' }, [
            el('div', { class: 'article-author-row' }, [
              el('span', { class: 'article-author', text: d.author || '—' }),
              d.nodeName
                ? el('button', {
                    type: 'button',
                    class: 'node-chip',
                    text: d.nodeTitle || d.nodeName,
                    onclick: () => pushNode(d.nodeName, d.nodeTitle || d.nodeName),
                  })
                : null,
            ]),
            el('div', { class: 'article-submeta' }, metaSubParts),
          ]),
        ]),
        el('h2', { class: 'article-title', text: d.title }),
        bodyNode,
      ]);
      scroll.appendChild(article);

      // Supplements / 附言
      if (Array.isArray(d.supplements) && d.supplements.length > 0) {
        const suppWrap = el('section', { class: 'supplements', 'aria-label': tide.t('topic.supplements') });
        for (const sub of d.supplements) {
          const subBody = el('div', { class: 'supplement-body' });
          subBody.appendChild(Site.renderRichContent(sub.contentHtml, sub.contentText));
          suppWrap.appendChild(
            el('div', { class: 'supplement-card' }, [
              el('div', { class: 'supplement-head' }, [
                el('span', { text: tide.t('topic.supplementN', { n: sub.index }) }),
                sub.timeText ? el('span', { class: 'supplement-time', text: sub.timeText }) : null,
              ]),
              subBody,
            ])
          );
        }
        scroll.appendChild(suppWrap);
      }

      // Build author -> latest previous reply map for quote preview context
      const lastReplyByAuthor = {};
      const replies = Array.isArray(d.replies) ? d.replies : [];

      const repliesBox = el('section', { class: 'replies-box' }, [
        el('div', { class: 'replies-head' }, [
          el('span', { text: tide.t('topic.repliesTitle') }),
          el('span', { text: repliesLabel(d.repliesCount || replies.length) }),
        ]),
      ]);

      if (!replies.length) {
        repliesBox.appendChild(
          el('div', { class: 'state-box', style: 'border:0;border-radius:0;margin:0;' }, [
            el('p', { class: 'state-title', text: tide.t('topic.noReplies') }),
            el('p', { class: 'state-desc', text: tide.t('topic.noRepliesTip') }),
          ])
        );
      } else {
        replies.forEach((r, idx) => {
          const rBody = el('div', { class: 'reply-body' });
          rBody.appendChild(Site.renderRichContent(r.contentHtml, r.contentText));

          // Quote highlight if replying to an earlier commenter in this loaded list
          let quoteNode = null;
          const mentions = Site.extractMentions(r.contentText);
          if (mentions.length) {
            const first = mentions[0].toLowerCase();
            const prev = lastReplyByAuthor[first];
            if (prev && prev.floor !== r.floor && prev.text) {
              quoteNode = el('div', {
                class: 'reply-quote-ref',
                text: '#' + prev.floor + ' @' + prev.author + ': ' + prev.text.slice(0, 90),
              });
            }
          }

          if (r.author) {
            lastReplyByAuthor[r.author.toLowerCase()] = {
              floor: r.floor || idx + 1,
              author: r.author,
              text: (r.contentText || '').replace(/\s+/g, ' ').trim(),
            };
          }

          const rMeta = el('div', { class: 'reply-meta' }, [
            el('span', { class: 'reply-author', text: r.author || '—' }),
            r.isOp ? el('span', { class: 'op-badge', text: tide.t('topic.op') }) : null,
            r.timeText || r.created ? el('span', { class: 'reply-time', text: formatTime(r.created, r.timeText) }) : null,
            el('span', { class: 'reply-floor', text: tide.t('topic.floor', { n: r.floor || idx + 1 }) }),
          ]);

          repliesBox.appendChild(
            el('div', { class: 'reply-item' }, [
              avatarEl(r.avatar, r.author, 'sm'),
              el('div', { class: 'reply-content-col' }, [
                rMeta,
                quoteNode,
                rBody,
                r.thanks > 0 ? el('div', { class: 'reply-thanks', text: '♥ ' + r.thanks }) : null,
              ]),
            ])
          );
        });
      }

      scroll.appendChild(repliesBox);

      if (d.page < d.totalPages) {
        scroll.appendChild(
          el('div', { class: 'load-more-wrap' }, [
            el('button', {
              type: 'button',
              class: 'secondary-btn',
              disabled: entry.loadingMore,
              text: entry.loadingMore
                ? tide.t('state.loading')
                : tide.t('topic.loadMoreReplies') + ' (' + tide.t('nodes.page', { p: d.page, total: d.totalPages }) + ')',
              onclick: async () => {
                entry.loadingMore = true;
                drawDetail(d, null);
                try {
                  const next = await Site.topicRepliesPage(entry.topicId, d.page + 1, d.author);
                  if (!viewEl.isConnected) return;
                  const seenIds = new Set(d.replies.map(x => x.id));
                  for (const nr of next.replies) {
                    if (!seenIds.has(nr.id)) d.replies.push(nr);
                  }
                  d.page = next.page || d.page + 1;
                  d.totalPages = next.totalPages || d.totalPages;
                  entry.loadingMore = false;
                  drawDetail(d, null);
                } catch (err) {
                  entry.loadingMore = false;
                  showToast(friendlyError(err));
                  drawDetail(d, null);
                }
              },
            }),
          ])
        );
      } else if (replies.length > 0) {
        scroll.appendChild(el('p', { class: 'end-note', text: tide.t('topic.allRepliesLoaded') }));
      }
    }

    async function loadDetail(force) {
      const cacheKey = 'topic:' + entry.topicId;
      if (force) {
        try { await tide.cache.delete(cacheKey); } catch (_) {}
      }
      scroll.textContent = '';
      scroll.appendChild(skeletonDetail());
      try {
        await tide.cache.show(
          cacheKey,
          () => Site.topicDetail(entry.topicId),
          (d, info) => {
            if (!viewEl.isConnected) return;
            const prevY = scroll.scrollTop;
            entry.detail = d;
            recordHistory(d);
            drawDetail(d, info && info.error ? tide.t('state.cache') : null);
            if (info && !info.cached) scroll.scrollTop = prevY;
          },
          { fresh: force ? 0 : DETAIL_FRESH_MS }
        );
      } catch (err) {
        if (!viewEl.isConnected) return;
        scroll.textContent = '';
        scroll.appendChild(
          stateBox(tide.t('error.title'), friendlyError(err), [
            el('button', { type: 'button', class: 'primary-btn', text: tide.t('action.retry'), onclick: () => loadDetail(true) }),
            el('button', { type: 'button', class: 'secondary-btn', text: tide.t('topic.openSite'), onclick: () => openOriginal(Site.topicUrl(entry.topicId)) }),
          ])
        );
      }
    }

    loadDetail(false);
  }

  function renderStackTop(animate) {
    const entry = state.stack[state.stack.length - 1];
    if (!entry) return;
    const viewEl = el('section', {
      class: 'view pushed' + (animate ? ' slide-enter' : '') + (entry.type === 'topic' ? ' topic-detail-view' : ' node-detail-view'),
    });
    if (entry.type === 'node') renderNodeView(entry, viewEl);
    else renderTopicView(entry, viewEl);
    appRoot.appendChild(viewEl);
  }

  /* ===================== BOTTOM TAB BAR ===================== */
  const tabbarEl = el('nav', { class: 'tabbar', 'aria-label': tide.t('name') }, [
    el('button', { type: 'button', class: 'tab-btn active', dataset: { tab: 'home' }, onclick: () => switchTab('home') }, [
      icon('home'),
      el('span', { text: tide.t('tab.home') }),
    ]),
    el('button', { type: 'button', class: 'tab-btn', dataset: { tab: 'nodes' }, onclick: () => switchTab('nodes') }, [
      icon('nodes'),
      el('span', { text: tide.t('tab.nodes') }),
    ]),
    el('button', { type: 'button', class: 'tab-btn', dataset: { tab: 'search' }, onclick: () => switchTab('search') }, [
      icon('search'),
      el('span', { text: tide.t('tab.search') }),
    ]),
    el('button', { type: 'button', class: 'tab-btn', dataset: { tab: 'saved' }, onclick: () => switchTab('saved') }, [
      icon('saved'),
      el('span', { text: tide.t('tab.saved') }),
    ]),
  ]);

  const rootViews = {
    home: homeView,
    nodes: nodesView,
    search: searchView,
    saved: savedView,
  };

  /* Boot */
  state.bookmarks = loadStorageArray(STORAGE_BOOKMARKS);
  state.history = loadStorageArray(STORAGE_HISTORY);

  appRoot.appendChild(homeView);
  appRoot.appendChild(nodesView);
  appRoot.appendChild(searchView);
  appRoot.appendChild(savedView);
  appRoot.appendChild(tabbarEl);

  renderHomeStrip();
  homeBooted = true;
  loadHomeFeed('hot', false);

  // Warm cached nodes in background if already saved (no extra network call)
  tide.cache.get('nodes:all:v1').then(res => {
    if (res && res.value) indexNodes(res.value);
  }).catch(() => {});

  /* Quiet refresh when returning after > 3 minutes */
  if (tide.app) {
    tide.app.onresume = info => {
      const away = (info && info.away) || 0;
      if (away > RESUME_REFRESH_MS && isTopView('home')) {
        loadHomeFeed(state.homeFeed, false);
      }
    };
  }
})();
