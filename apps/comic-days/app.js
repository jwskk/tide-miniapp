const $ = (sel, root = document) => root.querySelector(sel);
const el = html => {
  const box = document.createElement('template');
  box.innerHTML = html.trim();
  return box.content.firstElementChild;
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const t = (key, values) => esc(tide.t(key, values)); // a text for HTML
const reason = err => err?.code === 'verification' ? tide.t('error.verify') : err?.message || tide.t('error.load');

const icon = (d, fill) => `<svg viewBox="0 0 24 24" ${fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"'}><path d="${d}"/></svg>`;
const star = 'M12 3.5l2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.8-5.4 2.8 1-6-4.3-4.2 6-.9z';
const icons = {
  home: icon('M5 5h14v15H5zM5 9.5h14M9 3v4M15 3v4'),
  rank: icon('M5 20v-7M12 20V5M19 20v-10'),
  search: icon('M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4'),
  shelf: icon('M5 4h4v16H5zM9 4h4v16H9zM14.5 5l3.7-1 3.3 15-3.7 1z'),
  back: icon('M15 5l-7 7 7 7'),
  close: icon('M6 6l12 12M18 6L6 18'),
  star: icon(star),
  starFill: icon(star, true),
  sort: icon('M8 5v14M8 19l-3-3M8 19l3-3M16 19V5M16 5l-3 3M16 5l3 3'),
  lock: icon('M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3'),
  list: icon('M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01'),
};

document.documentElement.lang = tide.locale;
// `load` and `error` of a picture do not bubble.
document.addEventListener('load', e => e.target.localName === 'img' && e.target.classList.add('ready'), true);
document.addEventListener('error', e => e.target.localName === 'img' && e.target.classList.add('broken'), true);

// ---- What the user keeps

const Store = {
  read(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  },
  write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* full: reading goes on without it */ }
  },
  saved: () => Store.read('saved', []),
  isSaved: id => Store.saved().some(item => item.id === id),
  toggleSaved(item) {
    const list = Store.saved(), rest = list.filter(one => one.id !== item.id);
    if (rest.length === list.length) rest.unshift(keep(item));
    Store.write('saved', rest);
    return rest.length > list.length;
  },
  history: () => Store.read('history', []),
  last: id => Store.history().find(item => item.id === id) || null,
  opened(item, chapter) {
    const old = Store.last(item.id);
    const read = [...(old?.read || []).filter(id => id !== chapter.id), chapter.id].slice(-2000);
    Store.write('history', [
      { ...keep(item), chapter: chapter.id, chapterTitle: chapter.title, read, at: Date.now() },
      ...Store.history().filter(one => one.id !== item.id),
    ].slice(0, 300));
  },
  forget: id => Store.write('history', Store.history().filter(item => item.id !== id)),
  clear: () => localStorage.removeItem('history'),
};
const keep = ({ id, title, author, cover, first }) => ({ id, title, author: author || '', cover, first });

// ---- Small pieces

let toastTimer;
function toast(message) {
  $('#toast').textContent = message;
  $('#toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('on'), 2600);
}

const cover = item => `<span class="cover"><i>${esc(item.title)}</i>${item.cover ? `<img loading="lazy" alt="" src="${esc(item.cover)}">` : ''}</span>`;
const card = item => `<button class="card" data-open="${esc(item.first)}">${cover(item)}<b>${esc(item.title)}</b><small>${esc(item.author || item.note)}</small></button>`;
const row = (item, { place, note } = {}) => `<button class="row" data-open="${esc(item.first)}">${place ? `<em class="${place < 4 ? 'top' : ''}">${place}</em>` : ''}${cover(item)}
  <span class="info"><b>${esc(item.title)}</b><small>${esc(note ?? [item.author, item.note].filter(Boolean).join(' · '))}</small>${item.free ? `<small class="free">${t('free.count', { n: item.free })}</small>` : ''}</span></button>`;
const state = (title, detail, action, name) => `<div class="state"><strong>${esc(title)}</strong>${detail ? `<p>${esc(detail)}</p>` : ''}${action ? `<button class="btn" data-act="${action}">${esc(name)}</button>` : ''}</div>`;
const failed = err => state(tide.t('error.title'), reason(err), 'retry', tide.t('retry'));
const ghosts = (kind, n) => `<div class="${kind === 'card' ? 'grid' : 'rows'}">${`<div class="ghost ${kind}"><span class="cover"></span><b></b><small></small></div>`.repeat(n)}</div>`;

/** Draws a long list piece by piece while the user scrolls. */
function fill(box, items, draw, kind) {
  const known = new Map(items.map(item => [item.first, item]));
  box.replaceChildren(el(`<div class="${kind === 'card' ? 'grid' : 'rows'}"></div>`));
  const list = box.firstElementChild, end = el('<div class="end"></div>');
  let drawn = 0;
  const more = () => {
    list.insertAdjacentHTML('beforeend', items.slice(drawn, drawn + 60).map((item, i) => draw(item, drawn + i)).join(''));
    drawn += 60;
    if (drawn >= items.length) { watch.disconnect(); end.remove(); }
  };
  const watch = new IntersectionObserver(seen => seen.some(one => one.isIntersecting) && more(), { root: box.closest('.page'), rootMargin: '600px' });
  box.append(end);
  more();
  if (drawn < items.length) watch.observe(end);
  list.addEventListener('click', event => {
    const item = known.get(event.target.closest('[data-open]')?.dataset.open);
    if (item) openSeries(item);
  });
}

function chips(box, items, current, choose) {
  box.innerHTML = items.map(([id, name]) => `<button class="chip${id === current ? ' on' : ''}" data-id="${esc(id)}">${esc(name)}</button>`).join('');
  box.onclick = event => {
    const chip = event.target.closest('.chip');
    if (!chip || chip.classList.contains('on')) return;
    $('.on', box)?.classList.remove('on');
    chip.classList.add('on');
    choose(chip.dataset.id);
  };
  $('.on', box)?.scrollIntoView({ inline: 'center', block: 'nearest' });
}

function ask(title, detail, actions) {
  const sheet = $('#sheet');
  return new Promise(resolve => {
    sheet.innerHTML = `<div class="panel" role="dialog"><h2>${esc(title)}</h2><p>${esc(detail)}</p>${actions.map(([id, name, kind]) => `<button class="btn ${kind || ''}" data-id="${id}">${esc(name)}</button>`).join('')}</div>`;
    sheet.hidden = false;
    sheet.onclick = event => {
      const id = event.target.closest('[data-id]')?.dataset.id;
      if (!id && event.target !== sheet) return;
      closeSheet();
      resolve(id || 'cancel');
    };
  });
}
function closeSheet() {
  $('#sheet').hidden = true;
  $('#sheet').onclick = null;
}

// ---- Tabs

const tabs = {};
let tab = '';
function makeTab(id, title) {
  tabs[id] = el(`<section class="page" id="tab-${id}"><header class="big"><h1>${esc(title)}</h1></header><div class="tools"></div><div class="body"></div></section>`);
  $('#tabs').append(tabs[id]);
  return tabs[id];
}
function show(id) {
  if (tab === id) return tabs[id].scrollTo({ top: 0, behavior: 'smooth' });
  tab = id;
  for (const [key, page] of Object.entries(tabs)) page.classList.toggle('on', key === id);
  for (const button of $('#bar').children) button.classList.toggle('on', button.dataset.tab === id);
  if (id === 'rank' && !rank.data) loadRank();
  if (id === 'shelf') drawShelf();
}

// Home: the series of a day, and short stories
const today = () => Site.DAYS[(new Date(Date.now() + 9 * 3600e3).getUTCDay() + 6) % 7]; // the day in Japan
const home = { day: today(), data: null, stories: null };

function drawHome() {
  const names = {
    monday: tide.t('day.monday'), tuesday: tide.t('day.tuesday'), wednesday: tide.t('day.wednesday'), thursday: tide.t('day.thursday'),
    friday: tide.t('day.friday'), saturday: tide.t('day.saturday'), sunday: tide.t('day.sunday'),
  };
  chips($('.tools', tabs.home), [...Site.DAYS.map(day => [day, names[day]]), ['oneshot', tide.t('oneshot')]], home.day, day => {
    home.day = day;
    tabs.home.scrollTop = 0;
    loadHome();
  });
}
async function loadHome() {
  const box = $('.body', tabs.home), day = home.day, isStory = day === 'oneshot', key = isStory ? 'stories' : 'data';
  const draw = () => fill(box, isStory ? home.stories : home.data[day], card, 'card');
  if (home[key]) draw(); else box.innerHTML = ghosts('card', 12);
  const isHere = () => (home.day === 'oneshot') === isStory;
  try {
    await tide.cache.show(isStory ? 'oneshots' : 'serials', isStory ? Site.oneshots : Site.serials, (data, info) => {
      const isNew = JSON.stringify(home[key]) !== JSON.stringify(data);
      home[key] = data;
      if (!isHere()) return;
      if (info.error) toast(reason(info.error));
      if (!isNew && home.day === day) return;
      const y = tabs.home.scrollTop;
      fill(box, isStory ? data : data[home.day], card, 'card');
      tabs.home.scrollTop = y;
    }, { fresh: 10 * 60e3 });
  } catch (err) {
    if (isHere() && !home[key]) box.innerHTML = failed(err);
  }
}
function drawResume() {
  const last = Store.history()[0];
  $('.resume', tabs.home)?.remove();
  if (!last) return;
  const button = el(`<button class="resume">${cover(last)}<span class="info"><small>${t('resume')}</small><b>${esc(last.title)}</b><small>${esc(last.chapterTitle)}</small></span></button>`);
  button.addEventListener('click', () => openSeries(last));
  $('.tools', tabs.home).before(button);
}

// Rankings
const rank = { list: 'ALL', data: null };
const listName = name => ({
  ALL: tide.t('rank.all'), ORIGINAL: tide.t('rank.original'), ONESHOT: tide.t('oneshot'),
  メディア化: tide.t('genre.media'), 恋愛: tide.t('genre.love'), ラブコメ: tide.t('genre.romcom'), 'コメディ・ギャグ': tide.t('genre.comedy'),
  サスペンス: tide.t('genre.suspense'), アクション: tide.t('genre.action'), '歴史・時代': tide.t('genre.history'), 日常: tide.t('genre.life'),
  ヒューマンドラマ: tide.t('genre.drama'), '異世界・転生': tide.t('genre.isekai'), '青春・スポーツ': tide.t('genre.sports'),
})[name] || name;

function drawRank() {
  const { lists, items } = rank.data;
  if (!lists.some(list => list.name === rank.list)) rank.list = 'ALL';
  const draw = () => fill($('.body', tabs.rank), lists.find(list => list.name === rank.list).ids.map(id => items[id]), (item, i) => row(item, { place: i + 1 }), 'row');
  chips($('.tools', tabs.rank), lists.map(list => [list.name, listName(list.name)]), rank.list, name => {
    rank.list = name;
    tabs.rank.scrollTop = 0;
    draw();
  });
  draw();
}
async function loadRank() {
  const box = $('.body', tabs.rank);
  if (!rank.data) box.innerHTML = ghosts('row', 8);
  try {
    // The site counts once a day, and the page is large.
    await tide.cache.show('rankings', Site.rankings, (data, info) => {
      if (info.error) return rank.data ? toast(reason(info.error)) : (rank.data = data, drawRank());
      const y = tabs.rank.scrollTop;
      rank.data = data;
      drawRank();
      tabs.rank.scrollTop = y;
    }, { fresh: 6 * 3600e3 });
  } catch (err) {
    box.innerHTML = failed(err);
  }
}

// Search
let searching = 0;
const searchHint = () => { $('.body', tabs.search).innerHTML = state(tide.t('search.title'), tide.t('search.hint')); };
function makeSearch() {
  const form = el(`<form class="find">${icons.search}<input type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" placeholder="${t('search.placeholder')}" aria-label="${t('tab.search')}"><button type="button" aria-label="${t('search.clear')}" hidden>${icons.close}</button></form>`);
  const input = $('input', form), clear = $('button', form);
  $('.tools', tabs.search).replaceWith(form);
  input.addEventListener('input', () => { clear.hidden = !input.value; });
  clear.addEventListener('click', () => {
    input.value = '';
    clear.hidden = true;
    searching++;
    searchHint();
    input.focus();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    input.blur();
    find(input.value.trim());
  });
  searchHint();
}
async function find(words) {
  if (!words) return;
  const turn = ++searching, box = $('.body', tabs.search);
  box.innerHTML = ghosts('row', 6);
  tabs.search.scrollTop = 0;
  try {
    const items = await Site.search(words);
    if (turn !== searching) return;
    if (items.length) fill(box, items, item => row(item), 'row');
    else box.innerHTML = state(tide.t('search.none', { words }), tide.t('search.hint'));
  } catch (err) {
    if (turn === searching) box.innerHTML = failed(err);
  }
}

// Shelf: favourites and history
let shelf = 'saved';
const ago = at => {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 864e5);
  if (days < 7) return new Intl.RelativeTimeFormat(tide.locale, { numeric: 'auto' }).format(-days, 'day');
  return new Date(at).toLocaleDateString(tide.locale);
};
function drawShelf() {
  chips($('.tools', tabs.shelf), [['saved', tide.t('saved')], ['history', tide.t('history')]], shelf, id => {
    shelf = id;
    tabs.shelf.scrollTop = 0;
    drawShelf();
  });
  const box = $('.body', tabs.shelf);
  if (shelf === 'saved') {
    const items = Store.saved();
    if (items.length) return fill(box, items, card, 'card');
    box.innerHTML = state(tide.t('saved.none'), tide.t('saved.hint'));
    return;
  }
  const items = Store.history();
  if (!items.length) {
    box.innerHTML = state(tide.t('history.none'), tide.t('history.hint'));
    return;
  }
  fill(box, items, item => `<div class="line">${row(item, { note: item.chapterTitle }).replace('</span></button>', `<small>${esc(ago(item.at))}</small></span></button>`)}<button class="drop" data-drop="${esc(item.id)}" aria-label="${t('history.drop')}">${icons.close}</button></div>`, 'row');
  box.prepend(el(`<div class="head"><small>${t('history.count', { n: items.length })}</small><button data-act="clear">${t('history.clear')}</button></div>`));
}

// ---- Pages over the tabs

const stack = []; // { el, closed? }
function push(page, closed) {
  const over = { el: page, closed };
  stack.push(over);
  $('#stack').append(page);
  history.pushState({ depth: stack.length }, '');
  page.getBoundingClientRect(); // so that it slides in
  page.classList.add('on');
}
addEventListener('popstate', event => {
  closeSheet();
  while (stack.length > (event.state?.depth || 0)) {
    const { el: page, closed } = stack.pop();
    if (page) {
      page.classList.remove('on');
      setTimeout(() => page.remove(), 320);
    }
    closed?.();
  }
  drawResume();
  if (!stack.length && tab === 'shelf') drawShelf();
});

// ---- A series

const isOpen = chapter => chapter.state === 'free' || chapter.state === 'open';
const badge = chapter => ({
  free: `<em class="free">${t('state.free')}</em>`,
  open: `<em class="free">${t('state.open')}</em>`,
  ticket: `<em>${icons.lock}${t('state.ticket')}</em>`,
  points: `<em>${icons.lock}${t('state.points', { n: chapter.price })}</em>`,
  closed: `<em>${icons.lock}${t('state.closed')}</em>`,
})[chapter.state];
const day = date => date ? new Date(date).toLocaleDateString(tide.locale, { timeZone: 'Asia/Tokyo' }) : '';

const freeFrom = chapter => !isOpen(chapter) && Date.parse(chapter.freeFrom) > Date.now() ? tide.t('free.from', { date: day(chapter.freeFrom) }) : '';

let series = null; // the one on screen
function openSeries(from) {
  if (stack.length) return; // a second quick tap
  const me = series = { item: { ...from }, chapters: [], around: null, count: 0, newest: true, onlyFree: false, isDone: false, turn: 0 };
  const page = me.page = el(`<section class="page push" id="series">
    <header class="top"><button class="back" data-act="back" aria-label="${t('back')}">${icons.back}</button><strong></strong></header>
    <div class="hero"></div><p class="about" hidden></p>
    <div class="acts"><button class="btn primary" data-act="read" disabled></button><button class="btn fav" data-act="save"></button></div>
    <div class="head"><small></small><button data-act="free" aria-pressed="false">${t('only.free')}</button><button data-act="sort"></button></div>
    <div class="body"></div>
    <button class="site" data-act="site">${t('site')}</button>
  </section>`);
  page.addEventListener('click', event => seriesTap(me, event));
  drawSeries(me);
  push(page, () => { if (series === me) series = null; });
  loadSeries(me);
}

function drawSeries(me) {
  const { page, item } = me;
  $('.top strong', page).textContent = item.title;
  const hero = $('.hero', page);
  // Not drawn again when only words change, so that the picture does not blink.
  if (hero.dataset.cover !== item.cover) {
    hero.dataset.cover = item.cover || '';
    hero.innerHTML = `${cover(item)}<div><h1></h1><p></p></div>`;
  }
  $('h1', hero).textContent = item.title;
  $('div p', hero).textContent = item.author || '';
  const about = $('.about', page);
  about.hidden = !item.about;
  about.textContent = item.about || '';
  drawActs(me);
}
function drawActs(me) {
  const { page, item } = me, last = Store.last(item.id), isSaved = Store.isSaved(item.id);
  const read = $('[data-act=read]', page), save = $('[data-act=save]', page);
  read.textContent = last ? tide.t('read.on', { title: last.chapterTitle }) : tide.t('read.first');
  read.disabled = !item.id;
  save.innerHTML = isSaved ? icons.starFill : icons.star;
  save.classList.toggle('on', isSaved);
  save.disabled = !item.id;
  save.setAttribute('aria-label', isSaved ? tide.t('unsave') : tide.t('save'));
  $('[data-act=sort]', page).innerHTML = `${icons.sort}${t(me.newest ? 'sort.new' : 'sort.old')}`;
  $('[data-act=free]', page).setAttribute('aria-pressed', me.onlyFree);
  $('.head small', page).textContent = me.count ? tide.t('chapters', { n: me.count }) : '';
}

async function loadSeries(me) {
  const about = tide.cache.show(`series:${me.item.first}`, () => Site.series(me.item.first), info => {
    // The square cover of the list stays: it has the logo.
    me.item = { ...me.item, ...info, cover: me.item.cover || info.cover, author: info.author || me.item.author };
    if (series === me) drawSeries(me);
  }, { fresh: 864e5 });
  try {
    if (!me.item.id) await about; else about.catch(() => {});
    await loadChapters(me);
  } catch (err) {
    if (series === me) $('.body', me.page).innerHTML = failed(err);
  }
}

/** Starts the list again, or adds the next page of it. */
async function loadChapters(me, { more = false } = {}) {
  const turn = more ? me.turn : ++me.turn, { id } = me.item;
  const isHere = () => series === me && me.turn === turn;
  if (!more) {
    me.chapters = [];
    me.isDone = false;
    const saved = me.newest && !me.onlyFree && await tide.cache.get(`chapters:${id}`);
    if (!isHere()) return;
    if (saved) {
      me.count = saved.value.count;
      me.chapters = saved.value.list;
      drawChapters(me);
      me.chapters = [];
    } else $('.body', me.page).innerHTML = `<div class="rows">${'<div class="ghost chapter"><b></b><small></small></div>'.repeat(8)}</div>`;
  }
  // With the filter, a page may hold nothing to show: then all is needed.
  const [list, info] = await Promise.all([
    me.onlyFree ? Site.allChapters(id, me.newest) : Site.chapters(id, { newest: me.newest, offset: me.chapters.length }),
    more || me.onlyFree ? null : Site.position(id).catch(() => null),
  ]);
  if (!isHere()) return;
  const known = new Set(me.chapters.map(one => one.id));
  me.chapters.push(...list.filter(one => !known.has(one.id)));
  me.isDone = me.onlyFree || list.length < Site.PAGE;
  me.count = me.isDone ? me.chapters.length : info?.count || me.count;
  if (!more && me.newest && !me.onlyFree) tide.cache.set(`chapters:${id}`, { count: me.count, list }).catch(() => {});
  drawChapters(me);
}

function drawChapters(me) {
  const box = $('.body', me.page), last = Store.last(me.item.id), read = new Set(last?.read);
  const list = me.onlyFree ? me.chapters.filter(isOpen) : me.chapters;
  drawActs(me);
  if (!list.length) {
    box.innerHTML = state(tide.t(me.onlyFree ? 'chapters.nofree' : 'chapters.none'), '');
    return;
  }
  const y = me.page.scrollTop;
  box.innerHTML = `<div class="rows">${list.map(one => `<button class="chapter${read.has(one.id) ? ' read' : ''}${one.id === last?.chapter ? ' now' : ''}" data-chapter="${esc(one.id)}"><span><b>${esc(one.title)}</b><small>${esc([day(one.date), freeFrom(one)].filter(Boolean).join(' · '))}</small></span>${badge(one)}</button>`).join('')}</div>`;
  me.page.scrollTop = y;
  if (me.isDone || !me.chapters.length) return;
  const end = el('<div class="end"><div class="spin"></div></div>');
  box.append(end);
  new IntersectionObserver((seen, watch) => {
    if (!seen.some(one => one.isIntersecting)) return;
    watch.disconnect();
    nextChapters(me, end);
  }, { root: me.page, rootMargin: '500px' }).observe(end);
}
async function nextChapters(me, end) {
  try {
    await loadChapters(me, { more: true });
  } catch (err) {
    end.innerHTML = `<button class="btn">${t('retry')}</button>`;
    end.firstElementChild.onclick = () => { end.innerHTML = '<div class="spin"></div>'; nextChapters(me, end); };
    toast(reason(err));
  }
}

function seriesTap(me, event) {
  const id = event.target.closest('[data-chapter]')?.dataset.chapter;
  if (id) return openChapter(me, me.chapters.find(one => one.id === id) || { id, title: $('b', event.target.closest('[data-chapter]')).textContent, state: 'unknown' });
  if (event.target.closest('.about')) return event.target.classList.toggle('all');
  switch (event.target.closest('[data-act]')?.dataset.act) {
    case 'back': return history.back();
    case 'read': {
      const last = Store.last(me.item.id), wanted = last?.chapter || me.item.first;
      return openChapter(me, me.chapters.find(one => one.id === wanted) || { id: wanted, title: last?.chapterTitle || '', state: 'unknown' });
    }
    case 'save': {
      const isSaved = Store.toggleSaved(me.item);
      toast(tide.t(isSaved ? 'saved.done' : 'saved.undone'));
      return drawActs(me);
    }
    case 'sort': me.newest = !me.newest; return reload(me);
    case 'free': me.onlyFree = !me.onlyFree; return reload(me);
    case 'retry': return me.item.id ? reload(me) : loadSeries(me);
    case 'site': return openSite(Site.episodeURL(me.item.first), () => reload(me));
  }
}
function reload(me) {
  drawActs(me);
  loadChapters(me).catch(err => { if (series === me) $('.body', me.page).innerHTML = failed(err); });
}

// ---- Reading

/** The site as in the browser, with the user's login. Has to come first in the handler of a tap. */
function openSite(url, closed) {
  return tide.openPage(url).then(closed, err => { if (err.code !== 'limit' && err.code !== 'cancelled') toast(reason(err)); });
}

let reader = null; // { me, chapter, view, near, turn }

function openChapter(me, chapter) {
  if (reader) return;
  // Of one that is not in the loaded part of the list, the page itself tells how it is.
  if (isOpen(chapter) || chapter.state === 'unknown') startReader(me, chapter); else unlock(me, chapter);
}

/** A locked chapter: says what it takes, and leads to the site, where the user logs in and pays. */
async function unlock(me, chapter) {
  const detail = chapter.state === 'ticket' ? tide.t('locked.ticket', { hours: chapter.hours || 72 })
    : chapter.state === 'points' ? tide.t('locked.points', { n: chapter.price }) : tide.t('locked.closed');
  const answer = await ask(chapter.title, [freeFrom(chapter), detail].filter(Boolean).join('\n'), [
    ['site', tide.t('locked.site'), 'primary'], ['read', tide.t('locked.read')], ['cancel', tide.t('cancel')],
  ]);
  const start = one => reader ? goTo(one) : startReader(me, one);
  if (answer === 'read') return start(chapter);
  if (answer !== 'site') return;
  await openSite(Site.episodeURL(chapter.id), async () => {
    if (series !== me) return;
    try {
      const { self } = await locate(me, chapter.id, true);
      if (series !== me) return;
      if (isOpen(self)) start(self); else toast(tide.t('locked.still'));
    } catch (err) {
      toast(reason(err));
    }
    if (series === me) reload(me);
  });
}

const stage = $('#stage');
const setTheme = color => {
  $('meta[name=theme-color]')?.remove();
  if (color) document.head.append(el(`<meta name="theme-color" content="${color}">`));
};
async function startReader(me, chapter) {
  reader = { me, chapter: null, view: null, near: null, turn: 0 };
  $('#reader').hidden = false;
  setTheme(Site.viewer.background);
  history.pushState({ depth: stack.length + 1 }, '');
  stack.push({ closed: stopReader });
  await goTo(chapter);
}
function stopReader() {
  const { me, view } = reader;
  view?.close();
  reader = null;
  $('#reader').hidden = true;
  stage.style.visibility = '';
  setTheme('');
  if (series === me && me.chapters.length) drawChapters(me);
}

/** Shows a chapter in the reader that is open. */
async function goTo(chapter) {
  const now = reader, url = Site.episodeURL(chapter.id);
  enter(chapter);
  stage.classList.add('wait');
  $('#r-wait').textContent = '';
  try {
    if (now.view) return await now.view.load(url);
    const view = await tide.embed(url, { into: '#stage', ...Site.viewer });
    if (reader !== now) return view.close();
    now.view = view;
    view.onchange = ({ state, url }) => {
      if (reader !== now) return;
      stage.classList.toggle('wait', state === 'loading');
      // Before version 8 the address may still be that of the page before while one loads.
      if (state !== 'loading') follow(Site.episodeId(url));
      note();
    };
    stage.classList.toggle('wait', view.state === 'loading');
  } catch (err) {
    if (reader !== now) return;
    stage.classList.remove('wait');
    $('#r-wait').textContent = reason(err);
  }
}

/** Into the history, once the comic is there: a chapter that turned out to be locked was not read. */
function note() {
  const { me, chapter, view } = reader;
  if (view?.state === 'ready' && chapter.title) Store.opened(me.item, chapter);
}
/** The chapter that is on screen: its title and its neighbours. */
async function enter(chapter) {
  const now = reader, turn = ++now.turn;
  now.near = nearby(now.me, chapter.id);
  now.chapter = now.near?.self || chapter;
  drawReader();
  if (now.near) return;
  try {
    const near = await locate(now.me, chapter.id);
    if (reader !== now || now.turn !== turn) return;
    now.near = near;
    now.chapter = near.self;
    note();
    drawReader();
  } catch { /* the page itself still turns, only the buttons stay off */ }
}
/** A chapter with the ones before and after it. Nothing if this part of the list does not tell them. */
function inPart({ list, isStart, isEnd }, id) {
  const at = list.findIndex(one => one.id === id);
  if (at < 0 || (at === 0 && !isStart) || (at === list.length - 1 && !isEnd)) return null;
  return { prev: list[at - 1] || null, self: list[at], next: list[at + 1] || null };
}
function nearby(me, id) {
  const { chapters, newest, isDone, around } = me;
  const shown = newest ? { list: [...chapters].reverse(), isStart: isDone, isEnd: true } : { list: chapters, isStart: true, isEnd: isDone };
  return inPart(shown, id) || (around && inPart(around, id));
}
async function locate(me, id, isFresh) {
  const known = !isFresh && nearby(me, id);
  if (known) return known;
  const part = await Site.around(me.item.id, id), near = inPart(part, id);
  if (!near) throw new Error(tide.t('error.changed'));
  me.around = part;
  return near;
}
/** The user went to another chapter with a link of the site. */
function follow(id) {
  if (!id || !reader || id === reader.chapter.id) return;
  enter(reader.me.chapters.find(one => one.id === id) || { id, title: '', state: 'unknown' });
}
function drawReader() {
  const { me, chapter, near } = reader;
  $('#r-series').textContent = me.item.title;
  $('#r-title').textContent = chapter.title;
  for (const [button, one] of [[$('#r-prev'), near?.prev], [$('#r-next'), near?.next]]) {
    button.disabled = !one;
    button.classList.toggle('locked', Boolean(one && !isOpen(one)));
  }
}
async function turnTo(chapter) {
  if (!chapter || !reader) return;
  if (isOpen(chapter)) return goTo(chapter);
  // Nothing can lie over the comic, so it steps aside for the question.
  stage.style.visibility = 'hidden';
  await unlock(reader.me, chapter);
  stage.style.visibility = '';
}

// In Tide up to 1.17.0 (78) the comic keeps the whole mini app as wide as it was when the phone is turned upright.
// So it steps aside until the new width is there. That is there for a moment before it goes wrong, hence at least 300 ms.
addEventListener('orientationchange', async () => {
  if (!reader || !screen.orientation?.type.startsWith('portrait')) return;
  stage.classList.add('aside');
  for (let i = 0; i < 40 && (i < 6 || innerWidth > screen.width); i++) await new Promise(done => setTimeout(done, 50));
  stage.classList.remove('aside');
});

$('#r-back').innerHTML = icons.back;
$('#r-back').setAttribute('aria-label', tide.t('back'));
$('#r-prev').innerHTML = `${icons.lock}<span>${t('prev')}</span>`;
$('#r-next').innerHTML = `<span>${t('next')}</span>${icons.lock}`;
$('#r-list').innerHTML = `${icons.list}<span>${t('list')}</span>`;
$('#r-back').addEventListener('click', () => history.back());
$('#r-list').addEventListener('click', () => history.back());
$('#r-prev').addEventListener('click', () => turnTo(reader?.near?.prev));
$('#r-next').addEventListener('click', () => turnTo(reader?.near?.next));

// ---- Start

makeTab('home', tide.t('tab.home'));
makeTab('rank', tide.t('tab.rank'));
makeTab('search', tide.t('tab.search'));
makeTab('shelf', tide.t('tab.shelf'));
for (const [id, name] of [['home', tide.t('tab.home')], ['rank', tide.t('tab.rank')], ['search', tide.t('tab.search')], ['shelf', tide.t('tab.shelf')]]) {
  const button = el(`<button data-tab="${id}">${icons[id]}<span>${esc(name)}</span></button>`);
  button.addEventListener('click', () => show(id));
  $('#bar').append(button);
}
for (const id of ['home', 'rank', 'search']) {
  $('.body', tabs[id]).addEventListener('click', event => {
    if (event.target.closest('[data-act=retry]')) ({ home: loadHome, rank: loadRank, search: () => find($('input', tabs.search).value.trim()) })[id]();
  });
}
$('.body', tabs.shelf).addEventListener('click', async event => {
  const id = event.target.closest('[data-drop]')?.dataset.drop;
  if (id) Store.forget(id);
  else if (event.target.closest('[data-act=clear]')) {
    if (await ask(tide.t('history.clear'), tide.t('history.clear.ask'), [['yes', tide.t('history.clear.yes'), 'danger'], ['cancel', tide.t('cancel')]]) !== 'yes') return;
    Store.clear();
  } else return;
  drawShelf();
  drawResume();
});
if (history.state?.depth) history.replaceState(null, '');
makeSearch();
drawHome();
drawResume();
show('home');
loadHome();

tide.app.onresume = ({ away }) => {
  if (away > 10 * 60e3 && !stack.length && tab === 'home') loadHome();
};
