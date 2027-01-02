(() => {
  'use strict';

  document.documentElement.lang = tide.locale || 'zh-Hans';
  document.title = tide.t('name');

  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);

  // Wrap gcores CDN images via tide.image so Referer passes hotlink protection cleanly
  function imgSrc(url) {
    if (!url) return '';
    if (typeof tide.image === 'function' && /^https:\/\/([a-z0-9-]+\.)?gcores\.com\//i.test(url)) {
      try {
        return tide.image(url, { referer: 'https://www.gcores.com/' });
      } catch {
        return url;
      }
    }
    return url;
  }

  // Global image fade-in / error handler (capture phase because load/error don't bubble)
  document.addEventListener('load', e => {
    const t = e.target;
    if (t && t.tagName === 'IMG' && t.classList.contains('fade-img')) {
      t.classList.add('loaded');
    }
  }, true);
  document.addEventListener('error', e => {
    const t = e.target;
    if (t && t.tagName === 'IMG' && t.classList.contains('fade-img')) {
      t.classList.add('failed');
    }
  }, true);

  // Icons
  const svgIcon = (paths, size = 22) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
  const svgFill = (paths, size = 18) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor">${paths}</svg>`;

  const ICONS = {
    articles: svgIcon('<path d="M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/><path d="M8 9h8M8 13h8M8 17h5"/>'),
    radios: svgIcon('<circle cx="12" cy="12" r="2.2"/><path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4M19 5a10 10 0 0 1 0 14M5 19A10 10 0 0 1 5 5"/>'),
    search: svgIcon('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/>'),
    library: svgIcon('<path d="M6 4h12v17l-6-4-6 4z"/>'),
    savedFill: svgFill('<path d="M6 3h12a1 1 0 0 1 1 1v17.2a.5.5 0 0 1-.8.4L12 17.1l-6.2 4.5a.5.5 0 0 1-.8-.4V4a1 1 0 0 1 1-1z"/>'),
    back: svgIcon('<path d="M15 5l-7 7 7 7"/>'),
    refresh: svgIcon('<path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/>'),
    play: svgFill('<path d="M7 5.2v13.6a.8.8 0 0 0 1.2.7l11-6.8a.8.8 0 0 0 0-1.4l-11-6.8a.8.8 0 0 0-1.2.7z"/>', 14),
    external: svgIcon('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>', 16),
    heart: svgIcon('<path d="M12 20s-7-4.5-9-9a5 5 0 0 1 9-4 5 5 0 0 1 9 4c-2 4.5-9 9-9 9z"/>', 13),
    comment: svgIcon('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>', 13),
    trash: svgIcon('<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>', 18),
    close: svgIcon('<path d="M18 6 6 18M6 6l12 12"/>', 18),
    error: svgIcon('<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/>', 24),
    empty: svgIcon('<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M8 10h8M8 14h5"/>', 24),
    lock: svgIcon('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', 24),
    video: svgIcon('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3z"/>', 20),
  };

  // Literal translation helpers (keeps tideapp check clean with zero dynamic keys)
  function articleCatLabel(key) {
    switch (key) {
      case 'all': return tide.t('cat.all');
      case 'news': return tide.t('cat.news');
      case 'thoughts': return tide.t('cat.thoughts');
      case 'knowledge': return tide.t('cat.knowledge');
      case 'notes': return tide.t('cat.notes');
      case 'recommend': return tide.t('cat.recommend');
      case 'creative': return tide.t('cat.creative');
      case 'story': return tide.t('cat.story');
      default: return tide.t('cat.all');
    }
  }

  function radioCatLabel(key) {
    switch (key) {
      case 'all': return tide.t('rcat.all');
      case 'pro': return tide.t('rcat.pro');
      case 'news': return tide.t('rcat.news');
      case 'spec': return tide.t('rcat.spec');
      case 'story': return tide.t('rcat.story');
      case 'heshi': return tide.t('rcat.heshi');
      case 'teahouse': return tide.t('rcat.teahouse');
      case 'radio': return tide.t('rcat.radio');
      case 'guest': return tide.t('rcat.guest');
      default: return tide.t('rcat.all');
    }
  }

  function playerStateLabel(state) {
    switch (state) {
      case 'loading': return tide.t('player.loading');
      case 'playing': return tide.t('player.playing');
      case 'paused': return tide.t('player.paused');
      case 'ended': return tide.t('player.ended');
      case 'failed': return tide.t('player.failed');
      default: return tide.t('player.closed');
    }
  }

  function errorMessage(err) {
    if (!err) return tide.t('error.network');
    switch (err.code) {
      case 'verification': return tide.t('error.verificationBody');
      case 'timeout': return tide.t('error.timeout');
      case 'too_large': return tide.t('error.tooLarge');
      case 'denied': return tide.t('error.denied');
      case 'network': return tide.t('error.network');
      default: return err.message || tide.t('error.network');
    }
  }

  // Formatting helpers
  function formatTime(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const pad = n => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(r)}` : `${pad(m)}:${pad(r)}`;
  }

  function formatDurationWords(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    if (s >= 3600) return tide.t('meta.duration.hm', { h: Math.floor(s / 3600), m: Math.floor((s % 3600) / 60) });
    if (s >= 60) return tide.t('meta.duration.m', { m: Math.floor(s / 60) });
    return tide.t('meta.duration.s', { s });
  }

  function formatAgo(iso) {
    if (!iso) return '';
    const t = Date.parse(iso);
    if (!Number.isFinite(t)) return '';
    const diffMin = Math.floor(Math.max(0, Date.now() - t) / 60000);
    if (diffMin < 1) return tide.t('ago.now');
    if (diffMin < 60) return tide.t('ago.minutes', { n: diffMin });
    if (diffMin < 60 * 24) return tide.t('ago.hours', { n: Math.floor(diffMin / 60) });
    if (diffMin < 60 * 24 * 30) return tide.t('ago.days', { n: Math.floor(diffMin / 60 / 24) });
    return new Date(t).toLocaleDateString(tide.locale || 'zh-Hans');
  }

  function formatCompact(n) {
    const v = Number(n) || 0;
    if (v >= 10000) return (v / 10000).toFixed(1).replace(/\.0$/, '') + 'w';
    if (v >= 1000) return (v / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    return String(v);
  }

  // Persistent local storage (never lost on cache clear)
  const KEYS = {
    saved: 'gcores_saved_v1',
    history: 'gcores_history_v1',
    progress: 'gcores_progress_v1',
    recent: 'gcores_recent_v1',
  };

  function readLS(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeLS(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {}
  }

  const Store = {
    saved() {
      const list = readLS(KEYS.saved, []);
      return Array.isArray(list) ? list : [];
    },
    isSaved(kind, id) {
      return this.saved().some(x => x.kind === kind && x.id === String(id));
    },
    toggleSave(item) {
      const list = this.saved();
      const idx = list.findIndex(x => x.kind === item.kind && x.id === String(item.id));
      let added;
      if (idx >= 0) {
        list.splice(idx, 1);
        added = false;
      } else {
        list.unshift({
          kind: item.kind,
          id: String(item.id),
          title: item.title || '',
          thumb: item.cover || item.thumb || '',
          category: item.category ? item.category.name : '',
          duration: item.duration || 0,
          publishedAt: item.publishedAt || '',
          savedAt: Date.now(),
        });
        added = true;
      }
      writeLS(KEYS.saved, list.slice(0, 200));
      return added;
    },
    removeSaved(kind, id) {
      writeLS(KEYS.saved, this.saved().filter(x => !(x.kind === kind && x.id === String(id))));
    },
    clearSaved() {
      writeLS(KEYS.saved, []);
    },
    history() {
      const list = readLS(KEYS.history, []);
      return Array.isArray(list) ? list : [];
    },
    recordHistory(item) {
      const list = this.history().filter(x => !(x.kind === item.kind && x.id === String(item.id)));
      list.unshift({
        kind: item.kind,
        id: String(item.id),
        title: item.title || '',
        thumb: item.cover || item.thumb || '',
        category: item.category ? item.category.name : '',
        duration: item.duration || 0,
        publishedAt: item.publishedAt || '',
        seenAt: Date.now(),
      });
      writeLS(KEYS.history, list.slice(0, 200));
    },
    removeHistory(kind, id) {
      writeLS(KEYS.history, this.history().filter(x => !(x.kind === kind && x.id === String(id))));
    },
    clearHistory() {
      writeLS(KEYS.history, []);
      writeLS(KEYS.progress, {});
    },
    progressMap() {
      const obj = readLS(KEYS.progress, {});
      return obj && typeof obj === 'object' ? obj : {};
    },
    getProgress(radioId) {
      const entry = this.progressMap()[String(radioId)];
      if (!entry || !Number.isFinite(entry.position)) return null;
      return entry;
    },
    saveProgress(radioId, position, duration, { force = false } = {}) {
      const map = this.progressMap();
      const pos = Math.max(0, Math.floor(Number(position) || 0));
      const dur = Math.max(0, Math.floor(Number(duration) || 0));
      if (pos < 2) {
        if (force) {
          delete map[String(radioId)];
          writeLS(KEYS.progress, map);
        }
        return;
      }
      map[String(radioId)] = { position: pos, duration: dur, updatedAt: Date.now() };
      writeLS(KEYS.progress, map);
    },
    recentSearches() {
      const list = readLS(KEYS.recent, []);
      return Array.isArray(list) ? list : [];
    },
    addRecentSearch(q) {
      const s = String(q || '').trim();
      if (!s) return;
      const list = this.recentSearches().filter(x => x !== s);
      list.unshift(s);
      writeLS(KEYS.recent, list.slice(0, 12));
    },
    clearRecentSearches() {
      writeLS(KEYS.recent, []);
    },
  };

  // Safe external page opener (synchronous inside tap handler)
  function openExternal(rawUrl) {
    const url = Site.safeHttpUrl(rawUrl);
    if (!url) return;
    if (typeof tide.openPage !== 'function' || tide.version < 7) {
      return tide.openURL(url).catch(err => toast(errorMessage(err)));
    }
    return tide.openPage(url).catch(err => {
      if (err && err.code !== 'limit') toast(errorMessage(err));
    });
  }

  function openLinkOrInternal(rawUrl) {
    const internal = Site.parseGcoresInternal(rawUrl);
    if (internal) {
      if (internal.kind === 'radio') pushRadioDetail(internal.id);
      else pushArticleDetail(internal.id);
      return;
    }
    return openExternal(rawUrl);
  }

  // Toast
  let toastTimer = null;
  function toast(msg) {
    const box = $('#toast');
    if (!box || !msg) return;
    box.textContent = msg;
    box.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => box.classList.remove('show'), 2400);
  }

  // Theme-color sync
  function syncThemeColor() {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    const isDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    meta.setAttribute('content', isDark ? '#0e0f12' : '#f7f7f9');
  }
  syncThemeColor();
  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (mq.addEventListener) mq.addEventListener('change', syncThemeColor);
  }

  // Confirm modal (two-step accessible in-app dialog, never window.confirm)
  const confirmEl = $('#confirm-modal');
  let confirmCallback = null;

  function openConfirm({ title, body, confirmLabel, danger = true, onConfirm }) {
    confirmCallback = onConfirm;
    confirmEl.innerHTML = '';
    const card = document.createElement('div');
    card.className = 'confirm-card';

    const h = document.createElement('h2');
    h.className = 'confirm-title';
    h.textContent = title;

    const p = document.createElement('p');
    p.className = 'confirm-body';
    p.textContent = body;

    const actions = document.createElement('div');
    actions.className = 'confirm-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'confirm-btn confirm-cancel';
    cancelBtn.textContent = tide.t('action.cancel');
    cancelBtn.addEventListener('click', closeConfirm);

    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = danger ? 'confirm-btn confirm-ok danger' : 'confirm-btn confirm-ok';
    okBtn.textContent = confirmLabel || tide.t('action.confirm');
    okBtn.addEventListener('click', () => {
      const cb = confirmCallback;
      closeConfirm();
      if (cb) cb();
    });

    actions.append(cancelBtn, okBtn);
    card.append(h, p, actions);
    confirmEl.append(card);
    confirmEl.hidden = false;
  }

  function closeConfirm() {
    confirmCallback = null;
    confirmEl.hidden = true;
    confirmEl.innerHTML = '';
  }

  confirmEl.addEventListener('click', e => {
    if (e.target === confirmEl) closeConfirm();
  });

  // Lightbox image viewer
  const lightboxEl = $('#lightbox');
  function openLightbox(src, caption = '') {
    if (!src) return;
    lightboxEl.innerHTML = '';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'lightbox-close';
    closeBtn.setAttribute('aria-label', tide.t('action.close'));
    closeBtn.innerHTML = ICONS.close;
    closeBtn.addEventListener('click', closeLightbox);

    const img = document.createElement('img');
    img.className = 'lightbox-img';
    img.alt = caption || '';
    img.src = imgSrc(src);

    lightboxEl.append(closeBtn, img);
    if (caption) {
      const cap = document.createElement('p');
      cap.className = 'lightbox-caption';
      cap.textContent = caption;
      lightboxEl.append(cap);
    }
    lightboxEl.hidden = false;
  }

  function closeLightbox() {
    lightboxEl.hidden = true;
    lightboxEl.innerHTML = '';
  }

  lightboxEl.addEventListener('click', e => {
    if (e.target === lightboxEl) closeLightbox();
  });

  // Global app state
  const state = {
    activeTab: 'articles',
    articles: { cat: 'all', items: [], offset: 0, hasMore: false, loading: false, loadingMore: false, error: null },
    radios: { cat: 'all', items: [], offset: 0, hasMore: false, loading: false, loadingMore: false, error: null },
    search: { kind: 'article', query: '', items: [], offset: 0, hasMore: false, loading: false, loadingMore: false, error: null, searched: false },
    library: { seg: 'saved' },
    player: { radioId: '', title: '', cover: '', state: 'closed', position: 0, duration: 0, episode: null },
    stack: [],
  };

  // Player orchestration
  const miniPlayerEl = $('#mini-player');

  function syncMiniPlayer() {
    const p = state.player;
    const active = p.radioId && ['loading', 'playing', 'paused'].includes(p.state);
    document.body.classList.toggle('has-mini', Boolean(active));
    if (!active) {
      miniPlayerEl.hidden = true;
      return;
    }
    miniPlayerEl.hidden = false;
    miniPlayerEl.innerHTML = '';

    const row = document.createElement('div');
    row.className = 'mini-row';

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'mini-open-btn';
    openBtn.addEventListener('click', () => {
      const top = state.stack[state.stack.length - 1];
      if (!top || top.kind !== 'radio' || top.id !== p.radioId) {
        pushRadioDetail(p.radioId);
      }
    });

    if (p.cover) {
      const img = document.createElement('img');
      img.className = 'mini-art';
      img.src = imgSrc(p.cover);
      img.alt = '';
      openBtn.append(img);
    }

    const text = document.createElement('div');
    text.className = 'mini-text';
    const title = document.createElement('div');
    title.className = 'mini-title';
    title.textContent = p.title;
    const st = document.createElement('div');
    st.className = 'mini-state';
    const timeStr = p.duration > 0 ? ` · ${formatTime(p.position)} / ${formatTime(p.duration)}` : '';
    st.textContent = playerStateLabel(p.state) + timeStr;
    text.append(title, st);
    openBtn.append(text);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'icon-btn';
    closeBtn.setAttribute('aria-label', tide.t('action.close'));
    closeBtn.innerHTML = ICONS.close;
    closeBtn.addEventListener('click', () => {
      if (tide.player && typeof tide.player.close === 'function') {
        tide.player.close().catch(() => {});
      }
      state.player.state = 'closed';
      syncMiniPlayer();
      highlightActiveTimeline();
      syncRadioDetailPlayButton();
    });

    row.append(openBtn, closeBtn);
    const bar = document.createElement('div');
    bar.className = 'mini-progress';
    const fill = document.createElement('span');
    const pct = p.duration > 0 ? Math.min(100, Math.round((p.position / p.duration) * 100)) : 0;
    fill.style.width = `${pct}%`;
    bar.append(fill);

    miniPlayerEl.append(row, bar);
  }

  function isPlayerActiveFor(radioId) {
    return (
      Boolean(radioId) &&
      String(state.player.radioId) === String(radioId) &&
      ['loading', 'playing', 'paused', 'ended'].includes(state.player.state)
    );
  }

  function syncRadioDetailPlayButton() {
    const top = state.stack[state.stack.length - 1];
    if (!top || top.kind !== 'radio' || !top.detail) return;
    const playBtn = top.el.querySelector('.radio-detail-play');
    if (!playBtn) return;
    const detail = top.detail;
    let label;
    if (String(state.player.radioId) === String(detail.id) && ['loading', 'playing', 'paused'].includes(state.player.state)) {
      if (state.player.state === 'loading') {
        label = state.player.position > 0
          ? `${tide.t('player.loading')} ${formatTime(state.player.position)}`
          : tide.t('player.loading');
      } else if (state.player.state === 'paused') {
        label = `${tide.t('player.paused')} · ${formatTime(state.player.position)}`;
      } else {
        label = `${tide.t('action.playing')} · ${formatTime(state.player.position)}`;
      }
    } else {
      const prog = Store.getProgress(detail.id);
      const canResume = prog && prog.position > 5 && (!detail.duration || prog.position < detail.duration - 15);
      label = canResume
        ? tide.t('action.resume', { time: formatTime(prog.position) })
        : tide.t('action.play');
    }
    playBtn.innerHTML = ICONS.play + `<span>${esc(label)}</span>`;
  }

  function highlightActiveTimeline() {
    const top = state.stack[state.stack.length - 1];
    if (!top || top.kind !== 'radio') return;
    const items = top.el.querySelectorAll('.timeline-item[data-at]');
    if (!items.length) return;
    const isThisRadio =
      String(top.id) === String(state.player.radioId) &&
      ['loading', 'playing', 'paused'].includes(state.player.state);
    if (!isThisRadio) {
      items.forEach(node => {
        node.classList.remove('active');
        node.removeAttribute('aria-current');
      });
      return;
    }
    const pos = Number(state.player.position) || 0;
    let activeIdx = -1;
    items.forEach((node, idx) => {
      const at = Number(node.dataset.at) || 0;
      if (pos + 0.35 >= at) activeIdx = idx;
    });
    items.forEach((node, idx) => {
      const isActive = idx === activeIdx;
      node.classList.toggle('active', isActive);
      if (isActive) node.setAttribute('aria-current', 'true');
      else node.removeAttribute('aria-current');
    });
  }

  if (tide.player) {
    tide.player.onchange = info => {
      if (!info) return;
      const prevRadioId = state.player.radioId;
      state.player.state = info.state || 'closed';
      if (info.position != null) state.player.position = Number(info.position) || 0;
      if (info.duration != null && Number(info.duration) > 0) state.player.duration = Number(info.duration);
      if (prevRadioId && state.player.duration > 0 && state.player.position > 1) {
        Store.saveProgress(prevRadioId, state.player.position, state.player.duration);
      }
      if (info.state === 'failed' && info.message) {
        toast(tide.t('toast.playFailed', { msg: info.message }));
      }
      syncMiniPlayer();
      highlightActiveTimeline();
      syncRadioDetailPlayButton();
      if (info.state === 'closed' || info.state === 'ended') {
        renderRadiosList();
        if (state.activeTab === 'library') renderLibraryTab();
      }
    };
  }

  async function seekOrPlayRadio(radio, seconds) {
    if (!tide.player || typeof tide.player.open !== 'function') {
      toast(tide.t('player.unavailable'));
      return;
    }
    if (radio.isProtected) {
      toast(tide.t('detail.memberNotice'));
      return;
    }
    const target = Math.max(0, Math.floor(Number(seconds) || 0));
    if (isPlayerActiveFor(radio.id) && typeof tide.player.seek === 'function') {
      try {
        await tide.player.seek(target);
        state.player.position = target;
        const dur = state.player.duration || radio.duration || 0;
        if (dur > 0) {
          Store.saveProgress(radio.id, target, dur, { force: true });
        }
        syncMiniPlayer();
        highlightActiveTimeline();
        syncRadioDetailPlayButton();
        return;
      } catch (err) {
        if (!err || err.code !== 'bad_request') {
          toast(tide.t('toast.playFailed', { msg: errorMessage(err) }));
          return;
        }
      }
    }
    return playRadio(radio, target);
  }

  async function playRadio(radio, startPosition = null) {
    if (!tide.player || typeof tide.player.open !== 'function') {
      toast(tide.t('player.unavailable'));
      return;
    }
    if (radio.isProtected) {
      toast(tide.t('detail.memberNotice'));
      return;
    }
    let episode = radio;
    if (!episode.hasAudio || !episode.audio) {
      try {
        episode = await Site.radioDetail(radio.id);
      } catch (err) {
        toast(errorMessage(err));
        return;
      }
    }
    if (!episode.audio) {
      toast(episode.isProtected ? tide.t('detail.memberNotice') : tide.t('detail.noAudio'));
      return;
    }

    const saved = Store.getProgress(episode.id);
    let pos = startPosition;
    if (pos == null) {
      if (saved && saved.position > 5 && (!episode.duration || saved.position < episode.duration - 15)) {
        pos = saved.position;
      } else {
        pos = 0;
      }
    }

    Store.recordHistory(episode);
    state.player = {
      radioId: episode.id,
      title: episode.title,
      cover: episode.cover || episode.thumb || '',
      state: 'loading',
      position: pos,
      duration: episode.duration || 0,
      episode,
    };
    syncMiniPlayer();
    highlightActiveTimeline();
    syncRadioDetailPlayButton();

    try {
      await tide.player.open({
        title: episode.title,
        episodes: [{ title: episode.title }],
        index: 0,
        position: Math.max(0, Math.floor(pos)),
        audio: true,
        source: async () => {
          const fresh = await Site.radioDetail(episode.id);
          if (!fresh.audio) {
            throw new Error(fresh.isProtected ? tide.t('detail.memberNotice') : tide.t('detail.noAudio'));
          }
          return { url: fresh.audio, referer: fresh.url };
        },
      });
    } catch (err) {
      state.player.state = 'failed';
      syncMiniPlayer();
      highlightActiveTimeline();
      syncRadioDetailPlayButton();
      toast(tide.t('toast.playFailed', { msg: errorMessage(err) }));
    }
  }

  // Reusable state & skeleton builders
  function buildStateBox({ kind = 'empty', title, desc, actionLabel, onAction }) {
    const box = document.createElement('div');
    box.className = 'state-box';
    const ic = document.createElement('div');
    ic.className = 'state-icon';
    ic.innerHTML = kind === 'error' ? ICONS.error : kind === 'verification' ? ICONS.lock : ICONS.empty;
    const h = document.createElement('h3');
    h.className = 'state-title';
    h.textContent = title;
    box.append(ic, h);
    if (desc) {
      const p = document.createElement('p');
      p.className = 'state-desc';
      p.textContent = desc;
      box.append(p);
    }
    if (actionLabel && onAction) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'state-btn';
      btn.textContent = actionLabel;
      btn.addEventListener('click', onAction);
      box.append(btn);
    }
    return box;
  }

  function renderErrorState(container, err, onRetry) {
    container.innerHTML = '';
    const isVerify = err && err.code === 'verification';
    container.append(buildStateBox({
      kind: isVerify ? 'verification' : 'error',
      title: isVerify ? tide.t('error.verificationTitle') : tide.t('error.title'),
      desc: isVerify ? tide.t('error.verificationBody') : errorMessage(err),
      actionLabel: tide.t('action.retry'),
      onAction: onRetry,
    }));
  }

  function buildArticleSkeletons(count = 4) {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < count; i++) {
      const card = document.createElement('div');
      card.className = 'article-card ghost';
      card.innerHTML =
        '<div class="sk sk-cover"></div>' +
        '<div class="article-body">' +
        '<div class="sk sk-line mid"></div>' +
        '<div class="sk sk-line"></div>' +
        '<div class="sk sk-line short"></div>' +
        '</div>';
      frag.append(card);
    }
    return frag;
  }

  function buildRadioSkeletons(count = 5) {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < count; i++) {
      const card = document.createElement('div');
      card.className = 'radio-card ghost';
      card.innerHTML =
        '<div class="radio-row">' +
        '<div class="sk sk-square"></div>' +
        '<div class="radio-info">' +
        '<div class="sk sk-line short"></div>' +
        '<div class="sk sk-line mid"></div>' +
        '<div class="sk sk-line"></div>' +
        '</div></div>';
      frag.append(card);
    }
    return frag;
  }

  // Card builders
  function buildArticleCard(item, extraClass = '') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `article-card tappable${extraClass ? ' ' + extraClass : ''}`;
    btn.addEventListener('click', () => pushArticleDetail(item.id, item));

    if (item.thumb) {
      const cover = document.createElement('div');
      cover.className = 'article-cover';
      const img = document.createElement('img');
      img.className = 'fade-img';
      img.loading = 'lazy';
      img.alt = '';
      img.src = imgSrc(item.thumb);
      cover.append(img);
      if (item.category && item.category.name) {
        const badge = document.createElement('span');
        badge.className = 'cover-badge';
        badge.textContent = item.category.name;
        cover.append(badge);
      }
      btn.append(cover);
    }

    const body = document.createElement('div');
    body.className = 'article-body';

    const title = document.createElement('h3');
    title.className = 'card-title';
    title.textContent = item.title;
    body.append(title);

    if (item.desc) {
      const desc = document.createElement('p');
      desc.className = 'card-desc';
      desc.textContent = item.desc;
      body.append(desc);
    }

    const meta = document.createElement('div');
    meta.className = 'card-meta';
    if (item.author && item.author.name) {
      const ac = document.createElement('span');
      ac.className = 'author-chip';
      if (item.author.avatar) {
        const av = document.createElement('img');
        av.className = 'author-avatar fade-img';
        av.loading = 'lazy';
        av.alt = '';
        av.src = imgSrc(item.author.avatar);
        ac.append(av);
      }
      const an = document.createElement('span');
      an.className = 'author-name';
      an.textContent = item.author.name;
      ac.append(an);
      meta.append(ac);
    }
    const ago = formatAgo(item.publishedAt);
    if (ago) {
      const ts = document.createElement('span');
      ts.textContent = ago;
      meta.append(ts);
    }

    const stats = document.createElement('span');
    stats.className = 'meta-stats';
    if (item.likesCount > 0) {
      const s = document.createElement('span');
      s.className = 'meta-stat';
      s.innerHTML = ICONS.heart + esc(formatCompact(item.likesCount));
      stats.append(s);
    }
    if (item.commentsCount > 0) {
      const s = document.createElement('span');
      s.className = 'meta-stat';
      s.innerHTML = ICONS.comment + esc(formatCompact(item.commentsCount));
      stats.append(s);
    }
    if (stats.childNodes.length) meta.append(stats);
    body.append(meta);
    btn.append(body);
    return btn;
  }

  function buildRadioCard(item, extraClass = '') {
    const card = document.createElement('article');
    card.className = `radio-card${extraClass ? ' ' + extraClass : ''}`;
    card.dataset.playable = !item.isProtected && item.hasAudio ? '1' : '0';

    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'radio-row tappable';
    row.addEventListener('click', () => pushRadioDetail(item.id, item));

    const artWrap = document.createElement('div');
    artWrap.className = 'radio-art-wrap';
    if (item.cover || item.thumb) {
      const img = document.createElement('img');
      img.className = 'fade-img';
      img.loading = 'lazy';
      img.alt = '';
      img.src = imgSrc(item.cover || item.thumb);
      artWrap.append(img);
    }
    if (item.duration > 0) {
      const dur = document.createElement('span');
      dur.className = 'duration-pill';
      dur.textContent = formatTime(item.duration);
      artWrap.append(dur);
    }

    const info = document.createElement('div');
    info.className = 'radio-info';

    const badges = document.createElement('div');
    badges.className = 'badge-row';
    if (item.category && item.category.name) {
      const p = document.createElement('span');
      p.className = 'pill accent';
      p.textContent = item.category.name;
      badges.append(p);
    }
    if (item.isProtected) {
      const p = document.createElement('span');
      p.className = 'pill member';
      p.textContent = tide.t('badge.member');
      badges.append(p);
    }
    if (badges.childNodes.length) info.append(badges);

    const title = document.createElement('h3');
    title.className = 'card-title';
    title.textContent = item.title;
    info.append(title);

    if (item.desc) {
      const desc = document.createElement('p');
      desc.className = 'card-desc';
      desc.textContent = item.desc;
      info.append(desc);
    }

    row.append(artWrap, info);
    card.append(row);

    const foot = document.createElement('div');
    foot.className = 'radio-footer';

    const prog = Store.getProgress(item.id);
    const dur = (prog && prog.duration) || item.duration || 0;
    const pct = prog && dur > 0 ? Math.min(100, Math.round((prog.position / dur) * 100)) : 0;

    const progWrap = document.createElement('div');
    progWrap.className = 'radio-progress-wrap';
    const footMeta = document.createElement('div');
    footMeta.className = 'radio-foot-meta';
    const parts = [];
    const ago = formatAgo(item.publishedAt);
    if (ago) parts.push(ago);
    if (item.plays > 0) parts.push(tide.t('meta.plays', { n: formatCompact(item.plays) }));
    if (pct >= 96) parts.push(tide.t('badge.completed'));
    else if (pct >= 2) parts.push(tide.t('badge.listened', { pct }));
    footMeta.textContent = parts.join(' · ');
    progWrap.append(footMeta);

    if (pct >= 2) {
      const track = document.createElement('div');
      track.className = 'progress-track';
      const fill = document.createElement('div');
      fill.className = 'progress-fill';
      fill.style.width = `${pct}%`;
      track.append(fill);
      progWrap.append(track);
    }
    foot.append(progWrap);

    const isCurrent = state.player.radioId === item.id && ['loading', 'playing'].includes(state.player.state);
    if (item.isProtected) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'radio-play-btn secondary';
      btn.innerHTML = ICONS.external + `<span>${esc(tide.t('action.openOriginal'))}</span>`;
      btn.addEventListener('click', () => openExternal(item.url));
      foot.append(btn);
    } else if (item.hasAudio) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'radio-play-btn';
      const label = isCurrent
        ? tide.t('action.playing')
        : prog && prog.position > 5 && pct < 96
          ? tide.t('action.resume', { time: formatTime(prog.position) })
          : tide.t('action.play');
      btn.innerHTML = ICONS.play + `<span>${esc(label)}</span>`;
      btn.addEventListener('click', () => playRadio(item));
      foot.append(btn);
    }

    card.append(foot);
    return card;
  }

  // Build 4 tab panes
  const tabsEl = $('#tabs');
  const barEl = $('#bar');

  const panes = {};
  function createTabPane(id, title, { withRefresh = false, onRefresh = null, withChips = false } = {}) {
    const pane = document.createElement('section');
    pane.className = 'tab-pane';
    pane.dataset.tab = id;
    pane.hidden = id !== state.activeTab;

    const scroll = document.createElement('div');
    scroll.className = 'tab-scroll';

    const top = document.createElement('header');
    top.className = 'topbar';
    const mark = document.createElement('span');
    mark.className = 'brand-mark';
    mark.textContent = '核';
    const h = document.createElement('h1');
    h.className = 'topbar-title';
    h.textContent = title;
    top.append(mark, h);

    if (withRefresh && onRefresh) {
      const spacer = document.createElement('span');
      spacer.className = 'topbar-spacer';
      const rBtn = document.createElement('button');
      rBtn.type = 'button';
      rBtn.className = 'icon-btn';
      rBtn.setAttribute('aria-label', tide.t('action.refresh'));
      rBtn.innerHTML = ICONS.refresh;
      rBtn.addEventListener('click', onRefresh);
      top.append(spacer, rBtn);
    }

    scroll.append(top);
    let chipsEl = null;
    if (withChips) {
      const wrap = document.createElement('div');
      wrap.className = 'chips-wrap';
      chipsEl = document.createElement('div');
      chipsEl.className = 'chips';
      wrap.append(chipsEl);
      scroll.append(wrap);
    }

    const body = document.createElement('div');
    body.className = 'tab-body';
    scroll.append(body);
    pane.append(scroll);
    tabsEl.append(pane);
    return { pane, scroll, chipsEl, body };
  }

  panes.articles = createTabPane('articles', tide.t('name'), {
    withRefresh: true,
    onRefresh: () => loadArticles({ force: true, notify: true }),
    withChips: true,
  });

  panes.radios = createTabPane('radios', tide.t('tab.radios'), {
    withRefresh: true,
    onRefresh: () => loadRadios({ force: true, notify: true }),
    withChips: true,
  });

  panes.search = createTabPane('search', tide.t('search.title'));
  panes.library = createTabPane('library', tide.t('library.title'));

  // Render bottom nav bar
  const TAB_DEFS = [
    { id: 'articles', icon: ICONS.articles, label: tide.t('tab.articles') },
    { id: 'radios', icon: ICONS.radios, label: tide.t('tab.radios') },
    { id: 'search', icon: ICONS.search, label: tide.t('tab.search') },
    { id: 'library', icon: ICONS.library, label: tide.t('tab.library') },
  ];

  function renderBar() {
    barEl.innerHTML = '';
    for (const def of TAB_DEFS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `bar-btn${def.id === state.activeTab ? ' active' : ''}`;
      btn.dataset.tab = def.id;
      btn.innerHTML = `${def.icon}<span>${esc(def.label)}</span>`;
      btn.addEventListener('click', () => switchTab(def.id));
      barEl.append(btn);
    }
  }

  function switchTab(id) {
    if (!panes[id]) return;
    state.activeTab = id;
    for (const k of Object.keys(panes)) {
      panes[k].pane.hidden = k !== id;
    }
    renderBar();
    if (id === 'radios' && !state.radios.items.length && !state.radios.loading) {
      loadRadios();
    } else if (id === 'library') {
      renderLibraryTab();
    }
  }

  // ---- ARTICLES TAB ----
  function renderArticleChips() {
    const c = panes.articles.chipsEl;
    c.innerHTML = '';
    for (const cat of Site.ARTICLE_CATEGORIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `chip${state.articles.cat === cat.id ? ' active' : ''}`;
      btn.textContent = articleCatLabel(cat.labelKey);
      btn.addEventListener('click', () => {
        if (state.articles.cat === cat.id) return;
        state.articles.cat = cat.id;
        panes.articles.scroll.scrollTop = 0;
        renderArticleChips();
        loadArticles();
      });
      c.append(btn);
    }
  }

  function renderArticlesList() {
    const body = panes.articles.body;
    const s = state.articles;
    body.innerHTML = '';

    if (s.loading && !s.items.length) {
      const list = document.createElement('div');
      list.className = 'feed-list';
      list.append(buildArticleSkeletons(4));
      body.append(list);
      return;
    }
    if (s.error && !s.items.length) {
      renderErrorState(body, s.error, () => loadArticles({ force: true }));
      return;
    }
    if (!s.items.length) {
      body.append(buildStateBox({
        kind: 'empty',
        title: tide.t('error.empty'),
        actionLabel: tide.t('action.refresh'),
        onAction: () => loadArticles({ force: true }),
      }));
      return;
    }

    const list = document.createElement('div');
    list.className = 'feed-list';
    for (const item of s.items) {
      list.append(buildArticleCard(item));
    }
    body.append(list);

    const footer = document.createElement('div');
    footer.className = 'list-footer';
    if (s.hasMore) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'load-more-btn';
      btn.disabled = s.loadingMore;
      btn.textContent = s.loadingMore ? tide.t('action.loadingMore') : tide.t('action.loadMore');
      btn.addEventListener('click', loadMoreArticles);
      footer.append(btn);
    } else {
      const note = document.createElement('span');
      note.className = 'end-note';
      note.textContent = tide.t('meta.endOfList');
      footer.append(note);
    }
    body.append(footer);
  }

  async function loadArticles({ force = false, quiet = false, notify = false } = {}) {
    const cat = state.articles.cat;
    const cacheKey = `articles:${cat}`;
    if (!quiet && !force) {
      state.articles.items = [];
      state.articles.error = null;
      state.articles.loading = true;
      renderArticlesList();
    }
    try {
      await tide.cache.show(
        cacheKey,
        () => Site.listArticles({ categoryId: cat, offset: 0, limit: Site.PAGE_SIZE }),
        (data, info) => {
          if (state.articles.cat !== cat) return;
          if (info && info.error) {
            if (!quiet) toast(tide.t('toast.updateFailed', { msg: errorMessage(info.error) }));
            return;
          }
          const y = panes.articles.scroll.scrollTop;
          state.articles.items = (data && data.items) || [];
          state.articles.offset = (data && data.offset) || state.articles.items.length;
          state.articles.hasMore = Boolean(data && data.hasMore);
          state.articles.loading = false;
          state.articles.error = null;
          renderArticlesList();
          if (quiet || (info && !info.cached && y > 0)) {
            panes.articles.scroll.scrollTop = y;
          }
          if (notify && info && !info.cached) toast(tide.t('toast.refreshed'));
        },
        { fresh: force ? 0 : 60_000 }
      );
    } catch (err) {
      if (state.articles.cat !== cat) return;
      state.articles.loading = false;
      state.articles.error = err;
      renderArticlesList();
    }
  }

  async function loadMoreArticles() {
    const s = state.articles;
    if (s.loadingMore || !s.hasMore) return;
    const cat = s.cat;
    s.loadingMore = true;
    renderArticlesList();
    try {
      const page = await Site.listArticles({ categoryId: cat, offset: s.offset, limit: Site.PAGE_SIZE });
      if (s.cat !== cat) return;
      const seen = new Set(s.items.map(x => x.id));
      for (const it of page.items) {
        if (!seen.has(it.id)) s.items.push(it);
      }
      s.offset = page.offset;
      s.hasMore = page.hasMore;
    } catch (err) {
      toast(errorMessage(err));
    } finally {
      s.loadingMore = false;
      if (s.cat === cat) renderArticlesList();
    }
  }

  // ---- RADIOS TAB ----
  function renderRadioChips() {
    const c = panes.radios.chipsEl;
    c.innerHTML = '';
    for (const cat of Site.RADIO_CATEGORIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `chip${state.radios.cat === cat.id ? ' active' : ''}`;
      btn.textContent = radioCatLabel(cat.labelKey);
      btn.addEventListener('click', () => {
        if (state.radios.cat === cat.id) return;
        state.radios.cat = cat.id;
        panes.radios.scroll.scrollTop = 0;
        renderRadioChips();
        loadRadios();
      });
      c.append(btn);
    }
  }

  function renderRadiosList() {
    const body = panes.radios.body;
    const s = state.radios;
    body.innerHTML = '';

    if (s.loading && !s.items.length) {
      const list = document.createElement('div');
      list.className = 'feed-list';
      list.append(buildRadioSkeletons(5));
      body.append(list);
      return;
    }
    if (s.error && !s.items.length) {
      renderErrorState(body, s.error, () => loadRadios({ force: true }));
      return;
    }
    if (!s.items.length) {
      body.append(buildStateBox({
        kind: 'empty',
        title: tide.t('error.empty'),
        actionLabel: tide.t('action.refresh'),
        onAction: () => loadRadios({ force: true }),
      }));
      return;
    }

    const list = document.createElement('div');
    list.className = 'feed-list';
    for (const item of s.items) {
      list.append(buildRadioCard(item));
    }
    body.append(list);

    const footer = document.createElement('div');
    footer.className = 'list-footer';
    if (s.hasMore) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'load-more-btn';
      btn.disabled = s.loadingMore;
      btn.textContent = s.loadingMore ? tide.t('action.loadingMore') : tide.t('action.loadMore');
      btn.addEventListener('click', loadMoreRadios);
      footer.append(btn);
    } else {
      const note = document.createElement('span');
      note.className = 'end-note';
      note.textContent = tide.t('meta.endOfList');
      footer.append(note);
    }
    body.append(footer);
  }

  async function loadRadios({ force = false, quiet = false, notify = false } = {}) {
    const cat = state.radios.cat;
    const cacheKey = `radios:${cat}`;
    if (!quiet && !force) {
      state.radios.items = [];
      state.radios.error = null;
      state.radios.loading = true;
      renderRadiosList();
    }
    try {
      await tide.cache.show(
        cacheKey,
        () => Site.listRadios({ categoryId: cat, offset: 0, limit: Site.PAGE_SIZE }),
        (data, info) => {
          if (state.radios.cat !== cat) return;
          if (info && info.error) {
            if (!quiet) toast(tide.t('toast.updateFailed', { msg: errorMessage(info.error) }));
            return;
          }
          const y = panes.radios.scroll.scrollTop;
          state.radios.items = (data && data.items) || [];
          state.radios.offset = (data && data.offset) || state.radios.items.length;
          state.radios.hasMore = Boolean(data && data.hasMore);
          state.radios.loading = false;
          state.radios.error = null;
          renderRadiosList();
          if (quiet || (info && !info.cached && y > 0)) {
            panes.radios.scroll.scrollTop = y;
          }
          if (notify && info && !info.cached) toast(tide.t('toast.refreshed'));
        },
        { fresh: force ? 0 : 60_000 }
      );
    } catch (err) {
      if (state.radios.cat !== cat) return;
      state.radios.loading = false;
      state.radios.error = err;
      renderRadiosList();
    }
  }

  async function loadMoreRadios() {
    const s = state.radios;
    if (s.loadingMore || !s.hasMore) return;
    const cat = s.cat;
    s.loadingMore = true;
    renderRadiosList();
    try {
      const page = await Site.listRadios({ categoryId: cat, offset: s.offset, limit: Site.PAGE_SIZE });
      if (s.cat !== cat) return;
      const seen = new Set(s.items.map(x => x.id));
      for (const it of page.items) {
        if (!seen.has(it.id)) s.items.push(it);
      }
      s.offset = page.offset;
      s.hasMore = page.hasMore;
    } catch (err) {
      toast(errorMessage(err));
    } finally {
      s.loadingMore = false;
      if (s.cat === cat) renderRadiosList();
    }
  }

  // ---- SEARCH TAB ----
  let searchInputEl = null;
  let searchResultsEl = null;
  let searchSegEl = null;
  let searchClearBtn = null;

  function initSearchTab() {
    const body = panes.search.body;
    body.innerHTML = '';

    const barWrap = document.createElement('div');
    barWrap.className = 'search-bar-wrap';
    const form = document.createElement('form');
    form.className = 'search-form';
    form.addEventListener('submit', e => {
      e.preventDefault();
      const q = searchInputEl.value.trim();
      if (!q) return;
      searchInputEl.blur();
      runSearch(q);
    });

    const inputBox = document.createElement('div');
    inputBox.className = 'search-input-box';
    const ic = document.createElement('span');
    ic.innerHTML = ICONS.search;
    searchInputEl = document.createElement('input');
    searchInputEl.type = 'search';
    searchInputEl.className = 'search-input';
    searchInputEl.placeholder = tide.t('search.placeholder');
    searchInputEl.autocomplete = 'off';
    searchInputEl.addEventListener('input', () => {
      searchClearBtn.hidden = !searchInputEl.value;
    });

    searchClearBtn = document.createElement('button');
    searchClearBtn.type = 'button';
    searchClearBtn.className = 'search-clear-btn';
    searchClearBtn.setAttribute('aria-label', tide.t('action.clearSearch'));
    searchClearBtn.innerHTML = ICONS.close;
    searchClearBtn.hidden = true;
    searchClearBtn.addEventListener('click', () => {
      searchInputEl.value = '';
      searchClearBtn.hidden = true;
      state.search.query = '';
      state.search.searched = false;
      state.search.items = [];
      state.search.error = null;
      renderSearchResults();
      searchInputEl.focus();
    });

    inputBox.append(ic, searchInputEl, searchClearBtn);

    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'search-submit-btn';
    submit.textContent = tide.t('search.submit');

    form.append(inputBox, submit);
    barWrap.append(form);

    const segWrap = document.createElement('div');
    segWrap.className = 'seg-wrap';
    searchSegEl = document.createElement('div');
    searchSegEl.className = 'seg';
    segWrap.append(searchSegEl);

    searchResultsEl = document.createElement('div');
    body.append(barWrap, segWrap, searchResultsEl);
    renderSearchSeg();
    renderSearchResults();
  }

  function renderSearchSeg() {
    searchSegEl.innerHTML = '';
    for (const def of [
      { id: 'article', label: tide.t('tab.articles') },
      { id: 'radio', label: tide.t('tab.radios') },
    ]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `seg-btn${state.search.kind === def.id ? ' active' : ''}`;
      btn.textContent = def.label;
      btn.addEventListener('click', () => {
        if (state.search.kind === def.id) return;
        state.search.kind = def.id;
        renderSearchSeg();
        if (state.search.query) {
          runSearch(state.search.query);
        } else {
          renderSearchResults();
        }
      });
      searchSegEl.append(btn);
    }
  }

  function renderSearchResults() {
    const box = searchResultsEl;
    const s = state.search;
    box.innerHTML = '';

    if (!s.searched && !s.loading) {
      const recents = Store.recentSearches();
      if (recents.length) {
        const sec = document.createElement('div');
        sec.className = 'search-section';
        const head = document.createElement('div');
        head.className = 'search-section-head';
        const h = document.createElement('h3');
        h.className = 'search-section-title';
        h.textContent = tide.t('search.recent');
        const clr = document.createElement('button');
        clr.type = 'button';
        clr.className = 'text-action-btn danger';
        clr.textContent = tide.t('search.clearRecent');
        clr.addEventListener('click', () => {
          openConfirm({
            title: tide.t('library.confirmClearRecentTitle'),
            body: tide.t('library.confirmClearRecentBody'),
            confirmLabel: tide.t('action.confirm'),
            onConfirm: () => {
              Store.clearRecentSearches();
              renderSearchResults();
              toast(tide.t('toast.cleared'));
            },
          });
        });
        head.append(h, clr);
        const cloud = document.createElement('div');
        cloud.className = 'tag-cloud';
        for (const term of recents) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'tag-btn';
          btn.textContent = term;
          btn.addEventListener('click', () => {
            searchInputEl.value = term;
            searchClearBtn.hidden = false;
            runSearch(term);
          });
          cloud.append(btn);
        }
        sec.append(head, cloud);
        box.append(sec);
      }

      const hotSec = document.createElement('div');
      hotSec.className = 'search-section';
      const hotHead = document.createElement('div');
      hotHead.className = 'search-section-head';
      const hh = document.createElement('h3');
      hh.className = 'search-section-title';
      hh.textContent = tide.t('search.hotTags');
      hotHead.append(hh);
      const hotCloud = document.createElement('div');
      hotCloud.className = 'tag-cloud';
      for (const term of Site.HOT_SEARCH_TERMS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tag-btn';
        btn.textContent = term;
        btn.addEventListener('click', () => {
          searchInputEl.value = term;
          searchClearBtn.hidden = false;
          runSearch(term);
        });
        hotCloud.append(btn);
      }
      hotSec.append(hotHead, hotCloud);
      box.append(hotSec);

      box.append(buildStateBox({
        kind: 'empty',
        title: tide.t('search.title'),
        desc: tide.t('search.prompt'),
      }));
      return;
    }

    if (s.loading && !s.items.length) {
      const list = document.createElement('div');
      list.className = 'feed-list';
      list.append(s.kind === 'radio' ? buildRadioSkeletons(4) : buildArticleSkeletons(3));
      box.append(list);
      return;
    }

    if (s.error && !s.items.length) {
      renderErrorState(box, s.error, () => runSearch(s.query));
      return;
    }

    if (!s.items.length) {
      box.append(buildStateBox({
        kind: 'empty',
        title: tide.t('search.empty', { q: s.query }),
      }));
      return;
    }

    const list = document.createElement('div');
    list.className = 'feed-list';
    for (const item of s.items) {
      list.append(item.kind === 'radio'
        ? buildRadioCard(item, 'search-result')
        : buildArticleCard(item, 'search-result'));
    }
    box.append(list);

    const footer = document.createElement('div');
    footer.className = 'list-footer';
    if (s.hasMore) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'load-more-btn';
      btn.disabled = s.loadingMore;
      btn.textContent = s.loadingMore ? tide.t('action.loadingMore') : tide.t('action.loadMore');
      btn.addEventListener('click', loadMoreSearch);
      footer.append(btn);
    } else {
      const note = document.createElement('span');
      note.className = 'end-note';
      note.textContent = tide.t('meta.endOfList');
      footer.append(note);
    }
    box.append(footer);
  }

  let searchSeq = 0;
  async function runSearch(query) {
    const q = String(query || '').trim();
    if (!q) return;
    const seq = ++searchSeq;
    const kind = state.search.kind;
    state.search.query = q;
    state.search.searched = true;
    state.search.loading = true;
    state.search.error = null;
    state.search.items = [];
    Store.addRecentSearch(q);
    renderSearchResults();
    try {
      const res = await Site.search(kind, q, { offset: 0, limit: Site.PAGE_SIZE });
      if (seq !== searchSeq) return;
      state.search.items = res.items;
      state.search.offset = res.offset;
      state.search.hasMore = res.hasMore;
    } catch (err) {
      if (seq !== searchSeq) return;
      state.search.error = err;
    } finally {
      if (seq === searchSeq) {
        state.search.loading = false;
        renderSearchResults();
      }
    }
  }

  async function loadMoreSearch() {
    const s = state.search;
    if (s.loadingMore || !s.hasMore || !s.query) return;
    const seq = searchSeq;
    s.loadingMore = true;
    renderSearchResults();
    try {
      const res = await Site.search(s.kind, s.query, { offset: s.offset, limit: Site.PAGE_SIZE });
      if (seq !== searchSeq) return;
      const seen = new Set(s.items.map(x => x.id));
      for (const it of res.items) {
        if (!seen.has(it.id)) s.items.push(it);
      }
      s.offset = res.offset;
      s.hasMore = res.hasMore;
    } catch (err) {
      toast(errorMessage(err));
    } finally {
      if (seq === searchSeq) {
        s.loadingMore = false;
        renderSearchResults();
      }
    }
  }

  // ---- LIBRARY TAB ----
  function renderLibraryTab() {
    const body = panes.library.body;
    body.innerHTML = '';

    const segWrap = document.createElement('div');
    segWrap.className = 'seg-wrap';
    const seg = document.createElement('div');
    seg.className = 'seg';
    for (const def of [
      { id: 'saved', label: tide.t('library.saved') },
      { id: 'history', label: tide.t('library.history') },
    ]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `seg-btn${state.library.seg === def.id ? ' active' : ''}`;
      btn.textContent = def.label;
      btn.addEventListener('click', () => {
        if (state.library.seg === def.id) return;
        state.library.seg = def.id;
        renderLibraryTab();
      });
      seg.append(btn);
    }
    segWrap.append(seg);
    body.append(segWrap);

    const isSaved = state.library.seg === 'saved';
    const items = isSaved ? Store.saved() : Store.history();

    if (!items.length) {
      body.append(buildStateBox({
        kind: 'empty',
        title: isSaved ? tide.t('library.savedEmpty') : tide.t('library.historyEmpty'),
        desc: isSaved ? tide.t('library.savedHint') : tide.t('library.historyHint'),
      }));
      return;
    }

    const toolbar = document.createElement('div');
    toolbar.className = 'library-toolbar';
    const count = document.createElement('span');
    count.className = 'library-count';
    count.textContent = `${items.length}`;
    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'text-action-btn danger lib-clear-btn';
    clearBtn.textContent = tide.t('action.clearAll');
    clearBtn.addEventListener('click', () => {
      openConfirm({
        title: isSaved
          ? tide.t('library.confirmClearSavedTitle')
          : tide.t('library.confirmClearHistoryTitle'),
        body: isSaved
          ? tide.t('library.confirmClearSavedBody', { n: items.length })
          : tide.t('library.confirmClearHistoryBody', { n: items.length }),
        confirmLabel: tide.t('action.confirm'),
        danger: true,
        onConfirm: () => {
          if (isSaved) Store.clearSaved();
          else Store.clearHistory();
          renderLibraryTab();
          toast(tide.t('toast.cleared'));
        },
      });
    });
    toolbar.append(count, clearBtn);
    body.append(toolbar);

    const list = document.createElement('div');
    list.className = 'feed-list';
    for (const item of items) {
      const row = document.createElement('div');
      row.className = 'lib-card';

      const main = document.createElement('button');
      main.type = 'button';
      main.className = 'lib-main tappable';
      main.addEventListener('click', () => {
        if (item.kind === 'radio') pushRadioDetail(item.id, item);
        else pushArticleDetail(item.id, item);
      });

      if (item.thumb) {
        const th = document.createElement('div');
        th.className = 'lib-thumb';
        const img = document.createElement('img');
        img.className = 'fade-img';
        img.loading = 'lazy';
        img.alt = '';
        img.src = imgSrc(item.thumb);
        th.append(img);
        main.append(th);
      }

      const txt = document.createElement('div');
      txt.className = 'lib-text';
      const title = document.createElement('h3');
      title.className = 'lib-title';
      title.textContent = item.title;
      txt.append(title);

      const meta = document.createElement('div');
      meta.className = 'lib-meta';
      const kindPill = document.createElement('span');
      kindPill.className = item.kind === 'radio' ? 'pill accent' : 'pill';
      kindPill.textContent = item.kind === 'radio' ? tide.t('badge.radio') : tide.t('badge.article');
      meta.append(kindPill);

      if (item.kind === 'radio') {
        const prog = Store.getProgress(item.id);
        const dur = (prog && prog.duration) || item.duration || 0;
        if (prog && dur > 0) {
          const pct = Math.min(100, Math.round((prog.position / dur) * 100));
          const span = document.createElement('span');
          span.textContent = pct >= 96 ? tide.t('badge.completed') : tide.t('badge.listened', { pct });
          meta.append(span);
        }
      }
      if (item.category) {
        const cat = document.createElement('span');
        cat.textContent = item.category;
        meta.append(cat);
      }
      txt.append(meta);
      main.append(txt);

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'lib-del-btn';
      del.setAttribute('aria-label', tide.t('action.remove'));
      del.innerHTML = ICONS.trash;
      del.addEventListener('click', () => {
        if (isSaved) Store.removeSaved(item.kind, item.id);
        else Store.removeHistory(item.kind, item.id);
        renderLibraryTab();
        toast(tide.t('toast.removed'));
      });

      row.append(main, del);
      list.append(row);
    }
    body.append(list);
  }

  // ---- SAFE DRAFT.JS RENDERER ----
  function renderSegments(parent, segments) {
    for (const seg of segments) {
      let node;
      if (seg.href) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'inline-link';
        btn.textContent = seg.text;
        btn.addEventListener('click', () => openLinkOrInternal(seg.href));
        node = btn;
      } else {
        node = document.createTextNode(seg.text);
      }
      if (seg.code) {
        const el = document.createElement('code');
        el.append(node);
        node = el;
      }
      if (seg.bold) {
        const el = document.createElement('strong');
        el.append(node);
        node = el;
      }
      if (seg.italic) {
        const el = document.createElement('em');
        el.append(node);
        node = el;
      }
      if (seg.strike) {
        const el = document.createElement('s');
        el.append(node);
        node = el;
      }
      parent.append(node);
    }
  }

  function renderDraftBlock(block) {
    if (block.type === 'image') {
      const fig = document.createElement('figure');
      fig.className = 'prose-figure';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'prose-img-btn';
      const img = document.createElement('img');
      img.className = 'fade-img';
      img.loading = 'lazy';
      img.alt = block.caption || '';
      img.src = imgSrc(block.src);
      btn.append(img);
      btn.addEventListener('click', () => openLightbox(block.full || block.src, block.caption));
      fig.append(btn);
      if (block.caption) {
        const cap = document.createElement('figcaption');
        cap.className = 'prose-caption';
        cap.textContent = block.caption;
        fig.append(cap);
      }
      return fig;
    }

    if (block.type === 'gallery') {
      const grid = document.createElement('div');
      grid.className = 'prose-gallery';
      for (const im of block.images) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'prose-img-btn';
        const img = document.createElement('img');
        img.className = 'fade-img';
        img.loading = 'lazy';
        img.alt = im.caption || '';
        img.src = imgSrc(im.src);
        btn.append(img);
        btn.addEventListener('click', () => openLightbox(im.full || im.src, im.caption));
        grid.append(btn);
      }
      return grid;
    }

    if (block.type === 'embed') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'embed-card tappable';
      btn.addEventListener('click', () => openExternal(block.url));
      const ic = document.createElement('div');
      ic.className = 'embed-icon';
      ic.innerHTML = ICONS.video;
      const txt = document.createElement('div');
      txt.className = 'widget-text';
      const t = document.createElement('span');
      t.className = 'widget-title';
      t.textContent = block.caption || tide.t('detail.embedLabel');
      const sub = document.createElement('span');
      sub.className = 'widget-info';
      sub.textContent = tide.t('detail.embedHint');
      txt.append(t, sub);
      btn.append(ic, txt);
      return btn;
    }

    if (block.type === 'widget') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'widget-card tappable';
      btn.addEventListener('click', () => openLinkOrInternal(block.url));
      if (block.image) {
        const th = document.createElement('div');
        th.className = 'widget-thumb';
        const img = document.createElement('img');
        img.className = 'fade-img';
        img.loading = 'lazy';
        img.alt = '';
        img.src = imgSrc(block.image);
        th.append(img);
        btn.append(th);
      }
      const txt = document.createElement('div');
      txt.className = 'widget-text';
      const t = document.createElement('span');
      t.className = 'widget-title';
      t.textContent = block.title || tide.t('detail.linkCard');
      const sub = document.createElement('span');
      sub.className = 'widget-info';
      sub.textContent = block.info || block.url;
      txt.append(t, sub);
      btn.append(txt);
      return btn;
    }

    let tag = 'p';
    if (block.type === 'header-one') tag = 'h1';
    else if (block.type === 'header-two') tag = 'h2';
    else if (block.type === 'header-three') tag = 'h3';
    else if (block.type === 'blockquote') tag = 'blockquote';
    else if (block.type === 'code-block') tag = 'pre';
    const node = document.createElement(tag);
    renderSegments(node, block.segments || []);
    return node;
  }

  function renderDraftBlocks(blocks) {
    const wrap = document.createElement('div');
    wrap.className = 'prose';
    let listEl = null;
    let listType = '';

    for (const b of blocks || []) {
      if (b.spoiler) {
        listEl = null;
        listType = '';
        const sBtn = document.createElement('button');
        sBtn.type = 'button';
        sBtn.className = 'spoiler-box';
        sBtn.textContent = tide.t('detail.spoilerToggle');
        sBtn.addEventListener('click', () => {
          sBtn.replaceWith(renderDraftBlock({ ...b, spoiler: false }));
        });
        wrap.append(sBtn);
        continue;
      }

      if (b.type === 'unordered-list-item' || b.type === 'ordered-list-item') {
        const want = b.type === 'ordered-list-item' ? 'ol' : 'ul';
        if (!listEl || listType !== want) {
          listEl = document.createElement(want);
          listType = want;
          wrap.append(listEl);
        }
        const li = document.createElement('li');
        renderSegments(li, b.segments || []);
        listEl.append(li);
        continue;
      }

      listEl = null;
      listType = '';
      wrap.append(renderDraftBlock(b));
    }
    return wrap;
  }

  // ---- COMMENTS SECTION ----
  async function mountCommentsSection(container, kind, item, radioRef = null) {
    const sec = document.createElement('section');
    sec.className = 'section-block';
    const head = document.createElement('h2');
    head.className = 'section-heading';
    head.textContent = item.commentsCount > 0
      ? tide.t('detail.commentsCount', { n: item.commentsCount })
      : tide.t('detail.comments');
    sec.append(head);

    if (item.isCommentHidden) {
      const p = document.createElement('p');
      p.className = 'detail-desc';
      p.textContent = tide.t('detail.commentsHidden');
      sec.append(p);
      container.append(sec);
      return;
    }

    const list = document.createElement('div');
    list.className = 'comments-list';
    sec.append(list);
    container.append(sec);

    try {
      const res = await Site.listComments(kind, item.id, { offset: 0, limit: 20 });
      if (res.total != null) {
        head.textContent = tide.t('detail.commentsCount', { n: res.total });
      }
      if (!res.items.length) {
        const p = document.createElement('p');
        p.className = 'detail-desc';
        p.textContent = tide.t('detail.commentsEmpty');
        list.append(p);
        return;
      }
      for (const c of res.items) {
        const card = document.createElement('div');
        card.className = 'comment-card';
        const ch = document.createElement('div');
        ch.className = 'comment-head';
        if (c.author && c.author.avatar) {
          const av = document.createElement('img');
          av.className = 'author-avatar fade-img';
          av.loading = 'lazy';
          av.alt = '';
          av.src = imgSrc(c.author.avatar);
          ch.append(av);
        }
        const name = document.createElement('span');
        name.className = 'comment-author';
        name.textContent = (c.author && c.author.name) || '—';
        ch.append(name);
        if (c.radioTimestamp != null && radioRef && radioRef.hasAudio && !radioRef.isProtected) {
          const tsBtn = document.createElement('button');
          tsBtn.type = 'button';
          tsBtn.className = 'comment-ts-btn';
          tsBtn.textContent = formatTime(c.radioTimestamp);
          tsBtn.addEventListener('click', () => seekOrPlayRadio(radioRef, c.radioTimestamp));
          ch.append(tsBtn);
        }
        const ago = formatAgo(c.createdAt);
        if (ago) {
          const tm = document.createElement('span');
          tm.textContent = ago;
          ch.append(tm);
        }
        if (c.likesCount > 0) {
          const lk = document.createElement('span');
          lk.className = 'meta-stats';
          lk.innerHTML = `<span class="meta-stat">${ICONS.heart}${esc(formatCompact(c.likesCount))}</span>`;
          ch.append(lk);
        }
        const body = document.createElement('p');
        body.className = 'comment-body';
        body.textContent = c.body;
        card.append(ch, body);
        list.append(card);
      }
    } catch {
      const p = document.createElement('p');
      p.className = 'detail-desc';
      p.textContent = tide.t('error.title');
      list.append(p);
    }
  }

  // ---- NAVIGATION STACK ----
  const stackEl = $('#stack');

  function pushPage(kind, id, titleText) {
    const page = document.createElement('div');
    page.className = 'detail-page';
    const top = document.createElement('header');
    top.className = 'detail-topbar';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'icon-btn back-btn';
    backBtn.setAttribute('aria-label', tide.t('action.back'));
    backBtn.innerHTML = ICONS.back;
    backBtn.addEventListener('click', popDetail);

    const ttl = document.createElement('div');
    ttl.className = 'detail-topbar-title';
    ttl.textContent = titleText || '';

    top.append(backBtn, ttl);
    const scroll = document.createElement('div');
    scroll.className = 'detail-scroll';
    page.append(top, scroll);
    stackEl.append(page);

    const entry = { kind, id: String(id), el: page, titleEl: ttl, scroll };
    state.stack.push(entry);
    document.body.classList.toggle('has-detail', state.stack.length > 0);
    try {
      history.pushState({ depth: state.stack.length }, '');
    } catch {}
    return entry;
  }

  function removeTopPage() {
    const entry = state.stack.pop();
    document.body.classList.toggle('has-detail', state.stack.length > 0);
    if (entry && entry.el && entry.el.parentNode) {
      entry.el.parentNode.removeChild(entry.el);
    }
    if (state.activeTab === 'library') renderLibraryTab();
    renderRadiosList();
  }

  function popDetail() {
    if (!state.stack.length) return;
    if (history.state && history.state.depth >= state.stack.length) {
      history.back();
    } else {
      removeTopPage();
    }
  }

  window.addEventListener('popstate', () => {
    if (!confirmEl.hidden) {
      closeConfirm();
      return;
    }
    if (!lightboxEl.hidden) {
      closeLightbox();
      return;
    }
    if (state.stack.length > 0) {
      removeTopPage();
    }
  });

  // ---- ARTICLE DETAIL ----
  async function pushArticleDetail(id, seed = null) {
    const entry = pushPage('article', id, (seed && seed.title) || tide.t('badge.article'));
    entry.el.classList.add('detail-article');

    const renderBody = detail => {
      if (!entry.el.isConnected) return;
      entry.detail = detail;
      entry.titleEl.textContent = detail.title;
      const scroll = entry.scroll;
      scroll.innerHTML = '';

      if (detail.cover || detail.thumb) {
        const hero = document.createElement('div');
        hero.className = 'detail-hero';
        const img = document.createElement('img');
        img.className = 'fade-img';
        img.alt = '';
        img.src = imgSrc(detail.cover || detail.thumb);
        img.addEventListener('click', () => openLightbox(detail.cover || detail.thumb, detail.title));
        hero.append(img);
        scroll.append(hero);
      }

      const hdr = document.createElement('div');
      hdr.className = 'detail-header';
      const badges = document.createElement('div');
      badges.className = 'badge-row';
      if (detail.category && detail.category.name) {
        const p = document.createElement('span');
        p.className = 'pill accent';
        p.textContent = detail.category.name;
        badges.append(p);
      }
      if (detail.hasAiContent) {
        const p = document.createElement('span');
        p.className = 'pill';
        p.textContent = tide.t('badge.ai');
        badges.append(p);
      }
      if (badges.childNodes.length) hdr.append(badges);

      const h1 = document.createElement('h1');
      h1.className = 'detail-title';
      h1.textContent = detail.title;
      hdr.append(h1);

      if (detail.rawDesc) {
        const d = document.createElement('p');
        d.className = 'detail-desc';
        d.textContent = detail.rawDesc;
        hdr.append(d);
      }

      const meta = document.createElement('div');
      meta.className = 'detail-author-row';
      if (detail.author && detail.author.name) {
        const ac = document.createElement('span');
        ac.className = 'author-chip';
        if (detail.author.avatar) {
          const av = document.createElement('img');
          av.className = 'author-avatar fade-img';
          av.alt = '';
          av.src = imgSrc(detail.author.avatar);
          ac.append(av);
        }
        const n = document.createElement('span');
        n.textContent = detail.author.name;
        ac.append(n);
        meta.append(ac);
      }
      const ago = formatAgo(detail.publishedAt);
      if (ago) {
        const s = document.createElement('span');
        s.textContent = ago;
        meta.append(s);
      }
      hdr.append(meta);

      const actions = document.createElement('div');
      actions.className = 'detail-actions';

      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      const syncSave = () => {
        const saved = Store.isSaved('article', detail.id);
        saveBtn.className = `action-chip${saved ? ' saved' : ''}`;
        saveBtn.innerHTML = (saved ? ICONS.savedFill : ICONS.library) + `<span>${esc(saved ? tide.t('action.saved') : tide.t('action.save'))}</span>`;
      };
      syncSave();
      saveBtn.addEventListener('click', () => {
        const added = Store.toggleSave(detail);
        syncSave();
        toast(added ? tide.t('toast.saved') : tide.t('toast.unsaved'));
      });

      const origBtn = document.createElement('button');
      origBtn.type = 'button';
      origBtn.className = 'action-chip';
      origBtn.innerHTML = ICONS.external + `<span>${esc(tide.t('action.openOriginal'))}</span>`;
      origBtn.addEventListener('click', () => openExternal(detail.url));

      actions.append(saveBtn, origBtn);
      hdr.append(actions);
      scroll.append(hdr);

      scroll.append(renderDraftBlocks(detail.blocks || []));
      mountCommentsSection(scroll, 'article', detail);
    };

    entry.scroll.innerHTML =
      '<div class="sk sk-cover"></div>' +
      '<div class="detail-header">' +
      '<div class="sk sk-line mid"></div>' +
      '<div class="sk sk-line short"></div>' +
      '<div class="sk sk-line"></div>' +
      '<div class="sk sk-line"></div>' +
      '</div>';

    const cacheKey = `article:${id}`;
    try {
      await tide.cache.show(
        cacheKey,
        () => Site.articleDetail(id),
        (detail, info) => {
          if (!entry.el.isConnected) return;
          if (info && info.error) {
            toast(tide.t('toast.updateFailed', { msg: errorMessage(info.error) }));
            return;
          }
          Store.recordHistory(detail);
          renderBody(detail);
        },
        { fresh: 120_000 }
      );
    } catch (err) {
      if (!entry.el.isConnected) return;
      renderErrorState(entry.scroll, err, () => {
        removeTopPage();
        pushArticleDetail(id, seed);
      });
    }
  }

  // ---- RADIO DETAIL ----
  async function pushRadioDetail(id, seed = null) {
    const entry = pushPage('radio', id, (seed && seed.title) || tide.t('badge.radio'));
    entry.el.classList.add('radio-detail');

    const renderBody = detail => {
      if (!entry.el.isConnected) return;
      entry.detail = detail;
      entry.titleEl.textContent = detail.title;
      const scroll = entry.scroll;
      scroll.innerHTML = '';

      const hero = document.createElement('div');
      hero.className = 'radio-hero';

      const topRow = document.createElement('div');
      topRow.className = 'radio-hero-top';
      if (detail.cover || detail.thumb) {
        const art = document.createElement('div');
        art.className = 'radio-hero-art';
        const img = document.createElement('img');
        img.className = 'fade-img';
        img.alt = '';
        img.src = imgSrc(detail.coverLarge || detail.cover || detail.thumb);
        img.addEventListener('click', () => openLightbox(detail.coverLarge || detail.cover, detail.title));
        art.append(img);
        topRow.append(art);
      }

      const info = document.createElement('div');
      info.className = 'radio-hero-info';
      const badges = document.createElement('div');
      badges.className = 'badge-row';
      if (detail.category && detail.category.name) {
        const p = document.createElement('span');
        p.className = 'pill accent';
        p.textContent = detail.category.name;
        badges.append(p);
      }
      if (detail.isProtected) {
        const p = document.createElement('span');
        p.className = 'pill member';
        p.textContent = tide.t('badge.member');
        badges.append(p);
      } else if (detail.isOfficial) {
        const p = document.createElement('span');
        p.className = 'pill';
        p.textContent = tide.t('badge.official');
        badges.append(p);
      }
      if (badges.childNodes.length) info.append(badges);

      const h1 = document.createElement('h1');
      h1.className = 'detail-title';
      h1.textContent = detail.title;
      info.append(h1);

      const meta = document.createElement('div');
      meta.className = 'detail-author-row';
      const parts = [];
      if (detail.duration > 0) parts.push(formatDurationWords(detail.duration));
      if (detail.plays > 0) parts.push(tide.t('meta.plays', { n: formatCompact(detail.plays) }));
      const ago = formatAgo(detail.publishedAt);
      if (ago) parts.push(ago);
      parts.forEach((txt, idx) => {
        if (idx > 0) {
          const sep = document.createElement('span');
          sep.className = 'meta-sep';
          sep.textContent = '·';
          meta.append(sep);
        }
        const sp = document.createElement('span');
        sp.className = 'meta-nowrap';
        sp.textContent = txt;
        meta.append(sp);
      });
      info.append(meta);
      topRow.append(info);
      hero.append(topRow);

      if (detail.djs && detail.djs.length) {
        const djRow = document.createElement('div');
        djRow.className = 'detail-desc';
        djRow.textContent = `${tide.t('detail.djs')}: ${detail.djs.map(d => d.name).join('、')}`;
        hero.append(djRow);
      }

      if (detail.album && detail.album.title) {
        const albRow = document.createElement('div');
        albRow.className = 'detail-desc';
        albRow.textContent = `${tide.t('detail.album')}: ${detail.album.title}`;
        hero.append(albRow);
      }

      if (detail.isProtected) {
        const notice = document.createElement('div');
        notice.className = 'member-notice';
        notice.textContent = tide.t('detail.memberNotice');
        hero.append(notice);
      } else if (!detail.hasAudio) {
        const notice = document.createElement('div');
        notice.className = 'member-notice';
        notice.textContent = tide.t('detail.noAudio');
        hero.append(notice);
      }

      const actions = document.createElement('div');
      actions.className = 'detail-actions';

      if (detail.isProtected) {
        const gBtn = document.createElement('button');
        gBtn.type = 'button';
        gBtn.className = 'action-chip primary';
        gBtn.innerHTML = ICONS.external + `<span>${esc(tide.t('action.openGcores'))}</span>`;
        gBtn.addEventListener('click', () => openExternal(detail.url));
        actions.append(gBtn);
      } else if (detail.hasAudio) {
        const prog = Store.getProgress(detail.id);
        const canResume = prog && prog.position > 5 && (!detail.duration || prog.position < detail.duration - 15);
        const playBtn = document.createElement('button');
        playBtn.type = 'button';
        playBtn.className = 'action-chip primary radio-detail-play';
        playBtn.innerHTML = ICONS.play + `<span>${esc(canResume ? tide.t('action.resume', { time: formatTime(prog.position) }) : tide.t('action.play'))}</span>`;
        playBtn.addEventListener('click', () => playRadio(detail));
        actions.append(playBtn);
      }

      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'action-chip radio-detail-save';
      const syncSave = () => {
        const saved = Store.isSaved('radio', detail.id);
        saveBtn.className = `action-chip radio-detail-save${saved ? ' saved' : ''}`;
        saveBtn.innerHTML = (saved ? ICONS.savedFill : ICONS.library) + `<span>${esc(saved ? tide.t('action.saved') : tide.t('action.save'))}</span>`;
      };
      syncSave();
      saveBtn.addEventListener('click', () => {
        const added = Store.toggleSave(detail);
        syncSave();
        toast(added ? tide.t('toast.saved') : tide.t('toast.unsaved'));
      });
      actions.append(saveBtn);

      if (!detail.isProtected) {
        const origBtn = document.createElement('button');
        origBtn.type = 'button';
        origBtn.className = 'action-chip';
        origBtn.innerHTML = ICONS.external + `<span>${esc(tide.t('action.openOriginal'))}</span>`;
        origBtn.addEventListener('click', () => openExternal(detail.url));
        actions.append(origBtn);
      }

      hero.append(actions);
      scroll.append(hero);

      // Show notes
      if (detail.blocks && detail.blocks.length) {
        const noteSec = document.createElement('section');
        noteSec.className = 'section-block';
        const nh = document.createElement('h2');
        nh.className = 'section-heading';
        nh.textContent = tide.t('detail.showNotes');
        noteSec.append(nh, renderDraftBlocks(detail.blocks));
        scroll.append(noteSec);
      }

      // Timeline / 时间轴节目单
      const tlSec = document.createElement('section');
      tlSec.className = 'section-block';
      const tlHead = document.createElement('h2');
      tlHead.className = 'section-heading';
      const tlTitle = document.createElement('span');
      tlTitle.textContent = tide.t('detail.timeline');
      tlHead.append(tlTitle);
      if (detail.timelines && detail.timelines.length) {
        const tlSub = document.createElement('span');
        tlSub.className = 'section-sub';
        tlSub.textContent = tide.t('meta.episodeCount', { n: detail.timelines.length });
        tlHead.append(tlSub);
      }
      tlSec.append(tlHead);

      if (!detail.timelines || !detail.timelines.length) {
        const p = document.createElement('p');
        p.className = 'detail-desc';
        p.textContent = tide.t('detail.timelineEmpty');
        tlSec.append(p);
      } else {
        const tlList = document.createElement('div');
        tlList.className = 'timeline-list';
        const canPlay = Boolean(detail.hasAudio && !detail.isProtected);
        for (const item of detail.timelines) {
          const card = document.createElement('div');
          card.className = 'timeline-item';
          card.dataset.at = String(item.at);

          if (canPlay) {
            const jumpBtn = document.createElement('button');
            jumpBtn.type = 'button';
            jumpBtn.className = 'timeline-head timeline-jump tappable';
            jumpBtn.setAttribute('aria-label', tide.t('action.jumpTo', { time: formatTime(item.at) }));
            jumpBtn.addEventListener('click', () => seekOrPlayRadio(detail, item.at));

            const timeTag = document.createElement('span');
            timeTag.className = 'timeline-time';
            timeTag.textContent = formatTime(item.at);

            const titleWrap = document.createElement('span');
            titleWrap.className = 'timeline-title-wrap';
            const t = document.createElement('span');
            t.className = 'timeline-title';
            t.textContent = item.title || formatTime(item.at);
            titleWrap.append(t);

            jumpBtn.append(timeTag, titleWrap);
            card.append(jumpBtn);
          } else {
            const head = document.createElement('div');
            head.className = 'timeline-head';

            const timeTag = document.createElement('span');
            timeTag.className = 'timeline-time disabled';
            timeTag.textContent = formatTime(item.at);

            const titleWrap = document.createElement('div');
            titleWrap.className = 'timeline-title-wrap';
            const t = document.createElement('h3');
            t.className = 'timeline-title';
            t.textContent = item.title || formatTime(item.at);
            titleWrap.append(t);

            head.append(timeTag, titleWrap);
            card.append(head);
          }

          if (item.content) {
            const p = document.createElement('p');
            p.className = 'timeline-content';
            p.textContent = item.content;
            card.append(p);
          }

          if (item.image) {
            const imgBtn = document.createElement('button');
            imgBtn.type = 'button';
            imgBtn.className = 'timeline-img-btn';
            const img = document.createElement('img');
            img.className = 'fade-img';
            img.loading = 'lazy';
            img.alt = item.title || '';
            img.src = imgSrc(item.image);
            imgBtn.append(img);
            imgBtn.addEventListener('click', () => openLightbox(item.imageFull || item.image, item.title));
            card.append(imgBtn);
          }

          if (item.quoteHref) {
            const lBtn = document.createElement('button');
            lBtn.type = 'button';
            lBtn.className = 'timeline-link-btn';
            lBtn.innerHTML = ICONS.external + `<span>${esc(tide.t('action.openLink'))}</span>`;
            lBtn.addEventListener('click', () => openLinkOrInternal(item.quoteHref));
            card.append(lBtn);
          }

          tlList.append(card);
        }
        tlSec.append(tlList);
      }
      scroll.append(tlSec);

      highlightActiveTimeline();
      syncRadioDetailPlayButton();
      mountCommentsSection(scroll, 'radio', detail, detail);
    };

    entry.scroll.innerHTML =
      '<div class="radio-hero ghost">' +
      '<div class="radio-hero-top">' +
      '<div class="sk sk-square" style="width:96px;height:96px"></div>' +
      '<div class="radio-hero-info">' +
      '<div class="sk sk-line short"></div>' +
      '<div class="sk sk-line mid"></div>' +
      '<div class="sk sk-line"></div>' +
      '</div></div></div>';

    const cacheKey = `radio:${id}`;
    try {
      await tide.cache.show(
        cacheKey,
        () => Site.radioDetail(id),
        (detail, info) => {
          if (!entry.el.isConnected) return;
          if (info && info.error) {
            toast(tide.t('toast.updateFailed', { msg: errorMessage(info.error) }));
            return;
          }
          Store.recordHistory(detail);
          renderBody(detail);
        },
        { fresh: 120_000 }
      );
    } catch (err) {
      if (!entry.el.isConnected) return;
      renderErrorState(entry.scroll, err, () => {
        removeTopPage();
        pushRadioDetail(id, seed);
      });
    }
  }

  // Quiet refresh on resume if away > 3 minutes
  if (tide.app) {
    tide.app.onresume = ({ away }) => {
      if (away > 180_000 && !state.stack.length) {
        if (state.activeTab === 'articles') loadArticles({ force: true, quiet: true });
        else if (state.activeTab === 'radios') loadRadios({ force: true, quiet: true });
      }
    };
  }

  // Boot
  renderBar();
  renderArticleChips();
  renderRadioChips();
  initSearchTab();
  renderLibraryTab();
  loadArticles();
})();
