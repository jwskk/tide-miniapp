// The tabs, the account, channels and playlists.

let account = Store.read('account', ''); // a mark of the account that is logged in, empty for a guest

function openItem(item) {
  if (item.type === 'channel') return openChannel(item);
  if (item.type === 'list') return openList(item);
  if (item.type === 'mix') return item.videoId ? openWatch({ type: 'video', id: item.videoId, title: '' }, item.id) : openList(item);
  openWatch(item);
}
document.addEventListener('click', event => {
  const target = event.target;
  const key = target.closest('[data-open]')?.dataset.open;
  if (key) {
    const list = target.closest('[data-list]')?.dataset.list, item = known.get(key);
    return list && (item.type === 'video' || item.type === 'short') ? openWatch(item, list) : openItem(item);
  }
  const action = target.closest('[data-act]')?.dataset.act;
  if (action === 'back') history.back();
  if (action === 'retry') target.closest('.body')?.retry?.();
  if (action === 'login' && !target.closest('.watch')) login();
});

// ---- The account

const loginState = () => state(tide.t('login.need'), tide.t('login.need.hint'), 'login', tide.t('login'));

/** Asks YouTube who is logged in. What `tide.login` says is not enough for that. */
async function checkAccount() {
  const { account: found, feed } = await Site.home();
  if (feed) tide.cache.set(`acct:${found}:home`, { account: found, feed }).catch(() => {});
  setAccount(found);
  return found;
}
function setAccount(found) {
  if (found === account) return;
  account = found;
  Store.write('account', found);
  home.part = found ? 'for' : Store.read('category', 'music');
  subsOf = null;
  drawHome();
  if (tab === 'subs') loadSubs();
  if (tab === 'me') drawMe();
}
let isAsking = false;
async function login(done) {
  if (isAsking) return;
  isAsking = true;
  try {
    const isClosed = await tide.login(Site.login.url, { until: Site.login.until });
    const found = await checkAccount();
    if (found || isClosed) toast(tide.t(found ? 'login.done' : 'login.not'));
    if (found) done?.();
  } catch (err) {
    if (err.code !== 'cancelled') toast(reason(err));
  } finally {
    isAsking = false;
  }
}
/** A list of the account. Whoever is logged in now may not be the one from before: then nothing of theirs is mixed up. */
const ofAccount = load => async () => {
  const who = account;
  let value;
  try { value = await load(); } catch (err) {
    if (err.code === 'login') setTimeout(() => setAccount('')); // logged out meanwhile
    throw err;
  }
  if (value.account !== who) {
    if (value.feed) tide.cache.set(`acct:${value.account}:home`, value).catch(() => {});
    setTimeout(() => setAccount(value.account));
    throw Object.assign(new Error('account'), { code: 'account' });
  }
  return value;
};

// ---- Tabs

const tabs = {};
let tab = '';
function makeTab(id, title) {
  tabs[id] = el(`<section class="page" id="tab-${id}"><header class="big"><h1>${esc(title)}</h1></header><div class="tools"></div><div class="body"></div></section>`);
  $('#tabs').append(tabs[id]);
  const button = el(`<button data-tab="${id}">${icons[id]}<span>${esc(title)}</span></button>`);
  button.addEventListener('click', () => show(id));
  $('#bar').append(button);
}
function show(id) {
  if (tab === id) return tabs[id].scrollTo({ top: 0, behavior: 'smooth' });
  tab = id;
  for (const [key, page] of Object.entries(tabs)) page.classList.toggle('on', key === id);
  for (const button of $('#bar').children) {
    button.classList.toggle('on', button.dataset.tab === id);
    button.toggleAttribute('aria-current', button.dataset.tab === id);
  }
  shown();
}
/** The tab on screen is seen again, also after a page over it has closed. */
function shown() {
  if (tab === 'subs' && subsOf !== account) loadSubs();
  if (tab === 'me' && (me.part === 'seen' || me.part === 'saved' || !$('.body', tabs.me).childElementCount)) drawMe();
}

// Home: what YouTube recommends to the account, and its categories, which are there for everybody
const home = { part: account ? 'for' : Store.read('category', 'music') };
const categoryName = id => ({
  for: tide.t('category.for'), music: tide.t('category.music'), gaming: tide.t('category.gaming'), news: tide.t('category.news'), sports: tide.t('category.sports'),
  live: tide.t('category.live'), learning: tide.t('category.learning'), podcasts: tide.t('category.podcasts'), movies: tide.t('category.movies'),
})[id];

function drawHome() {
  const page = tabs.home, parts = [...(account ? ['for'] : []), ...Site.CATEGORIES];
  chips($('.tools', page), parts.map(id => [id, categoryName(id)]), home.part, id => {
    home.part = id;
    if (id !== 'for') Store.write('category', id);
    page.scrollTop = 0;
    loadHome();
  });
  $('.guest', page)?.remove();
  if (!account) $('.body', page).before(el(`<div class="guest"><p>${t('login.why')}</p><button class="btn" data-act="login">${t('login')}</button></div>`));
  loadHome();
}
function loadHome(isQuiet = false) {
  const box = $('.body', tabs.home), id = home.part;
  if (id !== 'for') {
    $('.filters', tabs.home)?.remove();
    return present(box, `category:${id}:${tide.locale}`, () => Site.category(id, categoryName(id)), feed => drawFeed(box, feed, { style: 'big' }), { ghost: 'big', fresh: isQuiet ? 0 : 10 * 60e3, isQuiet });
  }
  return present(box, `acct:${account}:home`, ofAccount(Site.home), ({ feed }) => {
    drawFilters(feed);
    drawFor(feed);
  }, { ghost: 'big', fresh: isQuiet ? 0 : 60e3, isQuiet });
}
const drawFor = feed => drawFeed($('.body', tabs.home), feed, { style: 'big', site: Site.feedURL(''), empty: state(tide.t('for.none'), tide.t('for.none.hint')) });
/** The filters YouTube puts over the recommendations. */
function drawFilters(feed) {
  $('.filters', tabs.home)?.remove();
  if (feed.chips.length < 2) return;
  const row = el('<div class="filters"></div>'), box = $('.body', tabs.home), first = feed.chips.findIndex(chip => chip.on);
  $('.body', tabs.home).before(row);
  chips(row, feed.chips.map((chip, i) => [String(i), chip.title]), String(Math.max(first, 0)), async i => {
    const chip = feed.chips[i], turn = ++box.turn;
    tabs.home.scrollTop = 0;
    if (!chip.token) return drawFor(feed);
    box.innerHTML = ghosts('big');
    const load = async () => {
      let found = null;
      try { found = await Site.more('browse', chip.token); } catch (err) { if (err.code) throw err; }
      // The site may keep its filters to its own pages; then a search for the same words finds something close.
      if (found?.sections.length) return [found, { style: 'big', site: Site.feedURL('') }];
      const { sections, next } = await Site.search(chip.title, 'video');
      return [{ sections: sections.map((part, at) => at ? part : { ...part, title: tide.t('category.found', { name: chip.title }) }), next }, { style: 'big', kind: 'search' }];
    };
    box.retry = async () => {
      try {
        const [found, how] = await load();
        if (box.turn === turn) drawFeed(box, found, how);
      } catch (err) {
        if (box.turn === turn) box.innerHTML = failed(err);
      }
    };
    box.retry();
  });
}

// Subscriptions
let subsOf = null; // the account whose list is on screen
function loadSubs() {
  const box = $('.body', tabs.subs);
  subsOf = account;
  if (!account) {
    box.turn = (box.turn || 0) + 1;
    box.innerHTML = state(tide.t('subs.login'), tide.t('login.need.hint'), 'login', tide.t('login'));
    return;
  }
  present(box, `acct:${account}:subs`, ofAccount(() => Site.feed('subs')), feed => drawFeed(box, feed, { style: 'big', site: Site.feedURL('subs'), empty: state(tide.t('subs.none'), tide.t('subs.none.hint')) }), { ghost: 'big', fresh: 60e3 });
}

// Search
const find = { words: '', filter: 'all', turn: 0 };
function makeSearch() {
  const page = tabs.search, box = $('.body', page);
  const form = el(`<form class="find">${icons.search}<input type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="off" placeholder="${t('search.placeholder')}" aria-label="${t('tab.search')}"><button type="button" aria-label="${t('search.clear')}" hidden>${icons.close}</button></form>`);
  const input = $('input', form), clear = $('button', form), tools = $('.tools', page);
  tools.before(form);
  tools.hidden = true;
  let timer;
  const suggest = async () => {
    const words = input.value.trim(), turn = ++find.turn;
    box.turn = (box.turn || 0) + 1;
    tools.hidden = true;
    if (!words) return drawRecent();
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const list = await Site.suggest(words).catch(() => []);
      if (turn !== find.turn) return;
      box.innerHTML = `<div class="words">${[...new Set([words, ...list])].map(one => `<button data-words="${esc(one)}">${icons.search}<span>${esc(one)}</span></button>`).join('')}</div>`;
      page.scrollTop = 0;
    }, 160);
  };
  input.addEventListener('input', () => {
    clear.hidden = !input.value;
    suggest();
  });
  clear.addEventListener('click', () => {
    input.value = '';
    clear.hidden = true;
    suggest();
    input.focus();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    search(input.value.trim());
  });
  box.addEventListener('click', async event => {
    const words = event.target.closest('[data-words]')?.dataset.words, gone = event.target.closest('[data-forget]')?.dataset.forget;
    if (gone !== undefined) {
      Store.write('words', Store.list('words').filter(one => one !== gone));
      return drawRecent();
    }
    if (words) return search(words);
    if (event.target.closest('[data-act=clear]') && await ask(tide.t('words.clear.ask'), tide.t('words.clear.hint'), [['yes', tide.t('clear.yes'), 'danger'], ['cancel', tide.t('cancel')]]) === 'yes') {
      Store.clear('words');
      drawRecent();
    }
  });
  drawRecent();
}
function drawRecent() {
  const words = Store.list('words');
  $('.body', tabs.search).innerHTML = words.length
    ? `<div class="head"><small>${t('words')}</small><button data-act="clear">${t('clear')}</button></div><div class="words">${words.map(one => `<div><button data-words="${esc(one)}">${icons.clock}<span>${esc(one)}</span></button><button class="drop" data-forget="${esc(one)}" aria-label="${t('drop')}">${icons.close}</button></div>`).join('')}</div>`
    : state(tide.t('search.title'), tide.t('search.hint'));
}
function search(words) {
  if (!words) return;
  const page = tabs.search, box = $('.body', page), input = $('input', page), tools = $('.tools', page);
  find.turn++;
  find.words = input.value = words;
  $('.find button', page).hidden = false;
  input.blur();
  Store.write('words', [words, ...Store.list('words').filter(one => one !== words)].slice(0, 20));
  const load = () => {
    page.scrollTop = 0;
    present(box, `search:${find.filter}:${words.slice(0, 120)}:${tide.locale}`, () => Site.search(words, find.filter), feed => drawFeed(box, feed, { kind: 'search', empty: state(tide.t('search.none', { words }), tide.t('search.none.hint')) }), { fresh: 5 * 60e3 });
  };
  tools.hidden = false;
  const names = { all: tide.t('filter.all'), video: tide.t('filter.video'), live: tide.t('filter.live'), channel: tide.t('filter.channel'), list: tide.t('filter.list') };
  chips(tools, Site.FILTERS.map(id => [id, names[id]]), find.filter, id => {
    find.filter = id;
    load();
  });
  load();
}

// Mine: what this mini app keeps on the phone, and what YouTube keeps for the account
const me = { part: 'seen' };
function drawMe() {
  const page = tabs.me, box = $('.body', page);
  chips($('.tools', page), [['seen', tide.t('seen')], ['saved', tide.t('saved')], ['history', tide.t('history')], ['later', tide.t('later')], ['liked', tide.t('liked')]], me.part, id => {
    me.part = id;
    page.scrollTop = 0;
    drawMe();
  });
  box.turn = (box.turn || 0) + 1;
  if (me.part !== 'seen' && me.part !== 'saved') {
    const id = me.part;
    if (!account) return void (box.innerHTML = loginState());
    return present(box, `acct:${account}:${id}`, ofAccount(() => Site.feed(id)), feed => drawFeed(box, feed, { site: Site.feedURL(id), empty: state(tide.t('empty.title'), tide.t('empty.account')) }));
  }
  const isSeen = me.part === 'seen', items = Store.list(me.part);
  if (!items.length) return void (box.innerHTML = isSeen ? state(tide.t('seen.none'), tide.t('seen.hint')) : state(tide.t('saved.none'), tide.t('saved.hint')));
  let drawn = 0;
  box.innerHTML = `<div class="head"><small>${t('count', { n: items.length })}</small><button data-act="clear">${t('clear')}</button></div><div class="rows"></div><div class="end"></div>`;
  const list = $('.rows', box), end = $('.end', box);
  const more = () => {
    list.insertAdjacentHTML('beforeend', items.slice(drawn, drawn += 50).map(item => `<div class="line">${views.row({ ...item, thumb: `https://i.ytimg.com/vi/${item.id}/mqdefault.jpg`, meta: ago(item.at) })}<button class="drop" data-drop="${esc(item.id)}" aria-label="${t('drop')}">${icons.close}</button></div>`).join(''));
    if (drawn >= items.length) { watch.disconnect(); end.remove(); }
  };
  const watch = new IntersectionObserver(seen => seen.some(one => one.isIntersecting) && more(), { root: page, rootMargin: '600px' });
  watch.observe(end);
  more();
}
function makeMe() {
  $('.body', tabs.me).addEventListener('click', async event => {
    const id = event.target.closest('[data-drop]')?.dataset.drop, y = tabs.me.scrollTop;
    if (id) Store.drop(me.part, id);
    else if (event.target.closest('[data-act=clear]')) {
      const isSeen = me.part === 'seen';
      if (await ask(tide.t(isSeen ? 'seen.clear.ask' : 'saved.clear.ask'), tide.t(isSeen ? 'seen.clear.hint' : 'saved.clear.hint'), [['yes', tide.t('clear.yes'), 'danger'], ['cancel', tide.t('cancel')]]) !== 'yes') return;
      Store.clear(me.part);
    } else return;
    drawMe();
    tabs.me.scrollTop = y;
  });
}

// ---- A channel

function openChannel(from) {
  const page = el(`<section class="page push" id="channel">${pageHead(from.title)}
    <div class="hero">${face(from.thumb, from.title)}<div><h1>${esc(from.title)}</h1><p></p></div></div><p class="clamp" hidden></p>
    <div class="acts"><button class="btn" data-go>${icons.out}${t('channel.site')}</button></div><div class="tools"></div><div class="body"></div></section>`);
  if (!push({ el: page })) return;
  const box = $('.body', page), tools = $('.tools', page);
  $('[data-go]', page).addEventListener('click', async () => { if (await openSite(Site.channelURL(from.id))) checkAccount(); });
  $('.clamp', page).addEventListener('click', event => event.currentTarget.classList.toggle('all'));
  const load = params => {
    page.scrollTop = Math.min(page.scrollTop, tools.offsetTop);
    present(box, `channel:${from.id}:${params || ''}:${tide.locale}`, () => Site.channel(from.id, params), info => {
      const on = info.tabs.find(one => one.on);
      if (!page.dataset.done) {
        page.dataset.done = 'yes';
        $('.top strong', page).textContent = info.title;
        $('.hero', page).innerHTML = `${face(info.thumb, info.title)}<div><h1>${esc(info.title)}</h1><p>${esc(info.meta.join(' · '))}</p></div>`;
        $('.clamp', page).textContent = info.about;
        $('.clamp', page).hidden = !info.about;
        chips(tools, info.tabs.map(one => [one.params, one.title]), on?.params, load);
      }
      drawFeed(box, info, { style: on?.kind === 'shorts' ? 'shorts' : on?.kind === 'featured' ? 'big' : 'row', empty: state(tide.t('empty.title'), '') });
    }, { fresh: 5 * 60e3 });
  };
  load();
}

// ---- A playlist

function openList(from) {
  const page = el(`<section class="page push" id="list">${pageHead(from.title)}
    <div class="hero wide"><div><h1>${esc(from.title)}</h1><p>${esc([from.meta, from.count].filter(Boolean).join(' · '))}</p></div></div>
    <div class="acts"><button class="btn primary" data-all disabled>${icons.play}${t('list.play')}</button><button class="btn" data-go>${icons.out}${t('list.site')}</button></div><div class="body" data-list="${esc(from.id)}"></div></section>`);
  if (!push({ el: page })) return;
  const box = $('.body', page), all = $('[data-all]', page);
  $('[data-go]', page).addEventListener('click', () => openSite(Site.listURL(from.id)));
  present(box, `list:${from.id}:${tide.locale}`, () => Site.list(from.id), info => {
    const start = info.sections[0]?.items.find(item => item.type === 'video');
    $('h1', page).textContent = $('.top strong', page).textContent = info.title || from.title;
    if (info.meta) $('.hero p', page).textContent = info.meta;
    all.disabled = !start;
    all.onclick = () => openWatch(start, from.id);
    drawFeed(box, info, { empty: state(tide.t('empty.title'), '') });
  }, { fresh: 5 * 60e3 });
}

// ---- Start

makeTab('home', tide.t('tab.home'));
makeTab('subs', tide.t('tab.subs'));
makeTab('search', tide.t('tab.search'));
makeTab('me', tide.t('tab.me'));
if (history.state?.depth) history.replaceState(null, '');
makeSearch();
makeMe();
show('home');
drawHome();
// With an account, the page of its recommendations tells who it is.
if (!account) checkAccount().catch(() => { /* the lists say what is wrong */ });

tide.app.onresume = ({ away }) => {
  tellHowToGoOn();
  if (away < 5 * 60e3) return;
  subsOf = null;
  if (!stack.length && tab === 'home' && tabs.home.scrollTop < 240) loadHome(true);
  if (!account) checkAccount().catch(() => {});
};
