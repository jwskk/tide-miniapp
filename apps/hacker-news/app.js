document.documentElement.lang = tide.locale;
const $ = (sel, root = document) => root.querySelector(sel);
const el = html => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c]);

const icon = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const icons = {
  stories: icon('M4 6h16M4 12h16M4 18h10'),
  saved: icon('M6 4h12v17l-6-4-6 4z'),
  back: icon('M15 5l-7 7 7 7'),
};

function ago(sec) {
  const min = Math.floor(Math.max(0, Date.now() / 1000 - sec) / 60);
  if (min < 1) return tide.t('ago.now');
  if (min < 60) return tide.t('ago.minutes', { n: min });
  if (min < 60 * 24) return tide.t('ago.hours', { n: Math.floor(min / 60) });
  return tide.t('ago.days', { n: Math.floor(min / 60 / 24) });
}

const Store = {
  saved() {
    try { return JSON.parse(localStorage.getItem('hn_saved') || '[]'); } catch { return []; }
  },
  writeSaved(list) {
    localStorage.setItem('hn_saved', JSON.stringify(list));
  },
  isSaved(id) {
    return this.saved().some(s => s.id === id);
  },
  toggle(story) {
    const list = this.saved();
    const exists = list.some(s => s.id === story.id);
    const next = exists
      ? list.filter(s => s.id !== story.id)
      : [{ id: story.id, title: story.title, by: story.by, score: story.score, time: story.time, url: story.url, host: story.host, descendants: story.descendants }, ...list];
    this.writeSaved(next);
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

function renderBlocks(blocks) {
  return blocks.map(b => {
    if (b.type === 'pre') return `<pre>${esc(b.text)}</pre>`;
    const inner = b.runs.map(r => {
      if (r.type === 'code') return `<code>${esc(r.text)}</code>`;
      if (r.type === 'link') return `<button class="ext-link" data-url="${esc(r.href)}">${esc(r.text)}</button>`;
      return esc(r.text);
    }).join('');
    return `<p>${inner}</p>`;
  }).join('');
}

function skeleton(n = 6) {
  return `<div class="stories">${Array.from({ length: n }, () =>
    '<div class="story ghost"><div class="story-main"><div class="line"></div><div class="line short"></div></div></div>'
  ).join('')}</div>`;
}

function storyHTML(s, rank) {
  return `<button class="story" data-story="${s.id}">
    ${rank ? `<span class="rank">${rank}</span>` : ''}
    <div class="story-main">
      <div class="story-title">${esc(s.title)}${s.host ? `<span class="story-host">(${esc(s.host)})</span>` : ''}</div>
      <div class="story-meta">
        <span>${esc(tide.t('points', { n: s.score }))}</span>
        <span>${esc(tide.t('by', { name: s.by }))}</span>
        <span>${ago(s.time)}</span>
        <span>${esc(tide.t('comments', { n: s.descendants }))}</span>
      </div>
    </div>
  </button>`;
}

const RESUME_REFRESH_MS = 3 * 60 * 1000;

let activeFeed = 'top';
let feedPage = 0;
let feedItems = [];
let feedMore = false;
let feedRun = 0;

function isVerificationError(err) {
  return err?.code === 'verification';
}

function isStoriesOnScreen(box) {
  return currentTab === 'stories' && $('#stack').children.length === 0 && box.classList.contains('on');
}

async function loadFeed(box, { append = false, fresh = false, quiet = false } = {}) {
  const body = $('.feed-body', box);
  const mine = ++feedRun;
  if (!append) {
    feedPage = 0;
    feedItems = [];
    if (!quiet) body.innerHTML = skeleton(7);
  } else {
    const moreBtn = $('[data-more]', body);
    if (moreBtn) { moreBtn.disabled = true; moreBtn.textContent = tide.t('loading'); }
  }

  try {
    if (append) {
      const { items, more } = await Site.feed(activeFeed, feedPage, 20, fresh);
      if (mine !== feedRun) return;
      feedItems = [...feedItems, ...items];
      feedMore = more;
      const scrollTop = box.scrollTop;
      body.innerHTML = `<div class="stories">${feedItems.map((s, i) => storyHTML(s, i + 1)).join('')}</div>
        ${feedMore ? `<div class="more-wrap"><button class="btn" data-more>${esc(tide.t('more'))}</button></div>` : ''}`;
      box.scrollTop = scrollTop;
      return;
    }

    let drewOnce = false;
    await tide.cache.show(
      `feed:${activeFeed}`,
      () => Site.feed(activeFeed, 0, 20, true),
      (res, info) => {
        if (mine !== feedRun) return;
        if ((drewOnce && !info.cached) || quiet || info.error) {
          if (!isStoriesOnScreen(box)) return;
        }
        if (info.error) {
          toast(isVerificationError(info.error) ? tide.t('verify.toast') : (info.error.message || tide.t('error.refresh')));
          return;
        }
        const scrollTop = box.scrollTop;
        feedItems = res.items || [];
        feedMore = Boolean(res.more);
        if (!feedItems.length) {
          body.innerHTML = `<div class="state"><strong>${esc(tide.t('empty.title'))}</strong><p>${esc(tide.t('empty.text'))}</p></div>`;
        } else {
          body.innerHTML = `<div class="stories">${feedItems.map((s, i) => storyHTML(s, i + 1)).join('')}</div>
            ${feedMore ? `<div class="more-wrap"><button class="btn" data-more>${esc(tide.t('more'))}</button></div>` : ''}`;
        }
        box.scrollTop = scrollTop;
        drewOnce = true;
      }
    );
  } catch (err) {
    if (mine !== feedRun) return;
    if (append) {
      toast(isVerificationError(err) ? tide.t('verify.toast') : (err.message || tide.t('error.more')));
      const moreBtn = $('[data-more]', body);
      if (moreBtn) { moreBtn.disabled = false; moreBtn.textContent = tide.t('more'); }
    } else if (isVerificationError(err)) {
      body.innerHTML = `<div class="state">
        <strong>${esc(tide.t('verify.title'))}</strong>
        <p>${esc(tide.t('verify.text'))}</p>
        <button class="btn primary" data-retry>${esc(tide.t('retry'))}</button>
      </div>`;
    } else {
      body.innerHTML = `<div class="state">
        <strong>${esc(tide.t('error.feed'))}</strong>
        <p>${esc(err.message || err)}</p>
        <button class="btn primary" data-retry>${esc(tide.t('retry'))}</button>
      </div>`;
    }
  }
}

const Tabs = {
  stories: {
    label: tide.t('tab.stories'),
    icon: icons.stories,
    render(box) {
      box.innerHTML = `<header class="big"><h1><span class="hn-mark">Y</span>Hacker News</h1></header>
        <div class="chips" role="tablist" aria-label="${esc(tide.t('feeds'))}">
          ${Site.feeds.map(f => `<button class="chip ${f.key === activeFeed ? 'on' : ''}" data-feed="${f.key}">${esc(tide.t(`feed.${f.key}`))}</button>`).join('')}
        </div>
        <div class="feed-body"></div>`;

      box.addEventListener('click', e => {
        const feedBtn = e.target.closest('[data-feed]');
        if (feedBtn) {
          activeFeed = feedBtn.dataset.feed;
          box.querySelectorAll('[data-feed]').forEach(b => b.classList.toggle('on', b.dataset.feed === activeFeed));
          loadFeed(box);
          return;
        }
        if (e.target.closest('[data-more]')) {
          feedPage += 1;
          loadFeed(box, { append: true });
          return;
        }
        if (e.target.closest('[data-retry]')) {
          loadFeed(box, { fresh: true });
        }
      });
      loadFeed(box);
    },
  },
  saved: {
    label: tide.t('tab.saved'),
    icon: icons.saved,
    render(box) { this.refresh(box); },
    refresh(box) {
      const items = Store.saved();
      box.innerHTML = `<header class="big"><h1>${esc(tide.t('saved.title'))}</h1></header>
        ${items.length
          ? `<div class="stories">${items.map(s => storyHTML(s, 0)).join('')}</div>`
          : `<div class="state"><strong>${esc(tide.t('saved.empty'))}</strong><p>${esc(tide.t('saved.hint'))}</p></div>`}`;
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
    `<button data-tab="${key}" class="${key === currentTab ? 'on' : ''}">${t.icon}<span>${esc(t.label)}</span></button>`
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
  while ($('#stack').children.length > depth) $('#stack').lastElementChild.remove();
  Tabs[currentTab]?.refresh?.($(`#tab-${currentTab}`));
});

async function openStory(id) {
  const page = el(`<div class="page push">
    <header class="bar">
      <button class="back" data-back aria-label="${esc(tide.t('back'))}">${icons.back}</button>
      <strong>${esc(tide.t('story'))}</strong>
    </header>
    <div class="detail-body"></div>
  </div>`);
  push(page);
  const body = $('.detail-body', page);
  const isOnScreen = () => page.isConnected && page === $('#stack').lastElementChild;
  let loadSeq = 0;

  body.addEventListener('click', e => {
    if (e.target.closest('[data-save]') && page._currentStory) {
      const nowSaved = Store.toggle(page._currentStory);
      toast(tide.t(nowSaved ? 'saved.added' : 'saved.removed'));
      const btn = $('[data-save]', body);
      if (btn) btn.textContent = tide.t(nowSaved ? 'saved' : 'save');
    }
  });

  function drawStory(story) {
    page._currentStory = story;
    $('header.bar strong', page).textContent = story.title;
    const saved = Store.isSaved(story.id);
    const existingComments = $('.comments', body)?.innerHTML || skeleton(3);
    const scrollTop = page.scrollTop;
    body.innerHTML = `<div class="detail-card">
        <h1>${esc(story.title)}</h1>
        <div class="detail-domain">${esc(story.host)}</div>
        <div class="detail-meta">${esc(tide.t('points', { n: story.score }))} · ${esc(tide.t('by', { name: story.by }))} · ${ago(story.time)} · ${esc(tide.t('comments', { n: story.descendants }))}</div>
        ${story.blocks.length ? `<div class="detail-text">${renderBlocks(story.blocks)}</div>` : ''}
        <div class="detail-acts">
          <button class="btn primary" data-url="${esc(story.url)}">${esc(tide.t('open'))}</button>
          <button class="btn" data-save>${esc(tide.t(saved ? 'saved' : 'save'))}</button>
        </div>
      </div>
      <div class="comments-head">${esc(tide.t('comments.title'))}</div>
      <div class="comments">${existingComments}</div>
      ${story.kids.length ? `<button class="btn all-comments" data-url="${esc(story.hnUrl)}">${esc(tide.t('comments.all'))}</button>` : ''}`;
    page.scrollTop = scrollTop;
  }

  async function load({ quiet = false } = {}) {
    const mySeq = ++loadSeq;
    if (!quiet) body.innerHTML = skeleton(4);
    try {
      const story = await tide.cache.show(
        `story:${id}`,
        () => Site.item(id, true),
        (item, info) => {
          if (!isOnScreen() || mySeq !== loadSeq) return;
          if (info.error) {
            toast(isVerificationError(info.error) ? tide.t('verify.toast') : (info.error.message || tide.t('error.refresh')));
            return;
          }
          drawStory(item);
        }
      );

      if (!isOnScreen() || mySeq !== loadSeq) return;
      const commentsEl = $('.comments', body);
      if (!commentsEl) return;
      if (!story.kids.length) {
        commentsEl.innerHTML = `<div class="state" style="padding:26px 12px"><p>${esc(tide.t('comments.none'))}</p></div>`;
        return;
      }
      const list = await Site.comments(story.kids, 35);
      if (!isOnScreen() || mySeq !== loadSeq) return;
      const scrollTop = page.scrollTop;
      commentsEl.innerHTML = list.length
        ? list.map(c => `<article class="comment ${c.depth ? 'nested' : ''}" style="--depth:${c.depth}">
            <div class="comment-head"><b>${esc(c.by)}</b><span>${ago(c.time)}</span></div>
            <div class="comment-body">${renderBlocks(c.blocks)}</div>
          </article>`).join('') + (list.length < story.descendants ? `<p class="comments-note">${esc(tide.t('comments.part', { n: list.length }))}</p>` : '')
        : `<div class="state" style="padding:26px 12px"><p>${esc(tide.t('comments.unavailable'))}</p></div>`;
      page.scrollTop = scrollTop;
    } catch (err) {
      if (!isOnScreen() || mySeq !== loadSeq) return;
      body.innerHTML = isVerificationError(err)
        ? `<div class="state">
            <strong>${esc(tide.t('verify.title'))}</strong>
            <p>${esc(tide.t('verify.text'))}</p>
            <button class="btn primary" data-retry-story>${esc(tide.t('retry'))}</button>
          </div>`
        : `<div class="state">
            <strong>${esc(tide.t('error.story'))}</strong>
            <p>${esc(err.message || err)}</p>
            <button class="btn primary" data-retry-story>${esc(tide.t('retry'))}</button>
          </div>`;
      $('[data-retry-story]', body).onclick = () => load();
    }
  }

  page.refresh = () => load({ quiet: true });
  load();
}

tide.app.onresume = ({ away }) => {
  if (away < RESUME_REFRESH_MS) return;
  if ($('#stack').children.length === 0) {
    if (currentTab === 'stories') loadFeed($('#tab-stories'), { quiet: true });
  } else {
    $('#stack').lastElementChild?.refresh?.();
  }
};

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
  const storyBtn = e.target.closest('[data-story]');
  if (storyBtn) return openStory(Number(storyBtn.dataset.story));
  if (e.target.closest('[data-back]')) return history.back();
});

history.replaceState({ depth: 0 }, '');
showTab('stories');
