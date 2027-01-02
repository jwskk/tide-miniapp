(function () {
  'use strict';

  const STORAGE_SAVED = 'hf_papers_saved_v1';
  const STORAGE_HISTORY = 'hf_papers_history_v1';
  const MAX_HISTORY = 100;
  const TR_FROM = ['en'];
  const TR_MAX_TEXTS = 200;
  const TR_MAX_CHARS = 5000;
  const TR_MAX_TOTAL = 50000;
  const AUTHORS_PREVIEW = 12;

  const appEl = document.getElementById('app');
  const modalRoot = document.getElementById('modal-root');
  const toastEl = document.getElementById('toast');

  const ICONS = {
    daily: '<svg class="ic" viewBox="0 0 24 24"><path d="M4 5h16v14H4z"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>',
    bookmark: '<svg class="ic" viewBox="0 0 24 24"><path d="M6 4h12a1 1 0 0 1 1 1v16l-7-4-7 4V5a1 1 0 0 1 1-1Z"/></svg>',
    bookmarkFill: '<svg class="ic" viewBox="0 0 24 24"><path fill="currentColor" d="M6 4h12a1 1 0 0 1 1 1v16l-7-4-7 4V5a1 1 0 0 1 1-1Z"/></svg>',
    clock: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    back: '<svg class="ic" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>',
    prev: '<svg class="ic" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>',
    next: '<svg class="ic" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>',
    refresh: '<svg class="ic" viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/></svg>',
    search: '<svg class="ic ic-sm" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    close: '<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    up: '<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="m6 14 6-6 6 6"/></svg>',
    chat: '<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="M21 12a8 8 0 0 1-8 8H7l-4 2 1.2-3.6A8 8 0 1 1 21 12Z"/></svg>',
    translate: '<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="M4 5h12M10 3v2M6 5c1 4.5 4 8.5 8 10"/><path d="M13 5c-.8 4-3.5 7.5-7.5 9.5"/><path d="m14 20 3.5-8 3.5 8M15.2 17.5h4.6"/></svg>',
    external: '<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="M14 4h6v6"/><path d="M20 4 10 14"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
    file: '<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
    trash: '<svg class="ic" viewBox="0 0 24 24"><path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/></svg>',
    inbox: '<svg class="ic" viewBox="0 0 24 24"><path d="M3 13h5l2 3h4l2-3h5"/><path d="M5 5h14l2 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6l2-8Z"/></svg>',
    alert: '<svg class="ic" viewBox="0 0 24 24"><path d="M12 4 3 20h18L12 4Z"/><path d="M12 10v4M12 17h.01"/></svg>',
    shield: '<svg class="ic" viewBox="0 0 24 24"><path d="M12 3 4 6v6c0 5 3.5 8.5 8 9 4.5-.5 8-4 8-9V6l-8-3Z"/><path d="M12 8v4M12 16h.01"/></svg>',
    spark: '<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="m12 3 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z"/></svg>',
    code: '<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="m8 17-5-5 5-5M16 7l5 5-5 5"/></svg>',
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

  function shiftDate(ymd, deltaDays) {
    const base = /^\d{4}-\d{2}-\d{2}$/.test(ymd) ? ymd : todayYmd();
    const parts = base.split('-').map(Number);
    const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + deltaDays));
    return dt.toISOString().slice(0, 10);
  }

  function todayYmd() {
    return new Date().toISOString().slice(0, 10);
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

  let savedList = readStorage(STORAGE_SAVED, []);
  if (!Array.isArray(savedList)) savedList = [];
  let historyList = readStorage(STORAGE_HISTORY, []);
  if (!Array.isArray(historyList)) historyList = [];

  const state = {
    tab: 'daily',
    tabScroll: { daily: 0, saved: 0, history: 0 },
    daily: {
      date: '', // '' means latest
      latestDate: '',
      items: [],
      loading: false,
      error: null,
      loadSeq: 0,
    },
    filterQuery: '',
    remote: {
      active: false,
      query: '',
      items: [],
      totalCount: 0,
      loading: false,
      error: null,
      seq: 0,
    },
    listTr: {
      active: false,
      busy: false,
      missingFrom: '',
      declined: false,
      titles: {}, // paperId -> translated title
    },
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

  function trCacheKey(paperId) {
    return (tide.locale || 'zh-Hans') + ':' + paperId;
  }

  async function getCachedPaperTr(paperId) {
    const kept = await tide.cache.get(trCacheKey(paperId)).catch(() => null);
    if (kept && kept.value && typeof kept.value === 'object') return kept.value;
    return {};
  }

  async function setCachedPaperTr(paperId, patch) {
    const prev = await getCachedPaperTr(paperId);
    const merged = Object.assign({}, prev, patch);
    await tide.cache.set(trCacheKey(paperId), merged).catch(() => {});
  }

  function langDisplayName(code) {
    const c = String(code || '').toLowerCase();
    if (c.startsWith('en')) return tide.t('translate.lang.en');
    return tide.t('translate.lang.other');
  }

  function isSaved(id) {
    return savedList.some((p) => p.id === id);
  }

  function compactPaper(paper) {
    return {
      id: paper.id,
      title: paper.title || paper.id,
      summary: paper.summary ? String(paper.summary).slice(0, 360) : '',
      publishedAt: paper.publishedAt || '',
      thumbnail: paper.thumbnail || Site.thumbnailFor(paper.id),
      upvotes: Number(paper.upvotes) || 0,
      numComments: Number(paper.numComments) || 0,
      organization: paper.organization ? { name: paper.organization.name, avatar: paper.organization.avatar || '' } : null,
      authors: Array.isArray(paper.authors) ? paper.authors.slice(0, 5) : [],
      url: paper.url || Site.BASE + '/papers/' + encodeURIComponent(paper.id),
      arxivUrl: paper.arxivUrl || Site.ARXIV_BASE + '/abs/' + encodeURIComponent(paper.id),
      pdfUrl: paper.pdfUrl || Site.ARXIV_BASE + '/pdf/' + encodeURIComponent(paper.id) + '.pdf',
      savedAt: Date.now(),
    };
  }

  function toggleSaved(paper) {
    const idx = savedList.findIndex((p) => p.id === paper.id);
    if (idx !== -1) {
      savedList.splice(idx, 1);
      writeStorage(STORAGE_SAVED, savedList);
      toast(tide.t('detail.saved.removed'));
      return false;
    }
    savedList.unshift(compactPaper(paper));
    writeStorage(STORAGE_SAVED, savedList);
    toast(tide.t('detail.saved.added'));
    return true;
  }

  function removeSaved(id) {
    savedList = savedList.filter((p) => p.id !== id);
    writeStorage(STORAGE_SAVED, savedList);
    toast(tide.t('saved.deleted'));
  }

  function recordHistory(paper) {
    historyList = historyList.filter((p) => p.id !== paper.id);
    historyList.unshift(compactPaper(paper));
    if (historyList.length > MAX_HISTORY) historyList.length = MAX_HISTORY;
    writeStorage(STORAGE_HISTORY, historyList);
  }

  function removeHistory(id) {
    historyList = historyList.filter((p) => p.id !== id);
    writeStorage(STORAGE_HISTORY, historyList);
    toast(tide.t('history.deleted'));
  }

  function openExternal(url) {
    const safe = Site.safeHttpUrl(url);
    if (!safe) return;
    if (typeof tide.openPage !== 'function' || tide.version < 7) {
      Promise.resolve(tide.openURL(safe)).catch(() => toast(tide.t('error.openURL')));
      return;
    }
    tide.openPage(safe).catch((err) => {
      if (err && err.code === 'limit') return;
      toast(tide.t('error.openURL'));
    });
  }

  function formatError(err, fallbackKey) {
    if (!err) return { title: tide.t(fallbackKey), text: '', verify: false };
    if (err.code === 'verification') {
      return { title: tide.t('verify.title'), text: tide.t('verify.text'), verify: true };
    }
    if (err.code === 'http' && err.status) {
      return { title: tide.t(fallbackKey), text: tide.t('error.http', { status: err.status }), verify: false };
    }
    if (err.code === 'format') {
      return { title: tide.t(fallbackKey), text: tide.t('error.format'), verify: false };
    }
    return { title: tide.t(fallbackKey), text: err.message || tide.t(fallbackKey), verify: false };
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

  function visibleFeedItems() {
    if (state.remote.active) return state.remote.items;
    const q = state.filterQuery.trim().toLowerCase();
    if (!q) return state.daily.items;
    return state.daily.items.filter((p) => {
      const hay = [
        p.id,
        p.title,
        p.summary,
        p.aiSummary,
        p.organization ? p.organization.name : '',
        (p.aiKeywords || []).join(' '),
        (p.authors || []).map((a) => a.name).join(' '),
      ].join(' ').toLowerCase();
      return hay.includes(q);
    });
  }

  function activePickerDate() {
    return state.daily.date || state.daily.latestDate || todayYmd();
  }

  // Translation helpers
  function missingBannerHtml(missingFrom, declined, scope) {
    if (!missingFrom) return '';
    const langName = langDisplayName(missingFrom);
    const msg = declined
      ? tide.t('translate.declined')
      : tide.t('translate.missing', { lang: langName });
    return (
      '<div class="tr-banner" role="region" aria-label="' + esc(tide.t('translate.download', { lang: langName })) + '">' +
      '<p>' + esc(msg) + '</p>' +
      '<button type="button" class="tr-banner-btn" data-prepare-tr="' + esc(missingFrom) + '" data-prepare-scope="' + esc(scope) + '">' +
      ICONS.translate +
      '<span>' + esc(tide.t('translate.download', { lang: langName })) + '</span>' +
      '</button>' +
      '</div>'
    );
  }

  async function batchTranslateTitles(items) {
    if (typeof tide.translate !== 'function') {
      toast(tide.t('translate.unavailable'));
      return;
    }
    const visible = items.slice(0, TR_MAX_TEXTS);
    if (!visible.length) return;

    state.listTr.busy = true;
    state.listTr.declined = false;
    renderFeedRegion();

    try {
      const needIdx = [];
      const needTexts = [];
      let totalChars = 0;

      for (let i = 0; i < visible.length; i++) {
        const p = visible[i];
        if (state.listTr.titles[p.id]) continue;
        const cached = await getCachedPaperTr(p.id);
        if (cached.title) {
          state.listTr.titles[p.id] = cached.title;
          continue;
        }
        const t = String(p.title || '').slice(0, TR_MAX_CHARS);
        if (!t) continue;
        if (totalChars + t.length > TR_MAX_TOTAL) break;
        needIdx.push(p.id);
        needTexts.push(t);
        totalChars += t.length;
      }

      let missingFrom = '';
      if (needTexts.length) {
        const results = await tide.translate(needTexts, { from: TR_FROM });
        for (let i = 0; i < results.length; i++) {
          const r = results[i];
          const id = needIdx[i];
          if (r && r.status === 'missing' && r.from && !missingFrom) {
            missingFrom = r.from;
          }
          if (r && (r.status === 'translated' || r.status === 'same') && r.text) {
            state.listTr.titles[id] = r.text;
            await setCachedPaperTr(id, { title: r.text });
          } else if (r && r.text && !missingFrom) {
            state.listTr.titles[id] = r.text;
          }
        }
      }

      state.listTr.missingFrom = missingFrom;
      state.listTr.active = !missingFrom || Object.keys(state.listTr.titles).length > 0;
    } catch {
      toast(tide.t('translate.failed'));
    } finally {
      state.listTr.busy = false;
      renderFeedRegion();
    }
  }

  async function translateDetailPaper(d) {
    if (!d || typeof tide.translate !== 'function') {
      toast(tide.t('translate.unavailable'));
      return;
    }
    const paper = d.paper;
    if (!paper) return;

    d.tr.busy = true;
    d.tr.declined = false;
    renderDetail();

    try {
      const cached = await getCachedPaperTr(paper.id);
      const fields = [
        { key: 'title', text: String(paper.title || '').slice(0, TR_MAX_CHARS) },
        { key: 'summary', text: String(paper.summary || '').slice(0, TR_MAX_CHARS) },
        { key: 'aiSummary', text: String(paper.aiSummary || '').slice(0, TR_MAX_CHARS) },
      ].filter((f) => f.text);

      const needFields = [];
      const out = {
        title: cached.title || '',
        summary: cached.summary || '',
        aiSummary: cached.aiSummary || '',
      };

      for (const f of fields) {
        if (!out[f.key]) needFields.push(f);
      }

      let missingFrom = '';
      if (needFields.length) {
        const results = await tide.translate(
          needFields.map((f) => f.text),
          { from: TR_FROM }
        );
        const cachePatch = {};
        for (let i = 0; i < results.length; i++) {
          const r = results[i];
          const key = needFields[i].key;
          if (r && r.status === 'missing' && r.from && !missingFrom) {
            missingFrom = r.from;
          }
          if (r && (r.status === 'translated' || r.status === 'same') && r.text) {
            out[key] = r.text;
            cachePatch[key] = r.text;
          }
        }
        if (Object.keys(cachePatch).length) {
          await setCachedPaperTr(paper.id, cachePatch);
        }
      }

      if (!state.detail || state.detail.id !== paper.id) return;
      d.tr.title = out.title;
      d.tr.summary = out.summary;
      d.tr.aiSummary = out.aiSummary;
      d.tr.missingFrom = missingFrom;
      d.tr.active = !missingFrom || Boolean(out.title || out.summary || out.aiSummary);
    } catch {
      toast(tide.t('translate.failed'));
    } finally {
      if (state.detail && state.detail.id === paper.id) {
        d.tr.busy = false;
        renderDetail();
      }
    }
  }

  async function handlePrepareTranslation(from, scope, btn) {
    if (!from || typeof tide.prepareTranslation !== 'function') return;
    if (btn) {
      btn.disabled = true;
      const span = btn.querySelector('span');
      if (span) span.textContent = tide.t('translate.downloading');
    }
    let ready = false;
    try {
      ready = await tide.prepareTranslation({ from });
    } catch {
      ready = false;
    }

    if (scope === 'detail') {
      const d = state.detail;
      if (!d) return;
      if (ready) {
        d.tr.missingFrom = '';
        d.tr.declined = false;
        await translateDetailPaper(d);
      } else {
        d.tr.declined = true;
        renderDetail();
      }
      return;
    }

    if (ready) {
      state.listTr.missingFrom = '';
      state.listTr.declined = false;
      await batchTranslateTitles(visibleFeedItems());
    } else {
      state.listTr.declined = true;
      renderFeedRegion();
    }
  }

  // HTML builders
  function skeletonHtml(count) {
    let html = '<div class="list">';
    for (let i = 0; i < count; i++) {
      html += (
        '<div class="ghost" aria-hidden="true">' +
        '<div class="ghost-img"></div>' +
        '<i class="w40"></i>' +
        '<i class="w95"></i>' +
        '<i class="w85"></i>' +
        '<i class="w60"></i>' +
        '</div>'
      );
    }
    return html + '</div>';
  }

  function stateCardHtml(opts) {
    return (
      '<div class="state ' + (opts.cls || '') + '">' +
      opts.icon +
      '<strong>' + esc(opts.title) + '</strong>' +
      (opts.text ? '<p>' + esc(opts.text) + '</p>' : '') +
      (opts.actionsHtml ? '<div class="state-acts">' + opts.actionsHtml + '</div>' : '') +
      '</div>'
    );
  }

  function paperCardHtml(paper, opts) {
    const options = opts || {};
    const translatedTitle = options.showTr && state.listTr.active && state.listTr.titles[paper.id]
      ? state.listTr.titles[paper.id]
      : '';
    const displayTitle = translatedTitle || paper.title || paper.id;
    const showOrig = translatedTitle && translatedTitle !== paper.title;
    const thumb = paper.thumbnail || Site.thumbnailFor(paper.id);
    const lazyAttr = options.eager ? '' : ' loading="lazy"';
    const orgHtml = paper.organization && paper.organization.name
      ? '<span class="org-pill">' +
          (paper.organization.avatar
            ? '<img class="org-dot" src="' + esc(paper.organization.avatar) + '" alt="" loading="lazy" referrerpolicy="no-referrer">'
            : '') +
          '<span>' + esc(paper.organization.name) + '</span>' +
        '</span>'
      : '';
    const firstAuthor = paper.authors && paper.authors.length ? paper.authors[0].name : '';
    const authorText = paper.authors && paper.authors.length > 1
      ? tide.t('item.authorsCount', { name: firstAuthor, n: paper.authors.length - 1 })
      : firstAuthor;

    const delBtn = options.deletable
      ? '<button type="button" class="paper-del" data-del="' + esc(paper.id) + '" aria-label="' + esc(tide.t('item.delete', { name: paper.title || paper.id })) + '">' + ICONS.trash + '</button>'
      : '';

    return (
      '<div class="paper-wrap' + (options.compact ? ' compact' : '') + '">' +
      '<button type="button" class="paper-card" data-open-paper="' + esc(paper.id) + '">' +
      '<div class="paper-thumb-wrap">' +
      '<span class="paper-thumb-fallback" aria-hidden="true">' + esc(paper.id) + '</span>' +
      (thumb
        ? '<img class="paper-thumb" src="' + esc(thumb) + '" alt=""' + lazyAttr + ' decoding="async" referrerpolicy="no-referrer">'
        : '') +
      '</div>' +
      '<div class="paper-body">' +
      '<div class="paper-top">' +
      '<span class="arxiv-pill">' + esc(paper.id) + '</span>' +
      orgHtml +
      '</div>' +
      '<h3 class="paper-title">' + esc(displayTitle) + '</h3>' +
      (showOrig ? '<p class="paper-orig-title">' + esc(paper.title) + '</p>' : '') +
      (!options.compact && paper.summary
        ? '<p class="paper-summary">' + esc(paper.summary) + '</p>'
        : '') +
      '<div class="paper-stats">' +
      (paper.isQuickResult
        ? '<span class="stat-tag">arXiv</span>'
        : '<span class="stat stat-up">' + ICONS.up + esc(fmtNum(paper.upvotes)) + '</span>' +
          '<span class="stat">' + ICONS.chat + esc(fmtNum(paper.numComments)) + '</span>') +
      (paper.githubRepo ? '<span class="stat-tag">GitHub</span>' : '') +
      (paper.projectPage ? '<span class="stat-tag">' + esc(tide.t('detail.project')) + '</span>' : '') +
      (authorText && !options.compact ? '<span class="stat">' + esc(authorText) + '</span>' : '') +
      '</div>' +
      '</div>' +
      '</button>' +
      delBtn +
      '</div>'
    );
  }

  function tabBarHtml() {
    const tabs = [
      { id: 'daily', label: tide.t('tab.daily'), icon: ICONS.daily },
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

  function feedControlsHtml() {
    const isLatest = !state.daily.date;
    const pickerVal = activePickerDate();
    return (
      '<div class="controls">' +
      '<div class="date-bar">' +
      '<button type="button" class="date-btn" data-date-prev aria-label="' + esc(tide.t('date.prev')) + '">' + ICONS.prev + '</button>' +
      '<input id="date-picker" class="date-input" type="date" value="' + esc(pickerVal) + '" aria-label="' + esc(tide.t('date.pick')) + '">' +
      '<button type="button" class="date-btn" data-date-next aria-label="' + esc(tide.t('date.next')) + '">' + ICONS.next + '</button>' +
      (!isLatest
        ? '<button type="button" class="date-latest-btn" data-date-latest>' + esc(tide.t('date.latest')) + '</button>'
        : '') +
      '</div>' +
      '<form class="search-row" id="search-form" role="search">' +
      '<div class="search-box">' +
      ICONS.search +
      '<input id="feed-search" class="search-input" type="search" value="' + esc(state.filterQuery) + '" placeholder="' + esc(tide.t('search.placeholder')) + '" autocomplete="off" enterkeyhint="search">' +
      (state.filterQuery
        ? '<button type="button" class="search-clear" data-search-clear aria-label="' + esc(tide.t('search.clear')) + '">' + ICONS.close + '</button>'
        : '') +
      '</div>' +
      '<button type="submit" class="search-submit" data-remote-search>' + esc(tide.t('search.submit')) + '</button>' +
      '</form>' +
      '</div>'
    );
  }

  function feedRegionHtml() {
    const items = visibleFeedItems();
    const canTr = typeof tide.translate === 'function';
    const isRemote = state.remote.active;
    const loading = isRemote ? state.remote.loading : state.daily.loading;
    const err = isRemote ? state.remote.error : state.daily.error;

    let remoteBar = '';
    if (isRemote) {
      remoteBar = (
        '<div class="remote-bar" style="margin-bottom:10px">' +
        '<strong>' + esc(tide.t('search.remoteTitle', { q: state.remote.query })) + '</strong>' +
        '<button type="button" class="remote-back" data-remote-exit>' + esc(tide.t('search.backToFeed')) + '</button>' +
        '</div>'
      );
    }

    let metaText = '';
    if (!loading && !err) {
      if (isRemote) {
        metaText = state.remote.totalCount > state.remote.items.length
          ? tide.t('search.remoteShowing', { n: state.remote.totalCount, shown: state.remote.items.length })
          : tide.t('search.remoteCount', { n: state.remote.items.length });
      } else if (state.filterQuery.trim()) {
        metaText = tide.t('search.localCount', { n: items.length });
      } else {
        const dLabel = state.daily.date ? tide.t('date.showing', { date: state.daily.date }) : tide.t('date.showingLatest');
        metaText = dLabel + ' · ' + tide.t('date.count', { n: items.length });
      }
    }

    const trLabel = state.listTr.busy
      ? tide.t('translate.working')
      : state.listTr.active
        ? tide.t('translate.listOriginal')
        : tide.t('translate.list');

    const toolbarHtml = (
      '<div class="feed-toolbar" style="margin-bottom:10px">' +
      '<span class="feed-meta">' + esc(metaText) + '</span>' +
      (canTr && items.length && !loading && !err
        ? '<button type="button" class="tr-toggle" data-list-tr aria-pressed="' + (state.listTr.active ? 'true' : 'false') + '"' + (state.listTr.busy ? ' disabled' : '') + '>' +
          ICONS.translate + '<span>' + esc(trLabel) + '</span></button>'
        : '') +
      '</div>'
    );

    const bannerHtml = !loading && !err
      ? missingBannerHtml(state.listTr.missingFrom, state.listTr.declined, 'list')
      : '';

    let contentHtml = '';
    if (loading) {
      contentHtml = skeletonHtml(3);
    } else if (err) {
      const fe = formatError(err, isRemote ? 'error.search' : 'error.daily');
      contentHtml = stateCardHtml({
        icon: fe.verify ? ICONS.shield : ICONS.alert,
        cls: fe.verify ? 'verify' : 'err',
        title: fe.title,
        text: fe.text,
        actionsHtml: '<button type="button" class="btn btn-primary" data-act="' + (isRemote ? 'retry-remote' : 'retry-daily') + '">' + esc(tide.t('retry')) + '</button>',
      });
    } else if (!items.length) {
      if (isRemote) {
        contentHtml = stateCardHtml({
          icon: ICONS.inbox,
          title: tide.t('search.remoteEmpty.title'),
          text: tide.t('search.remoteEmpty.text'),
          actionsHtml: '<button type="button" class="btn btn-soft" data-remote-exit>' + esc(tide.t('search.backToFeed')) + '</button>',
        });
      } else if (state.filterQuery.trim()) {
        contentHtml = stateCardHtml({
          icon: ICONS.inbox,
          title: tide.t('search.empty.title'),
          text: tide.t('search.empty.text'),
          actionsHtml:
            '<button type="button" class="btn btn-primary" data-act="run-remote-current">' + esc(tide.t('search.submit')) + '</button>' +
            '<button type="button" class="btn btn-soft" data-search-clear>' + esc(tide.t('search.clear')) + '</button>',
        });
      } else {
        contentHtml = stateCardHtml({
          icon: ICONS.inbox,
          title: tide.t('empty.daily.title'),
          text: tide.t('empty.daily.text'),
          actionsHtml:
            '<button type="button" class="btn btn-primary" data-empty-prev>' + esc(tide.t('empty.daily.prev')) + '</button>' +
            '<button type="button" class="btn btn-soft" data-empty-latest>' + esc(tide.t('empty.daily.latest')) + '</button>',
        });
      }
    } else {
      contentHtml = '<div class="list">' + items.map((p, i) => paperCardHtml(p, { eager: i < 2, showTr: true })).join('') + '</div>';
    }

    return remoteBar + toolbarHtml + bannerHtml + contentHtml;
  }

  function markLoadedImages(root) {
    if (!root) return;
    root.querySelectorAll('img.paper-thumb, img.gallery-img').forEach((img) => {
      if (img.complete && img.naturalWidth > 0) img.classList.add('loaded');
    });
  }

  function renderFeedRegion() {
    const region = document.getElementById('feed-region');
    if (region) {
      region.innerHTML = feedRegionHtml();
      markLoadedImages(region);
      bindFeedRegionEvents(region);
    }
  }

  function renderHome() {
    const isSavedTab = state.tab === 'saved';
    const isHistoryTab = state.tab === 'history';
    const titleText = isSavedTab
      ? tide.t('saved.title')
      : isHistoryTab
        ? tide.t('history.title')
        : tide.t('name');

    let topAction = '';
    if (isSavedTab && savedList.length) {
      topAction = '<button type="button" class="topbar-act" data-act="clear-saved">' + esc(tide.t('saved.clear')) + '</button>';
    } else if (isHistoryTab && historyList.length) {
      topAction = '<button type="button" class="topbar-act" data-act="clear-history">' + esc(tide.t('history.clear')) + '</button>';
    } else if (!isSavedTab && !isHistoryTab) {
      topAction = '<button type="button" class="icon-btn" data-act="refresh-daily" aria-label="' + esc(tide.t('refresh')) + '">' + ICONS.refresh + '</button>';
    }

    let bodyHtml = '';
    if (state.tab === 'daily') {
      bodyHtml = feedControlsHtml() + '<div id="feed-region">' + feedRegionHtml() + '</div>';
    } else if (isSavedTab) {
      bodyHtml = savedList.length
        ? '<div class="subbar-count">' + esc(tide.t('saved.count', { n: savedList.length })) + '</div>' +
          '<div class="list">' + savedList.map((p, i) => paperCardHtml(p, { eager: i < 4, compact: true, deletable: true })).join('') + '</div>'
        : stateCardHtml({
            icon: ICONS.bookmark,
            title: tide.t('saved.empty.title'),
            text: tide.t('saved.empty.text'),
          });
    } else {
      bodyHtml = historyList.length
        ? '<div class="subbar-count">' + esc(tide.t('history.count', { n: historyList.length })) + '</div>' +
          '<div class="list">' + historyList.map((p, i) => paperCardHtml(p, { eager: i < 4, compact: true, deletable: true })).join('') + '</div>'
        : stateCardHtml({
            icon: ICONS.clock,
            title: tide.t('history.empty.title'),
            text: tide.t('history.empty.text'),
          });
    }

    appEl.innerHTML = (
      '<section class="view view-home">' +
      '<header class="topbar">' +
      '<div class="topbar-brand">' +
      (state.tab === 'daily' ? '<span class="brand-mark" aria-hidden="true">HF</span>' : '') +
      '<h1 class="topbar-title">' + esc(titleText) + '</h1>' +
      '</div>' +
      topAction +
      '</header>' +
      '<main class="scroll home-scroll" id="main-scroll">' +
      bodyHtml +
      '</main>' +
      tabBarHtml() +
      '</section>'
    );

    markLoadedImages(appEl);
    bindHomeEvents();
    restoreTabScroll();
  }

  function renderDetail() {
    const d = state.detail;
    if (!d) return;
    const prevScrollEl = appEl.querySelector('#detail-scroll');
    const prevY = prevScrollEl && prevScrollEl.dataset.paperId === d.id ? prevScrollEl.scrollTop : 0;

    const p = d.paper;
    const saved = isSaved(p.id);
    const trActive = d.tr.active;
    const displayTitle = trActive && d.tr.title ? d.tr.title : (p.title || p.id);
    const showOrigTitle = trActive && d.tr.title && d.tr.title !== p.title;
    const displaySummary = trActive && d.tr.summary ? d.tr.summary : p.summary;
    const showOrigSummary = trActive && d.tr.summary && d.tr.summary !== p.summary;
    const displayAi = trActive && d.tr.aiSummary ? d.tr.aiSummary : p.aiSummary;
    const showOrigAi = trActive && d.tr.aiSummary && d.tr.aiSummary !== p.aiSummary;
    const canTr = typeof tide.translate === 'function';
    const trBtnLabel = d.tr.busy
      ? tide.t('translate.working')
      : trActive
        ? tide.t('translate.detailOriginal')
        : tide.t('translate.detail');

    const thumb = p.thumbnail || Site.thumbnailFor(p.id);
    const orgHtml = p.organization && p.organization.name
      ? '<span class="org-pill">' +
          (p.organization.avatar
            ? '<img class="org-dot" src="' + esc(p.organization.avatar) + '" alt="" referrerpolicy="no-referrer">'
            : '') +
          '<span>' + esc(p.organization.name) + '</span>' +
        '</span>'
      : '';

    const mediaHtml = p.mediaUrls && p.mediaUrls.length
      ? '<div class="detail-section">' +
        '<h2 class="section-title">' + esc(tide.t('detail.media')) + '</h2>' +
        '<div class="gallery">' +
        p.mediaUrls.map((u) => '<img class="gallery-img" src="' + esc(u) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">').join('') +
        '</div>' +
        '</div>'
      : '';

    const aiSectionHtml = (displayAi || (p.aiKeywords && p.aiKeywords.length))
      ? '<div class="detail-section ai-card">' +
        '<h2 class="section-title"><span class="section-title-inline">' + ICONS.spark + '<span>' + esc(tide.t('detail.aiSummary')) + '</span></span></h2>' +
        (displayAi ? '<p class="section-copy selectable">' + esc(displayAi) + '</p>' : '') +
        (showOrigAi ? '<p class="section-orig selectable">' + esc(tide.t('translate.originalLabel')) + ': ' + esc(p.aiSummary) + '</p>' : '') +
        (p.aiKeywords && p.aiKeywords.length
          ? '<div class="chips">' + p.aiKeywords.map((kw) => '<button type="button" class="chip chip-keyword" data-kw="' + esc(kw) + '">' + esc(kw) + '</button>').join('') + '</div>'
          : '') +
        '</div>'
      : '';

    const abstractHtml = (
      '<div class="detail-section">' +
      '<h2 class="section-title">' + esc(tide.t('detail.abstract')) + '</h2>' +
      (displaySummary
        ? '<p class="section-copy selectable">' + esc(displaySummary) + '</p>' +
          (showOrigSummary ? '<p class="section-orig selectable">' + esc(tide.t('translate.originalLabel')) + ': ' + esc(p.summary) + '</p>' : '')
        : '<p class="section-copy" style="color:var(--dim)">' + esc(d.loading ? tide.t('translate.working') : tide.t('detail.noAbstract')) + '</p>') +
      '</div>'
    );

    const linksHtml = (
      '<div class="detail-section">' +
      '<h2 class="section-title">' + esc(tide.t('detail.links')) + '</h2>' +
      '<div class="link-grid">' +
      '<button type="button" class="link-btn primary" data-link="arxiv-abs" data-open-url="' + esc(p.arxivUrl) + '">' + ICONS.external + '<span>' + esc(tide.t('detail.arxivAbs')) + '</span></button>' +
      '<button type="button" class="link-btn primary" data-link="arxiv-pdf" data-open-url="' + esc(p.pdfUrl) + '">' + ICONS.file + '<span>' + esc(tide.t('detail.arxivPdf')) + '</span></button>' +
      '<button type="button" class="link-btn" data-link="hf-page" data-open-url="' + esc(p.url) + '">' + ICONS.external + '<span>' + esc(tide.t('detail.hfPage')) + '</span></button>' +
      (p.githubRepo
        ? '<button type="button" class="link-btn" data-link="github" data-open-url="' + esc(p.githubRepo) + '">' + ICONS.code + '<span>' + esc(tide.t('detail.github')) + (p.githubStars ? ' · ' + esc(fmtNum(p.githubStars)) : '') + '</span></button>'
        : '') +
      (p.projectPage
        ? '<button type="button" class="link-btn" data-link="project" data-open-url="' + esc(p.projectPage) + '">' + ICONS.external + '<span>' + esc(tide.t('detail.project')) + '</span></button>'
        : '') +
      '</div>' +
      '</div>'
    );

    let authorsHtml = '';
    if (p.authors && p.authors.length) {
      const shown = d.authorsExpanded ? p.authors : p.authors.slice(0, AUTHORS_PREVIEW);
      const hiddenCount = p.authors.length - shown.length;
      authorsHtml = (
        '<div class="detail-section">' +
        '<h2 class="section-title">' + esc(tide.t('detail.authors', { n: p.authors.length })) + '</h2>' +
        '<div class="authors-list">' +
        shown.map((a) => '<span class="author-chip">' + esc(a.name) + '</span>').join('') +
        '</div>' +
        (p.authors.length > AUTHORS_PREVIEW
          ? '<button type="button" class="authors-more-btn" data-toggle-authors>' +
            esc(d.authorsExpanded ? tide.t('detail.authors.less') : tide.t('detail.authors.more', { n: hiddenCount })) +
            '</button>'
          : '') +
        '</div>'
      );
    }

    let resourcesHtml = '';
    const hasModels = p.linkedModels && p.linkedModels.length;
    const hasDatasets = p.linkedDatasets && p.linkedDatasets.length;
    const hasSpaces = p.linkedSpaces && p.linkedSpaces.length;
    if (hasModels || hasDatasets || hasSpaces) {
      const group = (label, list, metaFn) => (
        '<div class="res-group">' +
        '<div class="res-label">' + esc(label) + '</div>' +
        list.slice(0, 6).map((item) => (
          '<button type="button" class="res-item" data-open-url="' + esc(item.url) + '">' +
          '<span class="res-item-id">' + esc(item.id) + '</span>' +
          '<span class="res-item-meta">' + esc(metaFn(item)) + '</span>' +
          '</button>'
        )).join('') +
        '</div>'
      );
      resourcesHtml = (
        '<div class="detail-section">' +
        '<h2 class="section-title">' + esc(tide.t('detail.resources')) + '</h2>' +
        (hasModels ? group(tide.t('detail.models'), p.linkedModels, (m) => '♥ ' + fmtNum(m.likes)) : '') +
        (hasDatasets ? group(tide.t('detail.datasets'), p.linkedDatasets, (ds) => '↓ ' + fmtNum(ds.downloads)) : '') +
        (hasSpaces ? group(tide.t('detail.spaces'), p.linkedSpaces, (s) => s.emoji || 'Space') : '') +
        '</div>'
      );
    }

    let discBody = '';
    if (d.commentsLoading) {
      discBody = '<p class="section-copy" style="color:var(--dim)">' + esc(tide.t('detail.discussion.loading')) + '</p>';
    } else if (d.comments && d.comments.length) {
      discBody = (
        '<div class="comment-list">' +
        d.comments.slice(0, 20).map((c) => (
          '<article class="comment">' +
          '<div class="comment-head">' +
          (c.authorAvatar ? '<img class="comment-avatar" src="' + esc(c.authorAvatar) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '') +
          '<span class="comment-author">' + esc(c.authorName) + (c.isHf ? ' · ' + esc(tide.t('detail.discussion.hfBadge')) : '') + '</span>' +
          '<span class="comment-time">' + esc(fmtAgo(c.createdAt)) + '</span>' +
          '</div>' +
          '<p class="comment-body selectable">' + esc(c.text) + '</p>' +
          (c.reactions && c.reactions.length
            ? '<div class="comment-reactions">' + c.reactions.map((r) => '<span class="reaction-pill">' + esc(r.emoji) + ' ' + esc(r.count) + '</span>').join('') + '</div>'
            : '') +
          '</article>'
        )).join('') +
        '</div>'
      );
    } else {
      discBody = '<p class="section-copy" style="color:var(--dim)">' + esc(tide.t('detail.discussion.empty')) + '</p>';
    }

    const totalComments = Math.max(Number(p.numComments) || 0, (d.comments || []).length);
    const discOpenLabel = totalComments > 0
      ? tide.t('detail.discussion.openCount', { n: totalComments })
      : tide.t('detail.discussion.open');

    const discussionHtml = (
      '<div class="detail-section">' +
      '<h2 class="section-title"><span>' + esc(tide.t('detail.discussion')) + '</span>' +
      (totalComments > 0 ? '<span class="feed-meta" style="flex:0">' + esc(tide.t('detail.discussion.count', { n: totalComments })) + '</span>' : '') +
      '</h2>' +
      discBody +
      '<button type="button" class="btn btn-soft disc-open-btn" data-open-url="' + esc(p.url) + '">' + ICONS.external + '<span>' + esc(discOpenLabel) + '</span></button>' +
      '</div>'
    );

    const errorBanner = d.error
      ? stateCardHtml({
          icon: formatError(d.error, 'error.detail').verify ? ICONS.shield : ICONS.alert,
          cls: formatError(d.error, 'error.detail').verify ? 'verify' : 'err',
          title: formatError(d.error, 'error.detail').title,
          text: formatError(d.error, 'error.detail').text,
          actionsHtml: '<button type="button" class="btn btn-primary" data-act="retry-detail">' + esc(tide.t('retry')) + '</button>',
        })
      : '';

    const trControlsHtml = (
      (canTr
        ? '<button type="button" class="tr-toggle tr-toggle-full" data-detail-tr aria-pressed="' + (trActive ? 'true' : 'false') + '"' + (d.tr.busy ? ' disabled' : '') + '>' +
          ICONS.translate + '<span>' + esc(trBtnLabel) + '</span></button>'
        : '') +
      missingBannerHtml(d.tr.missingFrom, d.tr.declined, 'detail')
    );

    const entering = !d._animated;
    d._animated = true;

    appEl.innerHTML = (
      '<section class="view view-detail' + (entering ? ' entering' : '') + '">' +
      '<header class="topbar">' +
      '<button type="button" class="icon-btn" data-back aria-label="' + esc(tide.t('detail.back')) + '">' + ICONS.back + '</button>' +
      '<h1 class="topbar-title">' + esc(tide.t('detail.title')) + '</h1>' +
      '<button type="button" class="icon-btn" data-save aria-pressed="' + (saved ? 'true' : 'false') + '" aria-label="' + esc(saved ? tide.t('detail.saved') : tide.t('detail.save')) + '">' +
      (saved ? ICONS.bookmarkFill : ICONS.bookmark) +
      '</button>' +
      '</header>' +
      '<main class="scroll" id="detail-scroll" data-paper-id="' + esc(p.id) + '">' +
      '<div class="detail-hero">' +
      '<div class="detail-thumb-wrap">' +
      '<span class="paper-thumb-fallback" aria-hidden="true">' + esc(p.id) + '</span>' +
      (thumb ? '<img class="paper-thumb" src="' + esc(thumb) + '" alt="" decoding="async" referrerpolicy="no-referrer">' : '') +
      '</div>' +
      '<h2 class="detail-title selectable">' + esc(displayTitle) + '</h2>' +
      (showOrigTitle ? '<p class="detail-orig selectable">' + esc(p.title) + '</p>' : '') +
      '<div class="detail-meta-row">' +
      '<span class="arxiv-pill">' + esc(p.id) + '</span>' +
      orgHtml +
      (p.publishedAt ? '<span>' + esc(tide.t('detail.published', { date: fmtDate(p.publishedAt) })) + '</span>' : '') +
      '<span class="stat stat-up">' + ICONS.up + esc(fmtNum(p.upvotes)) + '</span>' +
      '<span class="stat">' + ICONS.chat + esc(fmtNum(totalComments)) + '</span>' +
      '</div>' +
      trControlsHtml +
      '</div>' +
      '<div id="detail-body">' +
      errorBanner +
      aiSectionHtml +
      abstractHtml +
      linksHtml +
      mediaHtml +
      authorsHtml +
      resourcesHtml +
      discussionHtml +
      '</div>' +
      '</main>' +
      '</section>'
    );

    const nextScrollEl = appEl.querySelector('#detail-scroll');
    if (nextScrollEl && prevY > 0) nextScrollEl.scrollTop = prevY;

    markLoadedImages(appEl);
    bindDetailEvents();
  }

  // Modal
  function closeModal() {
    modalRoot.hidden = true;
    modalRoot.innerHTML = '';
    document.removeEventListener('keydown', onModalKey);
  }

  function onModalKey(e) {
    if (e.key === 'Escape') closeModal();
  }

  function openConfirmModal(opts) {
    modalRoot.innerHTML = (
      '<div class="modal-backdrop" data-modal-backdrop>' +
      '<div class="modal-card" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-desc">' +
      '<h2 id="confirm-title">' + esc(opts.title) + '</h2>' +
      '<p id="confirm-desc">' + esc(opts.text) + '</p>' +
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
      opts.onConfirm();
    });
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal();
    });
    document.addEventListener('keydown', onModalKey);
    cancelBtn.focus();
  }

  // Data loading
  async function loadDaily(opts) {
    const options = opts || {};
    const dateKey = state.daily.date || 'latest';
    const seq = ++state.daily.loadSeq;
    const cacheKey = 'daily:' + dateKey;

    if (!options.quiet) {
      state.daily.loading = true;
      state.daily.error = null;
      if (!state.detail && state.tab === 'daily') renderFeedRegion();
    }

    try {
      await tide.cache.show(
        cacheKey,
        () => Site.dailyPapers({ date: state.daily.date, limit: 50 }),
        (data, info) => {
          if (seq !== state.daily.loadSeq) return;
          if (info && info.error) {
            if (options.quiet) toast(tide.t('error.refresh'));
            return;
          }
          if (data && Array.isArray(data.items)) {
            const sc = currentScrollEl();
            const y = sc ? sc.scrollTop : 0;
            state.daily.items = data.items;
            if (data.latestDate && !state.daily.date) {
              state.daily.latestDate = data.latestDate;
              const picker = document.getElementById('date-picker');
              if (picker) picker.value = data.latestDate;
            }
            state.daily.loading = false;
            state.daily.error = null;
            if (!state.detail && state.tab === 'daily') {
              renderFeedRegion();
              const sc2 = currentScrollEl();
              if (sc2 && info && !info.cached) sc2.scrollTop = y;
            }
          }
        },
        { fresh: options.force ? 0 : 120000 }
      );
    } catch (err) {
      if (seq !== state.daily.loadSeq) return;
      state.daily.loading = false;
      state.daily.error = err;
      if (!state.detail && state.tab === 'daily') renderFeedRegion();
    }
  }

  async function runRemoteSearch(query) {
    const q = String(query || '').trim();
    if (!q) return;
    const seq = ++state.remote.seq;
    state.filterQuery = q;
    state.remote.active = true;
    state.remote.query = q;
    state.remote.loading = true;
    state.remote.error = null;
    state.remote.items = [];
    if (!state.detail && state.tab === 'daily') {
      const input = document.getElementById('feed-search');
      if (input) input.value = q;
      renderFeedRegion();
    }

    try {
      const res = await Site.searchPapers(q);
      if (seq !== state.remote.seq) return;
      state.remote.items = res.items;
      state.remote.totalCount = res.totalCount;
      state.remote.loading = false;
      state.remote.error = null;
      if (!state.detail && state.tab === 'daily') renderFeedRegion();
    } catch (err) {
      if (seq !== state.remote.seq) return;
      state.remote.loading = false;
      state.remote.error = err;
      if (!state.detail && state.tab === 'daily') renderFeedRegion();
    }
  }

  function exitRemoteSearch() {
    state.remote.seq++;
    state.remote.active = false;
    state.remote.query = '';
    state.remote.items = [];
    state.remote.totalCount = 0;
    state.remote.loading = false;
    state.remote.error = null;
    state.filterQuery = '';
    const input = document.getElementById('feed-search');
    if (input) input.value = '';
    renderHome();
  }

  function setDailyDate(nextDate) {
    state.remote.active = false;
    state.remote.query = '';
    state.remote.items = [];
    state.remote.error = null;
    state.daily.date = nextDate || '';
    state.listTr.active = false;
    state.listTr.missingFrom = '';
    state.listTr.declined = false;
    renderHome();
    loadDaily({ force: false });
  }

  function findKnownPaper(id) {
    const lists = [state.daily.items, state.remote.items, savedList, historyList];
    for (const list of lists) {
      const found = list.find((p) => p.id === id);
      if (found) return found;
    }
    return {
      id,
      title: id,
      summary: '',
      thumbnail: Site.thumbnailFor(id),
      url: Site.BASE + '/papers/' + encodeURIComponent(id),
      arxivUrl: Site.ARXIV_BASE + '/abs/' + encodeURIComponent(id),
      pdfUrl: Site.ARXIV_BASE + '/pdf/' + encodeURIComponent(id) + '.pdf',
      authors: [],
      upvotes: 0,
      numComments: 0,
    };
  }

  async function loadDetailData(d) {
    const id = d.id;
    d.loading = true;
    d.error = null;
    d.commentsLoading = true;
    renderDetail();

    const detailPromise = tide.cache.show(
      'paper:' + id,
      () => Site.paperDetail(id),
      (detail, info) => {
        if (!state.detail || state.detail.id !== id) return;
        if (info && info.error) return;
        if (detail) {
          d.paper = Object.assign({}, d.paper, detail, {
            mediaUrls: detail.mediaUrls && detail.mediaUrls.length ? detail.mediaUrls : d.paper.mediaUrls,
            numComments: Math.max(Number(d.paper.numComments) || 0, Number(detail.numComments) || 0),
          });
          d.loading = false;
          d.error = null;
          recordHistory(d.paper);
          renderDetail();
        }
      },
      { fresh: 300000 }
    ).catch((err) => {
      if (!state.detail || state.detail.id !== id) return;
      d.loading = false;
      d.error = err;
      renderDetail();
    });

    const commentsPromise = tide.cache.show(
      'comments:' + id,
      () => Site.paperComments(id),
      (comments, info) => {
        if (!state.detail || state.detail.id !== id) return;
        if (info && info.error) return;
        if (Array.isArray(comments)) {
          d.comments = comments;
          d.commentsLoading = false;
          d.paper.numComments = Math.max(Number(d.paper.numComments) || 0, comments.length);
          renderDetail();
        }
      },
      { fresh: 300000 }
    ).catch(() => {
      if (!state.detail || state.detail.id !== id) return;
      d.commentsLoading = false;
      renderDetail();
    });

    await Promise.all([detailPromise, commentsPromise]);
  }

  function openDetail(id) {
    rememberTabScroll();
    const basePaper = findKnownPaper(id);
    const d = {
      id,
      paper: Object.assign({}, basePaper),
      loading: true,
      error: null,
      comments: [],
      commentsLoading: true,
      authorsExpanded: false,
      tr: {
        active: false,
        busy: false,
        missingFrom: '',
        declined: false,
        title: '',
        summary: '',
        aiSummary: '',
      },
    };
    state.detail = d;
    recordHistory(basePaper);
    history.pushState({ depth: 1, id }, '');
    loadDetailData(d);
  }

  function closeDetail(fromPopState) {
    if (!state.detail) return;
    if (!fromPopState && history.state && history.state.depth > 0) {
      history.back();
      return;
    }
    state.detail = null;
    renderHome();
  }

  // Event binding
  function bindFeedRegionEvents(region) {
    region.querySelectorAll('[data-open-paper]').forEach((btn) => {
      btn.addEventListener('click', () => openDetail(btn.dataset.openPaper));
    });

    const trBtn = region.querySelector('[data-list-tr]');
    if (trBtn) {
      trBtn.addEventListener('click', () => {
        if (state.listTr.active) {
          state.listTr.active = false;
          state.listTr.missingFrom = '';
          state.listTr.declined = false;
          renderFeedRegion();
          return;
        }
        batchTranslateTitles(visibleFeedItems());
      });
    }

    const prepBtn = region.querySelector('[data-prepare-tr]');
    if (prepBtn) {
      prepBtn.addEventListener('click', () => {
        handlePrepareTranslation(prepBtn.dataset.prepareTr, 'list', prepBtn);
      });
    }

    const retryDaily = region.querySelector('[data-act="retry-daily"]');
    if (retryDaily) retryDaily.addEventListener('click', () => loadDaily({ force: true }));

    const retryRemote = region.querySelector('[data-act="retry-remote"]');
    if (retryRemote) retryRemote.addEventListener('click', () => runRemoteSearch(state.remote.query));

    const remoteExit = region.querySelectorAll('[data-remote-exit]');
    remoteExit.forEach((b) => b.addEventListener('click', exitRemoteSearch));

    const runCur = region.querySelector('[data-act="run-remote-current"]');
    if (runCur) runCur.addEventListener('click', () => runRemoteSearch(state.filterQuery));

    const clr = region.querySelector('[data-search-clear]');
    if (clr) {
      clr.addEventListener('click', () => {
        state.filterQuery = '';
        const input = document.getElementById('feed-search');
        if (input) input.value = '';
        renderHome();
      });
    }

    const emptyPrev = region.querySelector('[data-empty-prev]');
    if (emptyPrev) {
      emptyPrev.addEventListener('click', () => setDailyDate(shiftDate(activePickerDate(), -1)));
    }

    const emptyLatest = region.querySelector('[data-empty-latest]');
    if (emptyLatest) {
      emptyLatest.addEventListener('click', () => setDailyDate(''));
    }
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

    const refreshBtn = appEl.querySelector('[data-act="refresh-daily"]');
    if (refreshBtn) refreshBtn.addEventListener('click', () => loadDaily({ force: true }));

    const clearSavedBtn = appEl.querySelector('[data-act="clear-saved"]');
    if (clearSavedBtn) {
      clearSavedBtn.addEventListener('click', () => {
        const n = savedList.length;
        openConfirmModal({
          title: tide.t('saved.clear.title'),
          text: n === 1 ? tide.t('saved.clear.textOne') : tide.t('saved.clear.text', { n }),
          onConfirm: () => {
            savedList = [];
            writeStorage(STORAGE_SAVED, savedList);
            toast(tide.t('saved.cleared'));
            renderHome();
          },
        });
      });
    }

    const clearHistoryBtn = appEl.querySelector('[data-act="clear-history"]');
    if (clearHistoryBtn) {
      clearHistoryBtn.addEventListener('click', () => {
        const n = historyList.length;
        openConfirmModal({
          title: tide.t('history.clear.title'),
          text: n === 1 ? tide.t('history.clear.textOne') : tide.t('history.clear.text', { n }),
          onConfirm: () => {
            historyList = [];
            writeStorage(STORAGE_HISTORY, historyList);
            toast(tide.t('history.cleared'));
            renderHome();
          },
        });
      });
    }

    if (state.tab === 'daily') {
      const prevBtn = appEl.querySelector('[data-date-prev]');
      if (prevBtn) prevBtn.addEventListener('click', () => setDailyDate(shiftDate(activePickerDate(), -1)));

      const nextBtn = appEl.querySelector('[data-date-next]');
      if (nextBtn) nextBtn.addEventListener('click', () => setDailyDate(shiftDate(activePickerDate(), 1)));

      const latestBtn = appEl.querySelector('[data-date-latest]');
      if (latestBtn) latestBtn.addEventListener('click', () => setDailyDate(''));

      const picker = appEl.querySelector('#date-picker');
      if (picker) {
        picker.addEventListener('change', () => {
          const val = picker.value;
          if (/^\d{4}-\d{2}-\d{2}$/.test(val)) setDailyDate(val);
        });
      }

      const form = appEl.querySelector('#search-form');
      const input = appEl.querySelector('#feed-search');
      if (input) {
        input.addEventListener('input', () => {
          state.filterQuery = input.value;
          if (state.remote.active && !input.value.trim()) {
            exitRemoteSearch();
            return;
          }
          renderFeedRegion();
        });
      }
      if (form) {
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const q = input ? input.value.trim() : '';
          if (q) runRemoteSearch(q);
        });
      }

      const clr = appEl.querySelector('.search-clear');
      if (clr) {
        clr.addEventListener('click', () => {
          if (state.remote.active) {
            exitRemoteSearch();
            return;
          }
          state.filterQuery = '';
          renderHome();
        });
      }

      const region = appEl.querySelector('#feed-region');
      if (region) bindFeedRegionEvents(region);
    } else {
      appEl.querySelectorAll('[data-open-paper]').forEach((btn) => {
        btn.addEventListener('click', () => openDetail(btn.dataset.openPaper));
      });
      appEl.querySelectorAll('[data-del]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.del;
          if (state.tab === 'saved') removeSaved(id);
          else removeHistory(id);
          renderHome();
        });
      });
    }
  }

  function bindDetailEvents() {
    const backBtn = appEl.querySelector('[data-back]');
    if (backBtn) backBtn.addEventListener('click', () => closeDetail(false));

    const saveBtn = appEl.querySelector('[data-save]');
    if (saveBtn) {
      saveBtn.addEventListener('click', () => {
        const d = state.detail;
        if (!d) return;
        const next = toggleSaved(d.paper);
        saveBtn.setAttribute('aria-pressed', next ? 'true' : 'false');
        saveBtn.setAttribute('aria-label', next ? tide.t('detail.saved') : tide.t('detail.save'));
        saveBtn.innerHTML = next ? ICONS.bookmarkFill : ICONS.bookmark;
      });
    }

    const trBtn = appEl.querySelector('[data-detail-tr]');
    if (trBtn) {
      trBtn.addEventListener('click', () => {
        const d = state.detail;
        if (!d) return;
        if (d.tr.active) {
          d.tr.active = false;
          d.tr.missingFrom = '';
          d.tr.declined = false;
          renderDetail();
          return;
        }
        translateDetailPaper(d);
      });
    }

    const prepBtn = appEl.querySelector('[data-prepare-tr]');
    if (prepBtn) {
      prepBtn.addEventListener('click', () => {
        handlePrepareTranslation(prepBtn.dataset.prepareTr, 'detail', prepBtn);
      });
    }

    const retryBtn = appEl.querySelector('[data-act="retry-detail"]');
    if (retryBtn) {
      retryBtn.addEventListener('click', () => {
        if (state.detail) loadDetailData(state.detail);
      });
    }

    const authorsBtn = appEl.querySelector('[data-toggle-authors]');
    if (authorsBtn) {
      authorsBtn.addEventListener('click', () => {
        if (!state.detail) return;
        state.detail.authorsExpanded = !state.detail.authorsExpanded;
        renderDetail();
      });
    }

    appEl.querySelectorAll('[data-open-url]').forEach((btn) => {
      btn.addEventListener('click', () => openExternal(btn.dataset.openUrl));
    });

    appEl.querySelectorAll('[data-kw]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kw = btn.dataset.kw;
        if (!kw) return;
        state.detail = null;
        state.tab = 'daily';
        if (history.state && history.state.depth > 0) history.back();
        renderHome();
        runRemoteSearch(kw);
      });
    });
  }

  // Global image load/error fade handlers (capture phase because load/error don't bubble)
  document.addEventListener('load', (e) => {
    const t = e.target;
    if (t && t.tagName === 'IMG' && (t.classList.contains('paper-thumb') || t.classList.contains('gallery-img'))) {
      t.classList.add('loaded');
    }
  }, true);

  document.addEventListener('error', (e) => {
    const t = e.target;
    if (t && t.tagName === 'IMG' && (t.classList.contains('paper-thumb') || t.classList.contains('gallery-img'))) {
      t.classList.add('failed');
    }
  }, true);

  window.addEventListener('popstate', () => {
    if (state.detail) closeDetail(true);
  });

  if (tide.app) {
    tide.app.onresume = ({ away }) => {
      if (away > 3 * 60 * 1000 && !state.detail && state.tab === 'daily' && !state.remote.active) {
        loadDaily({ quiet: true, force: true });
      }
    };
  }

  // Boot
  document.documentElement.lang = tide.locale || 'zh-Hans';
  document.title = tide.t('name');
  renderHome();
  loadDaily({ force: false });
})();
