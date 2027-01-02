/* Bangumi Tide Mini App — UI, state, cache, storage, navigation stack */
(function () {
  'use strict';

  const Site = window.BangumiSite;
  const STORAGE_SAVED = 'bgm.saved.v1';
  const STORAGE_HISTORY = 'bgm.history.v1';
  const STORAGE_RECENT = 'bgm.recent.v1';
  const MAX_HISTORY = 150;
  const MAX_RECENT = 12;
  const RESUME_REFRESH_MS = 3 * 60 * 1000;
  const CALENDAR_FRESH_MS = 5 * 60 * 1000;
  const BROWSE_FRESH_MS = 3 * 60 * 1000;
  const DETAIL_FRESH_MS = 5 * 60 * 1000;

  const appRoot = document.getElementById('app');
  const modalRoot = document.getElementById('modal-root');
  const toastEl = document.getElementById('toast');

  const state = {
    activeTab: 'calendar',
    selectedDay: Site.todayWeekdayId(),
    todayDay: Site.todayWeekdayId(),
    calendarDays: null,
    calendarLoading: false,
    calendarError: null,
    browseType: 2,
    browseSort: 'rank',
    browseItems: [],
    browseTotal: 0,
    browseHasMore: false,
    browseLoading: false,
    browseLoadingMore: false,
    browseError: null,
    searchQuery: '',
    searchSubmitted: '',
    searchType: 0,
    searchItems: [],
    searchTotal: 0,
    searchHasMore: false,
    searchLoading: false,
    searchLoadingMore: false,
    searchError: null,
    savedMode: 'watch',
    saved: [],
    history: [],
    recent: [],
    stack: [], // [{ type: 'detail', id, summary, detail, episodes, characters, persons, ... }]
    tabScroll: { calendar: 0, browse: 0, search: 0, saved: 0 },
    toastTimer: 0,
  };

  if (typeof tide !== 'undefined' && tide.locale) {
    document.documentElement.lang = tide.locale;
  }

  /* Safe HTML escaping helper (also used wherever needed; DOM builder uses textContent) */
  function esc(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* Image lifecycle: fade-in and single fallback via tide.image if direct load fails */
  document.addEventListener('load', function (e) {
    const t = e.target;
    if (t && t.tagName === 'IMG') t.classList.add('loaded');
  }, true);

  document.addEventListener('error', function (e) {
    const t = e.target;
    if (!t || t.tagName !== 'IMG') return;
    const orig = t.getAttribute('data-orig-src');
    if (orig && !t.getAttribute('data-retried')) {
      t.setAttribute('data-retried', '1');
      const fallback = Site.imageFallback(orig);
      if (fallback && fallback !== t.src) {
        t.src = fallback;
        return;
      }
    }
    t.classList.remove('loaded');
    t.style.display = 'none';
  }, true);

  /* DOM builder */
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
    if (children !== undefined && children !== null && children !== false) {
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
    const svg = svgEl('svg', {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.9',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
    });
    const paths = {
      calendar: [
        ['rect', { x: 3, y: 5, width: 18, height: 16, rx: 3 }],
        ['path', { d: 'M16 3v4M8 3v4M3 10h18' }],
      ],
      browse: [
        ['rect', { x: 3, y: 3, width: 7, height: 7, rx: 1.5 }],
        ['rect', { x: 14, y: 3, width: 7, height: 7, rx: 1.5 }],
        ['rect', { x: 3, y: 14, width: 7, height: 7, rx: 1.5 }],
        ['rect', { x: 14, y: 14, width: 7, height: 7, rx: 1.5 }],
      ],
      search: [
        ['circle', { cx: 11, cy: 11, r: 7 }],
        ['path', { d: 'M20 20l-4.2-4.2' }],
      ],
      saved: [
        ['path', { d: 'M6 4a1 1 0 011-1h10a1 1 0 011 1v17l-6-3.8L6 21V4z' }],
      ],
      savedFilled: [
        ['path', { d: 'M6 4a1 1 0 011-1h10a1 1 0 011 1v17l-6-3.8L6 21V4z', fill: 'currentColor' }],
      ],
      back: [['path', { d: 'M15 5l-7 7 7 7' }]],
      refresh: [
        ['path', { d: 'M20 11a8 8 0 10-2.3 5.7' }],
        ['path', { d: 'M20 4v7h-7' }],
      ],
      external: [
        ['path', { d: 'M14 4h6v6' }],
        ['path', { d: 'M10 14L20 4' }],
        ['path', { d: 'M20 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1h5' }],
      ],
      trash: [
        ['path', { d: 'M4 7h16' }],
        ['path', { d: 'M9 7V5a1 1 0 011-1h4a1 1 0 011 1v2' }],
        ['path', { d: 'M6 7l1 13a1 1 0 001 1h8a1 1 0 001-1l1-13' }],
      ],
      close: [
        ['path', { d: 'M6 6l12 12' }],
        ['path', { d: 'M18 6L6 18' }],
      ],
      alert: [
        ['circle', { cx: 12, cy: 12, r: 9 }],
        ['path', { d: 'M12 8v4M12 16h.01' }],
      ],
    };
    for (const [tag, attrs] of paths[name] || []) svg.appendChild(svgEl(tag, attrs));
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

  function errorMessage(err) {
    const code = err && err.code;
    if (code === 'verification') return tide.t('error.verification');
    if (code === 'timeout') return tide.t('error.timeout');
    if (code === 'rate') return tide.t('error.rate');
    if (code === 'missing') return tide.t('error.missing');
    if (code === 'forbidden') return tide.t('error.forbidden');
    if (code === 'changed') return tide.t('error.changed');
    return tide.t('error.network');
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

  /* LocalStorage helpers */
  function readList(key) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function writeList(key, list) {
    try {
      localStorage.setItem(key, JSON.stringify(list));
    } catch (_) {
      // ignore quota errors
    }
  }

  function compactItem(item) {
    return {
      id: Number(item.id),
      type: Number(item.type || 2),
      title: String(item.title || item.nameCn || item.name || ''),
      subtitle: String(item.subtitle || ''),
      name: String(item.name || ''),
      nameCn: String(item.nameCn || ''),
      cover: Site.upgradeHttps(item.cover || ''),
      score: Number(item.score || 0),
      votes: Number(item.votes || 0),
      rank: Number(item.rank || 0),
      date: String(item.date || ''),
      platform: String(item.platform || ''),
      url: item.url || Site.subjectUrl(item.id),
      savedAt: Date.now(),
    };
  }

  function isSaved(id) {
    return state.saved.some(x => Number(x.id) === Number(id));
  }

  function toggleSave(item) {
    const numId = Number(item.id);
    if (isSaved(numId)) {
      state.saved = state.saved.filter(x => Number(x.id) !== numId);
      writeList(STORAGE_SAVED, state.saved);
      showToast(tide.t('toast.unsaved'));
      return false;
    }
    state.saved = [compactItem(item)].concat(state.saved.filter(x => Number(x.id) !== numId));
    writeList(STORAGE_SAVED, state.saved);
    showToast(tide.t('toast.saved'));
    return true;
  }

  function deleteSaved(id) {
    state.saved = state.saved.filter(x => Number(x.id) !== Number(id));
    writeList(STORAGE_SAVED, state.saved);
    showToast(tide.t('toast.deleted'));
    render();
  }

  function recordHistory(item) {
    const numId = Number(item.id);
    state.history = [compactItem(item)]
      .concat(state.history.filter(x => Number(x.id) !== numId))
      .slice(0, MAX_HISTORY);
    writeList(STORAGE_HISTORY, state.history);
  }

  function deleteHistory(id) {
    state.history = state.history.filter(x => Number(x.id) !== Number(id));
    writeList(STORAGE_HISTORY, state.history);
    showToast(tide.t('toast.deleted'));
    render();
  }

  function addRecentQuery(q) {
    const clean = String(q || '').trim();
    if (!clean) return;
    state.recent = [clean].concat(state.recent.filter(x => x !== clean)).slice(0, MAX_RECENT);
    writeList(STORAGE_RECENT, state.recent);
  }

  /* Two-step confirmation modal [role="alertdialog"] */
  function openConfirmModal(opts) {
    modalRoot.textContent = '';
    const cancelBtn = el('button', {
      type: 'button',
      class: 'secondary-btn',
      text: tide.t('action.cancel'),
      onclick: closeConfirmModal,
    });
    const confirmBtn = el('button', {
      type: 'button',
      class: 'danger-btn',
      dataset: { action: 'confirm-clear' },
      text: opts.confirmLabel || tide.t('action.confirm'),
      onclick: () => {
        closeConfirmModal();
        if (typeof opts.onConfirm === 'function') opts.onConfirm();
      },
    });
    const dialog = el('div', {
      class: 'modal-card',
      role: 'alertdialog',
      'aria-modal': 'true',
      'aria-labelledby': 'modal-title',
      'aria-describedby': 'modal-desc',
    }, [
      el('h2', { id: 'modal-title', class: 'modal-title', text: opts.title }),
      el('p', { id: 'modal-desc', class: 'modal-desc', text: opts.desc }),
      el('div', { class: 'modal-actions' }, [cancelBtn, confirmBtn]),
    ]);
    modalRoot.appendChild(dialog);
    modalRoot.hidden = false;
    cancelBtn.focus();
  }

  function closeConfirmModal() {
    modalRoot.hidden = true;
    modalRoot.textContent = '';
  }

  modalRoot.addEventListener('click', e => {
    if (e.target === modalRoot) closeConfirmModal();
  });

  /* Formatting helpers */
  function scoreClass(score) {
    if (score >= 7.5) return '';
    if (score >= 6.0) return 'mid';
    return 'lo';
  }

  function formatScore(score) {
    const n = Number(score || 0);
    return n > 0 ? n.toFixed(1) : '';
  }

  function firstChar(text) {
    const s = String(text || '').trim();
    return s ? Array.from(s)[0] : 'B';
  }

  function makeCover(src, title, opts) {
    const o = opts || {};
    const wrap = el('div', { class: 'cover-wrap' + (o.hero ? ' hero-cover' : '') });
    wrap.appendChild(el('span', { text: firstChar(title), 'aria-hidden': 'true' }));
    if (o.rank && o.rank > 0 && !o.hero) {
      wrap.appendChild(el('span', { class: 'rank-corner', text: '#' + o.rank }));
    }
    const safeUrl = Site.upgradeHttps(src);
    if (safeUrl) {
      const img = el('img', {
        src: safeUrl,
        alt: title || '',
        loading: o.hero ? 'eager' : 'lazy',
        decoding: 'async',
        dataset: { origSrc: safeUrl },
      });
      wrap.appendChild(img);
    }
    return wrap;
  }

  function makeAvatar(src, name) {
    const wrap = el('div', { class: 'person-avatar' });
    wrap.appendChild(el('span', { text: firstChar(name), 'aria-hidden': 'true' }));
    const safeUrl = Site.upgradeHttps(src);
    if (safeUrl) {
      wrap.appendChild(el('img', {
        src: safeUrl,
        alt: name || '',
        loading: 'lazy',
        decoding: 'async',
        dataset: { origSrc: safeUrl },
      }));
    }
    return wrap;
  }

  /* Reusable UI builders */
  function renderSkeletonList(count) {
    const list = el('div', { class: 'list', 'aria-busy': 'true' });
    for (let i = 0; i < count; i++) {
      list.appendChild(el('div', { class: 'card ghost' }, [
        el('div', { class: 'card-main' }, [
          el('div', { class: 'ghost-block ghost-cover' }),
          el('div', { class: 'card-body' }, [
            el('div', { class: 'ghost-block ghost-line full' }),
            el('div', { class: 'ghost-block ghost-line short' }),
            el('div', { class: 'ghost-block ghost-line', style: 'width: 40%; margin-top: 8px; height: 18px;' }),
          ]),
        ]),
      ]));
    }
    return list;
  }

  function renderStateBox(opts) {
    const children = [
      el('div', { class: 'state-icon' + (opts.accent ? ' accent' : '') }, [icon(opts.icon || 'alert')]),
      el('h3', { class: 'state-title', text: opts.title }),
      opts.desc ? el('p', { class: 'state-desc', text: opts.desc }) : null,
      opts.actionLabel && opts.onAction
        ? el('button', {
            type: 'button',
            class: 'primary-btn',
            text: opts.actionLabel,
            onclick: opts.onAction,
          })
        : null,
    ];
    return el('div', { class: 'state-box' }, children);
  }

  function renderSubjectCard(item, opts) {
    const o = opts || {};
    const scoreText = formatScore(item.score);
    const meta = [];
    if (scoreText) {
      meta.push(el('span', {
        class: 'score-badge ' + scoreClass(item.score),
        text: '★ ' + scoreText,
      }));
    } else {
      meta.push(el('span', { class: 'meta-chip', text: tide.t('meta.noScore') }));
    }
    const typeLabel = tide.t(Site.typeLabelKey(item.type));
    if (o.showType) {
      meta.push(el('span', { class: 'meta-chip', text: typeLabel }));
    }
    if (item.platform && item.platform.toLowerCase() !== typeLabel.toLowerCase()) {
      meta.push(el('span', { class: 'meta-chip', text: item.platform }));
    }
    if (item.date) {
      meta.push(el('span', {
        class: 'meta-text',
        text: o.airPrefix ? tide.t('meta.airDate', { date: item.date }) : item.date,
      }));
    } else if (item.votes > 0) {
      meta.push(el('span', {
        class: 'meta-text',
        text: tide.t('meta.votes', { n: item.votes }),
      }));
    }

    const mainBtn = el('button', {
      type: 'button',
      class: 'card-main',
      dataset: { id: item.id },
      onclick: () => openDetail(item),
    }, [
      makeCover(item.cover, item.title, { rank: o.showRank ? item.rank : 0 }),
      el('div', { class: 'card-body' }, [
        el('h3', { class: 'card-title', text: item.title }),
        item.subtitle ? el('p', { class: 'card-sub', text: item.subtitle }) : null,
        el('div', { class: 'card-meta' }, meta),
      ]),
    ]);

    const cardChildren = [mainBtn];
    if (o.onDelete) {
      cardChildren.push(el('button', {
        type: 'button',
        class: 'card-delete-btn',
        'aria-label': tide.t('action.delete') + ' ' + item.title,
        dataset: { action: 'delete-item', id: item.id },
        onclick: e => {
          e.stopPropagation();
          o.onDelete(item);
        },
      }, [icon('trash')]));
    }

    return el('article', { class: 'card' }, cardChildren);
  }

  /* Data loaders */
  function isTabVisible(tab) {
    return state.stack.length === 0 && state.activeTab === tab;
  }

  function loadCalendar(opts) {
    const force = Boolean(opts && opts.force);
    const quiet = Boolean(opts && opts.quiet);
    if (!quiet && !state.calendarDays) {
      state.calendarLoading = true;
      state.calendarError = null;
      render();
    }
    const fresh = force ? 0 : CALENDAR_FRESH_MS;
    tide.cache.show(
      'calendar:v1',
      () => Site.fetchCalendar(),
      (days, info) => {
        if (info && info.error) {
          if (state.calendarDays) {
            if (isTabVisible('calendar')) showToast(tide.t('toast.refreshFailed'));
            return;
          }
          state.calendarError = info.error;
          state.calendarLoading = false;
          if (isTabVisible('calendar')) render();
          return;
        }
        state.calendarDays = days;
        state.calendarError = null;
        state.calendarLoading = false;
        if (isTabVisible('calendar')) {
          const scrollEl = appRoot.querySelector('.scroll');
          const y = scrollEl ? scrollEl.scrollTop : 0;
          render();
          const nextScroll = appRoot.querySelector('.scroll');
          if (nextScroll) nextScroll.scrollTop = y;
        }
      },
      { fresh }
    ).catch(err => {
      state.calendarError = err;
      state.calendarLoading = false;
      if (isTabVisible('calendar')) render();
    });
  }

  function loadBrowse(opts) {
    const o = opts || {};
    const type = state.browseType;
    const sort = state.browseSort;
    const key = 'browse:v1:' + type + ':' + sort;
    if (!o.quiet) {
      state.browseItems = [];
      state.browseError = null;
      state.browseHasMore = false;
      state.browseLoading = true;
      render();
    }
    tide.cache.show(
      key,
      () => Site.fetchSubjects({ type, sort, limit: 20, offset: 0 }),
      (res, info) => {
        if (state.browseType !== type || state.browseSort !== sort) return;
        if (info && info.error) {
          if (state.browseItems.length > 0) {
            if (isTabVisible('browse')) showToast(tide.t('toast.refreshFailed'));
            return;
          }
          state.browseError = info.error;
          state.browseLoading = false;
          if (isTabVisible('browse')) render();
          return;
        }
        state.browseItems = res.items || [];
        state.browseTotal = res.total || 0;
        state.browseHasMore = Boolean(res.hasMore);
        state.browseError = null;
        state.browseLoading = false;
        if (isTabVisible('browse')) {
          const scrollEl = appRoot.querySelector('.scroll');
          const y = scrollEl ? scrollEl.scrollTop : 0;
          render();
          const nextScroll = appRoot.querySelector('.scroll');
          if (nextScroll) nextScroll.scrollTop = y;
        }
      },
      { fresh: o.force ? 0 : BROWSE_FRESH_MS }
    ).catch(err => {
      if (state.browseType !== type || state.browseSort !== sort) return;
      state.browseError = err;
      state.browseLoading = false;
      if (isTabVisible('browse')) render();
    });
  }

  async function loadMoreBrowse() {
    if (state.browseLoadingMore || !state.browseHasMore) return;
    const type = state.browseType;
    const sort = state.browseSort;
    state.browseLoadingMore = true;
    render();
    try {
      const res = await Site.fetchSubjects({
        type,
        sort,
        limit: 20,
        offset: state.browseItems.length,
      });
      if (state.browseType !== type || state.browseSort !== sort) return;
      const seen = new Set(state.browseItems.map(x => x.id));
      for (const item of res.items) {
        if (!seen.has(item.id)) state.browseItems.push(item);
      }
      state.browseTotal = res.total || state.browseItems.length;
      state.browseHasMore = Boolean(res.hasMore);
    } catch (err) {
      showToast(errorMessage(err));
    } finally {
      state.browseLoadingMore = false;
      if (isTabVisible('browse')) {
        const scrollEl = appRoot.querySelector('.scroll');
        const y = scrollEl ? scrollEl.scrollTop : 0;
        render();
        const nextScroll = appRoot.querySelector('.scroll');
        if (nextScroll) nextScroll.scrollTop = y;
      }
    }
  }

  async function runSearch(keyword, opts) {
    const clean = String(keyword || '').trim();
    state.searchQuery = clean;
    state.searchSubmitted = clean;
    if (!clean) {
      state.searchItems = [];
      state.searchTotal = 0;
      state.searchHasMore = false;
      state.searchError = null;
      state.searchLoading = false;
      render();
      return;
    }
    if (!opts || !opts.skipRecent) addRecentQuery(clean);
    const type = state.searchType;
    state.searchLoading = true;
    state.searchError = null;
    state.searchItems = [];
    state.searchHasMore = false;
    render();
    try {
      const res = await Site.searchSubjects({ keyword: clean, type, limit: 20, offset: 0 });
      if (state.searchSubmitted !== clean || state.searchType !== type) return;
      state.searchItems = res.items || [];
      state.searchTotal = res.total || 0;
      state.searchHasMore = Boolean(res.hasMore);
    } catch (err) {
      if (state.searchSubmitted !== clean || state.searchType !== type) return;
      state.searchError = err;
    } finally {
      if (state.searchSubmitted === clean && state.searchType === type) {
        state.searchLoading = false;
        if (isTabVisible('search')) render();
      }
    }
  }

  async function loadMoreSearch() {
    if (state.searchLoadingMore || !state.searchHasMore || !state.searchSubmitted) return;
    const clean = state.searchSubmitted;
    const type = state.searchType;
    state.searchLoadingMore = true;
    render();
    try {
      const res = await Site.searchSubjects({
        keyword: clean,
        type,
        limit: 20,
        offset: state.searchItems.length,
      });
      if (state.searchSubmitted !== clean || state.searchType !== type) return;
      const seen = new Set(state.searchItems.map(x => x.id));
      for (const item of res.items) {
        if (!seen.has(item.id)) state.searchItems.push(item);
      }
      state.searchTotal = res.total || state.searchItems.length;
      state.searchHasMore = Boolean(res.hasMore);
    } catch (err) {
      showToast(errorMessage(err));
    } finally {
      state.searchLoadingMore = false;
      if (isTabVisible('search')) {
        const scrollEl = appRoot.querySelector('.scroll');
        const y = scrollEl ? scrollEl.scrollTop : 0;
        render();
        const nextScroll = appRoot.querySelector('.scroll');
        if (nextScroll) nextScroll.scrollTop = y;
      }
    }
  }

  function jumpToTagSearch(tagName) {
    if (!tagName) return;
    state.stack = [];
    state.activeTab = 'search';
    state.searchType = 0;
    try {
      history.replaceState({ depth: 0 }, '');
    } catch (_) {
      // ignore
    }
    runSearch(tagName);
  }

  /* Navigation & Detail View */
  function saveCurrentTabScroll() {
    if (state.stack.length === 0) {
      const s = appRoot.querySelector('.scroll');
      if (s) state.tabScroll[state.activeTab] = s.scrollTop;
    }
  }

  function openDetail(item) {
    if (!item || !item.id) return;
    saveCurrentTabScroll();
    const entry = {
      type: 'detail',
      id: Number(item.id),
      summary: compactItem(item),
      detail: null,
      episodes: null,
      characters: null,
      persons: null,
      loading: true,
      error: null,
      summaryExpanded: false,
      epsExpanded: false,
      infoExpanded: false,
      entering: true,
    };
    state.stack.push(entry);
    try {
      history.pushState({ depth: state.stack.length }, '');
    } catch (_) {
      // ignore
    }
    recordHistory(item);
    render();
    entry.entering = false;
    loadDetailData(entry);
  }

  function goBack() {
    if (state.stack.length > 0) {
      history.back();
    }
  }

  window.addEventListener('popstate', () => {
    if (state.stack.length > 0) {
      state.stack.pop();
      render();
      if (state.stack.length === 0) {
        const s = appRoot.querySelector('.scroll');
        if (s) s.scrollTop = state.tabScroll[state.activeTab] || 0;
      }
    }
  });

  function isEntryActive(entry) {
    return state.stack.length > 0 && state.stack[state.stack.length - 1] === entry;
  }

  function rerenderDetailKeepScroll(entry) {
    if (!isEntryActive(entry)) return;
    const s = appRoot.querySelector('.scroll');
    const y = s ? s.scrollTop : 0;
    render();
    const ns = appRoot.querySelector('.scroll');
    if (ns) ns.scrollTop = y;
  }

  function loadDetailData(entry, force) {
    entry.loading = !entry.detail;
    entry.error = null;
    if (!entry.detail) rerenderDetailKeepScroll(entry);

    tide.cache.show(
      'subject:v1:' + entry.id,
      () => Site.fetchSubject(entry.id),
      (detail, info) => {
        if (info && info.error) {
          if (entry.detail) return;
          entry.error = info.error;
          entry.loading = false;
          rerenderDetailKeepScroll(entry);
          return;
        }
        entry.detail = detail;
        entry.loading = false;
        entry.error = null;
        // Refresh history metadata with richer cover/score
        recordHistory(detail);
        rerenderDetailKeepScroll(entry);
      },
      { fresh: force ? 0 : DETAIL_FRESH_MS }
    ).catch(err => {
      entry.error = err;
      entry.loading = false;
      rerenderDetailKeepScroll(entry);
    });

    Site.fetchEpisodes(entry.id)
      .then(res => {
        entry.episodes = res;
        rerenderDetailKeepScroll(entry);
      })
      .catch(() => {
        entry.episodes = { items: [], total: 0 };
      });

    Site.fetchCharacters(entry.id)
      .then(list => {
        entry.characters = list;
        rerenderDetailKeepScroll(entry);
      })
      .catch(() => {
        entry.characters = [];
      });

    Site.fetchPersons(entry.id)
      .then(list => {
        entry.persons = list;
        rerenderDetailKeepScroll(entry);
      })
      .catch(() => {
        entry.persons = [];
      });
  }

  /* View Renderers */
  function renderTabBar() {
    const tabs = [
      { id: 'calendar', icon: 'calendar', label: tide.t('tab.calendar') },
      { id: 'browse', icon: 'browse', label: tide.t('tab.browse') },
      { id: 'search', icon: 'search', label: tide.t('tab.search') },
      { id: 'saved', icon: 'saved', label: tide.t('tab.saved') },
    ];
    return el('nav', { class: 'tabbar', 'aria-label': 'Navigation' }, tabs.map(tab =>
      el('button', {
        type: 'button',
        class: 'tab-btn' + (state.activeTab === tab.id ? ' active' : ''),
        dataset: { tab: tab.id },
        'aria-current': state.activeTab === tab.id ? 'page' : null,
        onclick: () => switchTab(tab.id),
      }, [
        icon(tab.id === 'saved' && state.activeTab === 'saved' ? 'savedFilled' : tab.icon),
        el('span', { text: tab.label }),
      ])
    ));
  }

  function switchTab(tabId) {
    if (state.activeTab === tabId && state.stack.length === 0) return;
    saveCurrentTabScroll();
    state.activeTab = tabId;
    if (tabId === 'calendar' && !state.calendarDays && !state.calendarLoading) {
      loadCalendar();
    } else if (tabId === 'browse' && state.browseItems.length === 0 && !state.browseLoading) {
      loadBrowse();
    }
    render();
    const s = appRoot.querySelector('.scroll');
    if (s) s.scrollTop = state.tabScroll[tabId] || 0;
  }

  function renderCalendarView() {
    const header = el('header', { class: 'header no-border' }, [
      el('h1', { class: 'header-title' }, [
        el('span', { class: 'brand-mark' }, [
          el('span', { class: 'brand-icon' }, [
            el('img', { src: 'icon.png', alt: '' }),
          ]),
          el('span', { class: 'brand-text', text: tide.t('brand.title') }),
        ]),
      ]),
      el('button', {
        type: 'button',
        class: 'icon-btn',
        'aria-label': tide.t('action.refresh'),
        onclick: () => loadCalendar({ force: true }),
      }, [icon('refresh')]),
    ]);

    const dayStrip = el('div', { class: 'strip', role: 'tablist' }, [1, 2, 3, 4, 5, 6, 7].map(wid => {
      const isActive = state.selectedDay === wid;
      const isToday = state.todayDay === wid;
      return el('button', {
        type: 'button',
        role: 'tab',
        'aria-selected': String(isActive),
        class: 'pill compact' + (isActive ? ' active' : ''),
        dataset: { day: wid },
        onclick: () => {
          state.selectedDay = wid;
          render();
        },
      }, [
        isToday ? el('span', { class: 'today-dot', 'aria-hidden': 'true' }) : null,
        el('span', { text: tide.t('day.' + wid) }),
      ]);
    }));

    const scroll = el('main', { class: 'scroll' });
    if (state.calendarLoading && !state.calendarDays) {
      scroll.appendChild(renderSkeletonList(6));
    } else if (state.calendarError && !state.calendarDays) {
      scroll.appendChild(renderStateBox({
        icon: 'alert',
        title: tide.t('error.title'),
        desc: errorMessage(state.calendarError),
        actionLabel: tide.t('action.retry'),
        onAction: () => loadCalendar({ force: true }),
      }));
    } else {
      const bucket = (state.calendarDays || []).find(d => d.id === state.selectedDay);
      const items = bucket ? bucket.items : [];
      const dayLabel = tide.t('day.' + state.selectedDay) + (state.selectedDay === state.todayDay ? ' · ' + tide.t('day.today') : '');
      scroll.appendChild(el('div', { class: 'sub-toolbar' }, [
        el('span', { class: 'sub-toolbar-label', text: dayLabel }),
        el('span', { class: 'sub-toolbar-label', text: tide.t('day.count', { n: items.length }) }),
      ]));
      if (items.length === 0) {
        scroll.appendChild(renderStateBox({
          icon: 'calendar',
          title: tide.t('empty.calendar'),
          actionLabel: tide.t('action.refresh'),
          onAction: () => loadCalendar({ force: true }),
        }));
      } else {
        const list = el('div', { class: 'list' });
        for (const item of items) {
          list.appendChild(renderSubjectCard(item, { airPrefix: true }));
        }
        scroll.appendChild(list);
      }
    }

    return el('section', { class: 'view' }, [header, dayStrip, scroll, renderTabBar()]);
  }

  function renderBrowseView() {
    const header = el('header', { class: 'header no-border' }, [
      el('h1', { class: 'header-title', text: tide.t('tab.browse') }),
      el('button', {
        type: 'button',
        class: 'icon-btn',
        'aria-label': tide.t('action.refresh'),
        onclick: () => loadBrowse({ force: true }),
      }, [icon('refresh')]),
    ]);

    const catStrip = el('div', { class: 'strip', role: 'tablist' }, Site.SUBJECT_TYPES.map(cat =>
      el('button', {
        type: 'button',
        role: 'tab',
        'aria-selected': String(state.browseType === cat.id),
        class: 'pill compact' + (state.browseType === cat.id ? ' active' : ''),
        dataset: { type: cat.id },
        onclick: () => {
          if (state.browseType === cat.id) return;
          state.browseType = cat.id;
          loadBrowse();
        },
      }, [el('span', { text: tide.t(cat.key) })])
    ));

    const scroll = el('main', { class: 'scroll' });
    scroll.appendChild(el('div', { class: 'sub-toolbar' }, [
      el('span', {
        class: 'sub-toolbar-label',
        text: state.browseTotal > 0 ? tide.t('meta.total', { n: state.browseTotal }) : tide.t(Site.typeLabelKey(state.browseType)),
      }),
      el('div', { class: 'seg-inline' }, [
        el('button', {
          type: 'button',
          class: 'seg-btn' + (state.browseSort === 'rank' ? ' active' : ''),
          dataset: { sort: 'rank' },
          text: tide.t('sort.rank'),
          onclick: () => {
            if (state.browseSort === 'rank') return;
            state.browseSort = 'rank';
            loadBrowse();
          },
        }),
        el('button', {
          type: 'button',
          class: 'seg-btn' + (state.browseSort === 'date' ? ' active' : ''),
          dataset: { sort: 'date' },
          text: tide.t('sort.date'),
          onclick: () => {
            if (state.browseSort === 'date') return;
            state.browseSort = 'date';
            loadBrowse();
          },
        }),
      ]),
    ]));

    if (state.browseLoading && state.browseItems.length === 0) {
      scroll.appendChild(renderSkeletonList(6));
    } else if (state.browseError && state.browseItems.length === 0) {
      scroll.appendChild(renderStateBox({
        icon: 'alert',
        title: tide.t('error.title'),
        desc: errorMessage(state.browseError),
        actionLabel: tide.t('action.retry'),
        onAction: () => loadBrowse({ force: true }),
      }));
    } else if (state.browseItems.length === 0) {
      scroll.appendChild(renderStateBox({
        icon: 'browse',
        title: tide.t('empty.browse'),
      }));
    } else {
      const list = el('div', { class: 'list' });
      for (const item of state.browseItems) {
        list.appendChild(renderSubjectCard(item, { showRank: state.browseSort === 'rank' }));
      }
      scroll.appendChild(list);
      if (state.browseHasMore) {
        scroll.appendChild(el('div', { class: 'load-more-wrap' }, [
          el('button', {
            type: 'button',
            class: 'load-more-btn',
            dataset: { action: 'load-more-browse' },
            disabled: state.browseLoadingMore,
            text: state.browseLoadingMore ? tide.t('action.loadingMore') : tide.t('action.loadMore'),
            onclick: loadMoreBrowse,
          }),
        ]));
      }
    }

    return el('section', { class: 'view' }, [header, catStrip, scroll, renderTabBar()]);
  }

  function renderSearchView() {
    const header = el('header', { class: 'header no-border' }, [
      el('h1', { class: 'header-title', text: tide.t('tab.search') }),
    ]);

    const inputEl = el('input', {
      type: 'search',
      placeholder: tide.t('search.placeholder'),
      value: state.searchQuery,
      enterkeyhint: 'search',
      'aria-label': tide.t('action.search'),
      oninput: e => {
        state.searchQuery = e.target.value;
        clearBtn.hidden = !state.searchQuery;
      },
      onkeydown: e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          runSearch(inputEl.value);
        }
      },
    });

    const clearBtn = el('button', {
      type: 'button',
      class: 'search-clear',
      hidden: !state.searchQuery,
      'aria-label': tide.t('action.clear'),
      onclick: () => {
        state.searchQuery = '';
        state.searchSubmitted = '';
        state.searchItems = [];
        state.searchError = null;
        state.searchHasMore = false;
        render();
        const nextInput = appRoot.querySelector('input[type="search"]');
        if (nextInput) nextInput.focus();
      },
    }, [icon('close')]);

    const searchBar = el('div', { class: 'search-bar' }, [
      el('div', { class: 'search-field' }, [icon('search'), inputEl, clearBtn]),
      el('button', {
        type: 'button',
        class: 'primary-btn',
        dataset: { action: 'submit-search' },
        text: tide.t('action.search'),
        onclick: () => runSearch(inputEl.value),
      }),
    ]);

    const filterOptions = [{ id: 0, key: 'cat.all' }].concat(Site.SUBJECT_TYPES);
    const filterStrip = el('div', { class: 'strip' }, filterOptions.map(cat =>
      el('button', {
        type: 'button',
        class: 'pill compact' + (state.searchType === cat.id ? ' active' : ''),
        dataset: { searchType: cat.id },
        onclick: () => {
          if (state.searchType === cat.id) return;
          state.searchType = cat.id;
          if (state.searchSubmitted) runSearch(state.searchSubmitted, { skipRecent: true });
          else render();
        },
      }, [el('span', { text: tide.t(cat.key) })])
    ));

    const scroll = el('main', { class: 'scroll' });
    if (state.searchLoading) {
      scroll.appendChild(renderSkeletonList(5));
    } else if (state.searchError) {
      scroll.appendChild(renderStateBox({
        icon: 'alert',
        title: tide.t('error.title'),
        desc: errorMessage(state.searchError),
        actionLabel: tide.t('action.retry'),
        onAction: () => runSearch(state.searchSubmitted, { skipRecent: true }),
      }));
    } else if (!state.searchSubmitted) {
      if (state.recent.length > 0) {
        scroll.appendChild(el('div', { class: 'recent-wrap' }, [
          el('div', { class: 'section-bar' }, [
            el('h2', { class: 'section-title', text: tide.t('search.recent') }),
            el('button', {
              type: 'button',
              class: 'link-btn',
              text: tide.t('search.clearRecent'),
              onclick: () => {
                state.recent = [];
                writeList(STORAGE_RECENT, state.recent);
                render();
              },
            }),
          ]),
          el('div', { class: 'chip-wrap' }, state.recent.map(q =>
            el('button', {
              type: 'button',
              class: 'chip',
              text: q,
              onclick: () => runSearch(q),
            })
          )),
        ]));
      }
      scroll.appendChild(renderStateBox({
        icon: 'search',
        accent: true,
        title: tide.t('search.emptyTitle'),
        desc: tide.t('search.emptyDesc'),
      }));
    } else if (state.searchItems.length === 0) {
      scroll.appendChild(renderStateBox({
        icon: 'search',
        title: tide.t('search.noResultTitle'),
        desc: tide.t('search.noResultDesc'),
      }));
    } else {
      scroll.appendChild(el('div', { class: 'sub-toolbar' }, [
        el('span', { class: 'sub-toolbar-label', text: tide.t('search.resultCount', { n: state.searchTotal || state.searchItems.length }) }),
      ]));
      const list = el('div', { class: 'list' });
      for (const item of state.searchItems) {
        list.appendChild(renderSubjectCard(item, { showType: state.searchType === 0 }));
      }
      scroll.appendChild(list);
      if (state.searchHasMore) {
        scroll.appendChild(el('div', { class: 'load-more-wrap' }, [
          el('button', {
            type: 'button',
            class: 'load-more-btn',
            disabled: state.searchLoadingMore,
            text: state.searchLoadingMore ? tide.t('action.loadingMore') : tide.t('action.loadMore'),
            onclick: loadMoreSearch,
          }),
        ]));
      }
    }

    return el('section', { class: 'view' }, [header, searchBar, filterStrip, scroll, renderTabBar()]);
  }

  function renderSavedView() {
    const isWatch = state.savedMode === 'watch';
    const items = isWatch ? state.saved : state.history;

    const header = el('header', { class: 'header no-border' }, [
      el('h1', { class: 'header-title', text: tide.t('tab.saved') }),
    ]);

    const seg = el('div', { class: 'seg', role: 'tablist' }, [
      el('button', {
        type: 'button',
        role: 'tab',
        'aria-selected': String(isWatch),
        class: 'seg-btn' + (isWatch ? ' active' : ''),
        dataset: { mode: 'watch' },
        text: tide.t('saved.tabWatch') + (state.saved.length ? ' (' + state.saved.length + ')' : ''),
        onclick: () => {
          state.savedMode = 'watch';
          render();
        },
      }),
      el('button', {
        type: 'button',
        role: 'tab',
        'aria-selected': String(!isWatch),
        class: 'seg-btn' + (!isWatch ? ' active' : ''),
        dataset: { mode: 'history' },
        text: tide.t('saved.tabHistory') + (state.history.length ? ' (' + state.history.length + ')' : ''),
        onclick: () => {
          state.savedMode = 'history';
          render();
        },
      }),
    ]);

    const scroll = el('main', { class: 'scroll' });
    if (items.length === 0) {
      scroll.appendChild(renderStateBox({
        icon: isWatch ? 'saved' : 'calendar',
        accent: true,
        title: tide.t(isWatch ? 'saved.emptyWatchTitle' : 'saved.emptyHistoryTitle'),
        desc: tide.t(isWatch ? 'saved.emptyWatchDesc' : 'saved.emptyHistoryDesc'),
      }));
    } else {
      scroll.appendChild(el('div', { class: 'section-bar' }, [
        el('h2', { class: 'section-title', text: tide.t('meta.total', { n: items.length }) }),
        el('button', {
          type: 'button',
          class: 'link-btn danger',
          dataset: { action: 'clear-all' },
          text: tide.t('action.clearAll'),
          onclick: () => {
            openConfirmModal({
              title: tide.t(isWatch ? 'saved.confirmClearWatchTitle' : 'saved.confirmClearHistoryTitle'),
              desc: tide.t(isWatch ? 'saved.confirmClearWatchDesc' : 'saved.confirmClearHistoryDesc', { n: items.length }),
              onConfirm: () => {
                if (isWatch) {
                  state.saved = [];
                  writeList(STORAGE_SAVED, state.saved);
                } else {
                  state.history = [];
                  writeList(STORAGE_HISTORY, state.history);
                }
                showToast(tide.t('toast.cleared'));
                render();
              },
            });
          },
        }),
      ]));
      const list = el('div', { class: 'list' });
      for (const item of items) {
        list.appendChild(renderSubjectCard(item, {
          showType: true,
          onDelete: target => {
            if (isWatch) deleteSaved(target.id);
            else deleteHistory(target.id);
          },
        }));
      }
      scroll.appendChild(list);
    }

    return el('section', { class: 'view' }, [header, seg, scroll, renderTabBar()]);
  }

  function renderDetailView(entry) {
    const data = entry.detail || entry.summary;
    const saved = isSaved(entry.id);
    const pageUrl = data.url || Site.subjectUrl(entry.id);

    const header = el('header', { class: 'header' }, [
      el('button', {
        type: 'button',
        class: 'icon-btn header-back',
        'aria-label': tide.t('action.back'),
        onclick: goBack,
      }, [icon('back')]),
      el('h1', { class: 'header-title compact', text: data.title || tide.t('detail.title') }),
      el('button', {
        type: 'button',
        class: 'icon-btn' + (saved ? ' active' : ''),
        'aria-label': tide.t(saved ? 'action.saved' : 'action.save'),
        onclick: () => {
          toggleSave(data);
          rerenderDetailKeepScroll(entry);
        },
      }, [icon(saved ? 'savedFilled' : 'saved')]),
    ]);

    const scroll = el('main', { class: 'scroll no-tabs' });

    /* Hero card */
    const heroMeta = [];
    const heroTypeLabel = tide.t(Site.typeLabelKey(data.type));
    heroMeta.push(el('span', { class: 'meta-chip', text: heroTypeLabel }));
    if (data.platform && data.platform.toLowerCase() !== heroTypeLabel.toLowerCase()) {
      heroMeta.push(el('span', { class: 'meta-chip', text: data.platform }));
    }
    if (data.date) heroMeta.push(el('span', { class: 'meta-chip', text: data.date }));
    if (data.eps > 0) heroMeta.push(el('span', { class: 'meta-chip', text: tide.t('meta.eps', { n: data.eps }) }));
    if (data.volumes > 0) heroMeta.push(el('span', { class: 'meta-chip', text: tide.t('meta.vols', { n: data.volumes }) }));

    const scoreVal = entry.detail && entry.detail.rating ? entry.detail.rating.score : data.score;
    const votesVal = entry.detail && entry.detail.rating ? entry.detail.rating.total : data.votes;
    const rankVal = entry.detail && entry.detail.rating ? entry.detail.rating.rank : data.rank;

    const scoreRowChildren = [];
    if (scoreVal > 0) {
      scoreRowChildren.push(el('span', {
        class: 'detail-score-num ' + scoreClass(scoreVal),
        text: formatScore(scoreVal),
      }));
    } else {
      scoreRowChildren.push(el('span', { class: 'meta-chip', text: tide.t('meta.noScore') }));
    }
    if (rankVal > 0) {
      scoreRowChildren.push(el('span', { class: 'score-badge', text: tide.t('meta.rank', { n: rankVal }) }));
    }
    if (votesVal > 0) {
      scoreRowChildren.push(el('span', { class: 'meta-text', text: tide.t('meta.votes', { n: votesVal }) }));
    }

    const heroCard = el('div', { class: 'detail-card' }, [
      el('div', { class: 'detail-hero' }, [
        makeCover(data.coverLarge || data.cover, data.title, { hero: true }),
        el('div', { class: 'detail-hero-info' }, [
          el('h2', { class: 'detail-title', text: data.title }),
          data.subtitle ? el('p', { class: 'detail-subtitle', text: data.subtitle }) : null,
          el('div', { class: 'detail-score-row' }, scoreRowChildren),
          el('div', { class: 'card-meta' }, heroMeta),
        ]),
      ]),
      el('div', { class: 'detail-actions' }, [
        el('button', {
          type: 'button',
          class: saved ? 'secondary-btn' : 'primary-btn',
          dataset: { action: 'toggle-save' },
          onclick: () => {
            toggleSave(data);
            rerenderDetailKeepScroll(entry);
          },
        }, [icon(saved ? 'savedFilled' : 'saved'), el('span', { text: tide.t(saved ? 'action.saved' : 'action.save') })]),
        el('button', {
          type: 'button',
          class: 'secondary-btn',
          dataset: { action: 'open-original' },
          onclick: () => openOriginal(pageUrl),
        }, [icon('external'), el('span', { text: tide.t('action.openOriginal') })]),
      ]),
    ]);
    scroll.appendChild(heroCard);

    if (entry.error && !entry.detail) {
      scroll.appendChild(renderStateBox({
        icon: 'alert',
        title: tide.t('error.detailLoad'),
        desc: errorMessage(entry.error),
        actionLabel: tide.t('action.retry'),
        onAction: () => loadDetailData(entry, true),
      }));
      return el('section', { class: 'view' + (entry.entering ? ' slide-enter' : '') }, [header, scroll]);
    }

    if (entry.loading && !entry.detail) {
      scroll.appendChild(el('div', { class: 'detail-card ghost' }, [
        el('div', { class: 'ghost-block ghost-line', style: 'width: 35%; height: 16px;' }),
        el('div', { class: 'ghost-block ghost-line full' }),
        el('div', { class: 'ghost-block ghost-line full' }),
        el('div', { class: 'ghost-block ghost-line short' }),
      ]));
      return el('section', { class: 'view' + (entry.entering ? ' slide-enter' : '') }, [header, scroll]);
    }

    /* Rating distribution (10-bar histogram) */
    if (entry.detail && entry.detail.rating && entry.detail.rating.bars) {
      const r = entry.detail.rating;
      const barsEl = el('div', { class: 'rating-bars', dataset: { ratingBars: '10' } }, r.bars.map(bar =>
        el('div', { class: 'rating-row' }, [
          el('span', { class: 'rating-label', text: String(bar.score) }),
          el('div', { class: 'rating-track' }, [
            el('div', { class: 'rating-fill', style: 'width:' + (bar.ratio * 100).toFixed(1) + '%' }),
          ]),
          el('span', { class: 'rating-count', text: bar.pct + '%' }),
        ])
      ));
      const ratingChildren = [
        el('h3', { class: 'detail-section-title' }, [
          el('span', { text: tide.t('detail.rating') }),
          r.total > 0 ? el('span', { class: 'detail-section-meta', text: tide.t('meta.votes', { n: r.total }) }) : null,
        ]),
        barsEl,
      ];
      if (entry.detail.collection) {
        const c = entry.detail.collection;
        if (c.wish + c.collect + c.doing + c.onHold + c.dropped > 0) {
          ratingChildren.push(el('div', { class: 'collection-grid' }, [
            ['wish', c.wish],
            ['doing', c.doing],
            ['collect', c.collect],
            ['onHold', c.onHold],
            ['dropped', c.dropped],
          ].map(([k, val]) =>
            el('div', { class: 'col-cell' }, [
              el('div', { class: 'col-num', text: String(val) }),
              el('div', { class: 'col-label', text: tide.t('detail.' + k) }),
            ])
          )));
        }
      }
      scroll.appendChild(el('div', { class: 'detail-card' }, ratingChildren));
    }

    /* Summary */
    if (entry.detail) {
      const sumText = entry.detail.summary || '';
      const isLong = sumText.length > 180;
      const sumChildren = [
        el('h3', { class: 'detail-section-title', text: tide.t('detail.summary') }),
        el('p', {
          class: 'detail-summary' + (isLong && !entry.summaryExpanded ? ' clamped' : ''),
          text: sumText || tide.t('detail.noSummary'),
        }),
      ];
      if (isLong) {
        sumChildren.push(el('button', {
          type: 'button',
          class: 'link-btn',
          text: tide.t(entry.summaryExpanded ? 'action.collapse' : 'action.expand'),
          onclick: () => {
            entry.summaryExpanded = !entry.summaryExpanded;
            rerenderDetailKeepScroll(entry);
          },
        }));
      }
      scroll.appendChild(el('div', { class: 'detail-card' }, sumChildren));
    }

    /* Clickable tags */
    if (entry.detail && entry.detail.tags && entry.detail.tags.length > 0) {
      scroll.appendChild(el('div', { class: 'detail-card' }, [
        el('h3', { class: 'detail-section-title', text: tide.t('detail.tags') }),
        el('div', { class: 'chip-wrap' }, entry.detail.tags.slice(0, 18).map(t =>
          el('button', {
            type: 'button',
            class: 'chip',
            dataset: { tag: t.name },
            onclick: () => jumpToTagSearch(t.name),
          }, [
            el('span', { text: t.name }),
            t.count > 0 ? el('span', { class: 'chip-count', text: String(t.count) }) : null,
          ])
        )),
      ]));
    }

    /* Episodes */
    if (entry.episodes && entry.episodes.items && entry.episodes.items.length > 0) {
      const eps = entry.episodes.items;
      const limit = entry.epsExpanded ? eps.length : Math.min(eps.length, 16);
      const shown = eps.slice(0, limit);
      const epTypeKey = t => t === 0 ? 'detail.epMain' : t === 1 ? 'detail.epSp' : t === 2 ? 'detail.epOp' : t === 3 ? 'detail.epEd' : 'detail.epOther';
      const epChildren = [
        el('h3', { class: 'detail-section-title' }, [
          el('span', { text: tide.t('detail.episodes') }),
          el('span', { class: 'detail-section-meta', text: tide.t('detail.epCount', { n: entry.episodes.total || eps.length }) }),
        ]),
        el('div', { class: 'ep-list' }, shown.map(ep => {
          const epTitle = ep.nameCn || ep.name || tide.t('detail.epUntitled', { n: ep.label });
          const epSub = ep.nameCn && ep.name && ep.nameCn !== ep.name ? ep.name : '';
          const metaParts = [];
          if (ep.type !== 0) metaParts.push(tide.t(epTypeKey(ep.type)));
          if (ep.airdate) metaParts.push(ep.airdate);
          if (ep.duration) metaParts.push(ep.duration);
          return el('div', { class: 'ep-row' }, [
            el('span', { class: 'ep-num' + (ep.type !== 0 ? ' sp' : ''), text: ep.label }),
            el('div', { class: 'ep-info' }, [
              el('div', { class: 'ep-title', text: epTitle }),
              epSub || metaParts.length > 0
                ? el('div', { class: 'ep-meta', text: [epSub].concat(metaParts).filter(Boolean).join(' · ') })
                : null,
            ]),
          ]);
        })),
      ];
      if (eps.length > 16) {
        epChildren.push(el('button', {
          type: 'button',
          class: 'link-btn',
          text: entry.epsExpanded ? tide.t('action.collapse') : tide.t('detail.showAllEps', { n: eps.length }),
          onclick: () => {
            entry.epsExpanded = !entry.epsExpanded;
            rerenderDetailKeepScroll(entry);
          },
        }));
      }
      scroll.appendChild(el('div', { class: 'detail-card' }, epChildren));
    }

    /* Characters */
    if (entry.characters && entry.characters.length > 0) {
      scroll.appendChild(el('div', { class: 'detail-card' }, [
        el('h3', { class: 'detail-section-title' }, [
          el('span', { text: tide.t('detail.characters') }),
          el('span', { class: 'detail-section-meta', text: String(entry.characters.length) }),
        ]),
        el('div', { class: 'rail' }, entry.characters.slice(0, 24).map(c =>
          el('div', { class: 'person-card' }, [
            makeAvatar(c.image, c.name),
            el('div', { class: 'person-name', text: c.name }),
            el('div', { class: 'person-role', text: c.actor ? tide.t('detail.cv', { name: c.actor }) : c.relation }),
          ])
        )),
      ]));
    }

    /* Staff */
    if (entry.persons && entry.persons.length > 0) {
      scroll.appendChild(el('div', { class: 'detail-card' }, [
        el('h3', { class: 'detail-section-title' }, [
          el('span', { text: tide.t('detail.staff') }),
          el('span', { class: 'detail-section-meta', text: String(entry.persons.length) }),
        ]),
        el('div', { class: 'rail' }, entry.persons.slice(0, 24).map(p =>
          el('div', { class: 'person-card' }, [
            makeAvatar(p.image, p.name),
            el('div', { class: 'person-name', text: p.name }),
            el('div', { class: 'person-role', text: p.relation }),
          ])
        )),
      ]));
    }

    /* Infobox */
    if (entry.detail && entry.detail.infobox && entry.detail.infobox.length > 0) {
      const box = entry.detail.infobox;
      const shown = entry.infoExpanded ? box : box.slice(0, 10);
      const infoChildren = [
        el('h3', { class: 'detail-section-title', text: tide.t('detail.infobox') }),
        el('div', { class: 'info-list' }, shown.map(row =>
          el('div', { class: 'info-row' }, [
            el('div', { class: 'info-key', text: row.key }),
            el('div', { class: 'info-value', text: row.value }),
          ])
        )),
      ];
      if (box.length > 10) {
        infoChildren.push(el('button', {
          type: 'button',
          class: 'link-btn',
          text: entry.infoExpanded ? tide.t('action.collapse') : tide.t('detail.showAllInfo'),
          onclick: () => {
            entry.infoExpanded = !entry.infoExpanded;
            rerenderDetailKeepScroll(entry);
          },
        }));
      }
      scroll.appendChild(el('div', { class: 'detail-card' }, infoChildren));
    }

    return el('section', { class: 'view' + (entry.entering ? ' slide-enter' : '') }, [header, scroll]);
  }

  function scrollActiveChipIntoView() {
    const strip = appRoot.querySelector('.strip');
    if (!strip) return;
    const active = strip.querySelector('.pill.active');
    if (!active) return;
    const target = active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2;
    strip.scrollLeft = Math.max(0, target);
  }

  function render() {
    appRoot.textContent = '';
    if (state.stack.length > 0) {
      const top = state.stack[state.stack.length - 1];
      appRoot.appendChild(renderDetailView(top));
      return;
    }
    if (state.activeTab === 'calendar') {
      appRoot.appendChild(renderCalendarView());
      scrollActiveChipIntoView();
    } else if (state.activeTab === 'browse') appRoot.appendChild(renderBrowseView());
    else if (state.activeTab === 'search') appRoot.appendChild(renderSearchView());
    else appRoot.appendChild(renderSavedView());
  }

  /* Resume handling */
  if (typeof tide !== 'undefined' && tide.app) {
    tide.app.onresume = ({ away }) => {
      if (away > RESUME_REFRESH_MS && state.stack.length === 0) {
        if (state.activeTab === 'calendar') loadCalendar({ quiet: true, force: true });
        else if (state.activeTab === 'browse') loadBrowse({ quiet: true, force: true });
      }
    };
  }

  /* Boot */
  state.saved = readList(STORAGE_SAVED);
  state.history = readList(STORAGE_HISTORY);
  state.recent = readList(STORAGE_RECENT);

  // Keep esc helper referenced cleanly
  void esc;

  render();
  loadCalendar();
})();
