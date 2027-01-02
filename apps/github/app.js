(function () {
  'use strict';

  const STORAGE_SAVED = 'gh_saved_v1';
  const STORAGE_HISTORY = 'gh_history_v1';
  const STORAGE_PREFS = 'gh_prefs_v1';
  const MAX_HISTORY = 100;
  const TR_FROM = ['en', 'ja', 'zh-Hant', 'ko'];
  const TR_MAX_TEXTS = 180;
  const TR_MAX_CHARS = 4800;
  const TR_MAX_TOTAL = 45000;

  const appEl = document.getElementById('app');
  const modalRoot = document.getElementById('modal-root');
  const toastEl = document.getElementById('toast');

  const ICONS = {
    flame: '<svg class="ic" viewBox="0 0 24 24"><path d="M12 3s4 4 4 8a4 4 0 0 1-8 0c0-1.6.7-3.1 1.5-4-.2 1.8.8 2.7 1.5 2.7-.2-2.4.5-4.7 1-6.7Z"/><path d="M12 21a7 7 0 0 0 7-7c0-4.2-3.5-8.5-7-11-3.5 2.5-7 6.8-7 11a7 7 0 0 0 7 7Z"/></svg>',
    search: '<svg class="ic" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    bookmark: '<svg class="ic" viewBox="0 0 24 24"><path d="M6 4h12a1 1 0 0 1 1 1v16l-7-4-7 4V5a1 1 0 0 1 1-1Z"/></svg>',
    clock: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    back: '<svg class="ic" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>',
    refresh: '<svg class="ic" viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/></svg>',
    star: '<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9L12 3Z"/></svg>',
    fork: '<svg class="ic ic-sm" viewBox="0 0 24 24"><circle cx="6" cy="5" r="2.5"/><circle cx="18" cy="5" r="2.5"/><circle cx="12" cy="19" r="2.5"/><path d="M6 7.5v2a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3v-2M12 12.5v4"/></svg>',
    external: '<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="M14 4h6v6"/><path d="M20 4 10 14"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
    trash: '<svg class="ic" viewBox="0 0 24 24"><path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/></svg>',
    chev: '<svg class="ic ic-sm rel-chev" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>',
    translate: '<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="M4 5h12M10 3v2M6 5c1 4.5 4 8.5 8 10"/><path d="M13 5c-.8 4-3.5 7.5-7.5 9.5"/><path d="m14 20 3.5-8 3.5 8M15.2 17.5h4.6"/></svg>',
    alert: '<svg class="ic" viewBox="0 0 24 24"><path d="M12 4 3 20h18L12 4Z"/><path d="M12 10v4M12 17h.01"/></svg>',
    shield: '<svg class="ic" viewBox="0 0 24 24"><path d="M12 3 4 6v6c0 5 3.5 8.5 8 9 4.5-.5 8-4 8-9V6l-8-3Z"/><path d="M12 8v4M12 16h.01"/></svg>',
    inbox: '<svg class="ic" viewBox="0 0 24 24"><path d="M3 13h5l2 3h4l2-3h5"/><path d="M5 5h14l2 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6l2-8Z"/></svg>',
  };

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtNum(n) {
    const v = Number(n) || 0;
    if (v >= 100000) return Math.round(v / 1000) + 'k';
    if (v >= 1000) return (v / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    return String(v);
  }

  function fmtDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString(tide.locale || 'zh-Hans', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  function fmtAgo(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    const diff = Date.now() - d.getTime();
    if (isNaN(diff)) return '';
    const mins = Math.floor(diff / 60000);
    if (mins < 2) return tide.t('ago.now');
    if (mins < 60) return tide.t('ago.minutes', { n: mins });
    const hours = Math.floor(mins / 60);
    if (hours < 24) return tide.t('ago.hours', { n: hours });
    const days = Math.floor(hours / 24);
    if (days < 30) return tide.t('ago.days', { n: days });
    return fmtDate(iso);
  }

  function readStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeStorage(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // ignore quota errors
    }
  }

  function loadPrefs() {
    const p = readStorage(STORAGE_PREFS, {});
    return {
      period: ['daily', 'weekly', 'monthly'].includes(p.period) ? p.period : 'daily',
      language: typeof p.language === 'string' ? p.language : '',
      sort: ['best', 'stars', 'forks', 'updated'].includes(p.sort) ? p.sort : 'best',
    };
  }

  const prefs = loadPrefs();
  let savedList = readStorage(STORAGE_SAVED, []);
  if (!Array.isArray(savedList)) savedList = [];
  let historyList = readStorage(STORAGE_HISTORY, []);
  if (!Array.isArray(historyList)) historyList = [];

  const state = {
    tab: 'trending',
    tabScroll: { trending: 0, search: 0, saved: 0, history: 0 },
    trending: { items: [], loading: false, error: null, loadedKey: '' },
    search: { query: '', items: [], totalCount: 0, page: 1, hasMore: false, loading: false, loadingMore: false, error: null, searched: false },
    detail: null,
  };

  let toastTimer = 0;
  function toast(msg) {
    if (!toastEl || !msg) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2400);
  }

  function savePrefs() {
    writeStorage(STORAGE_PREFS, prefs);
  }

  function isSaved(fullName) {
    return savedList.some((r) => r.fullName === fullName);
  }

  function compactRepo(repo) {
    return {
      fullName: repo.fullName,
      owner: repo.owner,
      name: repo.name,
      avatar: repo.avatar || '',
      description: repo.description ? String(repo.description).slice(0, 400) : '',
      language: repo.language || '',
      languageColor: repo.languageColor || Site.colorForLanguage(repo.language),
      stars: Number(repo.stars) || 0,
      forks: Number(repo.forks) || 0,
      url: repo.url || Site.WEB_BASE + '/' + repo.fullName,
      savedAt: Date.now(),
    };
  }

  function toggleSaved(repo) {
    const idx = savedList.findIndex((r) => r.fullName === repo.fullName);
    if (idx !== -1) {
      savedList.splice(idx, 1);
      writeStorage(STORAGE_SAVED, savedList);
      toast(tide.t('detail.saved.removed'));
      return false;
    }
    savedList.unshift(compactRepo(repo));
    writeStorage(STORAGE_SAVED, savedList);
    toast(tide.t('detail.saved.added'));
    return true;
  }

  function removeSaved(fullName) {
    savedList = savedList.filter((r) => r.fullName !== fullName);
    writeStorage(STORAGE_SAVED, savedList);
    toast(tide.t('saved.deleted'));
  }

  function recordHistory(repo) {
    historyList = historyList.filter((r) => r.fullName !== repo.fullName);
    historyList.unshift(compactRepo(repo));
    if (historyList.length > MAX_HISTORY) historyList.length = MAX_HISTORY;
    writeStorage(STORAGE_HISTORY, historyList);
  }

  function removeHistory(fullName) {
    historyList = historyList.filter((r) => r.fullName !== fullName);
    writeStorage(STORAGE_HISTORY, historyList);
    toast(tide.t('history.deleted'));
  }

  function openExternal(url) {
    if (!url) return;
    if (typeof tide.openPage !== 'function' || tide.version < 7) {
      Promise.resolve(tide.openURL(url)).catch(() => toast(tide.t('error.openURL')));
      return;
    }
    tide.openPage(url).catch((err) => {
      if (err && err.code === 'limit') return;
      toast(tide.t('error.openURL'));
    });
  }

  function formatError(err, fallbackKey) {
    if (!err) return { title: tide.t(fallbackKey), text: '', verify: false };
    if (err.code === 'verification') {
      return { title: tide.t('verify.title'), text: tide.t('verify.text'), verify: true };
    }
    if (err.code === 'rate_limit') {
      const text = err.retryMinutes
        ? tide.t('error.rateLimit', { min: err.retryMinutes })
        : tide.t('error.rateLimitSoon');
      return { title: tide.t(fallbackKey), text, verify: false };
    }
    if (err.code === 'http' && err.status) {
      return { title: tide.t(fallbackKey), text: tide.t('error.http', { status: err.status }), verify: false };
    }
    if (err.code === 'format') {
      return { title: tide.t(fallbackKey), text: tide.t('error.format'), verify: false };
    }
    return { title: tide.t(fallbackKey), text: err.message || tide.t(fallbackKey), verify: false };
  }

  function periodLabel(period) {
    if (period === 'weekly') return tide.t('period.weekly');
    if (period === 'monthly') return tide.t('period.monthly');
    return tide.t('period.daily');
  }

  function gainLabel(repo) {
    const n = fmtNum(repo.periodStars);
    if (repo.period === 'weekly') return tide.t('stars.weekly', { n });
    if (repo.period === 'monthly') return tide.t('stars.monthly', { n });
    if (repo.period === 'daily') return tide.t('stars.daily', { n });
    return tide.t('stars.period', { n });
  }

  function langDisplayName(code) {
    const c = String(code || '').toLowerCase();
    if (c.startsWith('en')) return tide.t('translate.lang.en');
    if (c.startsWith('ja')) return tide.t('translate.lang.ja');
    if (c.startsWith('ko')) return tide.t('translate.lang.ko');
    if (c.startsWith('zh-hant') || c.startsWith('zh-tw') || c.startsWith('zh-hk')) return tide.t('translate.lang.zh-Hant');
    return tide.t('translate.lang.other');
  }

  function skeletonHtml(count) {
    let html = '<div class="list">';
    for (let i = 0; i < count; i++) {
      html += '<div class="ghost" aria-hidden="true"><i class="w40"></i><i class="w90"></i><i class="w70"></i><i class="w50"></i></div>';
    }
    return html + '</div>';
  }

  function stateCardHtml({ icon, cls, title, text, retryAction }) {
    return (
      '<div class="state ' + (cls || '') + '">' +
      icon +
      '<strong>' + esc(title) + '</strong>' +
      (text ? '<p>' + esc(text) + '</p>' : '') +
      (retryAction
        ? '<button type="button" class="btn btn-primary" data-act="' + esc(retryAction) + '">' + esc(tide.t('retry')) + '</button>'
        : '') +
      '</div>'
    );
  }

  function repoCardHtml(repo, opts) {
    const options = opts || {};
    const initial = esc((repo.owner || repo.name || 'G').charAt(0).toUpperCase());
    const lazyAttr = options.eager ? '' : ' loading="lazy"';
    const avatarHtml = repo.avatar
      ? '<img class="repo-avatar" src="' + esc(repo.avatar) + '" alt=""' + lazyAttr + ' decoding="async" referrerpolicy="no-referrer" data-avatar-initial="' + initial + '">'
      : '<span class="repo-avatar-fallback" aria-hidden="true">' + initial + '</span>';
    const langHtml = repo.language
      ? '<span class="stat"><span class="pill-dot" style="background:' + esc(repo.languageColor || Site.colorForLanguage(repo.language)) + '"></span>' + esc(repo.language) + '</span>'
      : '';
    const gainHtml = repo.periodStars
      ? '<span class="stat stat-gain">' + esc(gainLabel(repo)) + '</span>'
      : '';
    const rankHtml = options.showRank && repo.rank
      ? '<span class="repo-rank">#' + esc(repo.rank) + '</span>'
      : '';
    const delBtn = options.deletable
      ? '<button type="button" class="repo-del" data-del="' + esc(repo.fullName) + '" aria-label="' + esc(tide.t('item.delete', { name: repo.fullName })) + '">' + ICONS.trash + '</button>'
      : '';

    return (
      '<div class="repo-wrap">' +
      '<button type="button" class="repo" data-open-repo="' + esc(repo.fullName) + '">' +
      '<div class="repo-head">' +
      avatarHtml +
      '<span class="repo-name"><span class="owner">' + esc(repo.owner) + ' / </span>' + esc(repo.name) + '</span>' +
      rankHtml +
      '</div>' +
      (repo.description ? '<p class="repo-desc">' + esc(repo.description) + '</p>' : '') +
      '<div class="repo-stats">' +
      langHtml +
      '<span class="stat">' + ICONS.star + esc(fmtNum(repo.stars)) + '</span>' +
      '<span class="stat">' + ICONS.fork + esc(fmtNum(repo.forks)) + '</span>' +
      gainHtml +
      '</div>' +
      '</button>' +
      delBtn +
      '</div>'
    );
  }

  function tabBarHtml() {
    const tabs = [
      { id: 'trending', label: tide.t('tab.trending'), icon: ICONS.flame },
      { id: 'search', label: tide.t('tab.search'), icon: ICONS.search },
      { id: 'saved', label: tide.t('tab.saved'), icon: ICONS.bookmark },
      { id: 'history', label: tide.t('tab.history'), icon: ICONS.clock },
    ];
    return (
      '<nav class="tabbar" role="tablist">' +
      tabs.map((t) => (
        '<button type="button" role="tab" data-tab="' + t.id + '"' +
        (state.tab === t.id ? ' aria-current="page" aria-selected="true"' : ' aria-selected="false"') +
        '>' + t.icon + '<span>' + esc(t.label) + '</span></button>'
      )).join('') +
      '</nav>'
    );
  }

  function currentScrollEl() {
    return appEl.querySelector('.scroll');
  }

  function rememberTabScroll() {
    if (state.detail) return;
    const sc = currentScrollEl();
    if (sc) state.tabScroll[state.tab] = sc.scrollTop;
  }

  function restoreTabScroll() {
    const sc = currentScrollEl();
    if (sc) sc.scrollTop = state.tabScroll[state.tab] || 0;
  }

  function closeModal() {
    modalRoot.hidden = true;
    modalRoot.innerHTML = '';
    document.removeEventListener('keydown', onModalKey);
  }

  function onModalKey(e) {
    if (e.key === 'Escape') {
      closeModal();
    }
  }

  function openConfirmModal({ title, text, onConfirm }) {
    modalRoot.innerHTML = (
      '<div class="modal-backdrop" data-modal-backdrop>' +
      '<div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="confirm-title">' +
      '<h2 id="confirm-title">' + esc(title) + '</h2>' +
      '<p>' + esc(text) + '</p>' +
      '<div class="modal-acts">' +
      '<button type="button" class="btn btn-soft" data-modal-cancel>' + esc(tide.t('confirm.cancel')) + '</button>' +
      '<button type="button" class="btn btn-danger" data-modal-ok>' + esc(tide.t('confirm.clear')) + '</button>' +
      '</div>' +
      '</div>' +
      '</div>'
    );
    modalRoot.hidden = false;
    const cancelBtn = modalRoot.querySelector('[data-modal-cancel]');
    const okBtn = modalRoot.querySelector('[data-modal-ok]');
    const backdrop = modalRoot.querySelector('[data-modal-backdrop]');

    cancelBtn.addEventListener('click', closeModal);
    okBtn.addEventListener('click', () => {
      closeModal();
      onConfirm();
    });
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal();
    });
    document.addEventListener('keydown', onModalKey);
    cancelBtn.focus();
  }

  // Rendering: Main Tabs
  function renderHome() {
    let bodyHtml = '';
    let subHeaderHtml = '';
    const titleText =
      state.tab === 'saved' ? tide.t('saved.title') :
      state.tab === 'history' ? tide.t('history.title') :
      state.tab === 'search' ? tide.t('tab.search') :
      tide.t('name');

    if (state.tab === 'trending') {
      const periods = ['daily', 'weekly', 'monthly'];
      subHeaderHtml = (
        '<div class="filters">' +
        '<div class="seg" role="group" aria-label="' + esc(tide.t('period.label')) + '">' +
        periods.map((p) => (
          '<button type="button" data-period="' + p + '" aria-pressed="' + (prefs.period === p ? 'true' : 'false') + '">' +
          esc(periodLabel(p)) + '</button>'
        )).join('') +
        '</div>' +
        '<div class="pills" role="group" aria-label="' + esc(tide.t('lang.label')) + '">' +
        Site.LANGUAGES.map((l) => {
          const label = l.labelKey ? tide.t('lang.all') : l.label;
          const dot = l.color ? '<span class="pill-dot" style="background:' + esc(l.color) + '"></span>' : '';
          return '<button type="button" class="pill" data-lang="' + esc(l.id) + '" aria-pressed="' + (prefs.language === l.id ? 'true' : 'false') + '">' + dot + esc(label) + '</button>';
        }).join('') +
        '</div>' +
        '</div>'
      );

      if (state.trending.loading && !state.trending.items.length) {
        bodyHtml = skeletonHtml(6);
      } else if (state.trending.error && !state.trending.items.length) {
        const info = formatError(state.trending.error, 'error.trending');
        bodyHtml = stateCardHtml({
          icon: info.verify ? ICONS.shield : ICONS.alert,
          cls: info.verify ? 'verify' : 'err',
          title: info.title,
          text: info.text,
          retryAction: 'retry-trending',
        });
      } else if (!state.trending.items.length) {
        bodyHtml = stateCardHtml({
          icon: ICONS.inbox,
          title: tide.t('empty.trending.title'),
          text: tide.t('empty.trending.text'),
        });
      } else {
        bodyHtml = '<div class="list">' + state.trending.items.map((r, i) => repoCardHtml(r, { showRank: true, eager: i < 10 })).join('') + '</div>';
      }
    } else if (state.tab === 'search') {
      const sorts = [
        { id: 'best', label: tide.t('search.sort.best') },
        { id: 'stars', label: tide.t('search.sort.stars') },
        { id: 'forks', label: tide.t('search.sort.forks') },
        { id: 'updated', label: tide.t('search.sort.updated') },
      ];
      subHeaderHtml = (
        '<div class="search-bar">' +
        '<form class="search-form" id="search-form">' +
        '<div class="search-input-wrap">' + ICONS.search +
        '<input type="search" class="search-input" id="search-input" value="' + esc(state.search.query) + '" placeholder="' + esc(tide.t('search.placeholder')) + '" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false">' +
        '</div>' +
        '<button type="submit" class="btn btn-primary">' + esc(tide.t('search.submit')) + '</button>' +
        '</form>' +
        '<div class="seg" role="group">' +
        sorts.map((s) => (
          '<button type="button" data-sort="' + s.id + '" aria-pressed="' + (prefs.sort === s.id ? 'true' : 'false') + '">' +
          esc(s.label) + '</button>'
        )).join('') +
        '</div>' +
        '</div>'
      );

      if (state.search.loading) {
        bodyHtml = skeletonHtml(5);
      } else if (state.search.error && !state.search.items.length) {
        const info = formatError(state.search.error, 'error.search');
        bodyHtml = stateCardHtml({
          icon: info.verify ? ICONS.shield : ICONS.alert,
          cls: info.verify ? 'verify' : 'err',
          title: info.title,
          text: info.text,
          retryAction: 'retry-search',
        });
      } else if (!state.search.searched) {
        bodyHtml = stateCardHtml({
          icon: ICONS.search,
          title: tide.t('search.hint.title'),
          text: tide.t('search.hint.text'),
        });
      } else if (!state.search.items.length) {
        bodyHtml = stateCardHtml({
          icon: ICONS.inbox,
          title: tide.t('search.empty.title'),
          text: tide.t('search.empty.text'),
        });
      } else {
        bodyHtml = (
          '<div class="list-meta"><span>' + esc(tide.t('search.count', { n: state.search.totalCount.toLocaleString(tide.locale || 'zh-Hans') })) + '</span></div>' +
          '<div class="list">' + state.search.items.map((r, i) => repoCardHtml(r, { eager: i < 10 })).join('') + '</div>' +
          (state.search.hasMore
            ? '<button type="button" class="btn btn-soft load-more" data-act="search-more"' + (state.search.loadingMore ? ' disabled' : '') + '>' +
              esc(state.search.loadingMore ? tide.t('search.loadingMore') : tide.t('search.more')) + '</button>'
            : '')
        );
      }
    } else if (state.tab === 'saved') {
      if (!savedList.length) {
        bodyHtml = stateCardHtml({
          icon: ICONS.bookmark,
          title: tide.t('saved.empty.title'),
          text: tide.t('saved.empty.text'),
        });
      } else {
        bodyHtml = (
          '<div class="section-bar">' +
          '<span>' + esc(tide.t('saved.count', { n: savedList.length })) + '</span>' +
          '<button type="button" class="btn btn-danger-soft" data-act="clear-saved">' + esc(tide.t('saved.clear')) + '</button>' +
          '</div>' +
          '<div class="list">' + savedList.map((r, i) => repoCardHtml(r, { deletable: true, eager: i < 10 })).join('') + '</div>'
        );
      }
    } else if (state.tab === 'history') {
      if (!historyList.length) {
        bodyHtml = stateCardHtml({
          icon: ICONS.clock,
          title: tide.t('history.empty.title'),
          text: tide.t('history.empty.text'),
        });
      } else {
        bodyHtml = (
          '<div class="section-bar">' +
          '<span>' + esc(tide.t('history.count', { n: historyList.length })) + '</span>' +
          '<button type="button" class="btn btn-danger-soft" data-act="clear-history">' + esc(tide.t('history.clear')) + '</button>' +
          '</div>' +
          '<div class="list">' + historyList.map((r, i) => repoCardHtml(r, { deletable: true, eager: i < 10 })).join('') + '</div>'
        );
      }
    }

    const refreshBtn = state.tab === 'trending'
      ? '<div class="top-tools"><button type="button" class="icon-btn' + (state.trending.loading ? ' spinning' : '') + '" data-act="refresh-trending" aria-label="' + esc(tide.t('refresh')) + '"' + (state.trending.loading ? ' disabled' : '') + '>' + ICONS.refresh + '</button></div>'
      : '';

    appEl.innerHTML = (
      '<section class="view home">' +
      '<header class="top">' +
      '<div class="brand">' +
      (state.tab === 'trending' ? '<img class="brand-mark" src="icon.png" alt="">' : '') +
      '<h1>' + esc(titleText) + '</h1>' +
      '</div>' +
      refreshBtn +
      '</header>' +
      subHeaderHtml +
      '<main class="scroll" id="main-scroll">' + bodyHtml + '</main>' +
      tabBarHtml() +
      '</section>'
    );

    bindHomeEvents();
    restoreTabScroll();
  }

  function bindHomeEvents() {
    appEl.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.tab;
        if (next === state.tab) return;
        rememberTabScroll();
        state.tab = next;
        renderHome();
      });
    });

    appEl.querySelectorAll('[data-period]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = btn.dataset.period;
        if (p === prefs.period) return;
        prefs.period = p;
        savePrefs();
        state.tabScroll.trending = 0;
        loadTrending({ quiet: false });
      });
    });

    appEl.querySelectorAll('[data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const l = btn.dataset.lang;
        if (l === prefs.language) return;
        prefs.language = l;
        savePrefs();
        state.tabScroll.trending = 0;
        loadTrending({ quiet: false });
      });
    });

    appEl.querySelectorAll('[data-sort]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = btn.dataset.sort;
        if (s === prefs.sort) return;
        prefs.sort = s;
        savePrefs();
        if (state.search.query.trim()) {
          runSearch(state.search.query, 1);
        } else {
          renderHome();
        }
      });
    });

    const form = appEl.querySelector('#search-form');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = appEl.querySelector('#search-input');
        const q = input ? input.value.trim() : '';
        if (!q) return;
        state.search.query = q;
        state.tabScroll.search = 0;
        runSearch(q, 1);
      });
    }

    appEl.querySelectorAll('[data-open-repo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fullName = btn.dataset.openRepo;
        const seed = findRepoSeed(fullName);
        openDetail(fullName, seed);
      });
    });

    appEl.querySelectorAll('[data-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fullName = btn.dataset.del;
        if (state.tab === 'saved') removeSaved(fullName);
        else if (state.tab === 'history') removeHistory(fullName);
        renderHome();
      });
    });

    const refreshBtn = appEl.querySelector('[data-act="refresh-trending"]');
    if (refreshBtn) refreshBtn.addEventListener('click', () => loadTrending({ quiet: false, force: true }));

    const retryTrend = appEl.querySelector('[data-act="retry-trending"]');
    if (retryTrend) retryTrend.addEventListener('click', () => loadTrending({ quiet: false, force: true }));

    const retrySearch = appEl.querySelector('[data-act="retry-search"]');
    if (retrySearch) retrySearch.addEventListener('click', () => runSearch(state.search.query, 1));

    const moreBtn = appEl.querySelector('[data-act="search-more"]');
    if (moreBtn) moreBtn.addEventListener('click', () => runSearch(state.search.query, state.search.page + 1));

    const clearSaved = appEl.querySelector('[data-act="clear-saved"]');
    if (clearSaved) {
      clearSaved.addEventListener('click', () => {
        openConfirmModal({
          title: tide.t('saved.clear.title'),
          text: savedList.length === 1
            ? tide.t('saved.clear.textOne')
            : tide.t('saved.clear.text', { n: savedList.length }),
          onConfirm: () => {
            savedList = [];
            writeStorage(STORAGE_SAVED, savedList);
            toast(tide.t('saved.cleared'));
            renderHome();
          },
        });
      });
    }

    const clearHistory = appEl.querySelector('[data-act="clear-history"]');
    if (clearHistory) {
      clearHistory.addEventListener('click', () => {
        openConfirmModal({
          title: tide.t('history.clear.title'),
          text: historyList.length === 1
            ? tide.t('history.clear.textOne')
            : tide.t('history.clear.text', { n: historyList.length }),
          onConfirm: () => {
            historyList = [];
            writeStorage(STORAGE_HISTORY, historyList);
            toast(tide.t('history.cleared'));
            renderHome();
          },
        });
      });
    }
  }

  function findRepoSeed(fullName) {
    return (
      state.trending.items.find((r) => r.fullName === fullName) ||
      state.search.items.find((r) => r.fullName === fullName) ||
      savedList.find((r) => r.fullName === fullName) ||
      historyList.find((r) => r.fullName === fullName) ||
      { fullName, owner: fullName.split('/')[0], name: fullName.split('/')[1] || fullName, url: Site.WEB_BASE + '/' + fullName }
    );
  }

  async function loadTrending({ quiet = false, force = false } = {}) {
    const key = 'trend:' + (prefs.language || 'all') + ':' + prefs.period;
    const isSameKey = state.trending.loadedKey === key;

    if (!quiet && !isSameKey) {
      state.trending.items = [];
      state.trending.error = null;
      state.trending.loading = true;
      state.trending.loadedKey = key;
      if (!state.detail && state.tab === 'trending') renderHome();
    } else {
      state.trending.loading = true;
      if (!state.detail && state.tab === 'trending') {
        const rb = appEl.querySelector('[data-act="refresh-trending"]');
        if (rb) { rb.classList.add('spinning'); rb.disabled = true; }
      }
    }

    try {
      await tide.cache.show(
        key,
        () => Site.fetchTrending({ language: prefs.language, period: prefs.period }),
        (items, info) => {
          if (state.trending.loadedKey !== key) return;
          if (info.error) {
            state.trending.error = info.error;
            if (info.cached && items && items.length) {
              if (!state.detail && state.tab === 'trending') {
                toast(info.error.code === 'verification' ? tide.t('verify.toast') : tide.t('error.refresh'));
              }
            }
          } else {
            state.trending.items = Array.isArray(items) ? items : [];
            state.trending.error = null;
          }
          if (!state.detail && state.tab === 'trending') {
            const sc = currentScrollEl();
            const y = sc ? sc.scrollTop : state.tabScroll.trending;
            if (info.cached) state.trending.loading = true;
            else state.trending.loading = false;
            renderHome();
            const nextSc = currentScrollEl();
            if (nextSc && y > 0) nextSc.scrollTop = y;
          }
        },
        { fresh: force ? 0 : 5 * 60 * 1000 }
      );
    } catch (err) {
      if (state.trending.loadedKey === key) {
        state.trending.error = err;
        state.trending.loading = false;
        if (!state.detail && state.tab === 'trending') renderHome();
      }
    } finally {
      if (state.trending.loadedKey === key) {
        state.trending.loading = false;
        if (!state.detail && state.tab === 'trending') {
          const rb = appEl.querySelector('[data-act="refresh-trending"]');
          if (rb) { rb.classList.remove('spinning'); rb.disabled = false; }
        }
      }
    }
  }

  async function runSearch(query, page) {
    const q = String(query || '').trim();
    if (!q) return;
    const isMore = page > 1;
    state.search.query = q;
    state.search.searched = true;
    state.search.error = null;
    if (isMore) {
      state.search.loadingMore = true;
    } else {
      state.search.loading = true;
      state.search.items = [];
      state.search.page = 1;
    }
    if (!state.detail && state.tab === 'search') renderHome();

    const cacheKey = 'search:' + prefs.sort + ':' + page + ':' + q.toLowerCase().slice(0, 140);
    try {
      const res = await Site.searchRepos({ q, sort: prefs.sort, page });
      if (state.search.query !== q) return;
      state.search.totalCount = res.totalCount;
      state.search.page = page;
      state.search.hasMore = res.hasMore;
      state.search.items = isMore ? state.search.items.concat(res.items) : res.items;
      tide.cache.set(cacheKey, res).catch(() => {});
    } catch (err) {
      if (state.search.query !== q) return;
      if (!isMore) state.search.error = err;
      else toast(formatError(err, 'error.search').text);
    } finally {
      state.search.loading = false;
      state.search.loadingMore = false;
      if (!state.detail && state.tab === 'search') {
        const sc = currentScrollEl();
        const y = isMore && sc ? sc.scrollTop : 0;
        renderHome();
        const nextSc = currentScrollEl();
        if (nextSc && isMore) nextSc.scrollTop = y;
      }
    }
  }

  // Translation helper with limits & caching
  function trCacheKey(fullName, scope) {
    return 'tr:' + (tide.locale || 'zh-Hans') + ':' + fullName + ':' + scope;
  }

  async function translateTexts(texts, cacheKey) {
    if (typeof tide.translate !== 'function') {
      return { unavailable: true, items: texts, missingFrom: '' };
    }
    if (!texts.length) return { items: [], missingFrom: '' };

    const kept = await tide.cache.get(cacheKey).catch(() => null);
    if (kept && Array.isArray(kept.value) && kept.value.length === texts.length) {
      return { items: kept.value, missingFrom: '' };
    }

    const clipped = texts.slice(0, TR_MAX_TEXTS).map((t) => String(t || '').slice(0, TR_MAX_CHARS));
    const batches = [];
    let cur = [];
    let total = 0;
    for (const s of clipped) {
      if (cur.length && total + s.length > TR_MAX_TOTAL) {
        batches.push(cur);
        cur = [];
        total = 0;
      }
      cur.push(s);
      total += s.length;
    }
    if (cur.length) batches.push(cur);

    const out = [];
    let missingFrom = '';
    for (const batch of batches) {
      const results = await tide.translate(batch, { from: TR_FROM });
      for (const r of results) {
        out.push(r.text);
        if (!missingFrom && r.status === 'missing' && r.from) {
          missingFrom = r.from;
        }
      }
    }
    while (out.length < texts.length) out.push(texts[out.length]);

    if (!missingFrom) {
      tide.cache.set(cacheKey, out).catch(() => {});
    }
    return { items: out, missingFrom };
  }

  // Detail View
  function openDetail(fullName, seed) {
    if (!state.detail) {
      rememberTabScroll();
      history.pushState({ depth: 1, repo: fullName }, '');
    } else {
      history.pushState({ depth: (history.state && history.state.depth ? history.state.depth : 1) + 1, repo: fullName }, '');
    }

    const initialRepo = Object.assign({
      fullName,
      owner: fullName.split('/')[0] || '',
      name: fullName.split('/')[1] || fullName,
      avatar: '',
      description: '',
      language: '',
      languageColor: '#8b949e',
      stars: 0,
      forks: 0,
      openIssues: 0,
      license: '',
      homepage: '',
      topics: [],
      defaultBranch: 'main',
      updatedAt: '',
      url: Site.WEB_BASE + '/' + fullName,
    }, seed || {});

    recordHistory(initialRepo);

    state.detail = {
      fullName,
      repo: initialRepo,
      repoLoading: true,
      repoError: null,
      subtab: 'readme',
      readme: null,
      readmeLoading: true,
      readmeError: null,
      releases: null,
      releasesLoading: false,
      releasesError: null,
      tr: {
        active: false,
        busy: false,
        missingFrom: '',
        declined: false,
        desc: '',
        readmeBlocks: null,
        releaseBodies: null,
      },
    };

    renderDetail();
    loadDetailData(fullName);
  }

  function closeDetail() {
    if (!state.detail) return;
    state.detail = null;
    renderHome();
  }

  async function loadDetailData(fullName) {
    const isCurrent = () => state.detail && state.detail.fullName === fullName;

    // 1. Repo metadata (cache-first)
    tide.cache.show(
      'repo:' + fullName,
      () => Site.fetchRepo(fullName),
      (data, info) => {
        if (!isCurrent()) return;
        if (info.error) {
          state.detail.repoError = info.error;
        } else if (data) {
          state.detail.repo = Object.assign({}, state.detail.repo, data);
          state.detail.repoError = null;
          recordHistory(state.detail.repo);
        }
        state.detail.repoLoading = Boolean(info.cached);
        updateDetailHero();
      },
      { fresh: 10 * 60 * 1000 }
    ).catch((err) => {
      if (!isCurrent()) return;
      state.detail.repoLoading = false;
      state.detail.repoError = err;
      updateDetailHero();
    });

    // 2. README (cache-first)
    tide.cache.show(
      'readme:' + fullName,
      () => Site.fetchReadme(fullName),
      (data, info) => {
        if (!isCurrent()) return;
        if (info.error) {
          state.detail.readmeError = info.error;
        } else if (data) {
          state.detail.readme = data;
          state.detail.readmeError = null;
        }
        state.detail.readmeLoading = Boolean(info.cached);
        if (state.detail.subtab === 'readme') updateDetailContent();
      },
      { fresh: 30 * 60 * 1000 }
    ).catch((err) => {
      if (!isCurrent()) return;
      state.detail.readmeLoading = false;
      state.detail.readmeError = err;
      if (state.detail.subtab === 'readme') updateDetailContent();
    });
  }

  async function loadReleases(fullName, force = false) {
    const isCurrent = () => state.detail && state.detail.fullName === fullName;
    if (!isCurrent()) return;
    if (state.detail.releasesLoading) return;
    state.detail.releasesLoading = true;
    state.detail.releasesError = null;
    updateDetailContent();

    try {
      await tide.cache.show(
        'releases:' + fullName,
        () => Site.fetchReleases(fullName),
        (data, info) => {
          if (!isCurrent()) return;
          if (info.error) {
            state.detail.releasesError = info.error;
          } else if (Array.isArray(data)) {
            state.detail.releases = data;
            state.detail.releasesError = null;
          }
          state.detail.releasesLoading = Boolean(info.cached);
          if (state.detail.subtab === 'releases') updateDetailContent();
        },
        { fresh: force ? 0 : 15 * 60 * 1000 }
      );
    } catch (err) {
      if (!isCurrent()) return;
      state.detail.releasesLoading = false;
      state.detail.releasesError = err;
      if (state.detail.subtab === 'releases') updateDetailContent();
    }
  }

  function renderDetail() {
    const d = state.detail;
    if (!d) return;
    const saved = isSaved(d.fullName);

    appEl.innerHTML = (
      '<section class="view detail">' +
      '<header class="top detail-top">' +
      '<button type="button" class="icon-btn back" data-back aria-label="' + esc(tide.t('back')) + '">' + ICONS.back + '</button>' +
      '<h1>' + esc(d.fullName) + '</h1>' +
      '<div class="top-tools">' +
      '<button type="button" class="icon-btn" data-save aria-pressed="' + (saved ? 'true' : 'false') + '" aria-label="' + esc(saved ? tide.t('detail.saved') : tide.t('detail.save')) + '">' + ICONS.bookmark + '</button>' +
      '</div>' +
      '</header>' +
      '<main class="scroll" id="detail-scroll">' +
      '<div id="detail-hero"></div>' +
      '<div class="seg detail-tabs" role="tablist">' +
      '<button type="button" role="tab" data-subtab="readme" aria-pressed="' + (d.subtab === 'readme' ? 'true' : 'false') + '">' + esc(tide.t('detail.readme')) + '</button>' +
      '<button type="button" role="tab" data-subtab="releases" aria-pressed="' + (d.subtab === 'releases' ? 'true' : 'false') + '">' + esc(tide.t('detail.releases')) + '</button>' +
      '</div>' +
      '<div id="detail-tr-bar"></div>' +
      '<div id="detail-body"></div>' +
      '</main>' +
      '</section>'
    );

    appEl.querySelector('[data-back]').addEventListener('click', () => {
      if (history.state && history.state.depth) history.back();
      else closeDetail();
    });

    appEl.querySelector('[data-save]').addEventListener('click', (e) => {
      const nowSaved = toggleSaved(d.repo);
      const btn = e.currentTarget;
      btn.setAttribute('aria-pressed', nowSaved ? 'true' : 'false');
      btn.setAttribute('aria-label', nowSaved ? tide.t('detail.saved') : tide.t('detail.save'));
      const saveTextBtn = appEl.querySelector('[data-save-btn]');
      if (saveTextBtn) saveTextBtn.textContent = nowSaved ? tide.t('detail.saved') : tide.t('detail.save');
    });

    appEl.querySelectorAll('[data-subtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.subtab;
        if (next === d.subtab) return;
        d.subtab = next;
        appEl.querySelectorAll('[data-subtab]').forEach((b) => {
          b.setAttribute('aria-pressed', b.dataset.subtab === next ? 'true' : 'false');
        });
        if (next === 'releases' && !d.releases && !d.releasesLoading) {
          loadReleases(d.fullName);
        }
        updateDetailContent();
      });
    });

    updateDetailHero();
    updateDetailContent();
  }

  function updateDetailHero() {
    const holder = document.getElementById('detail-hero');
    const d = state.detail;
    if (!holder || !d) return;
    const r = d.repo;
    const saved = isSaved(d.fullName);
    const descShown = (d.tr.active && d.tr.desc) ? d.tr.desc : (r.description || tide.t('noDescription'));

    const avatarHtml = r.avatar
      ? '<img class="detail-avatar" src="' + esc(r.avatar) + '" alt="" referrerpolicy="no-referrer">'
      : '';
    const topicsHtml = r.topics && r.topics.length
      ? '<div class="topics">' + r.topics.map((t) => '<span class="topic-chip">' + esc(t) + '</span>').join('') + '</div>'
      : '';
    const metaParts = [];
    if (r.language) {
      metaParts.push('<span class="stat"><span class="pill-dot" style="background:' + esc(r.languageColor || Site.colorForLanguage(r.language)) + '"></span>' + esc(r.language) + '</span>');
    }
    if (r.license) {
      metaParts.push('<span>' + esc(tide.t('detail.license')) + ': ' + esc(r.license) + '</span>');
    }
    if (r.updatedAt) {
      metaParts.push('<span>' + esc(tide.t('detail.updated', { date: fmtAgo(r.updatedAt) })) + '</span>');
    }

    const homepageBtn = r.homepage && /^https?:\/\//i.test(r.homepage)
      ? '<button type="button" class="btn btn-soft" data-open-url="' + esc(r.homepage) + '">' + ICONS.external + esc(tide.t('detail.homepage')) + '</button>'
      : '';

    holder.innerHTML = (
      '<article class="detail-hero">' +
      '<div class="detail-id">' +
      avatarHtml +
      '<div class="detail-title-wrap">' +
      '<h2 class="detail-title">' + esc(r.fullName) + '</h2>' +
      (r.owner ? '<div class="detail-sub">' + esc(r.owner) + '</div>' : '') +
      '</div>' +
      '</div>' +
      '<p class="detail-desc">' + esc(descShown) + '</p>' +
      topicsHtml +
      '<div class="metrics-grid">' +
      '<div class="metric-box"><div class="metric-val">' + esc(fmtNum(r.stars)) + '</div><div class="metric-lbl">' + esc(tide.t('detail.stars')) + '</div></div>' +
      '<div class="metric-box"><div class="metric-val">' + esc(fmtNum(r.forks)) + '</div><div class="metric-lbl">' + esc(tide.t('detail.forks')) + '</div></div>' +
      '<div class="metric-box"><div class="metric-val">' + esc(fmtNum(r.openIssues)) + '</div><div class="metric-lbl">' + esc(tide.t('detail.issues')) + '</div></div>' +
      '</div>' +
      (metaParts.length ? '<div class="meta-row">' + metaParts.join('') + '</div>' : '') +
      '<div class="detail-acts">' +
      '<button type="button" class="btn btn-primary" data-open-url="' + esc(r.url) + '">' + ICONS.external + esc(tide.t('detail.open')) + '</button>' +
      homepageBtn +
      '<button type="button" class="btn btn-soft" data-save-btn>' + esc(saved ? tide.t('detail.saved') : tide.t('detail.save')) + '</button>' +
      '</div>' +
      '</article>'
    );

    holder.querySelectorAll('[data-open-url]').forEach((btn) => {
      btn.addEventListener('click', () => openExternal(btn.dataset.openUrl));
    });

    const saveTextBtn = holder.querySelector('[data-save-btn]');
    if (saveTextBtn) {
      saveTextBtn.addEventListener('click', () => {
        const nowSaved = toggleSaved(d.repo);
        saveTextBtn.textContent = nowSaved ? tide.t('detail.saved') : tide.t('detail.save');
        const topSave = appEl.querySelector('[data-save]');
        if (topSave) {
          topSave.setAttribute('aria-pressed', nowSaved ? 'true' : 'false');
          topSave.setAttribute('aria-label', nowSaved ? tide.t('detail.saved') : tide.t('detail.save'));
        }
      });
    }
  }

  function collectTranslatableTextNodes(container) {
    const nodes = [];
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || node.nodeValue.trim().length < 2) return NodeFilter.FILTER_REJECT;
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (parent.closest('code, pre, .md-code-lang')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    let n;
    while ((n = walker.nextNode())) nodes.push(n);
    return nodes;
  }

  function hasTranslatableContent(d) {
    if (!d) return false;
    if (d.subtab === 'readme') return Boolean(d.readme && !d.readme.missing && d.readme.text);
    if (d.subtab === 'releases') return Boolean(d.releases && d.releases.some((r) => r.body && r.body.trim()));
    return Boolean(d.repo && d.repo.description);
  }

  function updateTranslateBar() {
    const bar = document.getElementById('detail-tr-bar');
    const d = state.detail;
    if (!bar || !d) return;

    const canTranslate = typeof tide.translate === 'function';
    if (!canTranslate || !hasTranslatableContent(d)) {
      bar.innerHTML = '';
      return;
    }

    const label = d.tr.busy
      ? tide.t('translate.working')
      : d.tr.active
        ? tide.t('translate.original')
        : tide.t('translate.action');

    const statusBanner = d.tr.missingFrom
      ? (
        '<div class="tr-status">' +
        '<span>' + esc(tide.t('translate.missing', { lang: langDisplayName(d.tr.missingFrom) })) + '</span>' +
        '<button type="button" class="btn btn-primary" data-prepare-tr="' + esc(d.tr.missingFrom) + '">' + esc(tide.t('translate.download')) + '</button>' +
        '</div>'
      )
      : (d.tr.declined
        ? '<div class="tr-status"><span>' + esc(tide.t('translate.declined')) + '</span></div>'
        : '');

    bar.innerHTML = (
      '<div class="tr-bar">' +
      '<button type="button" class="tr-chip-btn" data-toggle-tr aria-pressed="' + (d.tr.active ? 'true' : 'false') + '"' + (d.tr.busy ? ' disabled' : '') + '>' +
      ICONS.translate + '<span>' + esc(label) + '</span>' +
      '</button>' +
      (d.tr.active && !d.tr.busy && !d.tr.missingFrom ? '<span class="tr-badge">' + esc(tide.t('translate.translated')) + '</span>' : '') +
      statusBanner +
      '</div>'
    );

    const toggleBtn = bar.querySelector('[data-toggle-tr]');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => handleTranslateToggle());
    }

    const prepBtn = bar.querySelector('[data-prepare-tr]');
    if (prepBtn) {
      prepBtn.addEventListener('click', async () => {
        const from = prepBtn.dataset.prepareTr;
        prepBtn.disabled = true;
        prepBtn.textContent = tide.t('translate.downloading');
        let ok = false;
        try {
          ok = await tide.prepareTranslation({ from });
        } catch {
          ok = false;
        }
        if (!state.detail || state.detail.fullName !== d.fullName) return;
        if (ok) {
          d.tr.missingFrom = '';
          d.tr.declined = false;
          d.tr.active = false;
          d.tr.readmeBlocks = null;
          d.tr.releaseBodies = null;
          handleTranslateToggle();
        } else {
          d.tr.declined = true;
          updateTranslateBar();
        }
      });
    }
  }

  async function handleTranslateToggle() {
    const d = state.detail;
    if (!d) return;
    if (typeof tide.translate !== 'function') {
      toast(tide.t('translate.unavailable'));
      return;
    }

    if (d.tr.active) {
      d.tr.active = false;
      updateDetailHero();
      updateDetailContent();
      return;
    }

    d.tr.busy = true;
    d.tr.declined = false;
    updateTranslateBar();

    try {
      let missingFrom = '';

      // 1. Translate description
      if (d.repo.description && !d.tr.desc) {
        const res = await translateTexts([d.repo.description], trCacheKey(d.fullName, 'desc'));
        if (!state.detail || state.detail.fullName !== d.fullName) return;
        d.tr.desc = res.items[0] || '';
        if (res.missingFrom && !missingFrom) missingFrom = res.missingFrom;
      }

      // 2. Translate currently visible README text nodes (preserving links/code/images/tables)
      if (d.subtab === 'readme' && d.readme && d.readme.text && !d.tr.readmeBlocks) {
        const panel = appEl.querySelector('#detail-body .panel');
        if (panel) {
          const textNodes = collectTranslatableTextNodes(panel);
          const originals = textNodes.map((n) => n.nodeValue.trim());
          if (originals.length) {
            const res = await translateTexts(originals, trCacheKey(d.fullName, 'readme-n:' + d.readme.text.length));
            if (!state.detail || state.detail.fullName !== d.fullName) return;
            d.tr.readmeBlocks = res.items;
            if (res.missingFrom && !missingFrom) missingFrom = res.missingFrom;
          }
        }
      }

      // 3. Translate Release notes
      if (d.subtab === 'releases' && d.releases && d.releases.length && !d.tr.releaseBodies) {
        const bodies = d.releases.map((r) => (r.body || '').slice(0, 3000));
        const res = await translateTexts(bodies, trCacheKey(d.fullName, 'rel:' + (d.releases[0].tag || '0')));
        if (!state.detail || state.detail.fullName !== d.fullName) return;
        d.tr.releaseBodies = res.items;
        if (res.missingFrom && !missingFrom) missingFrom = res.missingFrom;
      }

      d.tr.missingFrom = missingFrom;
      d.tr.active = true;
    } catch {
      toast(tide.t('translate.failed'));
    } finally {
      if (state.detail && state.detail.fullName === d.fullName) {
        d.tr.busy = false;
        updateDetailHero();
        updateDetailContent();
      }
    }
  }

  function applyReadmeTranslations(container, d) {
    if (!d.tr.active || !Array.isArray(d.tr.readmeBlocks)) return;
    const nodes = collectTranslatableTextNodes(container);
    for (let i = 0; i < nodes.length && i < d.tr.readmeBlocks.length; i++) {
      const orig = nodes[i].nodeValue;
      const tr = d.tr.readmeBlocks[i];
      if (tr && tr !== orig.trim()) {
        const lead = (orig.match(/^\s*/) || [''])[0];
        const trail = (orig.match(/\s*$/) || [''])[0];
        nodes[i].nodeValue = lead + tr + trail;
      }
    }
  }

  function updateDetailContent() {
    const body = document.getElementById('detail-body');
    const d = state.detail;
    if (!body || !d) return;

    updateTranslateBar();

    if (d.subtab === 'readme') {
      if (d.readmeLoading && !d.readme) {
        body.innerHTML = skeletonHtml(3);
        return;
      }
      if (d.readmeError && !d.readme) {
        const info = formatError(d.readmeError, 'detail.readme.error');
        body.innerHTML = stateCardHtml({
          icon: info.verify ? ICONS.shield : ICONS.alert,
          cls: info.verify ? 'verify' : 'err',
          title: info.title,
          text: info.text,
          retryAction: 'retry-readme',
        });
        const retryBtn = body.querySelector('[data-act="retry-readme"]');
        if (retryBtn) {
          retryBtn.addEventListener('click', () => {
            d.readmeLoading = true;
            d.readmeError = null;
            updateDetailContent();
            loadDetailData(d.fullName);
          });
        }
        return;
      }
      if (!d.readme || d.readme.missing || !d.readme.text) {
        body.innerHTML = stateCardHtml({
          icon: ICONS.inbox,
          title: tide.t('detail.readme.empty'),
          text: '',
        });
        return;
      }

      const panel = document.createElement('div');
      panel.className = 'panel md';
      const frag = Markdown.render(d.readme.text, {
        ctx: {
          fullName: d.fullName,
          branch: d.repo.defaultBranch || 'main',
          dir: d.readme.dir || '',
        },
        onOpenLink: openExternal,
      });
      panel.appendChild(frag);
      applyReadmeTranslations(panel, d);
      body.innerHTML = '';
      body.appendChild(panel);
      return;
    }

    // Releases subtab
    if (d.releasesLoading && !d.releases) {
      body.innerHTML = skeletonHtml(3);
      return;
    }
    if (d.releasesError && !d.releases) {
      const info = formatError(d.releasesError, 'detail.releases.error');
      body.innerHTML = stateCardHtml({
        icon: info.verify ? ICONS.shield : ICONS.alert,
        cls: info.verify ? 'verify' : 'err',
        title: info.title,
        text: info.text,
        retryAction: 'retry-releases',
      });
      const retryBtn = body.querySelector('[data-act="retry-releases"]');
      if (retryBtn) retryBtn.addEventListener('click', () => loadReleases(d.fullName, true));
      return;
    }
    if (!d.releases || !d.releases.length) {
      body.innerHTML = stateCardHtml({
        icon: ICONS.inbox,
        title: tide.t('detail.releases.empty'),
        text: '',
      });
      return;
    }

    const list = document.createElement('div');
    list.className = 'rel-list';
    d.releases.forEach((rel, i) => {
      const det = document.createElement('details');
      det.className = 'rel-card';
      if (i === 0) det.open = true;

      const sum = document.createElement('summary');
      const info = document.createElement('div');
      info.className = 'rel-info';

      const titleRow = document.createElement('div');
      titleRow.className = 'rel-title-row';

      const nameEl = document.createElement('span');
      nameEl.className = 'rel-name';
      nameEl.textContent = rel.name || rel.tag;
      titleRow.appendChild(nameEl);

      if (rel.tag) {
        const tagEl = document.createElement('span');
        tagEl.className = 'rel-tag';
        tagEl.textContent = rel.tag;
        titleRow.appendChild(tagEl);
      }
      if (i === 0 && !rel.prerelease) {
        const lat = document.createElement('span');
        lat.className = 'rel-latest';
        lat.textContent = tide.t('detail.releases.latest');
        titleRow.appendChild(lat);
      }
      if (rel.prerelease) {
        const pre = document.createElement('span');
        pre.className = 'rel-pre';
        pre.textContent = tide.t('detail.releases.prerelease');
        titleRow.appendChild(pre);
      }

      const dateEl = document.createElement('div');
      dateEl.className = 'rel-date';
      dateEl.textContent = fmtDate(rel.publishedAt);

      info.appendChild(titleRow);
      info.appendChild(dateEl);
      sum.appendChild(info);
      sum.insertAdjacentHTML('beforeend', ICONS.chev);
      det.appendChild(sum);

      const relBody = document.createElement('div');
      relBody.className = 'rel-body md';
      const bodyText = (d.tr.active && d.tr.releaseBodies && d.tr.releaseBodies[i])
        ? d.tr.releaseBodies[i]
        : rel.body;
      if (bodyText) {
        relBody.appendChild(Markdown.render(bodyText, {
          ctx: { fullName: d.fullName, branch: rel.tag || d.repo.defaultBranch || 'main', dir: '' },
          onOpenLink: openExternal,
        }));
      } else {
        const p = document.createElement('p');
        p.textContent = tide.t('detail.releases.noNotes');
        relBody.appendChild(p);
      }
      det.appendChild(relBody);
      list.appendChild(det);
    });

    body.innerHTML = '';
    body.appendChild(list);
  }

  // Replace failed avatars with crisp monogram initial
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (img && img.tagName === 'IMG' && img.classList.contains('repo-avatar')) {
      const span = document.createElement('span');
      span.className = 'repo-avatar-fallback';
      span.setAttribute('aria-hidden', 'true');
      span.textContent = img.dataset.avatarInitial || 'G';
      img.replaceWith(span);
    }
  }, true);

  // Lifecycle & Navigation
  window.addEventListener('popstate', () => {
    if (state.detail) {
      closeDetail();
    }
  });

  if (tide.app) {
    tide.app.onresume = ({ away }) => {
      if (away > 3 * 60 * 1000 && !state.detail && state.tab === 'trending') {
        loadTrending({ quiet: true, force: true });
      }
    };
  }

  // Boot
  document.documentElement.lang = tide.locale || 'zh-Hans';
  document.title = tide.t('name');
  renderHome();
  loadTrending({ quiet: false });
})();
