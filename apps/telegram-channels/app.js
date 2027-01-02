(function () {
  'use strict';

  const KEYS = {
    channels: 'tg.channels.v1',
    saved: 'tg.saved.v1',
    history: 'tg.history.v1',
  };

  const MAX_HISTORY = 200;
  const TR_FROM = ['en', 'ru', 'zh-Hant', 'ja'];
  const FRESH_MS = 60 * 1000;
  const RESUME_MS = 3 * 60 * 1000;

  const SVG = {
    verified: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4.5 4.5L19 7"/></svg>',
    forward: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 17 5-5-5-5"/><path d="M4 18v-2a4 4 0 0 1 4-4h12"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.8v14.4a1 1 0 0 0 1.5.86l12-7.2a1 1 0 0 0 0-1.72l-12-7.2A1 1 0 0 0 7 4.8Z"/></svg>',
    translate: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/></svg>',
    bookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4h12a1 1 0 0 1 1 1v15l-7-4-7 4V5a1 1 0 0 1 1-1Z"/></svg>',
    bookmarkFill: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 3h12a2 2 0 0 1 2 2v16l-8-4.57L4 21V5a2 2 0 0 1 2-2Z"/></svg>',
    external: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-14"/></svg>',
    up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/></svg>',
    inbox: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 13h5l2 3h4l2-3h5"/></svg>',
    file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/></svg>',
    mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v4M8 21h8"/></svg>',
    poll: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h16M7 16v-5M12 16V7M17 16v-3"/></svg>',
  };

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function langLabel(code) {
    const base = String(code || '').trim();
    switch (base) {
      case 'en': return tide.t('lang.en');
      case 'ru': return tide.t('lang.ru');
      case 'zh-Hant': return tide.t('lang.zh-Hant');
      case 'zh-Hans': return tide.t('lang.zh-Hans');
      case 'ja': return tide.t('lang.ja');
      case 'ko': return tide.t('lang.ko');
      case 'fr': return tide.t('lang.fr');
      case 'de': return tide.t('lang.de');
      case 'es': return tide.t('lang.es');
      case 'uk': return tide.t('lang.uk');
      default: return tide.t('lang.other');
    }
  }

  function mediaLabel(kind) {
    switch (kind) {
      case 'video': return tide.t('media.video');
      case 'roundvideo': return tide.t('media.roundvideo');
      case 'voice': return tide.t('media.voice');
      case 'document': return tide.t('media.document');
      case 'sticker': return tide.t('media.sticker');
      case 'poll': return tide.t('media.poll');
      default: return tide.t('media.document');
    }
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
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

  const state = {
    tab: 'feed',
    activeChannel: 'all', // 'all' or channel username
    searchQuery: '',
    channels: loadChannels(),
    channelMap: {}, // lower username -> ChannelInfo
    messages: [],
    currentChannelInfo: null,
    nextBefore: 0,
    loadingMore: false,
    partialErrors: 0,
    feedRequestId: 0,
    saved: loadJson(KEYS.saved, []),
    history: loadJson(KEYS.history, []),
    detailMsg: null,
    detailOpen: false,
    translations: {}, // msg.id -> { text, from, showing }
    translating: {}, // msg.id -> boolean
    missingLang: '', // language code needing prepareTranslation
    pendingTranslateIds: [], // msg ids to retry after prepareTranslation
    addError: '',
    addBusy: false,
    lightbox: {
      photos: [],
      index: 0,
    },
    confirmCb: null,
  };

  function loadChannels() {
    const stored = loadJson(KEYS.channels, null);
    if (Array.isArray(stored) && stored.length > 0) {
      return stored
        .map((c) => {
          const u = Site.normalizeUsername(c && c.username);
          if (!u) return null;
          return {
            username: u,
            name: String((c && c.name) || u),
            avatar: Site.safeImageUrl((c && c.avatar) || ''),
            subscribers: String((c && c.subscribers) || ''),
          };
        })
        .filter(Boolean);
    }
    return Site.PRESET_CHANNELS.map((c) => ({ ...c, avatar: '', subscribers: '' }));
  }

  function persistChannels() {
    saveJson(KEYS.channels, state.channels);
  }

  function persistSaved() {
    saveJson(KEYS.saved, state.saved);
  }

  function persistHistory() {
    saveJson(KEYS.history, state.history);
  }

  function isSaved(id) {
    return state.saved.some((m) => m.id === id);
  }

  function findMessageById(id) {
    return (
      (state.detailMsg && state.detailMsg.id === id && state.detailMsg) ||
      state.messages.find((m) => m.id === id) ||
      state.saved.find((m) => m.id === id) ||
      state.history.find((m) => m.id === id) ||
      null
    );
  }

  // DOM Elements
  const $ = (sel) => document.querySelector(sel);
  const elFeedPage = $('#page-feed');
  const elChannelsPage = $('#page-channels');
  const elSavedPage = $('#page-saved');
  const elHistoryPage = $('#page-history');
  const elDetailPage = $('#page-detail');
  const elChannelStrip = $('#channel-strip');
  const elSearchWrap = $('#feed-search-wrap');
  const elSearchForm = $('#feed-search-form');
  const elSearchInput = $('#feed-search-input');
  const elSearchClear = $('#feed-search-clear');
  const elSearchBadge = $('#feed-search-badge');
  const elTranslateBanner = $('#translate-banner');
  const elFeedBody = $('#feed-body');
  const elChannelsBody = $('#channels-body');
  const elSavedBody = $('#saved-body');
  const elHistoryBody = $('#history-body');
  const elSavedClear = $('#saved-clear-btn');
  const elHistoryClear = $('#history-clear-btn');
  const elDetailTitle = $('#detail-header-title');
  const elDetailBody = $('#detail-body');
  const elLightbox = $('#lightbox');
  const elLightboxImg = $('#lightbox-img');
  const elLightboxCounter = $('#lightbox-counter');
  const elLightboxNav = $('#lightbox-nav');
  const elConfirmBackdrop = $('#confirm-backdrop');
  const elConfirmTitle = $('#confirm-title');
  const elConfirmText = $('#confirm-text');
  const elConfirmCancel = $('#confirm-cancel');
  const elConfirmOk = $('#confirm-ok');
  const elToast = $('#toast');

  let toastTimer = null;
  function toast(msg) {
    elToast.textContent = msg;
    elToast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      elToast.hidden = true;
    }, 2400);
  }

  function applyStaticI18n() {
    document.documentElement.lang = tide.locale;
    document.title = tide.t('name');
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = tide.t(el.dataset.i18n);
    });
    elSearchInput.placeholder = tide.t('search.placeholder');
    $('#detail-back').setAttribute('aria-label', tide.t('back'));
    $('#feed-search-clear').setAttribute('aria-label', tide.t('search.clear'));
    $('#lightbox-close').setAttribute('aria-label', tide.t('close'));
    $('#lightbox-prev').setAttribute('aria-label', tide.t('prev'));
    $('#lightbox-next').setAttribute('aria-label', tide.t('next'));
    elConfirmCancel.textContent = tide.t('cancel');
    elConfirmOk.textContent = tide.t('confirm');
  }

  // Mark already-cached images as loaded immediately
  function markLoadedImages(root) {
    if (!root) return;
    root.querySelectorAll('img').forEach((img) => {
      if (img.complete && img.naturalWidth > 0) img.classList.add('loaded');
    });
  }

  // Image capture-phase listeners for smooth fade-in and error fallback
  document.addEventListener('load', (e) => {
    const img = e.target;
    if (img && img.tagName === 'IMG') {
      img.classList.add('loaded');
    }
  }, true);

  document.addEventListener('error', (e) => {
    const img = e.target;
    if (img && img.tagName === 'IMG') {
      if (img.closest('.photo-tile')) {
        img.closest('.photo-tile').classList.add('failed');
        img.hidden = true;
      } else if (img.closest('.avatar, .pill-avatar')) {
        img.hidden = true;
      } else if (img.closest('.lp-thumb')) {
        img.closest('.lp-thumb').hidden = true;
      }
    }
  }, true);

  // Format timestamp
  function formatTime(msg) {
    if (!msg.timestamp) return '';
    const diff = Date.now() - msg.timestamp;
    if (diff >= 0 && diff < 60 * 1000) return tide.t('ago.now');
    if (diff >= 0 && diff < 60 * 60 * 1000) {
      return tide.t('ago.minutes', { n: Math.floor(diff / 60000) });
    }
    if (diff >= 0 && diff < 24 * 60 * 60 * 1000) {
      return tide.t('ago.hours', { n: Math.floor(diff / 3600000) });
    }
    try {
      return new Date(msg.timestamp).toLocaleString(tide.locale, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return new Date(msg.timestamp).toLocaleString();
    }
  }

  function monogram(name) {
    const s = String(name || 'T').replace(/^@/, '').trim();
    return (s[0] || 'T').toUpperCase();
  }

  function renderAvatar(url, name, sm) {
    const cls = sm ? 'avatar avatar-sm' : 'avatar';
    const letter = esc(monogram(name));
    if (url) {
      return `<span class="${cls}"><img src="${esc(url)}" alt="" referrerpolicy="no-referrer" loading="lazy"></span>`;
    }
    return `<span class="${cls}">${letter}</span>`;
  }

  function renderBlocks(blocks) {
    if (!Array.isArray(blocks) || blocks.length === 0) return '';
    return blocks.map((b) => {
      if (!b) return '';
      switch (b.t) {
        case 'br': return '<br>';
        case 'b': return `<strong>${esc(b.v)}</strong>`;
        case 'i': return `<em>${esc(b.v)}</em>`;
        case 'code': return `<code>${esc(b.v)}</code>`;
        case 'pre': return `<pre>${esc(b.v)}</pre>`;
        case 'a': {
          const href = Site.safeUrl(b.href);
          if (!href) return esc(b.v);
          return `<a class="msg-link" href="#" data-open-url="${esc(href)}">${esc(b.v)}</a>`;
        }
        case 'quote':
          return `<blockquote>${renderBlocks(b.children || [])}</blockquote>`;
        default:
          return esc(b.v);
      }
    }).join('');
  }

  // Direct tap-safe open original page / external URL
  function openExternal(url) {
    const clean = Site.safeUrl(url);
    if (!clean) {
      toast(tide.t('error.open'));
      return;
    }
    const call = (typeof tide.openPage === 'function' && tide.version >= 7)
      ? tide.openPage(clean)
      : tide.openURL(clean);
    Promise.resolve(call).catch((err) => {
      if (err && err.code === 'limit') return;
      toast(tide.t('error.open'));
    });
  }

  function renderSkeleton() {
    const card = `
      <div class="card ghost">
        <div class="ghost-row">
          <div class="ghost-avatar"></div>
          <div class="ghost-col">
            <div class="line w40"></div>
            <div class="line w65"></div>
          </div>
        </div>
        <div class="line w100"></div>
        <div class="line w85"></div>
        <div class="line h-img"></div>
      </div>`;
    return card + card + card;
  }

  function renderErrorState(err) {
    if (err && err.code === 'verification') {
      return `
        <div class="state-card">
          <div class="state-ico err">${SVG.alert}</div>
          <h3>${esc(tide.t('verify.title'))}</h3>
          <p>${esc(tide.t('verify.text'))}</p>
          <button type="button" class="btn-primary" data-retry-feed>${esc(tide.t('retry'))}</button>
        </div>`;
    }
    let desc = tide.t('error.network');
    if (err && err.code === 'not_found') desc = tide.t('channels.add.not_found');
    else if (err && err.code === 'http' && err.status) desc = tide.t('error.http', { status: err.status });
    return `
      <div class="state-card">
        <div class="state-ico err">${SVG.alert}</div>
        <h3>${esc(tide.t('error.title'))}</h3>
        <p>${esc(desc)}</p>
        <button type="button" class="btn-primary" data-retry-feed>${esc(tide.t('retry'))}</button>
      </div>`;
  }

  function renderChannelStrip() {
    const items = [];
    const isAll = state.activeChannel === 'all';
    items.push(
      `<button type="button" role="tab" aria-selected="${isAll}" class="pill ${isAll ? 'on' : ''}" data-pick-channel="all">${esc(tide.t('all.channels'))}</button>`
    );
    for (const ch of state.channels) {
      const active = state.activeChannel.toLowerCase() === ch.username.toLowerCase();
      const info = state.channelMap[ch.username.toLowerCase()];
      const avatar = (info && info.avatar) || ch.avatar;
      const name = (info && info.title) || ch.name || ch.username;
      const avHtml = avatar
        ? `<span class="pill-avatar"><img src="${esc(avatar)}" alt="" referrerpolicy="no-referrer" loading="lazy"></span>`
        : `<span class="pill-avatar">${esc(monogram(name))}</span>`;
      items.push(
        `<button type="button" role="tab" aria-selected="${active}" class="pill ${active ? 'on' : ''}" data-pick-channel="${esc(ch.username)}">${avHtml}<span>${esc(name)}</span></button>`
      );
    }
    elChannelStrip.innerHTML = items.join('');
  }

  function renderSearchBar() {
    const single = state.activeChannel !== 'all';
    elSearchWrap.hidden = !single;
    if (!single) return;
    elSearchClear.hidden = !elSearchInput.value.trim();
    if (state.searchQuery) {
      elSearchBadge.hidden = false;
      elSearchBadge.innerHTML = `
        <span>${esc(tide.t('search.active', { q: state.searchQuery }))}</span>
        <button type="button" data-clear-search>${esc(tide.t('search.clear'))}</button>`;
    } else {
      elSearchBadge.hidden = true;
      elSearchBadge.innerHTML = '';
    }
  }

  function renderTranslateBanner() {
    if (!state.missingLang) {
      elTranslateBanner.hidden = true;
      elTranslateBanner.innerHTML = '';
      return;
    }
    const lang = langLabel(state.missingLang);
    elTranslateBanner.hidden = false;
    elTranslateBanner.innerHTML = `
      <p>${esc(tide.t('translate.missing', { lang }))}</p>
      <button type="button" class="btn-primary" id="btn-prepare-lang" data-prepare-lang="${esc(state.missingLang)}">${esc(tide.t('translate.download', { lang }))}</button>`;
  }

  function renderPhotos(msg) {
    if (!msg.photos || msg.photos.length === 0) return '';
    const count = msg.photos.length;
    const shown = msg.photos.slice(0, 4);
    const gridCls = count === 1 ? 'count-1' : count === 2 ? 'count-2' : count === 3 ? 'count-3' : 'count-4';
    const tiles = shown.map((p, i) => {
      const more = i === 3 && count > 4 ? `<span class="photo-more">${esc(tide.t('more.photos', { n: count - 3 }))}</span>` : '';
      return `
        <button type="button" class="photo-tile" data-lightbox-id="${esc(msg.id)}" data-lightbox-idx="${i}">
          <img src="${esc(p.url)}" alt="" referrerpolicy="no-referrer" loading="lazy">
          ${more}
        </button>`;
    }).join('');
    return `<div class="photo-grid ${gridCls}">${tiles}</div>`;
  }

  function renderVideos(msg) {
    if (!msg.videos || msg.videos.length === 0) return '';
    return msg.videos.map((v) => {
      const kind = v.isRound ? 'roundvideo' : 'video';
      const img = v.thumb ? `<img src="${esc(v.thumb)}" alt="" referrerpolicy="no-referrer" loading="lazy">` : '';
      const dur = v.duration ? `<span class="video-pill">${esc(v.duration)}</span>` : '';
      return `
        <button type="button" class="video-card" data-open-url="${esc(v.url)}">
          ${img}
          <div class="video-overlay">
            <span class="video-play">${SVG.play}</span>
          </div>
          <div class="video-badges">
            <span class="video-pill">${esc(mediaLabel(kind))}</span>
            ${dur}
          </div>
        </button>`;
    }).join('');
  }

  function renderLinkPreview(lp) {
    if (!lp) return '';
    const thumb = lp.image
      ? `<div class="lp-thumb"><img src="${esc(lp.image)}" alt="" referrerpolicy="no-referrer" loading="lazy"></div>`
      : '';
    const site = lp.siteName ? `<span class="lp-site">${esc(lp.siteName)}</span>` : '';
    const title = lp.title ? `<span class="lp-title">${esc(lp.title)}</span>` : '';
    const desc = lp.description ? `<span class="lp-desc">${esc(lp.description)}</span>` : '';
    if (lp.url) {
      return `
        <button type="button" class="link-preview" data-open-url="${esc(lp.url)}">
          ${site}${title}${desc}${thumb}
        </button>`;
    }
    return `<div class="link-preview">${site}${title}${desc}${thumb}</div>`;
  }

  function renderMediaBadge(media) {
    if (!media) return '';
    const ico = media.kind === 'voice' ? SVG.mic : media.kind === 'poll' ? SVG.poll : SVG.file;
    const text = media.label ? `${mediaLabel(media.kind)}: ${media.label}` : mediaLabel(media.kind);
    return `<div class="media-chip">${ico}<span>${esc(text)}</span></div>`;
  }

  function renderMessageCard(msg, opts) {
    const isDetail = Boolean(opts && opts.detail);
    const saved = isSaved(msg.id);
    const tr = state.translations[msg.id];
    const isTranslating = Boolean(state.translating[msg.id]);
    const showTrBtn = Boolean(msg.plainText && typeof tide.translate === 'function');
    const timeStr = formatTime(msg);
    const viewsStr = msg.views ? tide.t('views', { n: msg.views }) : '';
    const metaStr = [ `@${msg.channel}`, timeStr, viewsStr ].filter(Boolean).join(' · ');

    const verifiedHtml = msg.authorVerified
      ? `<span class="verified-badge" aria-label="${esc(tide.t('verified'))}">${SVG.verified}</span>`
      : '';

    const forwardedHtml = msg.forwardedFrom
      ? `<div class="msg-forwarded">${SVG.forward}<span>${esc(tide.t('forwarded', { name: msg.forwardedFrom }))}</span></div>`
      : '';

    const replyHtml = msg.reply
      ? `<div class="msg-reply"><strong>${esc(msg.reply.author || tide.t('reply'))}</strong><p>${esc(msg.reply.text)}</p></div>`
      : '';

    const bodyHtml = msg.blocks && msg.blocks.length
      ? `<div class="msg-body ${isDetail ? '' : 'clamped'}" ${isDetail ? '' : `data-open-detail="${esc(msg.id)}"`}>${renderBlocks(msg.blocks)}</div>`
      : '';

    const trBox = tr && tr.showing
      ? `<div class="translated-box"><span class="translated-badge">${esc(tide.t('translate.label'))}</span><div>${esc(tr.text)}</div></div>`
      : '';

    const trBtnText = isTranslating
      ? tide.t('translating')
      : tr && tr.showing
        ? tide.t('show.original')
        : tr
          ? tide.t('show.translated')
          : tide.t('translate');

    const trBtn = showTrBtn
      ? `<button type="button" class="act-btn ${tr && tr.showing ? 'on' : ''}" data-translate-id="${esc(msg.id)}" ${isTranslating ? 'disabled' : ''}>${SVG.translate}<span>${esc(trBtnText)}</span></button>`
      : '';

    const actionsHtml = isDetail
      ? ''
      : `
      <div class="msg-actions">
        ${trBtn}
        <button type="button" class="act-btn ${saved ? 'on' : ''}" data-save-id="${esc(msg.id)}">${saved ? SVG.bookmarkFill : SVG.bookmark}<span>${esc(saved ? tide.t('saved') : tide.t('save'))}</span></button>
        <span class="act-spacer"></span>
        <button type="button" class="act-btn" data-open-url="${esc(msg.url)}">${SVG.external}<span>${esc(tide.t('open.short'))}</span></button>
      </div>`;

    const authorClickAttr = isDetail
      ? `data-open-url="${esc(`${Site.BASE}/${encodeURIComponent(msg.channel)}`)}"`
      : `data-pick-channel="${esc(msg.channel)}"`;

    return `
      <article class="card ${isDetail ? 'detail-card' : ''}" data-msg-id="${esc(msg.id)}">
        <div class="msg-head">
          <button type="button" class="msg-author-btn" ${authorClickAttr}>
            ${renderAvatar(msg.authorAvatar, msg.authorName, true)}
            <span class="msg-author-info">
              <span class="msg-author-name"><span>${esc(msg.authorName)}</span>${verifiedHtml}</span>
              <span class="msg-meta">${esc(metaStr)}</span>
            </span>
          </button>
        </div>
        ${forwardedHtml}
        ${replyHtml}
        ${bodyHtml}
        ${trBox}
        ${renderPhotos(msg)}
        ${renderVideos(msg)}
        ${renderMediaBadge(msg.media)}
        ${renderLinkPreview(msg.linkPreview)}
        ${actionsHtml}
      </article>`;
  }

  function renderChannelHero(ch) {
    if (!ch) return '';
    const verifiedHtml = ch.verified
      ? `<span class="verified-badge" aria-label="${esc(tide.t('verified'))}">${SVG.verified}</span>`
      : '';
    const subText = [ `@${ch.username}`, ch.subscribers ? tide.t('subscribers', { n: ch.subscribers }) : '' ]
      .filter(Boolean)
      .join(' · ');
    const descHtml = ch.description ? `<p class="channel-desc">${esc(ch.description)}</p>` : '';
    return `
      <div class="channel-hero">
        <div class="channel-hero-top">
          ${renderAvatar(ch.avatar, ch.title, false)}
          <div class="channel-hero-meta">
            <div class="channel-name-row"><strong>${esc(ch.title)}</strong>${verifiedHtml}</div>
            <div class="channel-sub">${esc(subText)}</div>
          </div>
          <button type="button" class="btn-secondary btn-compact" data-open-url="${esc(ch.url)}">${esc(tide.t('open.channel'))}</button>
        </div>
        ${descHtml}
      </div>`;
  }

  function renderFeed() {
    renderChannelStrip();
    renderSearchBar();
    renderTranslateBanner();

    const parts = [];

    if (state.activeChannel !== 'all' && state.currentChannelInfo && !state.searchQuery) {
      parts.push(renderChannelHero(state.currentChannelInfo));
    }

    if (state.activeChannel === 'all' && state.partialErrors > 0) {
      parts.push(`<div class="notice-bar"><span>${esc(tide.t('channels.partial.error', { n: state.partialErrors }))}</span><button type="button" data-retry-feed>${esc(tide.t('retry'))}</button></div>`);
    }

    if (state.messages.length === 0) {
      if (state.searchQuery) {
        parts.push(`
          <div class="state-card">
            <div class="state-ico">${SVG.inbox}</div>
            <h3>${esc(tide.t('search.empty.title'))}</h3>
            <p>${esc(tide.t('search.empty.text'))}</p>
            <button type="button" class="btn-secondary" data-clear-search>${esc(tide.t('search.clear'))}</button>
          </div>`);
      } else {
        parts.push(`
          <div class="state-card">
            <div class="state-ico">${SVG.inbox}</div>
            <h3>${esc(tide.t('empty.title'))}</h3>
            <p>${esc(tide.t('empty.text'))}</p>
            <button type="button" class="btn-primary" data-retry-feed>${esc(tide.t('retry'))}</button>
          </div>`);
      }
    } else {
      for (const msg of state.messages) {
        parts.push(renderMessageCard(msg));
      }
      if (state.activeChannel !== 'all' && state.nextBefore > 0) {
        parts.push(`
          <div class="load-more-wrap">
            <button type="button" id="btn-load-earlier" class="btn-secondary btn-block" data-load-earlier ${state.loadingMore ? 'disabled' : ''}>
              ${esc(state.loadingMore ? tide.t('loading.more') : tide.t('load.earlier'))}
            </button>
          </div>`);
      }
    }

    elFeedBody.innerHTML = parts.join('');
    markLoadedImages(elFeedBody);
  }

  function updateChannelMetadata(ch) {
    if (!ch || !ch.username) return;
    state.channelMap[ch.username.toLowerCase()] = ch;
    let changed = false;
    for (const item of state.channels) {
      if (item.username.toLowerCase() === ch.username.toLowerCase()) {
        if (ch.title && item.name !== ch.title) { item.name = ch.title; changed = true; }
        if (ch.avatar && item.avatar !== ch.avatar) { item.avatar = ch.avatar; changed = true; }
        if (ch.subscribers && item.subscribers !== ch.subscribers) { item.subscribers = ch.subscribers; changed = true; }
      }
    }
    if (changed) persistChannels();
  }

  function feedCacheKey() {
    if (state.activeChannel === 'all') {
      const list = state.channels.map((c) => c.username.toLowerCase()).join(',');
      return `timeline:${list}`.slice(0, 190);
    }
    if (state.searchQuery) {
      return `ch:${state.activeChannel.toLowerCase()}:q:${state.searchQuery.toLowerCase()}`.slice(0, 190);
    }
    return `ch:${state.activeChannel.toLowerCase()}`.slice(0, 190);
  }

  async function loadFeed(opts) {
    const reqId = ++state.feedRequestId;
    const quiet = Boolean(opts && opts.quiet);
    const force = Boolean(opts && opts.force);

    if (state.channels.length === 0) {
      renderChannelStrip();
      renderSearchBar();
      elFeedBody.innerHTML = `
        <div class="state-card">
          <div class="state-ico">${SVG.inbox}</div>
          <h3>${esc(tide.t('channels.empty.title'))}</h3>
          <p>${esc(tide.t('channels.empty.text'))}</p>
          <button type="button" class="btn-primary" data-go-channels>${esc(tide.t('tab.channels'))}</button>
        </div>`;
      return;
    }

    renderChannelStrip();
    renderSearchBar();

    const key = feedCacheKey();
    const isAll = state.activeChannel === 'all';
    const targetChannel = state.activeChannel;
    const targetQuery = state.searchQuery;
    const loader = isAll
      ? () => Site.fetchTimeline(state.channels)
      : () => Site.fetchChannel(targetChannel, { query: targetQuery });

    if (!quiet) {
      elFeedBody.innerHTML = renderSkeleton();
    }

    let rendered = false;
    const applyData = (data, info) => {
      if (reqId !== state.feedRequestId) return;
      if (info && info.error) {
        if (rendered) {
          toast(tide.t('error.refresh'));
          return;
        }
        elFeedBody.innerHTML = renderErrorState(info.error);
        return;
      }
      const prevTop = elFeedPage.scrollTop;
      if (isAll) {
        state.messages = data.messages || [];
        state.currentChannelInfo = null;
        state.nextBefore = 0;
        state.partialErrors = data.failedCount || 0;
        if (data.channelMap) {
          Object.values(data.channelMap).forEach(updateChannelMetadata);
        }
      } else {
        state.messages = data.messages || [];
        state.currentChannelInfo = data.channel || null;
        state.nextBefore = data.nextBefore || 0;
        state.partialErrors = 0;
        if (data.channel) updateChannelMetadata(data.channel);
      }
      rendered = true;
      renderFeed();
      if (quiet || (info && !info.cached && prevTop > 0)) {
        elFeedPage.scrollTop = prevTop;
      }
    };

    try {
      if (force) {
        const fresh = await loader();
        await tide.cache.set(key, fresh).catch(() => {});
        applyData(fresh, { cached: false });
      } else {
        await tide.cache.show(key, loader, applyData, { fresh: FRESH_MS });
      }
    } catch (err) {
      if (reqId !== state.feedRequestId) return;
      elFeedBody.innerHTML = renderErrorState(err);
    }
  }

  async function loadEarlier() {
    if (state.loadingMore || state.activeChannel === 'all' || !state.nextBefore) return;
    state.loadingMore = true;
    const btn = $('#btn-load-earlier');
    if (btn) {
      btn.disabled = true;
      btn.textContent = tide.t('loading.more');
    }

    const reqId = state.feedRequestId;
    const prevTop = elFeedPage.scrollTop;
    try {
      const data = await Site.fetchChannel(state.activeChannel, {
        before: state.nextBefore,
        query: state.searchQuery || undefined,
      });
      if (reqId !== state.feedRequestId) return;
      const seen = new Set(state.messages.map((m) => m.id));
      for (const m of data.messages) {
        if (!seen.has(m.id)) {
          seen.add(m.id);
          state.messages.push(m);
        }
      }
      state.nextBefore = data.nextBefore || 0;
      if (data.channel) updateChannelMetadata(data.channel);
      state.loadingMore = false;
      renderFeed();
      elFeedPage.scrollTop = prevTop;
    } catch (err) {
      if (reqId !== state.feedRequestId) return;
      state.loadingMore = false;
      toast(err && err.code === 'http' ? tide.t('error.http', { status: err.status }) : tide.t('error.network'));
      renderFeed();
    }
  }

  // Translation with tide.translate + tide.prepareTranslation
  async function translateMessage(msgId) {
    const msg = findMessageById(msgId);
    if (!msg || !msg.plainText) return;

    if (typeof tide.translate !== 'function') {
      toast(tide.t('translate.unavailable'));
      return;
    }

    // Toggle existing in-memory translation
    if (state.translations[msgId]) {
      state.translations[msgId].showing = !state.translations[msgId].showing;
      refreshAfterTranslate(msgId);
      return;
    }

    // Check cache first
    const cacheKey = `tr:${tide.locale}:${msgId}`;
    try {
      const cached = await tide.cache.get(cacheKey);
      if (cached && cached.value && cached.value.text) {
        state.translations[msgId] = {
          text: cached.value.text,
          from: cached.value.from || '',
          showing: true,
        };
        refreshAfterTranslate(msgId);
        return;
      }
    } catch {
      // Ignore cache error
    }

    state.translating[msgId] = true;
    refreshAfterTranslate(msgId);

    try {
      const res = await tide.translate([msg.plainText.slice(0, 4800)], { from: TR_FROM });
      const first = res && res[0];
      if (!first) {
        toast(tide.t('translate.failed'));
        return;
      }
      if (first.status === 'missing') {
        state.missingLang = first.from || 'en';
        if (!state.pendingTranslateIds.includes(msgId)) {
          state.pendingTranslateIds.push(msgId);
        }
        renderTranslateBanner();
        if (state.detailOpen && state.detailMsg && state.detailMsg.id === msgId) {
          renderDetail();
        }
        return;
      }
      if (first.status === 'unknown') {
        toast(tide.t('translate.unknown'));
        return;
      }
      state.translations[msgId] = {
        text: first.text,
        from: first.from || '',
        showing: true,
      };
      tide.cache.set(cacheKey, { text: first.text, from: first.from || '' }).catch(() => {});
    } catch {
      toast(tide.t('translate.failed'));
    } finally {
      delete state.translating[msgId];
      refreshAfterTranslate(msgId);
    }
  }

  function refreshAfterTranslate(msgId) {
    if (state.detailOpen && state.detailMsg && state.detailMsg.id === msgId) {
      renderDetail();
    }
    if (state.tab === 'feed') {
      const y = elFeedPage.scrollTop;
      renderFeed();
      elFeedPage.scrollTop = y;
    }
  }

  async function prepareMissingLanguage(fromCode) {
    if (typeof tide.prepareTranslation !== 'function') {
      toast(tide.t('translate.unavailable'));
      return;
    }
    const btn = $('[data-prepare-lang]');
    if (btn) {
      btn.disabled = true;
      btn.textContent = tide.t('translate.downloading');
    }
    try {
      const ready = await tide.prepareTranslation({ from: fromCode });
      if (!ready) {
        toast(tide.t('translate.not_ready'));
        renderTranslateBanner();
        if (state.detailOpen) renderDetail();
        return;
      }
      const pending = state.pendingTranslateIds.slice();
      state.missingLang = '';
      state.pendingTranslateIds = [];
      renderTranslateBanner();
      for (const id of pending) {
        await translateMessage(id);
      }
    } catch {
      toast(tide.t('translate.failed'));
      renderTranslateBanner();
      if (state.detailOpen) renderDetail();
    }
  }

  // Detail View + history.pushState
  function openDetail(msgId) {
    const msg = findMessageById(msgId);
    if (!msg) return;
    state.detailMsg = msg;
    state.detailOpen = true;
    addToHistory(msg);
    renderDetail();
    elDetailPage.hidden = false;
    requestAnimationFrame(() => elDetailPage.classList.add('on'));
    elDetailPage.scrollTop = 0;
    try {
      history.pushState({ view: 'detail', id: msg.id }, '');
    } catch {
      // Ignore pushState restrictions
    }
  }

  function closeDetail(fromPop) {
    if (!state.detailOpen) return;
    state.detailOpen = false;
    elDetailPage.classList.remove('on');
    setTimeout(() => {
      if (!state.detailOpen) elDetailPage.hidden = true;
    }, 280);
    if (!fromPop && history.state && history.state.view === 'detail') {
      history.back();
    }
  }

  function renderDetail() {
    const msg = state.detailMsg;
    if (!msg) return;
    elDetailTitle.textContent = `${msg.authorName}`;
    const saved = isSaved(msg.id);
    const tr = state.translations[msg.id];
    const isTranslating = Boolean(state.translating[msg.id]);

    let bannerHtml = '';
    if (state.missingLang) {
      const lang = langLabel(state.missingLang);
      bannerHtml = `
        <div class="translate-banner">
          <p>${esc(tide.t('translate.missing', { lang }))}</p>
          <button type="button" class="btn-primary" data-prepare-lang="${esc(state.missingLang)}">${esc(tide.t('translate.download', { lang }))}</button>
        </div>`;
    }

    const trBtnText = isTranslating
      ? tide.t('translating')
      : tr && tr.showing
        ? tide.t('show.original')
        : tr
          ? tide.t('show.translated')
          : tide.t('translate');

    const trBtn = msg.plainText && typeof tide.translate === 'function'
      ? `<button type="button" class="btn-secondary" data-translate-id="${esc(msg.id)}" ${isTranslating ? 'disabled' : ''}>${SVG.translate}<span>${esc(trBtnText)}</span></button>`
      : '';

    elDetailBody.innerHTML = `
      ${bannerHtml}
      ${renderMessageCard(msg, { detail: true })}
      <div class="detail-actions">
        ${trBtn}
        <button type="button" class="btn-secondary" data-save-id="${esc(msg.id)}">${saved ? SVG.bookmarkFill : SVG.bookmark}<span>${esc(saved ? tide.t('saved') : tide.t('save'))}</span></button>
        <button type="button" class="btn-primary btn-block" data-open-url="${esc(msg.url)}">${SVG.external}<span>${esc(tide.t('open.original'))}</span></button>
      </div>`;
    markLoadedImages(elDetailBody);
  }

  // Saved & History
  function toggleSave(msgId) {
    const idx = state.saved.findIndex((m) => m.id === msgId);
    if (idx >= 0) {
      state.saved.splice(idx, 1);
      toast(tide.t('saved.removed'));
    } else {
      const msg = findMessageById(msgId);
      if (!msg) return;
      state.saved.unshift({ ...msg, savedAt: Date.now() });
      toast(tide.t('saved.added'));
    }
    persistSaved();
    if (state.tab === 'saved') renderSaved();
    if (state.detailOpen && state.detailMsg && state.detailMsg.id === msgId) renderDetail();
    if (state.tab === 'feed') {
      const y = elFeedPage.scrollTop;
      renderFeed();
      elFeedPage.scrollTop = y;
    }
  }

  function addToHistory(msg) {
    state.history = state.history.filter((m) => m.id !== msg.id);
    state.history.unshift({ ...msg, readAt: Date.now() });
    if (state.history.length > MAX_HISTORY) {
      state.history = state.history.slice(0, MAX_HISTORY);
    }
    persistHistory();
    if (state.tab === 'history') renderHistory();
  }

  function renderCollection(list, container, clearBtn, kind) {
    clearBtn.hidden = list.length === 0;
    if (list.length === 0) {
      const titleKey = kind === 'saved' ? 'saved.empty.title' : 'history.empty.title';
      const textKey = kind === 'saved' ? 'saved.empty.text' : 'history.empty.text';
      container.innerHTML = `
        <div class="state-card">
          <div class="state-ico">${kind === 'saved' ? SVG.bookmark : SVG.inbox}</div>
          <h3>${esc(tide.t(titleKey))}</h3>
          <p>${esc(tide.t(textKey))}</p>
        </div>`;
      return;
    }
    container.innerHTML = list.map((m) => {
      const snippet = (m.plainText || (m.linkPreview && m.linkPreview.title) || (m.photos && m.photos.length ? tide.t('media.photo') : m.url)).slice(0, 140);
      const timeStr = formatTime({ timestamp: kind === 'saved' ? (m.savedAt || m.timestamp) : (m.readAt || m.timestamp) });
      return `
        <div class="list-item">
          <button type="button" class="list-item-main" data-open-detail="${esc(m.id)}">
            <span class="list-item-top">
              <strong>@${esc(m.channel)}</strong>
              <span>·</span>
              <span>${esc(timeStr)}</span>
            </span>
            <span class="list-item-snippet">${esc(snippet)}</span>
          </button>
          <button type="button" class="row-icon-btn danger" data-del-kind="${esc(kind)}" data-del-id="${esc(m.id)}" aria-label="${esc(tide.t('delete'))}">${SVG.trash}</button>
        </div>`;
    }).join('');
  }

  function renderSaved() {
    renderCollection(state.saved, elSavedBody, elSavedClear, 'saved');
  }

  function renderHistory() {
    renderCollection(state.history, elHistoryBody, elHistoryClear, 'history');
  }

  // Channels Management Tab
  function renderChannels() {
    const errHtml = state.addError
      ? `<p class="form-error" role="alert">${esc(state.addError)}</p>`
      : '';

    const rows = state.channels.map((ch, i) => {
      const info = state.channelMap[ch.username.toLowerCase()];
      const avatar = (info && info.avatar) || ch.avatar;
      const title = (info && info.title) || ch.name || ch.username;
      const subs = (info && info.subscribers) || ch.subscribers;
      const subText = [ `@${ch.username}`, subs ? tide.t('subscribers', { n: subs }) : '' ].filter(Boolean).join(' · ');
      return `
        <div class="channel-row">
          <button type="button" class="channel-row-main" data-open-channel="${esc(ch.username)}">
            ${renderAvatar(avatar, title, true)}
            <span class="channel-row-text">
              <strong>${esc(title)}</strong>
              <span>${esc(subText)}</span>
            </span>
          </button>
          <div class="row-controls">
            <button type="button" class="row-icon-btn" data-move-ch="${i}" data-dir="-1" ${i === 0 ? 'disabled' : ''} aria-label="${esc(tide.t('channels.move.up'))}">${SVG.up}</button>
            <button type="button" class="row-icon-btn" data-move-ch="${i}" data-dir="1" ${i === state.channels.length - 1 ? 'disabled' : ''} aria-label="${esc(tide.t('channels.move.down'))}">${SVG.down}</button>
            <button type="button" class="row-icon-btn danger" data-remove-ch="${esc(ch.username)}" aria-label="${esc(tide.t('channels.remove'))}">${SVG.trash}</button>
          </div>
        </div>`;
    }).join('');

    const emptyHtml = state.channels.length === 0
      ? `<div class="state-card"><h3>${esc(tide.t('channels.empty.title'))}</h3><p>${esc(tide.t('channels.empty.text'))}</p></div>`
      : rows;

    elChannelsBody.innerHTML = `
      <div class="add-card">
        <h2>${esc(tide.t('channels.add.title'))}</h2>
        <form id="add-channel-form" class="add-form">
          <input id="add-channel-input" type="text" placeholder="${esc(tide.t('channels.add.placeholder'))}" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false">
          <button type="submit" id="add-channel-btn" class="btn-primary btn-compact" ${state.addBusy ? 'disabled' : ''}>${esc(state.addBusy ? tide.t('channels.add.checking') : tide.t('channels.add.button'))}</button>
        </form>
        <p class="add-hint">${esc(tide.t('channels.add.hint'))}</p>
        ${errHtml}
      </div>
      <div class="section-head">
        <h2>${esc(tide.t('channels.list.title', { n: state.channels.length }))}</h2>
        <button type="button" class="header-action" data-reset-channels>${esc(tide.t('channels.reset'))}</button>
      </div>
      ${emptyHtml}`;
  }

  async function handleAddChannel(raw) {
    const clean = Site.normalizeUsername(raw);
    if (!clean) {
      state.addError = tide.t('channels.add.invalid');
      renderChannels();
      return;
    }
    if (state.channels.some((c) => c.username.toLowerCase() === clean.toLowerCase())) {
      state.addError = tide.t('channels.add.duplicate');
      renderChannels();
      return;
    }
    state.addError = '';
    state.addBusy = true;
    renderChannels();

    try {
      const data = await Site.fetchChannel(clean);
      const ch = data.channel;
      state.channels.push({
        username: ch.username,
        name: ch.title || ch.username,
        avatar: ch.avatar || '',
        subscribers: ch.subscribers || '',
      });
      state.channelMap[ch.username.toLowerCase()] = ch;
      persistChannels();
      tide.cache.set(`ch:${ch.username.toLowerCase()}`, data).catch(() => {});
      state.addBusy = false;
      state.addError = '';
      toast(tide.t('channels.add.added', { username: ch.username }));
      renderChannels();
      renderChannelStrip();
    } catch (err) {
      state.addBusy = false;
      if (err && err.code === 'not_found') {
        state.addError = tide.t('channels.add.not_found');
      } else if (err && err.code === 'http' && err.status) {
        state.addError = tide.t('error.http', { status: err.status });
      } else {
        state.addError = tide.t('error.network');
      }
      renderChannels();
    }
  }

  // Confirmation AlertDialog
  function openConfirm(title, text, confirmLabel, onConfirm) {
    elConfirmTitle.textContent = title;
    elConfirmText.textContent = text;
    elConfirmOk.textContent = confirmLabel;
    state.confirmCb = onConfirm;
    elConfirmBackdrop.hidden = false;
    elConfirmOk.focus();
  }

  function closeConfirm() {
    elConfirmBackdrop.hidden = true;
    state.confirmCb = null;
  }

  // Lightbox
  let touchStartX = 0;
  function openLightbox(msgId, idx) {
    const msg = findMessageById(msgId);
    if (!msg || !msg.photos || msg.photos.length === 0) return;
    state.lightbox.photos = msg.photos.map((p) => p.url);
    state.lightbox.index = Math.max(0, Math.min(idx || 0, state.lightbox.photos.length - 1));
    updateLightbox();
    elLightbox.hidden = false;
  }

  function updateLightbox() {
    const { photos, index } = state.lightbox;
    if (!photos.length) return;
    elLightboxImg.src = photos[index];
    elLightboxCounter.textContent = tide.t('photo.count', { i: index + 1, n: photos.length });
    elLightboxNav.hidden = photos.length <= 1;
  }

  function closeLightbox() {
    elLightbox.hidden = true;
    elLightboxImg.removeAttribute('src');
    state.lightbox.photos = [];
  }

  function stepLightbox(delta) {
    const len = state.lightbox.photos.length;
    if (len <= 1) return;
    state.lightbox.index = (state.lightbox.index + delta + len) % len;
    updateLightbox();
  }

  // Tab Switching
  function switchTab(tab) {
    state.tab = tab;
    document.querySelectorAll('#tabbar .tab').forEach((btn) => {
      btn.classList.toggle('on', btn.dataset.tab === tab);
    });
    elFeedPage.classList.toggle('on', tab === 'feed');
    elChannelsPage.classList.toggle('on', tab === 'channels');
    elSavedPage.classList.toggle('on', tab === 'saved');
    elHistoryPage.classList.toggle('on', tab === 'history');

    if (tab === 'channels') renderChannels();
    else if (tab === 'saved') renderSaved();
    else if (tab === 'history') renderHistory();
    else if (tab === 'feed') renderChannelStrip();
  }

  function selectChannel(username) {
    if (state.activeChannel.toLowerCase() === String(username).toLowerCase() && !state.searchQuery) {
      elFeedPage.scrollTop = 0;
      return;
    }
    state.activeChannel = username;
    state.searchQuery = '';
    elSearchInput.value = '';
    elFeedPage.scrollTop = 0;
    loadFeed();
  }

  // Global event delegation
  document.addEventListener('click', (e) => {
    const t = e.target;

    const tabBtn = t.closest('[data-tab]');
    if (tabBtn) {
      switchTab(tabBtn.dataset.tab);
      return;
    }

    const pickCh = t.closest('[data-pick-channel]');
    if (pickCh) {
      selectChannel(pickCh.dataset.pickChannel);
      return;
    }

    const openCh = t.closest('[data-open-channel]');
    if (openCh) {
      const target = openCh.dataset.openChannel;
      switchTab('feed');
      state.activeChannel = target;
      state.searchQuery = '';
      elSearchInput.value = '';
      elFeedPage.scrollTop = 0;
      loadFeed();
      return;
    }

    const openUrlBtn = t.closest('[data-open-url]');
    if (openUrlBtn) {
      e.preventDefault();
      openExternal(openUrlBtn.dataset.openUrl);
      return;
    }

    const lbBtn = t.closest('[data-lightbox-id]');
    if (lbBtn) {
      openLightbox(lbBtn.dataset.lightboxId, parseInt(lbBtn.dataset.lightboxIdx || '0', 10));
      return;
    }

    const trBtn = t.closest('[data-translate-id]');
    if (trBtn) {
      translateMessage(trBtn.dataset.translateId);
      return;
    }

    const prepBtn = t.closest('[data-prepare-lang]');
    if (prepBtn) {
      prepareMissingLanguage(prepBtn.dataset.prepareLang);
      return;
    }

    const saveBtn = t.closest('[data-save-id]');
    if (saveBtn) {
      toggleSave(saveBtn.dataset.saveId);
      return;
    }

    const detailBtn = t.closest('[data-open-detail]');
    if (detailBtn) {
      openDetail(detailBtn.dataset.openDetail);
      return;
    }

    if (t.closest('[data-load-earlier]')) {
      loadEarlier();
      return;
    }

    if (t.closest('[data-retry-feed]')) {
      loadFeed({ force: true });
      return;
    }

    if (t.closest('[data-clear-search]')) {
      state.searchQuery = '';
      elSearchInput.value = '';
      loadFeed();
      return;
    }

    if (t.closest('[data-go-channels]')) {
      switchTab('channels');
      return;
    }

    const moveBtn = t.closest('[data-move-ch]');
    if (moveBtn) {
      const idx = parseInt(moveBtn.dataset.moveCh, 10);
      const dir = parseInt(moveBtn.dataset.dir, 10);
      const next = idx + dir;
      if (next >= 0 && next < state.channels.length) {
        const tmp = state.channels[idx];
        state.channels[idx] = state.channels[next];
        state.channels[next] = tmp;
        persistChannels();
        renderChannels();
        renderChannelStrip();
      }
      return;
    }

    const remBtn = t.closest('[data-remove-ch]');
    if (remBtn) {
      const username = remBtn.dataset.removeCh;
      state.channels = state.channels.filter((c) => c.username.toLowerCase() !== username.toLowerCase());
      persistChannels();
      if (state.activeChannel.toLowerCase() === username.toLowerCase()) {
        state.activeChannel = 'all';
        state.searchQuery = '';
        elSearchInput.value = '';
      }
      toast(tide.t('channels.removed', { username }));
      renderChannels();
      renderChannelStrip();
      return;
    }

    if (t.closest('[data-reset-channels]')) {
      openConfirm(
        tide.t('channels.reset.title'),
        tide.t('channels.reset.text'),
        tide.t('channels.reset.confirm'),
        () => {
          state.channels = Site.PRESET_CHANNELS.map((c) => ({ ...c, avatar: '', subscribers: '' }));
          state.activeChannel = 'all';
          state.searchQuery = '';
          elSearchInput.value = '';
          persistChannels();
          toast(tide.t('channels.reset.done'));
          renderChannels();
          renderChannelStrip();
        }
      );
      return;
    }

    const delBtn = t.closest('[data-del-kind]');
    if (delBtn) {
      const kind = delBtn.dataset.delKind;
      const id = delBtn.dataset.delId;
      if (kind === 'saved') {
        state.saved = state.saved.filter((m) => m.id !== id);
        persistSaved();
        renderSaved();
      } else {
        state.history = state.history.filter((m) => m.id !== id);
        persistHistory();
        renderHistory();
      }
      toast(tide.t('deleted.item'));
      return;
    }
  });

  // Form submit handlers
  elSearchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (state.activeChannel === 'all') return;
    state.searchQuery = elSearchInput.value.trim();
    elFeedPage.scrollTop = 0;
    loadFeed();
  });

  elSearchInput.addEventListener('input', () => {
    elSearchClear.hidden = !elSearchInput.value.trim();
  });

  elSearchClear.addEventListener('click', () => {
    elSearchInput.value = '';
    elSearchClear.hidden = true;
    if (state.searchQuery) {
      state.searchQuery = '';
      loadFeed();
    }
  });

  document.addEventListener('submit', (e) => {
    if (e.target && e.target.id === 'add-channel-form') {
      e.preventDefault();
      const input = $('#add-channel-input');
      if (input) handleAddChannel(input.value);
    }
  });

  // Clear All confirm triggers
  elSavedClear.addEventListener('click', () => {
    openConfirm(
      tide.t('clear.saved.title'),
      tide.t('clear.saved.text', { n: state.saved.length }),
      tide.t('confirm'),
      () => {
        state.saved = [];
        persistSaved();
        renderSaved();
        toast(tide.t('cleared.saved'));
      }
    );
  });

  elHistoryClear.addEventListener('click', () => {
    openConfirm(
      tide.t('clear.history.title'),
      tide.t('clear.history.text', { n: state.history.length }),
      tide.t('confirm'),
      () => {
        state.history = [];
        persistHistory();
        renderHistory();
        toast(tide.t('cleared.history'));
      }
    );
  });

  elConfirmCancel.addEventListener('click', closeConfirm);
  elConfirmBackdrop.addEventListener('click', (e) => {
    if (e.target === elConfirmBackdrop) closeConfirm();
  });
  elConfirmOk.addEventListener('click', () => {
    const fn = state.confirmCb;
    closeConfirm();
    if (typeof fn === 'function') fn();
  });

  // Detail back & history popstate
  $('#detail-back').addEventListener('click', () => closeDetail(false));
  window.addEventListener('popstate', () => {
    if (!elLightbox.hidden) {
      closeLightbox();
      return;
    }
    if (state.detailOpen) {
      closeDetail(true);
    }
  });

  // Lightbox controls & swipe
  $('#lightbox-close').addEventListener('click', closeLightbox);
  $('#lightbox-prev').addEventListener('click', () => stepLightbox(-1));
  $('#lightbox-next').addEventListener('click', () => stepLightbox(1));
  $('#lightbox-stage').addEventListener('click', (e) => {
    if (e.target.id === 'lightbox-stage') closeLightbox();
  });
  $('#lightbox-stage').addEventListener('touchstart', (e) => {
    if (e.touches && e.touches[0]) touchStartX = e.touches[0].clientX;
  }, { passive: true });
  $('#lightbox-stage').addEventListener('touchend', (e) => {
    if (!e.changedTouches || !e.changedTouches[0]) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(dx) > 48) stepLightbox(dx < 0 ? 1 : -1);
  }, { passive: true });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!elConfirmBackdrop.hidden) closeConfirm();
      else if (!elLightbox.hidden) closeLightbox();
      else if (state.detailOpen) closeDetail(false);
    } else if (!elLightbox.hidden) {
      if (e.key === 'ArrowLeft') stepLightbox(-1);
      else if (e.key === 'ArrowRight') stepLightbox(1);
    }
  });

  // Quiet refresh on app resume
  if (tide.app) {
    tide.app.onresume = ({ away }) => {
      if (away > RESUME_MS && state.tab === 'feed' && !state.detailOpen) {
        loadFeed({ quiet: true, force: true });
      }
    };
  }

  // Boot
  applyStaticI18n();
  loadFeed();
})();
