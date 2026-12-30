const $ = (sel, root = document) => root.querySelector(sel);
const el = html => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c]);
const t = (key, values) => esc(tide.t(key, values)); // a text for HTML
const reason = err => err?.code === 'verification' ? tide.t('verify') : err?.message || tide.t('error.load');
// Favourites and history saved by version 1.0 hold the badge itself instead of the id of the licence.
const badge = x => !x.licenseId ? x.license || tide.t('license.open')
  : x.licenseId.startsWith('by') ? `CC ${x.licenseId.toUpperCase()}` : tide.t(`license.${x.licenseId}`);
const compact = new Intl.NumberFormat(tide.locale, { notation: 'compact', maximumFractionDigits: 1 });
const size = bytes => bytes > 0 ? `${(bytes / 1048576).toFixed(bytes >= 104857600 ? 0 : 1)} MB` : '';
const clock = sec => {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const icon = (d, fill) => `<svg viewBox="0 0 24 24" ${fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"'}><path d="${d}"/></svg>`;
const icons = {
  library: icon('M4 5h16v14H4zM8 5v14M16 5v14M4 9.5h4M4 14.5h4M16 9.5h4M16 14.5h4'),
  history: icon('M12 7v5l3.5 2M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4'),
  search: icon('M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4'),
  close: icon('M6 6l12 12M18 6l-12 12'),
  back: icon('M15 5l-7 7 7 7'),
  play: icon('M7 4.5v15l12.5-7.5z', true),
  star: icon('M12 3.5l2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.8-5.4 2.8 1-6-4.3-4.2 6-.9z'),
  starFill: icon('M12 3.5l2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.8-5.4 2.8 1-6-4.3-4.2 6-.9z', true),
};

// Capture non-bubbling image load/error events without inline attributes (CSP safe)
document.addEventListener('load', e => {
  if (e.target && e.target.tagName === 'IMG') e.target.classList.add('ready');
}, true);
document.addEventListener('error', e => {
  if (e.target && e.target.tagName === 'IMG') e.target.classList.add('broken');
}, true);

const Store = {
  KEYS: {
    progress: 'oldcartoons_progress_v1',
    history: 'oldcartoons_history_v1',
    saved: 'oldcartoons_saved_v1',
    prefs: 'oldcartoons_prefs_v1',
  },
  read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  },
  write(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // Ignore quota errors
    }
  },
  prefs() {
    return { era: 'hot', sort: 'popular', ...this.read(this.KEYS.prefs, {}) };
  },
  setPrefs(patch) {
    const next = { ...this.prefs(), ...patch };
    this.write(this.KEYS.prefs, next);
    return next;
  },
  progressOf(itemId) {
    return this.read(this.KEYS.progress, {})[itemId] || {};
  },
  saveProgress(itemMeta, epTitle, epIndex, position, duration) {
    if (!itemMeta?.id || !epTitle) return;
    const pos = Math.max(0, Math.round(position || 0));
    const dur = Math.max(0, Math.round(duration || 0));
    const prog = this.read(this.KEYS.progress, {});
    (prog[itemMeta.id] ??= {})[epTitle] = [pos, dur];
    this.write(this.KEYS.progress, prog);

    const hist = this.read(this.KEYS.history, {});
    hist[itemMeta.id] = {
      id: itemMeta.id,
      title: itemMeta.title,
      year: itemMeta.year || '',
      licenseId: itemMeta.licenseId, license: itemMeta.license,
      thumb: itemMeta.thumb || '',
      colors: itemMeta.colors || ['#c84b24', '#6d2e1b'],
      episodeIndex: epIndex,
      episodeTitle: epTitle,
      position: pos,
      duration: dur,
      at: Date.now(),
    };
    this.write(this.KEYS.history, hist);
  },
  historyList() {
    return Object.values(this.read(this.KEYS.history, {})).sort((a, b) => (b.at || 0) - (a.at || 0));
  },
  historyOf(itemId) {
    return this.read(this.KEYS.history, {})[itemId] || null;
  },
  removeHistory(itemId) {
    const hist = this.read(this.KEYS.history, {});
    delete hist[itemId];
    this.write(this.KEYS.history, hist);
    const prog = this.read(this.KEYS.progress, {});
    delete prog[itemId];
    this.write(this.KEYS.progress, prog);
  },
  clearHistory() {
    localStorage.removeItem(this.KEYS.history);
    localStorage.removeItem(this.KEYS.progress);
  },
  savedList() {
    return this.read(this.KEYS.saved, []);
  },
  isSaved(id) {
    return this.savedList().some(x => x.id === id);
  },
  toggleSave(item) {
    const list = this.savedList();
    const exists = list.some(x => x.id === item.id);
    const next = exists
      ? list.filter(x => x.id !== item.id)
      : [{
          id: item.id,
          title: item.title,
          year: item.year || '',
          licenseId: item.licenseId, license: item.license,
          thumb: item.thumb || '',
          colors: item.colors || ['#c84b24', '#6d2e1b'],
          creator: item.creator || '',
        }, ...list];
    this.write(this.KEYS.saved, next);
    return !exists;
  },
};

function toast(msg) {
  const node = $('#toast');
  node.textContent = msg;
  node.classList.add('on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => node.classList.remove('on'), 2400);
}

const savedPrefs = Store.prefs();
let activeEra = Site.eras.includes(savedPrefs.era) ? savedPrefs.era : 'hot';
let activeSort = Site.sorts.includes(savedPrefs.sort) ? savedPrefs.sort : 'popular';
let searchQuery = '';
let currentPage = 1;
let currentItems = [];
let totalFound = 0;
let hasMoreItems = false;
let browseRun = 0;

// Active playback session: { rootId, queue: [{ itemMeta, epTitle, epIndexInItem, url? }], index, state }
let active = null;

function skeletonGrid(count = 6) {
  return `<div class="grid">${Array.from({ length: count }, () => `
    <div class="ghost-card">
      <div class="poster"></div>
      <div class="card-info">
        <div class="line"></div>
        <div class="line short"></div>
      </div>
    </div>`).join('')}</div>`;
}

function skeletonDetail() {
  return `<div class="hero ghost">
      <div class="poster"></div>
      <div class="hero-body">
        <div class="line"></div>
        <div class="line short"></div>
      </div>
    </div>
    <div class="synopsis-card ghost" style="margin-top:12px">
      <div class="line"></div>
      <div class="line short"></div>
    </div>`;
}

function resumeRailHTML() {
  const hist = Store.historyList().slice(0, 8);
  if (!hist.length || searchQuery.trim()) return '';
  return `<section>
    <div class="section-head">
      <h2>${t('resume')}</h2>
      <small>${t('resume.hint')}</small>
    </div>
    <div class="rail">
      ${hist.map(h => {
        const pct = h.duration > 0 ? Math.min(100, Math.round((h.position / h.duration) * 100)) : 0;
        const timeLabel = h.duration > 0 ? `${clock(h.position)} / ${clock(h.duration)}` : (h.year || tide.t('resume.go'));
        return `<button class="card" data-resume="${esc(h.id)}">
          <div class="poster" style="--c1:${esc(h.colors[0])};--c2:${esc(h.colors[1])}">
            <img src="${esc(h.thumb)}" alt="">
            <span class="poster-fallback">${esc(h.title)}</span>
            <div class="poster-top">
              <span class="badge">${esc(badge(h))}</span>
            </div>
            <div class="poster-bottom">
              <span class="year">${esc(timeLabel)}</span>
            </div>
            ${pct > 0 ? `<em style="width:${pct}%"></em>` : ''}
          </div>
          <div class="card-info">
            <b>${esc(h.title)}</b>
            <small>${esc(h.episodeTitle || tide.t('resume.last'))}</small>
          </div>
        </button>`;
      }).join('')}
    </div>
  </section>`;
}

function cardHTML(item) {
  const hist = Store.historyOf(item.id);
  const pct = hist?.duration > 0 ? Math.min(100, Math.round((hist.position / hist.duration) * 100)) : 0;
  const subParts = [item.downloads ? tide.t('plays', { n: compact.format(item.downloads) }) : '', item.creator].filter(Boolean);
  return `<button class="card" data-open="${esc(item.id)}">
    <div class="poster" style="--c1:${esc(item.colors[0])};--c2:${esc(item.colors[1])}">
      <img src="${esc(item.thumb)}" alt="">
      <span class="poster-fallback">${esc(item.title)}</span>
      <div class="poster-top">
        <span class="badge">${esc(badge(item))}</span>
      </div>
      <div class="poster-bottom">
        <span class="year">${esc(item.year || tide.t('classic'))}</span>
      </div>
      ${pct > 0 ? `<em style="width:${pct}%"></em>` : ''}
    </div>
    <div class="card-info">
      <b>${esc(item.title)}</b>
      <small>${esc(subParts.join(' · ') || tide.t('classic'))}</small>
    </div>
  </button>`;
}

function refreshResumeRail(box) {
  const slot = $('.resume-slot', box);
  if (slot) slot.innerHTML = resumeRailHTML();
}

async function loadBrowse(box, { append = false, fresh = false } = {}) {
  const body = $('.browse-body', box);
  const toolbarInfo = $('.toolbar-info', box);
  if (!body) return;

  const mine = ++browseRun;
  if (!append) {
    currentPage = 1;
    body.innerHTML = skeletonGrid(6);
  } else {
    const moreBtn = $('[data-load-more]', body);
    if (moreBtn) {
      moreBtn.disabled = true;
      moreBtn.textContent = tide.t('list.more.loading');
    }
  }

  const request = { era: activeEra, query: searchQuery, sort: activeSort, page: currentPage, rows: 12 };
  const draw = res => {
    currentItems = append ? [...currentItems, ...res.items] : res.items;
    totalFound = res.total;
    hasMoreItems = res.hasMore;

    const eraLabel = tide.t(`era.${activeEra}`);
    if (toolbarInfo) {
      toolbarInfo.textContent = searchQuery.trim()
        ? tide.t('list.search', { word: searchQuery.trim(), n: totalFound })
        : tide.t('list.count', { era: eraLabel, n: totalFound });
    }

    if (!currentItems.length) {
      body.innerHTML = `<div class="state">
        <strong>${t('list.none')}</strong>
        <p>${searchQuery.trim() ? t('list.none.search', { era: eraLabel, word: searchQuery.trim() }) : t('list.none.filter')}</p>
        <div class="tag-row">
          ${Site.hotTags.slice(0, 4).map(t => `<button class="tag-pill" data-quick-tag="${esc(t)}">${esc(t)}</button>`).join('')}
        </div>
        <button class="btn primary" data-reset-filter>${t('list.reset')}</button>
      </div>`;
      return;
    }

    body.innerHTML = `<div class="grid">${currentItems.map(cardHTML).join('')}</div>
      ${hasMoreItems ? `<div class="load-more-wrap">
        <button class="btn" data-load-more>${t('list.more', { shown: currentItems.length, total: totalFound })}</button>
      </div>` : ''}`;
  };

  try {
    if (append || request.query.trim()) {
      const res = await Site.list({ ...request, fresh });
      if (mine === browseRun) draw(res);
      return;
    }
    // The first page of a list shows what was there last time at once, then what is new.
    await tide.cache.show(`list:${activeEra}:${activeSort}`, () => Site.list({ ...request, fresh }), (res, info) => {
      if (mine !== browseRun) return;
      if (info.error) return toast(reason(info.error));
      if (currentPage > 1) return; // the user has already loaded more below it
      const top = box.scrollTop;
      draw(res);
      box.scrollTop = top;
    }, { fresh: fresh ? 0 : 10 * 60e3 });
  } catch (err) {
    if (mine !== browseRun) return;
    if (append) {
      currentPage -= 1;
      toast(reason(err));
      const moreBtn = $('[data-load-more]', body);
      if (moreBtn) {
        moreBtn.disabled = false;
        moreBtn.textContent = tide.t('list.more.retry');
      }
      return;
    }
    if (toolbarInfo) toolbarInfo.textContent = tide.t('list.offline');
    body.innerHTML = `<div class="state">
      <strong>${t('error.title')}</strong>
      <p>${esc(reason(err))}</p>
      <button class="btn primary" data-retry-browse>${t('retry')}</button>
    </div>`;
  }
}

const Tabs = {
  library: {
    label: tide.t('tab.library'),
    icon: icons.library,
    render(box) {
      box.innerHTML = `<header class="big">
          <h1>${t('name')}</h1>
          <p>${t('tagline')}</p>
        </header>
        <div class="search-wrap">
          ${icons.search}
          <input id="search-input" type="search" placeholder="${t('search')}" enterkeyhint="search" value="${esc(searchQuery)}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">
          <button class="search-clear ${searchQuery ? '' : 'hidden'}" data-clear-search aria-label="${t('search.clear')}">${icons.close}</button>
        </div>
        <div class="resume-slot">${resumeRailHTML()}</div>
        <div class="chips" role="tablist" aria-label="${t('eras')}">
          ${Site.eras.map(id => `<button class="chip ${id === activeEra ? 'on' : ''}" data-era="${id}">${t(`era.${id}`)}</button>`).join('')}
        </div>
        <div class="toolbar">
          <span class="toolbar-info">${t('list.loading')}</span>
          <div class="sort-group" role="group" aria-label="${t('sort')}">
            ${Site.sorts.map(id => `<button class="sort-btn ${id === activeSort ? 'on' : ''}" data-sort="${id}">${t(`sort.${id}`)}</button>`).join('')}
          </div>
        </div>
        <div class="browse-body"></div>`;

      const input = $('#search-input', box);
      const clearBtn = $('[data-clear-search]', box);
      let timer;
      const syncClear = () => clearBtn.classList.toggle('hidden', !input.value.trim());

      input.addEventListener('input', () => {
        syncClear();
        clearTimeout(timer);
        timer = setTimeout(() => {
          searchQuery = input.value;
          refreshResumeRail(box);
          loadBrowse(box);
        }, 320);
      });
      input.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          clearTimeout(timer);
          searchQuery = input.value;
          refreshResumeRail(box);
          loadBrowse(box);
          input.blur();
        }
      });

      box.addEventListener('click', e => {
        if (e.target.closest('[data-clear-search]')) {
          clearTimeout(timer);
          input.value = '';
          searchQuery = '';
          syncClear();
          refreshResumeRail(box);
          loadBrowse(box);
          return;
        }
        const eraBtn = e.target.closest('[data-era]');
        if (eraBtn) {
          activeEra = eraBtn.dataset.era;
          Store.setPrefs({ era: activeEra });
          box.querySelectorAll('[data-era]').forEach(b => b.classList.toggle('on', b.dataset.era === activeEra));
          loadBrowse(box);
          return;
        }
        const sortBtn = e.target.closest('[data-sort]');
        if (sortBtn) {
          activeSort = sortBtn.dataset.sort;
          Store.setPrefs({ sort: activeSort });
          box.querySelectorAll('[data-sort]').forEach(b => b.classList.toggle('on', b.dataset.sort === activeSort));
          loadBrowse(box);
          return;
        }
        const tagBtn = e.target.closest('[data-quick-tag]');
        if (tagBtn) {
          input.value = tagBtn.dataset.quickTag;
          searchQuery = input.value;
          syncClear();
          refreshResumeRail(box);
          loadBrowse(box);
          return;
        }
        if (e.target.closest('[data-load-more]')) {
          currentPage += 1;
          loadBrowse(box, { append: true });
          return;
        }
        if (e.target.closest('[data-retry-browse]')) {
          loadBrowse(box, { fresh: true });
          return;
        }
        if (e.target.closest('[data-reset-filter]')) {
          activeEra = 'hot';
          activeSort = 'popular';
          searchQuery = '';
          input.value = '';
          syncClear();
          Store.setPrefs({ era: activeEra, sort: activeSort });
          box.querySelectorAll('[data-era]').forEach(b => b.classList.toggle('on', b.dataset.era === activeEra));
          box.querySelectorAll('[data-sort]').forEach(b => b.classList.toggle('on', b.dataset.sort === activeSort));
          refreshResumeRail(box);
          loadBrowse(box);
        }
      });

      loadBrowse(box);
    },
    refresh(box) {
      refreshResumeRail(box);
    },
  },
  history: {
    label: tide.t('tab.history'),
    icon: icons.history,
    render(box) { this.refresh(box); },
    refresh(box) {
      const hist = Store.historyList();
      const saved = Store.savedList();

      box.innerHTML = `<header class="big">
          <h1>${t('history.title')}</h1>
          <p>${t('history.hint')}</p>
        </header>
        <section>
          <div class="section-head">
            <h2>${t('history.recent', { n: hist.length })}</h2>
            ${hist.length ? `<button class="link-inline" data-clear-history>${t('history.clear')}</button>` : ''}
          </div>
          ${hist.length
            ? `<div class="hist-list">${hist.map(h => {
                const pct = h.duration > 0 ? Math.min(100, Math.round((h.position / h.duration) * 100)) : 0;
                const progressText = h.duration > 0
                  ? (pct >= 95 ? tide.t('history.done', { time: clock(h.duration) }) : tide.t('history.at', { time: clock(h.position), total: clock(h.duration) }))
                  : tide.t('history.tap');
                return `<div class="hist-row">
                  <button class="hist-item" data-resume="${esc(h.id)}">
                    <div class="hist-thumb" style="--c1:${esc(h.colors[0])};--c2:${esc(h.colors[1])}">
                      <img src="${esc(h.thumb)}" alt="">
                      ${pct > 0 ? `<em style="width:${pct}%"></em>` : ''}
                    </div>
                    <div class="hist-meta">
                      <b>${esc(h.title)}</b>
                      <p>${esc(h.episodeTitle || tide.t('feature'))}</p>
                      <small>${esc(progressText)}</small>
                    </div>
                  </button>
                  <button class="hist-del" data-del-hist="${esc(h.id)}" aria-label="${t('history.delete')}">${icons.close}</button>
                </div>`;
              }).join('')}</div>`
            : `<div class="info-card">${t('history.none')}</div>`}
        </section>
        <section>
          <div class="section-head">
            <h2>${t('saved.title', { n: saved.length })}</h2>
          </div>
          ${saved.length
            ? `<div class="grid">${saved.map(s => `<button class="card" data-open="${esc(s.id)}">
                <div class="poster" style="--c1:${esc(s.colors[0])};--c2:${esc(s.colors[1])}">
                  <img src="${esc(s.thumb)}" alt="">
                  <span class="poster-fallback">${esc(s.title)}</span>
                  <div class="poster-top"><span class="badge">${esc(badge(s))}</span></div>
                  <div class="poster-bottom"><span class="year">${esc(s.year || tide.t('classic'))}</span></div>
                </div>
                <div class="card-info">
                  <b>${esc(s.title)}</b>
                  <small>${esc(s.creator || 'Archive.org')}</small>
                </div>
              </button>`).join('')}</div>`
            : `<div class="info-card">${t('saved.none')}</div>`}
        </section>
        <section>
          <div class="section-head">
            <h2>${t('source.title')}</h2>
          </div>
          <div class="info-card">
            ${t('source.text')}
            <div><button class="link-inline" data-url="https://archive.org/details/animationandcartoons">${t('source.open')}</button></div>
          </div>
        </section>`;
    },
  },
};

let currentTab = '';
function showTab(name) {
  if (currentTab === name) {
    $(`#tab-${name}`)?.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  currentTab = name;
  let box = $(`#tab-${name}`);
  if (!box) {
    box = el(`<div class="page" id="tab-${name}"></div>`);
    $('#tabs').append(box);
    Tabs[name].render(box);
  } else {
    Tabs[name].refresh?.(box);
  }
  document.querySelectorAll('#tabs > .page').forEach(p => p.classList.toggle('on', p === box));
  drawBar();
}

function drawBar() {
  $('#bar').innerHTML = Object.entries(Tabs).map(([key, t]) =>
    `<button data-tab="${key}" class="${key === currentTab ? 'on' : ''}">${t.icon}<span>${t.label}</span></button>`
  ).join('');
}

function push(node) {
  history.pushState({ depth: $('#stack').children.length + 1 }, '');
  $('#stack').append(node);
  node.getBoundingClientRect();
  node.classList.add('on');
}

addEventListener('popstate', e => {
  const depth = e.state?.depth || 0;
  while ($('#stack').children.length > depth) {
    const gone = $('#stack').lastElementChild;
    gone.remove();
    gone.onclosed?.();
  }
  Tabs[currentTab]?.refresh?.($(`#tab-${currentTab}`));
});

// A sheet that asks before something is lost. It is part of the history, so going back means no, as do Escape and a tap beside it.
function ask(text, yes) {
  return new Promise(resolve => {
    let answer = false;
    let isClosing = false;
    const sheet = el(`<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(text)}">
      <div class="sheet-card">
        <p>${esc(text)}</p>
        <button class="btn danger" data-yes>${esc(yes)}</button>
        <button class="btn" data-no>${t('cancel')}</button>
      </div>
    </div>`);
    const close = chosen => {
      if (isClosing) return;
      isClosing = true;
      answer = chosen;
      history.back();
    };
    sheet.addEventListener('click', e => {
      e.stopPropagation();
      if (e.target.closest('[data-yes]')) close(true);
      else if (e.target === sheet || e.target.closest('[data-no]')) close(false);
    });
    sheet.addEventListener('keydown', e => { if (e.key === 'Escape') close(false); });
    sheet.onclosed = () => resolve(answer);
    push(sheet);
    $('[data-no]', sheet).focus({ preventScroll: true });
  });
}

function redrawOpenDetails() {
  document.querySelectorAll('.page.push').forEach(p => p.redraw?.());
}

function buildPlayQueue(item, relatedItems) {
  const queue = item.episodes.map((ep, idx) => ({
    itemMeta: item,
    epIndexInItem: idx,
    epTitle: ep.title,
    fileName: ep.fileName,
    isRelated: false,
  }));

  // For single-episode short films, append up to 8 next items from the current list for seamless auto-next
  if (item.episodes.length === 1 && Array.isArray(relatedItems)) {
    const startIdx = relatedItems.findIndex(x => x.id === item.id);
    const ordered = startIdx >= 0
      ? [...relatedItems.slice(startIdx + 1), ...relatedItems.slice(0, startIdx)]
      : relatedItems.filter(x => x.id !== item.id);

    for (const nextItem of ordered.slice(0, 8)) {
      if (nextItem.id === item.id) continue;
      queue.push({
        itemMeta: nextItem,
        epIndexInItem: 0,
        epTitle: nextItem.title,
        isRelated: true,
      });
    }
  }
  return queue;
}

function startPlayback(item, queue, queueIndex) {
  const entry = queue[queueIndex];
  if (!entry) return;

  const saved = Store.progressOf(entry.itemMeta.id)[entry.epTitle] || [0, 0];
  const resumeAt = saved[1] > 0 && saved[0] / saved[1] > 0.95 ? 0 : saved[0];

  active = { rootId: item.id, queue, index: queueIndex, state: 'loading' };
  redrawOpenDetails();

  tide.player.open({
    title: item.episodes.length > 1 ? item.title : tide.t('play.queue'),
    episodes: queue.map(q => ({
      title: q.isRelated ? `${q.itemMeta.title}${q.itemMeta.year ? ` (${q.itemMeta.year})` : ''}` : q.epTitle,
    })),
    index: queueIndex,
    position: resumeAt,
    source: async i => {
      const target = queue[i];
      return { url: await Site.videoUrl(target.itemMeta.id, target.fileName) };
    },
  }).catch(err => {
    active = null;
    redrawOpenDetails();
    toast(reason(err));
  });
}

tide.player.onchange = ({ state, index, position, duration, message }) => {
  if (!active) return;
  const changed = active.index !== index || active.state !== state;
  active.index = index;
  active.state = state;

  const currentEntry = active.queue[index];
  if (currentEntry && duration > 0 && position >= 0.5) {
    Store.saveProgress(
      currentEntry.itemMeta,
      currentEntry.epTitle,
      currentEntry.epIndexInItem,
      position,
      duration
    );
  }

  if (state === 'failed') {
    toast(tide.t('play.failed', { message: message || '' }));
  }
  if (state === 'failed' || state === 'closed') {
    active = null;
  }
  if (changed) {
    redrawOpenDetails();
    Tabs[currentTab]?.refresh?.($(`#tab-${currentTab}`));
  }
};

async function openDetail(id, autoPlay = false) {
  const page = el(`<div class="page push" data-item-id="${esc(id)}">
    <header class="bar">
      <button class="back" data-back aria-label="${t('back')}">${icons.back}</button>
      <strong>${t('detail.loading')}</strong>
    </header>
    <div class="detail-wrap"></div>
  </div>`);
  push(page);
  const wrap = $('.detail-wrap', page);
  wrap.innerHTML = skeletonDetail();

  let item, queue;
  let expandedSynopsis = false;
  const show = loaded => {
    item = loaded;
    $('header.bar strong', page).textContent = item.title;
    // A quiet refresh must not change the list that is playing.
    if (!queue || active?.queue !== queue) queue = buildPlayQueue(item, currentItems);

    const draw = () => {
      const prog = Store.progressOf(item.id);
      const last = Store.historyOf(item.id);
      const saved = Store.isSaved(item.id);
      const isPlayingHere = Boolean(active && active.queue[active.index]?.itemMeta.id === item.id);
      const currentEntry = active ? active.queue[active.index] : null;

      let targetQueueIdx = 0;
      if (isPlayingHere) {
        targetQueueIdx = active.index;
      } else if (last?.episodeTitle) {
        const idx = queue.findIndex(q => !q.isRelated && q.epTitle === last.episodeTitle);
        if (idx >= 0) targetQueueIdx = idx;
      }

      const targetEp = queue[targetQueueIdx];
      const targetSaved = targetEp ? prog[targetEp.epTitle] : null;
      const playLabel = isPlayingHere
        ? tide.t('play.now', { title: currentEntry?.epTitle || '' })
        : (targetSaved && targetSaved[0] > 1 && !(targetSaved[1] > 0 && targetSaved[0] / targetSaved[1] > 0.95))
          ? tide.t('play.resume', { time: clock(targetSaved[0]) })
          : (item.episodes.length > 1 ? tide.t('play.episode', { n: targetQueueIdx + 1 }) : tide.t('play'));

      const ownEps = queue.filter(q => !q.isRelated);
      const nextEps = queue.filter(q => q.isRelated);
      const summary = item.summary || tide.t('detail.summary');
      const needsClamp = summary.length > 180;

      wrap.innerHTML = `<div class="hero">
          <div class="poster" style="--c1:${esc(item.colors[0])};--c2:${esc(item.colors[1])}">
            <img src="${esc(item.thumb)}" alt="">
            <div class="poster-top">
              <span class="badge">${esc(badge(item))}</span>
            </div>
            <div class="poster-bottom">
              <span class="year">${esc(item.year || (item.episodes.length > 1 ? tide.t('episodes', { n: item.episodes.length }) : tide.t('classic')))}</span>
            </div>
          </div>
          <div class="hero-body">
            <h1>${esc(item.title)}</h1>
            <div class="hero-meta">${esc([item.year, item.creator || tide.t('creator.none'), item.episodes.length > 1 ? tide.t('episodes', { n: item.episodes.length }) : ''].filter(Boolean).join(' · '))}</div>
            <div class="hero-acts">
              ${item.episodes.length
                ? `<button class="btn primary" data-play-main>${icons.play}<span>${esc(playLabel)}</span></button>`
                : `<button class="btn primary" data-url="${esc(item.pageUrl)}">${t('detail.archive')}</button>`}
              <button class="btn fav ${saved ? 'on' : ''}" data-toggle-save aria-pressed="${saved}">
                ${saved ? icons.starFill : icons.star}
                <span>${t(saved ? 'saved' : 'save')}</span>
              </button>
            </div>
          </div>
        </div>
        <div class="synopsis-card">
          <h2>${t('detail.about')}</h2>
          <p class="synopsis-text ${needsClamp && !expandedSynopsis ? 'clamp' : ''}">${esc(summary)}</p>
          ${needsClamp ? `<button class="link-inline" data-toggle-synopsis>${t(expandedSynopsis ? 'detail.less' : 'detail.more')}</button>` : ''}
          <div class="license-box">
            <span>${t(`license.name.${item.licenseId}`)}</span>
            <button class="link-inline" data-url="${esc(item.licenseUrl || item.pageUrl)}">${t('license.view')}</button>
          </div>
        </div>
        ${ownEps.length ? `<section>
          <div class="section-head">
            <h2>${t('episodes.title', { n: ownEps.length })}</h2>
            <small>${t(ownEps.length > 1 ? 'episodes.auto' : 'feature')}</small>
          </div>
          <div class="eps">
            ${ownEps.map((q, i) => {
              const ep = item.episodes[i];
              const p = prog[q.epTitle];
              const pct = p && p[1] > 0 ? Math.min(100, Math.round((p[0] / p[1]) * 100)) : 0;
              const on = active && active.queue[active.index]?.itemMeta.id === item.id && active.queue[active.index]?.epTitle === q.epTitle;
              const sideText = on
                ? tide.t('play.on')
                : p && p[1] > 0
                  ? (pct >= 95 ? tide.t('play.done') : `${clock(p[0])} / ${clock(p[1])}`)
                  : (ep.durationSec ? clock(ep.durationSec) : tide.t('play.side'));
              return `<button class="ep ${on ? 'on' : ''}" data-play-idx="${i}">
                <div class="ep-main">
                  <b>${ownEps.length > 1 ? `${i + 1}. ` : ''}${esc(q.epTitle)}</b>
                  <small>${esc([ep.durationSec ? clock(ep.durationSec) : '', ep.format === 'sd' ? tide.t('format.sd') : ep.format, size(ep.size)].filter(Boolean).join(' · '))}</small>
                </div>
                <span class="ep-side">${esc(sideText)}</span>
                ${pct > 0 ? `<em style="width:${pct}%"></em>` : ''}
              </button>`;
            }).join('')}
          </div>
        </section>` : `<div class="state" style="padding:28px 12px">
          <strong>${t('video.none')}</strong>
          <p>${t('video.none.text')}</p>
        </div>`}
        ${nextEps.length ? `<section>
          <div class="section-head">
            <h2>${t('next.title')}</h2>
            <small>${t('next.count', { n: nextEps.length })}</small>
          </div>
          <div class="eps">
            ${nextEps.map((q, offset) => {
              const qIdx = ownEps.length + offset;
              const on = active && active.queue[active.index]?.itemMeta.id === q.itemMeta.id;
              return `<button class="ep ${on ? 'on' : ''}" data-play-idx="${qIdx}">
                <div class="ep-main">
                  <b>${esc(q.itemMeta.title)}</b>
                  <small>${esc([q.itemMeta.year || tide.t('classic'), badge(q.itemMeta), tide.t('next.queued')].join(' · '))}</small>
                </div>
                <span class="ep-side">${t(on ? 'play.on' : 'next.side')}</span>
              </button>`;
            }).join('')}
          </div>
        </section>` : ''}`;
    };

    page.redraw = draw;

    draw();
    if (autoPlay && item.episodes.length) {
      autoPlay = false;
      $('[data-play-main]', wrap)?.click();
    }
  };

  wrap.addEventListener('click', e => {
    if (e.target.closest('[data-toggle-synopsis]')) {
      expandedSynopsis = !expandedSynopsis;
      page.redraw();
      return;
    }
    if (e.target.closest('[data-toggle-save]')) {
      const nowSaved = Store.toggleSave(item);
      toast(tide.t(nowSaved ? 'save.added' : 'save.removed'));
      page.redraw();
      if (currentTab === 'history') Tabs.history.refresh($(`#tab-history`));
      return;
    }
    if (e.target.closest('[data-play-main]')) {
      let startIdx = 0;
      const last = Store.historyOf(item.id);
      if (active && active.queue[active.index]?.itemMeta.id === item.id) {
        startIdx = active.index;
      } else if (last?.episodeTitle) {
        const found = queue.findIndex(q => !q.isRelated && q.epTitle === last.episodeTitle);
        if (found >= 0) startIdx = found;
      }
      startPlayback(item, queue, startIdx);
      return;
    }
    const epBtn = e.target.closest('[data-play-idx]');
    if (epBtn) {
      startPlayback(item, queue, Number(epBtn.dataset.playIdx));
    }
  });

  try {
    await tide.cache.show(`detail:${id}`, () => Site.detail(id), (loaded, info) => {
      if (!page.isConnected) return;
      if (info.error) return toast(reason(info.error));
      const top = page.scrollTop;
      show(loaded);
      page.scrollTop = top;
    }, { fresh: 10 * 60e3 });
  } catch (err) {
    if (!page.isConnected) return;
    $('header.bar strong', page).textContent = tide.t('detail.failed');
    wrap.innerHTML = `<div class="state">
      <strong>${t('error.title')}</strong>
      <p>${esc(reason(err))}</p>
      <button class="btn primary" data-retry-detail>${t('retry')}</button>
    </div>`;
    $('[data-retry-detail]', wrap)?.addEventListener('click', () => {
      history.back();
      setTimeout(() => openDetail(id, autoPlay), 80);
    });
  }
}

document.addEventListener('click', e => {
  const urlBtn = e.target.closest('[data-url]');
  if (urlBtn) {
    // The page lies over the mini app: closing it leads back to this very place. A second tap while it opens is no failure.
    tide.openPage(urlBtn.dataset.url).catch(err => {
      if (!['limit', 'cancelled'].includes(err.code)) toast(tide.t('error.openURL'));
    });
    return;
  }
  const tabBtn = e.target.closest('#bar [data-tab]');
  if (tabBtn) return showTab(tabBtn.dataset.tab);

  const resumeBtn = e.target.closest('[data-resume]');
  if (resumeBtn) return openDetail(resumeBtn.dataset.resume, true);

  const openBtn = e.target.closest('[data-open]');
  if (openBtn) return openDetail(openBtn.dataset.open, false);

  const delHistBtn = e.target.closest('[data-del-hist]');
  if (delHistBtn) {
    Store.removeHistory(delHistBtn.dataset.delHist);
    Tabs.history.refresh($(`#tab-history`));
    Tabs.library.refresh($(`#tab-library`));
    toast(tide.t('history.deleted'));
    return;
  }

  if (e.target.closest('[data-clear-history]')) {
    ask(tide.t('history.clear.ask'), tide.t('history.clear')).then(isSure => {
      if (!isSure) return;
      Store.clearHistory();
      Tabs.history.refresh($(`#tab-history`));
      Tabs.library.refresh($(`#tab-library`));
      toast(tide.t('history.cleared'));
    });
    return;
  }

  if (e.target.closest('[data-back]')) return history.back();
});

document.documentElement.lang = tide.locale;
document.title = tide.t('name');
history.replaceState({ depth: 0 }, '');
showTab('library');
