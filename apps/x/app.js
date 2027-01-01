(() => {
  'use strict';

  const APP_VERSION = '1.0.0';
  const MAX_NAV_STACK = 30;
  const canEmbed = typeof tide.embed === 'function';
  const canOpenPage = typeof tide.openPage === 'function' && tide.version >= 7;
  const canLogin = typeof tide.login === 'function';

  // ---- Utilities ----

  const $ = (sel, root = document) => root.querySelector(sel);

  function esc(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeIcon(name) {
    return (typeof Icons !== 'undefined' && Icons[name]) ? Icons[name] : '';
  }

  function isDark() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  function syncThemeColor() {
    const meta = $('#theme-color');
    if (meta) meta.setAttribute('content', isDark() ? '#000000' : '#ffffff');
  }

  function errorText(err) {
    switch (err && err.code) {
      case 'network':
      case 'timeout':
        return tide.t('error.network');
      case 'verification':
        return tide.t('error.verification');
      case 'denied':
        return tide.t('error.denied');
      case 'limit':
        return tide.t('error.limit');
      default:
        return tide.t('error.generic');
    }
  }

  function groupLabel(group) {
    switch (group) {
      case 'all':
        return tide.t('shortcuts.group.all');
      case 'official':
        return tide.t('shortcuts.group.official');
      case 'tech':
        return tide.t('shortcuts.group.tech');
      case 'dev':
        return tide.t('shortcuts.group.dev');
      case 'custom':
        return tide.t('shortcuts.group.custom');
      default:
        return String(group || '');
    }
  }

  function formatDate(ts) {
    if (!ts) return '';
    try {
      return new Date(ts).toLocaleDateString(tide.locale || 'zh-Hans', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  }

  function initialChar(label, handle) {
    const raw = String(handle || label || 'X').replace(/^@+/, '').trim();
    return raw ? raw.charAt(0).toUpperCase() : 'X';
  }

  function shortcutLabel(item) {
    if (!item) return '';
    return item.label || item.name || item.title || (item.handle ? `@${item.handle}` : item.url || '');
  }

  function findShortcutForParsed(parsed) {
    if (!parsed || parsed.kind !== 'user' || !parsed.handle) return null;
    const handleLower = parsed.handle.toLowerCase();
    const list = Store.getShortcuts();
    return list.find(item => {
      if (!item) return false;
      if (item.id === `u:${parsed.handle}`) return true;
      if (item.handle && item.handle.toLowerCase() === handleLower) return true;
      if (item.url && Site.parseURL(item.url).canonicalUrl.toLowerCase() === parsed.canonicalUrl.toLowerCase()) return true;
      return false;
    }) || null;
  }

  function makeEntry(parsed, meta) {
    return {
      key: parsed.key,
      kind: parsed.kind,
      url: parsed.canonicalUrl,
      handle: parsed.handle || (meta && meta.authorHandle) || '',
      tweetId: parsed.tweetId || '',
      authorName: (meta && meta.authorName) || '',
      snippet: (meta && (meta.text || meta.snippet)) || '',
      dateText: (meta && meta.dateText) || '',
    };
  }

  // ---- DOM references ----

  const els = {
    app: $('#app'),
    topbar: $('#topbar'),
    btnBack: $('#btn-back'),
    topTitle: $('#top-title'),
    topSub: $('#top-sub'),
    btnSave: $('#btn-save'),
    btnReload: $('#btn-reload'),
    btnOpenWeb: $('#btn-open-web'),
    exploreBar: $('#explore-bar'),
    exploreForm: $('#explore-form'),
    exploreIco: $('#explore-ico'),
    exploreInput: $('#explore-input'),
    exploreClear: $('#explore-clear'),
    exploreRecentBtn: $('#explore-recent-btn'),
    stageBanner: $('#stage-banner'),
    mainArea: $('#main-area'),
    stageWrap: $('#stage-wrap'),
    stage: $('#stage'),
    stageLoading: $('#stage-loading'),
    stageLoadingText: $('#stage-loading-text'),
    stageFallback: $('#stage-fallback'),
    viewSearchHistory: $('#view-search-history'),
    viewShortcuts: $('#view-shortcuts'),
    viewLibrary: $('#view-library'),
    viewMore: $('#view-more'),
    tabbar: $('#tabbar'),
    sheet: $('#sheet'),
    toast: $('#toast'),
  };

  // ---- App state ----

  const state = {
    tab: 'home',
    currentUrl: Site.URLS.home,
    homeUrl: Site.URLS.home,
    exploreUrl: Site.URLS.explore,
    navStack: [Site.URLS.home],
    embedView: null,
    embedGen: 0,
    embedState: canEmbed ? 'loading' : 'unsupported',
    embedOverlay: false,
    embedError: null,
    searchHistoryOpen: false,
    shortcutGroup: 'all',
    librarySeg: 'favorites',
    isTurning: false,
    lastRecordedKey: '',
    isLoggingIn: false,
    toastTimer: 0,
  };

  const enrichInFlight = new Set();
  const enrichFailed = new Set();

  // ---- Toast ----

  function toast(message, duration = 2200) {
    if (!message) return;
    clearTimeout(state.toastTimer);
    els.toast.textContent = message;
    els.toast.classList.add('on');
    state.toastTimer = window.setTimeout(() => {
      els.toast.classList.remove('on');
    }, duration);
  }

  // ---- External / in-app browser ----

  async function openWebPage(url) {
    if (!url) return;
    try {
      if (canOpenPage) {
        await tide.openPage(url);
      } else {
        await tide.openURL(url);
      }
    } catch (err) {
      if (err && err.code !== 'limit' && err.code !== 'cancelled') {
        toast(errorText(err));
      }
    }
  }

  // ---- Iron law: stage visibility ----

  function isStageWrapVisible() {
    return (state.tab === 'home' || state.tab === 'explore') && !state.searchHistoryOpen;
  }

  function syncStageVisibility() {
    const wrapVisible = isStageWrapVisible();
    const sheetOpen = !els.sheet.hidden;
    const away = !wrapVisible || sheetOpen || state.isTurning;

    els.stageWrap.hidden = !wrapVisible;
    els.stage.classList.toggle('away', away);
    els.stage.classList.toggle('turning', state.isTurning);

    els.viewSearchHistory.hidden = !state.searchHistoryOpen;
    els.viewShortcuts.hidden = state.tab !== 'shortcuts';
    els.viewLibrary.hidden = state.tab !== 'library';
    els.viewMore.hidden = state.tab !== 'more';

    els.exploreBar.hidden = state.tab !== 'explore';

    syncStageLoadingAndFallback();
    syncBanner();
    syncTopbar();
  }

  function syncStageLoadingAndFallback() {
    if (!canEmbed) {
      els.stageLoading.hidden = true;
      els.stageFallback.hidden = false;
      els.stageFallback.innerHTML =
        `<div class="empty-state">` +
          `<div class="empty-ico">${safeIcon('globe')}</div>` +
          `<h3>${esc(tide.t('stage.unsupportedTitle'))}</h3>` +
          `<p>${esc(tide.t('stage.unsupportedDesc'))}</p>` +
          `<div class="fallback-actions">` +
            `<button class="btn primary" type="button" data-fallback-act="open-web">${safeIcon('external')}<span>${esc(tide.t('stage.openOriginal'))}</span></button>` +
            `<button class="btn secondary" type="button" data-fallback-act="shortcuts">${safeIcon('bolt')}<span>${esc(tide.t('stage.browseShortcuts'))}</span></button>` +
          `</div>` +
        `</div>`;
      return;
    }

    els.stageLoadingText.textContent = tide.t('stage.loading');
    els.stageLoading.hidden = state.embedState !== 'loading';

    if (state.embedState === 'failed') {
      const desc = state.embedError ? errorText(state.embedError) : tide.t('stage.failedDesc');
      els.stageFallback.hidden = false;
      els.stageFallback.innerHTML =
        `<div class="empty-state">` +
          `<div class="empty-ico">${safeIcon('xLogo')}</div>` +
          `<h3>${esc(tide.t('stage.failedTitle'))}</h3>` +
          `<p>${esc(desc)}</p>` +
          `<div class="fallback-actions">` +
            `<button class="btn primary" type="button" data-fallback-act="retry">${safeIcon('refresh')}<span>${esc(tide.t('stage.retry'))}</span></button>` +
            `<button class="btn secondary" type="button" data-fallback-act="open-web">${safeIcon('external')}<span>${esc(tide.t('stage.openOriginal'))}</span></button>` +
            `<button class="btn secondary" type="button" data-fallback-act="shortcuts">${safeIcon('bolt')}<span>${esc(tide.t('stage.browseShortcuts'))}</span></button>` +
          `</div>` +
        `</div>`;
    } else {
      els.stageFallback.hidden = true;
    }
  }

  function syncBanner() {
    if (!isStageWrapVisible()) {
      els.stageBanner.hidden = true;
      return;
    }
    if (state.embedState === 'failed') {
      els.stageBanner.hidden = false;
      els.stageBanner.innerHTML =
        `<p class="banner-text">${esc(tide.t('stage.failedDesc'))}</p>` +
        `<div class="banner-actions">` +
          `<button class="btn primary sm" type="button" data-banner-act="retry">${safeIcon('refresh')}<span>${esc(tide.t('stage.retry'))}</span></button>` +
          `<button class="btn secondary sm" type="button" data-banner-act="open-web">${safeIcon('external')}<span>${esc(tide.t('stage.openOriginal'))}</span></button>` +
          `<button class="btn secondary sm" type="button" data-banner-act="shortcuts">${safeIcon('bolt')}<span>${esc(tide.t('stage.browseShortcuts'))}</span></button>` +
        `</div>`;
      return;
    }
    const parsed = Site.parseURL(state.currentUrl);
    const isLogin = Site.isLoginURL(state.currentUrl);
    const showPage = state.embedState === 'page' || isLogin;

    if (!showPage) {
      els.stageBanner.hidden = true;
      return;
    }

    const isGuestFeed = parsed.kind === 'home' || parsed.kind === 'explore' || isLogin;
    const msg = state.embedState === 'page' && !isGuestFeed
      ? tide.t('stage.pageBanner')
      : tide.t('stage.guestBanner');

    els.stageBanner.hidden = false;
    els.stageBanner.innerHTML =
      `<p class="banner-text">${esc(msg)}</p>` +
      `<div class="banner-actions">` +
        `<button class="btn primary sm" type="button" data-banner-act="login">${safeIcon('login')}<span>${esc(tide.t('stage.loginNow'))}</span></button>` +
        `<button class="btn secondary sm" type="button" data-banner-act="open-web">${safeIcon('external')}<span>${esc(tide.t('stage.openOriginal'))}</span></button>` +
        `<button class="btn secondary sm" type="button" data-banner-act="shortcuts">${safeIcon('bolt')}<span>${esc(tide.t('stage.browseShortcuts'))}</span></button>` +
      `</div>`;
  }

  function syncTopbar() {
    const wrapVisible = isStageWrapVisible();
    let title = tide.t('title.x');
    let sub = '';

    if (state.searchHistoryOpen) {
      title = tide.t('search.recentTitle');
    } else if (state.tab === 'shortcuts') {
      title = tide.t('title.shortcuts');
    } else if (state.tab === 'library') {
      title = tide.t('title.library');
    } else if (state.tab === 'more') {
      title = tide.t('title.more');
    } else {
      const parsed = Site.parseURL(state.currentUrl);
      switch (parsed.kind) {
        case 'home':
          title = tide.t('title.home');
          break;
        case 'explore':
          title = tide.t('title.explore');
          break;
        case 'search':
          title = parsed.query || tide.t('title.search');
          sub = tide.t('title.search');
          break;
        case 'tweet':
          title = parsed.handle ? `@${parsed.handle}` : tide.t('title.tweet');
          sub = tide.t('title.tweet');
          break;
        case 'user':
          title = parsed.handle ? `@${parsed.handle}` : tide.t('title.x');
          sub = 'x.com';
          break;
        case 'notifications':
          title = tide.t('title.notifications');
          break;
        case 'bookmarks':
          title = tide.t('title.bookmarks');
          break;
        case 'login':
          title = tide.t('title.login');
          break;
        default:
          title = state.tab === 'explore' ? tide.t('title.explore') : tide.t('title.home');
          break;
      }
      if (state.embedOverlay && !sub) {
        sub = tide.t('stage.overlayHint');
      }
    }

    els.topTitle.textContent = title;
    els.topSub.textContent = sub;
    els.topSub.hidden = !sub;

    const showBack = state.searchHistoryOpen || (wrapVisible && state.navStack.length > 1);
    els.btnBack.hidden = !showBack;

    els.btnReload.hidden = !(wrapVisible && canEmbed);
    els.btnOpenWeb.hidden = !wrapVisible;

    if (wrapVisible) {
      const parsed = Site.parseURL(state.currentUrl);
      if (parsed.kind === 'tweet') {
        const saved = Store.hasFavorite(parsed.key);
        els.btnSave.hidden = false;
        els.btnSave.innerHTML = safeIcon(saved ? 'starFill' : 'star');
        els.btnSave.classList.toggle('saved', saved);
        els.btnSave.setAttribute('aria-label', saved ? tide.t('action.saved') : tide.t('action.save'));
        els.btnSave.setAttribute('aria-pressed', saved ? 'true' : 'false');
      } else if (parsed.kind === 'user' && parsed.handle) {
        const pinned = Boolean(findShortcutForParsed(parsed));
        els.btnSave.hidden = false;
        els.btnSave.innerHTML = safeIcon(pinned ? 'pinFill' : 'pin');
        els.btnSave.classList.toggle('saved', pinned);
        els.btnSave.setAttribute('aria-label', pinned ? tide.t('action.pinned') : tide.t('action.pin'));
        els.btnSave.setAttribute('aria-pressed', pinned ? 'true' : 'false');
      } else {
        els.btnSave.hidden = true;
      }
    } else {
      els.btnSave.hidden = true;
    }

    els.exploreClear.hidden = !els.exploreInput.value.trim();
    els.exploreRecentBtn.classList.toggle('on', state.searchHistoryOpen);
  }

  // ---- Tabbar ----

  function renderTabbar() {
    const items = [
      { id: 'home', icon: 'home', label: tide.t('tab.home') },
      { id: 'explore', icon: 'explore', label: tide.t('tab.explore') },
      { id: 'shortcuts', icon: 'bolt', label: tide.t('tab.shortcuts') },
      { id: 'library', icon: 'bookmark', label: tide.t('tab.library') },
      { id: 'more', icon: 'more', label: tide.t('tab.more') },
    ];
    els.tabbar.innerHTML = items
      .map(item =>
        `<button type="button" role="tab" data-tab="${item.id}" aria-selected="${state.tab === item.id ? 'true' : 'false'}">` +
          `${safeIcon(item.icon)}` +
          `<span>${esc(item.label)}</span>` +
        `</button>`
      )
      .join('');
    syncTabbar();
  }

  function syncTabbar() {
    const buttons = els.tabbar.querySelectorAll('button[data-tab]');
    buttons.forEach(btn => {
      const active = btn.dataset.tab === state.tab;
      btn.classList.toggle('on', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
      if (btn.dataset.tab === 'library') {
        const svgSlot = btn.querySelector('svg');
        if (svgSlot) {
          svgSlot.outerHTML = safeIcon(active ? 'bookmarkFill' : 'bookmark');
        }
      }
    });
  }

  // ---- Sheet modal ----

  function openSheet(html, onBind) {
    clearTimeout(state.toastTimer);
    els.toast.classList.remove('on');
    els.sheet.innerHTML = `<div class="sheet-panel" role="dialog" aria-modal="true">${html}</div>`;
    els.sheet.hidden = false;
    syncStageVisibility();
    if (typeof onBind === 'function') onBind(els.sheet);
  }

  function closeSheet() {
    if (els.sheet.hidden) return;
    els.sheet.hidden = true;
    els.sheet.innerHTML = '';
    syncStageVisibility();
  }

  function openConfirmSheet({ title, desc, onConfirm }) {
    openSheet(
      `<h3>${esc(title)}</h3>` +
      `<p>${esc(desc)}</p>` +
      `<div class="sheet-actions">` +
        `<button class="btn secondary" type="button" data-sheet-cancel="1">${esc(tide.t('library.confirmCancel'))}</button>` +
        `<button class="btn danger" type="button" data-sheet-ok="1">${esc(tide.t('library.confirmOk'))}</button>` +
      `</div>`,
      root => {
        const cancelBtn = $('[data-sheet-cancel]', root);
        const okBtn = $('[data-sheet-ok]', root);
        if (cancelBtn) cancelBtn.addEventListener('click', closeSheet);
        if (okBtn) {
          okBtn.addEventListener('click', () => {
            closeSheet();
            onConfirm();
          });
        }
      }
    );
  }

  // ---- oEmbed enrichment ----

  async function enrichTweet(parsed, { force = false } = {}) {
    if (!parsed || parsed.kind !== 'tweet' || !parsed.tweetId) return;
    if (!force && (enrichInFlight.has(parsed.key) || enrichFailed.has(parsed.key))) return;
    if (typeof Site.fetchOEmbed !== 'function') return;

    enrichInFlight.add(parsed.key);
    try {
      const meta = await Site.fetchOEmbed(parsed.canonicalUrl, { force });
      if (!meta) return;
      Store.updateMeta(parsed.key, {
        authorName: meta.authorName || '',
        snippet: meta.text || '',
        dateText: meta.dateText || '',
        handle: meta.authorHandle || parsed.handle || '',
      });
      if (state.tab === 'library') {
        const prevScroll = els.viewLibrary.scrollTop;
        renderLibrary();
        els.viewLibrary.scrollTop = prevScroll;
      }
    } catch {
      enrichFailed.add(parsed.key);
    } finally {
      enrichInFlight.delete(parsed.key);
    }
  }

  // ---- Stage navigation & tide.embed lifecycle ----

  function pushNavUrl(url) {
    if (!url) return;
    if (state.navStack[state.navStack.length - 1] !== url) {
      state.navStack.push(url);
      if (state.navStack.length > MAX_NAV_STACK) {
        state.navStack.splice(0, state.navStack.length - MAX_NAV_STACK);
      }
    }
  }

  function handleEmbedChange(ev) {
    if (!ev) return;
    const nextState = ev.state || 'loading';
    const nextUrl = ev.url || state.currentUrl;
    state.embedState = nextState;
    state.embedOverlay = Boolean(ev.overlay);
    if (nextState !== 'failed') {
      state.embedError = null;
    }

    if (nextUrl && nextUrl !== state.currentUrl) {
      state.currentUrl = nextUrl;
      if (state.tab === 'explore') state.exploreUrl = nextUrl;
      else state.homeUrl = nextUrl;
      pushNavUrl(nextUrl);
    }

    const parsed = Site.parseURL(state.currentUrl);
    if (parsed.kind === 'search' && parsed.query && els.exploreInput.value.trim() !== parsed.query) {
      els.exploreInput.value = parsed.query;
    }

    if ((parsed.kind === 'tweet' || parsed.kind === 'user') && nextState !== 'loading' && state.lastRecordedKey !== parsed.key) {
      state.lastRecordedKey = parsed.key;
      Store.recordHistory(makeEntry(parsed));
      if (parsed.kind === 'tweet') {
        enrichTweet(parsed);
      }
    }

    syncStageLoadingAndFallback();
    syncBanner();
    syncTopbar();
  }

  async function openInStage(url, { tab = 'home', push = true, pushHistory = false, forceReload = false } = {}) {
    const targetUrl = String(url || '').trim() || Site.URLS.home;
    const targetTab = tab === 'explore' ? 'explore' : 'home';
    const prevUrl = state.currentUrl;

    if (!els.sheet.hidden) {
      els.sheet.hidden = true;
      els.sheet.innerHTML = '';
    }
    state.searchHistoryOpen = false;
    state.tab = targetTab;
    state.currentUrl = targetUrl;
    if (targetTab === 'explore') state.exploreUrl = targetUrl;
    else state.homeUrl = targetUrl;

    if (push && prevUrl !== targetUrl) {
      pushNavUrl(targetUrl);
    }
    if (prevUrl !== targetUrl) {
      state.lastRecordedKey = '';
    }

    if (pushHistory) {
      try {
        history.pushState({ xView: 'stage', url: targetUrl, tab: targetTab }, '');
      } catch {
        // Ignore history restrictions
      }
    }

    const parsed = Site.parseURL(targetUrl);
    if (parsed.kind === 'search' && parsed.query) {
      els.exploreInput.value = parsed.query;
    }

    syncTabbar();
    syncStageVisibility();

    if (!canEmbed) {
      state.embedState = 'unsupported';
      state.embedOverlay = false;
      syncStageLoadingAndFallback();
      return;
    }

    const sameLoaded = Boolean(state.embedView && !forceReload && prevUrl === targetUrl && state.embedState !== 'failed');
    if (sameLoaded) {
      return;
    }

    const gen = ++state.embedGen;
    state.embedState = 'loading';
    state.embedOverlay = false;
    state.embedError = null;
    syncStageLoadingAndFallback();
    syncBanner();

    try {
      if (!state.embedView) {
        const made = await tide.embed(targetUrl, {
          into: '#stage',
          ...Site.embedOptions(isDark()),
        });
        if (gen !== state.embedGen) {
          try { made.close(); } catch { /* noop */ }
          return;
        }
        state.embedView = made;
        made.onchange = ev => {
          if (state.embedView !== made) return;
          handleEmbedChange(ev);
        };
        if (made.state && made.state !== 'loading') {
          handleEmbedChange({ state: made.state, url: made.url || targetUrl, overlay: Boolean(made.overlay) });
        }
      } else {
        await state.embedView.load(targetUrl);
      }
    } catch (err) {
      if (gen !== state.embedGen) return;
      state.embedState = 'failed';
      state.embedOverlay = false;
      state.embedError = err;
      syncStageLoadingAndFallback();
      syncBanner();
      syncTopbar();
    }
  }

  function reloadStage() {
    if (!canEmbed || !isStageWrapVisible()) return;
    if (state.embedView) {
      const gen = ++state.embedGen;
      state.embedState = 'loading';
      state.embedOverlay = false;
      state.embedError = null;
      syncStageLoadingAndFallback();
      syncBanner();
      state.embedView.load(state.currentUrl).catch(err => {
        if (gen !== state.embedGen) return;
        state.embedState = 'failed';
        state.embedError = err;
        syncStageLoadingAndFallback();
        syncBanner();
      });
    } else {
      openInStage(state.currentUrl, { tab: state.tab, push: false, forceReload: true });
    }
  }

  function goBack() {
    if (!els.sheet.hidden) {
      closeSheet();
      return;
    }
    if (state.searchHistoryOpen) {
      if (history.state && history.state.xView === 'search-history') {
        history.back();
      } else {
        state.searchHistoryOpen = false;
        syncStageVisibility();
      }
      return;
    }
    if (isStageWrapVisible() && state.navStack.length > 1) {
      state.navStack.pop();
      const target = state.navStack[state.navStack.length - 1] || Site.URLS.home;
      const parsed = Site.parseURL(target);
      const nextTab = (parsed.kind === 'explore' || parsed.kind === 'search') ? 'explore' : 'home';
      openInStage(target, { tab: nextTab, push: false });
    }
  }

  // ---- Search history ----

  function openSearchHistory() {
    if (state.searchHistoryOpen) {
      goBack();
      return;
    }
    state.searchHistoryOpen = true;
    renderSearchHistory();
    try {
      history.pushState({ xView: 'search-history' }, '');
    } catch {
      // Ignore history restrictions
    }
    syncStageVisibility();
  }

  function renderSearchHistory() {
    const items = Store.getSearches();
    const header =
      `<div class="section-head">` +
        `<h2>${esc(tide.t('search.recentTitle'))}</h2>` +
        `<div class="head-actions">` +
          (items.length ? `<button class="link-btn danger" type="button" id="btn-clear-searches">${esc(tide.t('search.clearAll'))}</button>` : '') +
        `</div>` +
      `</div>`;

    if (!items.length) {
      els.viewSearchHistory.innerHTML =
        header +
        `<div class="empty-state">` +
          `<div class="empty-ico">${safeIcon('clock')}</div>` +
          `<h3>${esc(tide.t('search.recentEmpty'))}</h3>` +
        `</div>`;
      return;
    }

    const rows = items
      .map(q =>
        `<div class="item-row">` +
          `<button class="item-main" type="button" data-run-search="${esc(q)}">` +
            `<span class="item-avatar">${safeIcon('search')}</span>` +
            `<div class="item-body">` +
              `<div class="item-top"><span class="item-title">${esc(q)}</span></div>` +
            `</div>` +
          `</button>` +
          `<div class="item-actions">` +
            `<button class="row-act danger" type="button" data-del-search="${esc(q)}" aria-label="${esc(tide.t('search.deleteItem'))}">${safeIcon('close')}</button>` +
          `</div>` +
        `</div>`
      )
      .join('');

    els.viewSearchHistory.innerHTML = header + `<div class="list">${rows}</div>`;
  }

  function submitSearch(rawQuery) {
    const q = String(rawQuery || '').trim();
    if (!q) return;
    Store.addSearch(q);
    els.exploreInput.value = q;
    els.exploreInput.blur();
    openInStage(Site.searchURL(q), { tab: 'explore', push: true, pushHistory: true });
  }

  // ---- Shortcuts tab ----

  function openAddShortcutSheet() {
    const groupOptions = Site.GROUPS
      .filter(g => g !== 'all')
      .map(g => `<option value="${esc(g)}">${esc(groupLabel(g))}</option>`)
      .join('');

    openSheet(
      `<h3>${esc(tide.t('shortcuts.modalTitle'))}</h3>` +
      `<form id="shortcut-modal-form">` +
        `<div class="field">` +
          `<label for="sc-input">${esc(tide.t('shortcuts.modalInputLabel'))}</label>` +
          `<input id="sc-input" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="${esc(tide.t('shortcuts.modalInputPlaceholder'))}">` +
        `</div>` +
        `<div class="field">` +
          `<label for="sc-label">${esc(tide.t('shortcuts.modalLabelLabel'))}</label>` +
          `<input id="sc-label" type="text" autocomplete="off" placeholder="${esc(tide.t('shortcuts.modalLabelPlaceholder'))}">` +
        `</div>` +
        `<div class="field">` +
          `<label for="sc-group">${esc(tide.t('shortcuts.modalGroupLabel'))}</label>` +
          `<select id="sc-group">${groupOptions}</select>` +
        `</div>` +
        `<div class="sheet-actions">` +
          `<button class="btn secondary" type="button" data-sheet-cancel="1">${esc(tide.t('shortcuts.modalCancel'))}</button>` +
          `<button class="btn primary" type="submit">${esc(tide.t('shortcuts.modalSubmit'))}</button>` +
        `</div>` +
      `</form>`,
      root => {
        const form = $('#shortcut-modal-form', root);
        const inputEl = $('#sc-input', root);
        const labelEl = $('#sc-label', root);
        const groupEl = $('#sc-group', root);
        const cancelBtn = $('[data-sheet-cancel]', root);

        if (cancelBtn) cancelBtn.addEventListener('click', closeSheet);
        if (inputEl) inputEl.focus();

        if (form) {
          form.addEventListener('submit', e => {
            e.preventDefault();
            const raw = (inputEl ? inputEl.value : '').trim();
            const customLabel = (labelEl ? labelEl.value : '').trim();
            const selectedGroup = groupEl ? groupEl.value : 'custom';

            const norm = Site.normalizeInput(raw);
            if (!norm.ok) {
              toast(norm.reason === 'unsupported_host' ? tide.t('shortcuts.unsupportedHost') : tide.t('shortcuts.invalidInput'));
              return;
            }

            const id = norm.kind === 'user' && norm.handle
              ? `u:${norm.handle}`
              : norm.kind === 'tweet' && norm.tweetId
                ? `t:${norm.tweetId}`
                : `url:${norm.canonicalUrl}`;

            const label = customLabel || (norm.handle ? `@${norm.handle}` : (norm.query || norm.canonicalUrl));
            const result = Store.addShortcut({
              id,
              kind: norm.kind,
              label,
              url: norm.canonicalUrl,
              handle: norm.handle || '',
              group: selectedGroup || 'custom',
            });

            closeSheet();
            if (result && result.added) {
              toast(tide.t('shortcuts.added'));
            } else {
              toast(tide.t('shortcuts.exists'));
            }
            renderShortcuts();
          });
        }
      }
    );
  }

  function renderShortcuts() {
    const all = Store.getShortcuts();
    const filtered = state.shortcutGroup === 'all'
      ? all
      : all.filter(item => (item.group || 'custom') === state.shortcutGroup);

    const jumpCard =
      `<div class="card">` +
        `<div class="section-head" style="margin:0 0 6px;min-height:auto;">` +
          `<h2>${esc(tide.t('shortcuts.jumpTitle'))}</h2>` +
        `</div>` +
        `<form id="jump-form" class="jump-form">` +
          `<input id="jump-input" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="${esc(tide.t('shortcuts.jumpPlaceholder'))}">` +
          `<button id="jump-btn" class="btn primary sm" type="submit">${esc(tide.t('shortcuts.jumpGo'))}</button>` +
        `</form>` +
        `<p class="jump-hint">${esc(tide.t('shortcuts.jumpHint'))}</p>` +
      `</div>`;

    const chips = Site.GROUPS
      .map(g =>
        `<button class="chip${state.shortcutGroup === g ? ' on' : ''}" type="button" data-sc-group="${esc(g)}">${esc(groupLabel(g))}</button>`
      )
      .join('');

    const sectionHead =
      `<div class="section-head">` +
        `<h2>${esc(tide.t('shortcuts.listTitle'))}</h2>` +
        `<div class="head-actions">` +
          `<button class="link-btn" type="button" id="btn-add-shortcut">${esc(tide.t('shortcuts.add'))}</button>` +
          `<button class="link-btn" type="button" id="btn-reset-shortcuts">${esc(tide.t('shortcuts.reset'))}</button>` +
        `</div>` +
      `</div>`;

    let bodyHtml;
    if (!filtered.length) {
      bodyHtml =
        `<div class="empty-state">` +
          `<div class="empty-ico">${safeIcon('bolt')}</div>` +
          `<h3>${esc(tide.t('shortcuts.emptyTitle'))}</h3>` +
          `<p>${esc(tide.t('shortcuts.emptyDesc'))}</p>` +
        `</div>`;
    } else {
      bodyHtml = `<div class="list">` + filtered.map(item => {
        const label = shortcutLabel(item);
        const handleText = item.handle ? `@${item.handle.replace(/^@+/, '')}` : '';
        const groupBadge = item.group ? groupLabel(item.group) : '';
        return (
          `<div class="item-row">` +
            `<button class="item-main" type="button" data-open-url="${esc(item.url)}">` +
              `<span class="item-avatar">${esc(initialChar(label, item.handle))}</span>` +
              `<div class="item-body">` +
                `<div class="item-top">` +
                  `<span class="item-title">${esc(label)}</span>` +
                  (groupBadge ? `<span class="badge">${esc(groupBadge)}</span>` : '') +
                `</div>` +
                (handleText && handleText !== label ? `<div class="item-meta">${esc(handleText)}</div>` : `<div class="item-meta">${esc(item.url || '')}</div>`) +
              `</div>` +
            `</button>` +
            `<div class="item-actions">` +
              `<button class="row-act danger" type="button" data-del-shortcut="${esc(item.id)}" aria-label="${esc(tide.t('shortcuts.deleteItem'))}">${safeIcon('trash')}</button>` +
            `</div>` +
          `</div>`
        );
      }).join('') + `</div>`;
    }

    els.viewShortcuts.innerHTML = jumpCard + `<div class="chips">${chips}</div>` + sectionHead + bodyHtml;
  }

  // ---- Library tab ----

  function renderLibrary() {
    const isFav = state.librarySeg === 'favorites';
    const items = isFav ? Store.getFavorites() : Store.getHistory();

    const seg =
      `<div class="segmented" role="tablist">` +
        `<button type="button" role="tab" data-lib-seg="favorites" class="${isFav ? 'on' : ''}" aria-selected="${isFav ? 'true' : 'false'}">${esc(tide.t('library.tabFavorites'))}</button>` +
        `<button type="button" role="tab" data-lib-seg="history" class="${!isFav ? 'on' : ''}" aria-selected="${!isFav ? 'true' : 'false'}">${esc(tide.t('library.tabHistory'))}</button>` +
      `</div>`;

    const head =
      `<div class="section-head">` +
        `<h2>${esc(tide.t('library.count', { n: items.length }))}</h2>` +
        `<div class="head-actions">` +
          (items.length ? `<button class="link-btn danger" type="button" id="btn-clear-library">${esc(tide.t('library.clearAll'))}</button>` : '') +
        `</div>` +
      `</div>`;

    if (!items.length) {
      const emptyTitle = isFav ? tide.t('library.favEmptyTitle') : tide.t('library.histEmptyTitle');
      const emptyDesc = isFav ? tide.t('library.favEmptyDesc') : tide.t('library.histEmptyDesc');
      els.viewLibrary.innerHTML =
        seg +
        head +
        `<div class="empty-state">` +
          `<div class="empty-ico">${safeIcon(isFav ? 'star' : 'clock')}</div>` +
          `<h3>${esc(emptyTitle)}</h3>` +
          `<p>${esc(emptyDesc)}</p>` +
        `</div>`;
      return;
    }

    const toEnrich = [];
    const rows = items.map(item => {
      const isTweet = item.kind === 'tweet';
      const badgeText = isTweet ? tide.t('library.tweetBadge') : tide.t('library.userBadge');
      const handleText = item.handle ? `@${item.handle.replace(/^@+/, '')}` : '';
      const titleText = item.authorName || handleText || (item.tweetId ? `#${item.tweetId}` : item.url);
      const showHandleInline = Boolean(item.authorName && handleText);

      let snippetText = item.snippet || '';
      if (isTweet && !snippetText) {
        if (enrichFailed.has(item.key)) {
          snippetText = tide.t('library.noSummary');
        } else {
          snippetText = tide.t('library.loadingSummary');
          const parsed = Site.parseURL(item.url);
          if (parsed.kind === 'tweet') toEnrich.push(parsed);
        }
      }

      const metaParts = [];
      if (item.dateText) metaParts.push(item.dateText);
      const ts = item.savedAt || item.visitedAt;
      if (ts) metaParts.push(formatDate(ts));
      if (isTweet && item.tweetId && !item.snippet) metaParts.push(item.tweetId);

      const saved = Store.hasFavorite(item.key);
      const favBtn = !isFav && isTweet
        ? `<button class="row-act${saved ? ' saved' : ''}" type="button" data-toggle-fav="${esc(item.key)}" aria-label="${esc(saved ? tide.t('action.saved') : tide.t('action.save'))}">${safeIcon(saved ? 'starFill' : 'star')}</button>`
        : '';
      const delAttr = isFav ? 'data-del-fav' : 'data-del-hist';

      return (
        `<div class="item-row">` +
          `<button class="item-main" type="button" data-open-url="${esc(item.url)}">` +
            `<span class="item-avatar">${esc(initialChar(titleText, item.handle))}</span>` +
            `<div class="item-body">` +
              `<div class="item-top">` +
                `<span class="item-title">${esc(titleText)}</span>` +
                (showHandleInline ? `<span class="item-handle">${esc(handleText)}</span>` : '') +
                `<span class="badge">${esc(badgeText)}</span>` +
              `</div>` +
              (snippetText ? `<div class="item-snippet">${esc(snippetText)}</div>` : '') +
              (metaParts.length ? `<div class="item-meta">${esc(metaParts.join(' · '))}</div>` : '') +
            `</div>` +
          `</button>` +
          `<div class="item-actions">` +
            favBtn +
            `<button class="row-act danger" type="button" ${delAttr}="${esc(item.key)}" aria-label="${esc(tide.t('library.deleteItem'))}">${safeIcon('trash')}</button>` +
          `</div>` +
        `</div>`
      );
    }).join('');

    els.viewLibrary.innerHTML = seg + head + `<div class="list">${rows}</div>`;

    // Silently fetch missing oEmbed summaries
    toEnrich.slice(0, 6).forEach(parsed => enrichTweet(parsed));
  }

  // ---- More tab ----

  function renderMore() {
    const modeLabel = canEmbed ? tide.t('more.aboutModeEmbed') : tide.t('more.aboutModeFallback');
    els.viewMore.innerHTML =
      `<div class="section-head"><h2>${esc(tide.t('more.sectionQuick'))}</h2></div>` +
      `<div class="menu-group">` +
        `<button class="menu-row" type="button" data-more-act="notifications">` +
          `<span class="menu-ico">${safeIcon('bell')}</span>` +
          `<span class="menu-body"><strong>${esc(tide.t('more.notifications'))}</strong><small>${esc(tide.t('more.notificationsDesc'))}</small></span>` +
          `<span class="menu-chevron">${safeIcon('chevron')}</span>` +
        `</button>` +
        `<button class="menu-row" type="button" data-more-act="bookmarks">` +
          `<span class="menu-ico">${safeIcon('bookmark')}</span>` +
          `<span class="menu-body"><strong>${esc(tide.t('more.bookmarks'))}</strong><small>${esc(tide.t('more.bookmarksDesc'))}</small></span>` +
          `<span class="menu-chevron">${safeIcon('chevron')}</span>` +
        `</button>` +
      `</div>` +

      `<div class="section-head"><h2>${esc(tide.t('more.sectionAccount'))}</h2></div>` +
      `<div class="menu-group">` +
        `<button class="menu-row" type="button" data-more-act="login">` +
          `<span class="menu-ico">${safeIcon('login')}</span>` +
          `<span class="menu-body"><strong>${esc(tide.t('more.loginTitle'))}</strong><small>${esc(tide.t('more.loginDesc'))}</small></span>` +
          `<span class="menu-chevron">${safeIcon('chevron')}</span>` +
        `</button>` +
        `<button class="menu-row" type="button" data-more-act="web-login">` +
          `<span class="menu-ico">${safeIcon('globe')}</span>` +
          `<span class="menu-body"><strong>${esc(tide.t('more.webLoginTitle'))}</strong><small>${esc(tide.t('more.webLoginDesc'))}</small></span>` +
          `<span class="menu-chevron">${safeIcon('chevron')}</span>` +
        `</button>` +
      `</div>` +

      `<div class="section-head"><h2>${esc(tide.t('more.sectionStorage'))}</h2></div>` +
      `<div class="menu-group">` +
        `<button class="menu-row" type="button" data-more-act="clear-cache">` +
          `<span class="menu-ico">${safeIcon('spark')}</span>` +
          `<span class="menu-body"><strong>${esc(tide.t('more.clearCache'))}</strong><small>${esc(tide.t('more.clearCacheDesc'))}</small></span>` +
          `<span class="menu-chevron">${safeIcon('chevron')}</span>` +
        `</button>` +
      `</div>` +

      `<div class="section-head"><h2>${esc(tide.t('more.sectionAbout'))}</h2></div>` +
      `<div class="card about-card">` +
        `<div class="about-head">` +
          `<span class="item-avatar">${safeIcon('xLogo')}</span>` +
          `<div class="about-meta">` +
            `<strong>${esc(tide.t('name'))}</strong> ` +
            `<small>${esc(tide.t('more.aboutVersion', { v: APP_VERSION }))}</small>` +
          `</div>` +
        `</div>` +
        `<p class="about-line">${esc(tide.t('more.aboutMode'))}: ${esc(modeLabel)}</p>` +
        `<p class="about-note">${esc(tide.t('more.aboutNote'))}</p>` +
      `</div>`;
  }

  // ---- Login flow ----

  async function startLogin() {
    if (state.isLoggingIn) return;
    if (!canLogin) {
      openWebPage(Site.URLS.login);
      return;
    }
    state.isLoggingIn = true;
    try {
      const ok = await tide.login(Site.URLS.login, { until: Site.URLS.home });
      if (ok) {
        toast(tide.t('more.loginDone'));
        openInStage(Site.URLS.home, { tab: 'home', push: true, forceReload: true });
      } else {
        toast(tide.t('more.loginCancelled'));
      }
    } catch (err) {
      if (err && err.code === 'cancelled') {
        toast(tide.t('more.loginCancelled'));
      } else {
        toast(errorText(err));
      }
    } finally {
      state.isLoggingIn = false;
    }
  }

  // ---- Tab switching ----

  function switchTab(tabId) {
    if (tabId === 'home') {
      const target = state.tab === 'home' ? Site.URLS.home : (state.homeUrl || Site.URLS.home);
      openInStage(target, { tab: 'home', push: state.currentUrl !== target });
      return;
    }
    if (tabId === 'explore') {
      if (state.tab === 'explore' && state.searchHistoryOpen) {
        goBack();
        return;
      }
      const target = state.tab === 'explore' ? Site.URLS.explore : (state.exploreUrl || Site.URLS.explore);
      openInStage(target, { tab: 'explore', push: state.currentUrl !== target });
      return;
    }

    if (!els.sheet.hidden) {
      els.sheet.hidden = true;
      els.sheet.innerHTML = '';
    }
    state.searchHistoryOpen = false;
    state.tab = tabId;

    if (tabId === 'shortcuts') renderShortcuts();
    if (tabId === 'library') renderLibrary();
    if (tabId === 'more') renderMore();

    syncTabbar();
    syncStageVisibility();
  }

  // ---- Event bindings ----

  function bindEvents() {
    els.btnBack.addEventListener('click', goBack);

    els.btnReload.addEventListener('click', reloadStage);

    els.btnOpenWeb.addEventListener('click', () => {
      openWebPage(state.currentUrl);
    });

    els.btnSave.addEventListener('click', () => {
      const parsed = Site.parseURL(state.currentUrl);
      if (parsed.kind === 'tweet') {
        const res = Store.toggleFavorite(makeEntry(parsed));
        const saved = Boolean(res && res.saved);
        toast(saved ? tide.t('library.favAdded') : tide.t('library.favRemoved'));
        if (saved) enrichTweet(parsed);
        syncTopbar();
      } else if (parsed.kind === 'user' && parsed.handle) {
        const existing = findShortcutForParsed(parsed);
        if (existing) {
          Store.removeShortcut(existing.id);
          toast(tide.t('shortcuts.removed'));
        } else {
          Store.addShortcut({
            id: `u:${parsed.handle}`,
            kind: 'user',
            label: `@${parsed.handle}`,
            url: parsed.canonicalUrl,
            handle: parsed.handle,
            group: 'custom',
          });
          toast(tide.t('shortcuts.added'));
        }
        syncTopbar();
      }
    });

    els.tabbar.addEventListener('click', e => {
      const btn = e.target.closest('button[data-tab]');
      if (!btn) return;
      switchTab(btn.dataset.tab);
    });

    els.exploreForm.addEventListener('submit', e => {
      e.preventDefault();
      submitSearch(els.exploreInput.value);
    });

    els.exploreInput.addEventListener('input', () => {
      els.exploreClear.hidden = !els.exploreInput.value.trim();
    });

    els.exploreClear.addEventListener('click', () => {
      els.exploreInput.value = '';
      els.exploreClear.hidden = true;
      els.exploreInput.focus();
    });

    els.exploreRecentBtn.addEventListener('click', openSearchHistory);

    els.stageBanner.addEventListener('click', e => {
      const btn = e.target.closest('[data-banner-act]');
      if (!btn) return;
      const act = btn.dataset.bannerAct;
      if (act === 'login') startLogin();
      else if (act === 'retry') reloadStage();
      else if (act === 'open-web') openWebPage(state.currentUrl);
      else if (act === 'shortcuts') switchTab('shortcuts');
    });

    els.stageFallback.addEventListener('click', e => {
      const btn = e.target.closest('[data-fallback-act]');
      if (!btn) return;
      const act = btn.dataset.fallbackAct;
      if (act === 'retry') reloadStage();
      else if (act === 'open-web') openWebPage(state.currentUrl);
      else if (act === 'shortcuts') switchTab('shortcuts');
    });

    els.viewSearchHistory.addEventListener('click', e => {
      const clearBtn = e.target.closest('#btn-clear-searches');
      if (clearBtn) {
        openConfirmSheet({
          title: tide.t('library.confirmClearSearchTitle'),
          desc: tide.t('library.confirmClearSearchDesc'),
          onConfirm: () => {
            Store.clearSearches();
            renderSearchHistory();
            toast(tide.t('library.cleared'));
          },
        });
        return;
      }
      const delBtn = e.target.closest('[data-del-search]');
      if (delBtn) {
        Store.removeSearch(delBtn.dataset.delSearch);
        renderSearchHistory();
        return;
      }
      const runBtn = e.target.closest('[data-run-search]');
      if (runBtn) {
        submitSearch(runBtn.dataset.runSearch);
      }
    });

    els.viewShortcuts.addEventListener('submit', e => {
      if (e.target.id !== 'jump-form') return;
      e.preventDefault();
      const input = $('#jump-input', els.viewShortcuts);
      const raw = input ? input.value.trim() : '';
      const norm = Site.normalizeInput(raw);
      if (!norm.ok) {
        toast(norm.reason === 'unsupported_host' ? tide.t('shortcuts.unsupportedHost') : tide.t('shortcuts.invalidInput'));
        return;
      }
      if (input) input.blur();
      const targetTab = norm.kind === 'search' ? 'explore' : 'home';
      openInStage(norm.canonicalUrl, { tab: targetTab, push: true, pushHistory: true });
    });

    els.viewShortcuts.addEventListener('click', e => {
      const chip = e.target.closest('[data-sc-group]');
      if (chip) {
        state.shortcutGroup = chip.dataset.scGroup;
        renderShortcuts();
        return;
      }
      if (e.target.closest('#btn-add-shortcut')) {
        openAddShortcutSheet();
        return;
      }
      if (e.target.closest('#btn-reset-shortcuts')) {
        Store.resetShortcuts();
        state.shortcutGroup = 'all';
        renderShortcuts();
        toast(tide.t('shortcuts.resetDone'));
        return;
      }
      const delBtn = e.target.closest('[data-del-shortcut]');
      if (delBtn) {
        Store.removeShortcut(delBtn.dataset.delShortcut);
        renderShortcuts();
        toast(tide.t('shortcuts.removed'));
        return;
      }
      const openBtn = e.target.closest('[data-open-url]');
      if (openBtn) {
        const url = openBtn.dataset.openUrl;
        const parsed = Site.parseURL(url);
        openInStage(url, { tab: parsed.kind === 'search' || parsed.kind === 'explore' ? 'explore' : 'home', push: true, pushHistory: true });
      }
    });

    els.viewLibrary.addEventListener('click', e => {
      const segBtn = e.target.closest('[data-lib-seg]');
      if (segBtn) {
        state.librarySeg = segBtn.dataset.libSeg;
        renderLibrary();
        return;
      }
      if (e.target.closest('#btn-clear-library')) {
        const isFav = state.librarySeg === 'favorites';
        openConfirmSheet({
          title: isFav ? tide.t('library.confirmClearFavTitle') : tide.t('library.confirmClearHistTitle'),
          desc: isFav ? tide.t('library.confirmClearFavDesc') : tide.t('library.confirmClearHistDesc'),
          onConfirm: () => {
            if (isFav) Store.clearFavorites();
            else Store.clearHistory();
            renderLibrary();
            toast(tide.t('library.cleared'));
          },
        });
        return;
      }
      const toggleFavBtn = e.target.closest('[data-toggle-fav]');
      if (toggleFavBtn) {
        const key = toggleFavBtn.dataset.toggleFav;
        const hist = Store.getHistory().find(it => it.key === key);
        if (hist) {
          const res = Store.toggleFavorite(hist);
          toast(res && res.saved ? tide.t('library.favAdded') : tide.t('library.favRemoved'));
          if (res && res.saved && hist.kind === 'tweet' && !hist.snippet) {
            const parsed = Site.parseURL(hist.url);
            if (parsed.kind === 'tweet') enrichTweet(parsed);
          }
          renderLibrary();
          syncTopbar();
        }
        return;
      }
      const delFav = e.target.closest('[data-del-fav]');
      if (delFav) {
        Store.removeFavorite(delFav.dataset.delFav);
        renderLibrary();
        toast(tide.t('library.favRemoved'));
        syncTopbar();
        return;
      }
      const delHist = e.target.closest('[data-del-hist]');
      if (delHist) {
        Store.removeHistory(delHist.dataset.delHist);
        renderLibrary();
        toast(tide.t('library.histRemoved'));
        return;
      }
      const openBtn = e.target.closest('[data-open-url]');
      if (openBtn) {
        openInStage(openBtn.dataset.openUrl, { tab: 'home', push: true, pushHistory: true });
      }
    });

    els.viewMore.addEventListener('click', async e => {
      const row = e.target.closest('[data-more-act]');
      if (!row) return;
      const act = row.dataset.moreAct;
      if (act === 'notifications') {
        openInStage(Site.URLS.notifications, { tab: 'home', push: true, pushHistory: true });
      } else if (act === 'bookmarks') {
        openInStage(Site.URLS.bookmarks, { tab: 'home', push: true, pushHistory: true });
      } else if (act === 'login') {
        startLogin();
      } else if (act === 'web-login') {
        openWebPage(Site.URLS.login);
      } else if (act === 'clear-cache') {
        try {
          if (tide.cache && typeof tide.cache.clear === 'function') {
            await tide.cache.clear();
          }
          enrichFailed.clear();
          toast(tide.t('more.cacheCleared'));
        } catch (err) {
          toast(errorText(err));
        }
      }
    });

    els.sheet.addEventListener('click', e => {
      if (e.target === els.sheet) {
        closeSheet();
      }
    });

    window.addEventListener('popstate', e => {
      if (!els.sheet.hidden) {
        closeSheet();
        return;
      }
      if (state.searchHistoryOpen && (!e.state || e.state.xView !== 'search-history')) {
        state.searchHistoryOpen = false;
        syncStageVisibility();
        return;
      }
      if (e.state && e.state.xView === 'stage' && e.state.url) {
        const idx = state.navStack.lastIndexOf(e.state.url);
        if (idx >= 0) state.navStack.length = idx + 1;
        openInStage(e.state.url, { tab: e.state.tab || state.tab, push: false });
        return;
      }
      if (isStageWrapVisible() && state.navStack.length > 1) {
        state.navStack.pop();
        const prev = state.navStack[state.navStack.length - 1] || Site.URLS.home;
        const parsed = Site.parseURL(prev);
        openInStage(prev, { tab: parsed.kind === 'explore' || parsed.kind === 'search' ? 'explore' : 'home', push: false });
      }
    });

    if (window.matchMedia) {
      const mql = window.matchMedia('(prefers-color-scheme: dark)');
      const onScheme = () => syncThemeColor();
      if (typeof mql.addEventListener === 'function') mql.addEventListener('change', onScheme);
      else if (typeof mql.addListener === 'function') mql.addListener(onScheme);
    }

    // Tide portrait width workaround on orientation change
    window.addEventListener('orientationchange', async () => {
      if (!isStageWrapVisible()) return;
      if (!screen.orientation || !screen.orientation.type.startsWith('portrait')) return;
      state.isTurning = true;
      syncStageVisibility();
      for (let i = 0; i < 40 && (i < 6 || window.innerWidth > screen.width); i++) {
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      state.isTurning = false;
      syncStageVisibility();
    });

    if (tide.app) {
      tide.app.onresume = () => {
        // Keep current screen intact; do not record duplicate history on resume
        syncThemeColor();
      };
    }
  }

  // ---- Static UI init ----

  function initStaticUI() {
    document.documentElement.lang = tide.locale || 'zh-Hans';
    syncThemeColor();

    els.btnBack.innerHTML = safeIcon('back');
    els.btnBack.setAttribute('aria-label', tide.t('action.back'));

    els.btnReload.innerHTML = safeIcon('refresh');
    els.btnReload.setAttribute('aria-label', tide.t('action.reload'));

    els.btnOpenWeb.innerHTML = safeIcon('external');
    els.btnOpenWeb.setAttribute('aria-label', tide.t('action.openWeb'));

    els.exploreIco.innerHTML = safeIcon('search');
    els.exploreInput.placeholder = tide.t('search.placeholder');
    els.exploreInput.setAttribute('aria-label', tide.t('search.placeholder'));

    els.exploreClear.innerHTML = safeIcon('close');
    els.exploreClear.setAttribute('aria-label', tide.t('search.clear'));

    els.exploreRecentBtn.textContent = tide.t('search.recentBtn');
    els.exploreRecentBtn.setAttribute('aria-label', tide.t('search.recentBtn'));

    els.stageLoadingText.textContent = tide.t('stage.loading');

    renderTabbar();
    renderShortcuts();
    renderLibrary();
    renderMore();
  }

  // ---- Read-only diagnostic hook for verification ----

  window.__xApp = {
    getState: () => ({
      tab: state.tab,
      stageVisible: !els.stageWrap.hidden,
      stageAway: els.stage.classList.contains('away'),
      embedState: state.embedState,
      embedOverlay: state.embedOverlay,
      currentUrl: state.currentUrl,
      sheetOpen: !els.sheet.hidden,
      searchHistoryOpen: state.searchHistoryOpen,
      navDepth: state.navStack.length,
    }),
  };

  // ---- Boot ----

  initStaticUI();
  bindEvents();
  try {
    history.replaceState({ xView: 'stage', url: Site.URLS.home, tab: 'home' }, '');
  } catch {
    // Ignore history restrictions
  }
  openInStage(Site.URLS.home, { tab: 'home', push: false });
})();
