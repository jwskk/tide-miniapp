const $ = (selector, root = document) => root.querySelector(selector);
const el = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clock = s => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const t = (key, values) => esc(tide.t(key, values)); // a text for HTML
// The site names most episodes with a number only; others are titles of their own.
const episodeName = title => /^\d+$/.test(title) ? tide.t('episode', { n: Number(title) }) : String(title ?? '');
const reason = error => error?.code === 'verification' ? tide.t('verify') : error?.message || tide.t('error.load');
const icon = (d, fill) => `<svg viewBox="0 0 24 24" ${fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"'}><path d="${d}"/></svg>`;
const icons = {
  home: icon('M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'),
  week: icon('M4 6h16v14H4zM4 10h16M8 3v4M16 3v4'),
  find: icon('M4 5h7v6H4zM13 5h7v6h-7zM4 13h7v6H4zM13 13h7v6h-7z'),
  mine: icon('M6 3h12v18l-6-4-6 4z'),
  close: icon('M7 7l10 10M17 7L7 17'), search: icon('M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4'),
  back: icon('M15 5l-7 7 7 7'), play: icon('M7 4.5v15l12.5-7.5z', true),
};

// ---------- What the user has watched and follows; stays in this mini app's own storage ----------
const Store = {
  read: key => { try { return JSON.parse(localStorage[key] || '{}'); } catch { return {}; } },
  write: (key, value) => { localStorage[key] = JSON.stringify(value); },
  history: () => Object.values(Store.read('history')).sort((a, b) => b.at - a.at),
  watch(series, patch) {
    const all = Store.read('history');
    all[series.id] = { ...all[series.id], id: series.id, title: series.title, cover: series.cover, ...patch, at: Date.now() };
    Store.write('history', all);
  },
  // Forgets what was watched, of one series or of all, with the progress of its episodes. Followed series stay.
  forget(id) {
    for (const key of ['history', 'seen']) {
      const all = id ? Store.read(key) : {};
      delete all[id];
      Store.write(key, all);
    }
  },
  follows: () => Object.values(Store.read('follows')).sort((a, b) => (b.fresh || 0) - (a.fresh || 0) || b.at - a.at),
};
// Progress belongs to an episode's name, not to its address, so it survives a change of line or domain.
const seen = series => Store.read('seen')[series] || {};
function markSeen(series, title, position, duration) {
  const all = Store.read('seen');
  (all[series] ??= {})[title] = [Math.round(position), Math.round(duration)];
  Store.write('seen', all);
}

function toast(message) {
  const node = $('#toast'); node.textContent = message; node.classList.add('on');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => node.classList.remove('on'), 2600);
}

// ---------- Pieces ----------
const lazy = new IntersectionObserver(entries => {
  for (const { isIntersecting, target } of entries) if (isIntersecting) {
    lazy.unobserve(target);
    const image = new Image();
    image.referrerPolicy = 'no-referrer';
    image.onload = () => { target.append(image); requestAnimationFrame(() => image.classList.add('on')); };
    image.src = target.dataset.src;
  }
}, { rootMargin: '300px' });
const paint = root => { root.querySelectorAll('[data-src]:not([data-ok])').forEach(n => { n.dataset.ok = 1; if (n.dataset.src) lazy.observe(n); }); return root; };
const card = (c, extra = '') => `<a class="card" role="button" data-open="${c.id}"><div class="poster" data-src="${esc(c.cover)}"><i>${esc((c.title || '').slice(0, 1))}</i>${extra}</div><b>${esc(c.title)}</b><small>${esc(c.note || '')}</small></a>`;
const skeleton = '<div class="grid">' + '<div class="card ghost"><div class="poster"></div><b></b></div>'.repeat(9) + '</div>';
const failure = (error, retry) => { const n = el(`<div class="empty"><p>${esc(reason(error))}</p><button class="soft">${t('retry')}</button></div>`); $('button', n).onclick = retry; return n; };
// Draws what was saved last time at once, then again if the site has something newer. The page keeps its place.
async function fill(box, key, load, draw) {
  try {
    await tide.cache.show(key, load, (value, info) => {
      if (!box.isConnected) return;
      if (info.error) return toast(reason(info.error));
      const page = box.closest('.page'), y = page.scrollTop;
      box.replaceChildren(draw(value)); paint(box); page.scrollTop = y;
    }, { fresh: 3 * 60e3 });
  } catch (error) {
    if (box.isConnected) box.replaceChildren(failure(error, () => { box.innerHTML = skeleton; fill(box, key, load, draw); }));
  }
}

// ---------- Tabs ----------
const today = (new Date().getDay() + 6) % 7;
// 1 January 2024 was a Monday.
const days = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(tide.locale, { weekday: 'short' }));
const resumeRow = () => {
  const items = Store.history().slice(0, 12);
  return items.length ? `<section class="resume"><h2>${t('resume')}</h2><div class="rail wide">${items.map(h => `
    <a class="card" role="button" data-open="${h.id}" data-resume="1"><div class="poster" data-src="${esc(h.cover)}"><span class="go">${icons.play}</span>
    <em style="width:${h.duration ? Math.min(100, h.position / h.duration * 100) : 0}%"></em></div>
    <b>${esc(h.title)}</b><small>${t('episode.at', { episode: episodeName(h.episode), time: clock(h.position || 0) })}</small></a>`).join('')}</div></section>` : '';
};
const Tabs = {
  home: { name: tide.t('tab.home'), async render(box) {
    box.innerHTML = `<header class="big"><h1>${t('name')}</h1></header><button class="field" data-search>${icons.search}<span>${t('search')}</span></button>
      <div class="top"></div><div class="body">${skeleton}</div>`;
    $('.top', box).innerHTML = resumeRow(); paint($('.top', box));
    await fill($('.body', box), 'home', Site.home, ({ week, sections }) =>
      el(`<div>${week[today]?.length ? `<section><h2>${t('today')}<a role="button" data-tab="week">${t('calendar.all')}</a></h2><div class="chips flow">${week[today].map(r =>
        `<a class="chip" role="button" data-open="${r.id}">${esc(r.title)}<small>${esc(r.note)}</small></a>`).join('')}</div></section>` : ''}
        ${sections.map((s, i) => `<section><h2>${esc(s.title)}</h2><div class="${i ? 'grid' : 'rail'}">${s.items.map(c => card(c)).join('')}</div></section>`).join('')}</div>`));
  }, refresh(box) { const top = $('.top', box); if (top) { top.innerHTML = resumeRow(); paint(top); } } },
  week: { name: tide.t('tab.week'), async render(box) {
    box.innerHTML = `<header class="big"><h1>${t('calendar')}</h1></header><div class="seg">${days.map((d, i) => `<button data-day="${i}">${i === today ? t('day.today') : esc(d)}</button>`).join('')}</div><div class="body">${skeleton}</div>`;
    let day = today;
    await fill($('.body', box), 'week', Site.timeline, week => {
      const list = el('<div></div>');
      const show = () => {
        box.querySelectorAll('.seg button').forEach((b, i) => b.classList.toggle('on', i === day));
        const follows = Store.read('follows');
        const rows = week[day] || [];
        list.innerHTML = rows.length ? `<div class="rows">${rows.map(r => `<a role="button" data-open="${r.id}"><b>${esc(r.title)}</b>${follows[r.id] ? `<mark>${t('following')}</mark>` : ''}<small>${esc(r.note)}</small></a>`).join('')}</div>` : `<div class="empty"><p>${t('day.none')}</p></div>`;
      };
      $('.seg', box).onclick = e => { if (e.target.dataset.day) { day = +e.target.dataset.day; show(); } };
      show();
      return list;
    });
  } },
  find: { name: tide.t('tab.find'), async render(box) {
    const state = { type: 'chinese', sort: 'popular', genre: '', year: '' };
    const years = Array.from({ length: 10 }, (_, i) => String(new Date().getFullYear() - i));
    box.innerHTML = `<header class="big"><h1>${t('tab.find')}</h1></header><div class="filters"></div><div class="grid"></div><div class="tail"></div>`;
    const filters = $('.filters', box), grid = $('.grid', box), tail = $('.tail', box);
    const row = (key, options) => `<div class="chips">${options.map(([v, n]) => `<button class="chip ${String(state[key]) === String(v) ? 'on' : ''}" data-key="${key}" data-value="${v}">${n}</button>`).join('')}</div>`;
    let page = 0, more = true, busy = false, run = 0;
    const draw = () => {
      const at = [...filters.children].map(n => n.scrollLeft);
      filters.innerHTML = row('type', Site.types.map(({ id }) => [id, t(`type.${id}`)]))
        + row('genre', [['', t('genre.all')], ...Site.types.find(x => x.id === state.type).genres.map(id => [id, t(`genre.${id}`)])])
        + row('year', [['', t('year.all')], ...years.map(y => [y, y])]) + row('sort', Site.sorts.map(id => [id, t(`sort.${id}`)]));
      at.forEach((x, i) => { filters.children[i].scrollLeft = x; });
    };
    const next = async () => {
      if (busy || !more) return;
      busy = true; const mine = run;
      try {
        const query = { ...state, page: page + 1 }, key = `browse:${Object.values(state).join(':')}`;
        // The first page comes from the last visit if there is one; the ones below it are always new.
        const saved = page ? null : await tide.cache.get(key).catch(() => null);
        const result = saved && Date.now() - saved.savedAt < 30 * 60e3 ? saved.value : await Site.browse(query);
        if (!page && result !== saved?.value) tide.cache.set(key, result).catch(() => {});
        if (mine !== run) return;
        if (!page) grid.innerHTML = '';
        page++; more = result.more;
        grid.insertAdjacentHTML('beforeend', result.items.map(c => card(c)).join('')); paint(grid);
        tail.textContent = more ? '' : tide.t(grid.children.length ? 'list.end' : 'list.none');
      } catch (error) { if (mine === run) { if (!page) grid.innerHTML = ''; tail.replaceChildren(failure(error, () => { tail.textContent = ''; busy = false; next(); })); } }
      finally { if (mine === run) busy = false; }
    };
    const restart = () => { run++; page = 0; more = true; busy = false; tail.textContent = ''; grid.innerHTML = $('.grid', el(`<div>${skeleton}</div>`)).innerHTML; draw(); next(); };
    filters.onclick = e => { const { key, value } = e.target.dataset; if (!key) return; state[key] = value; if (key === 'type') state.genre = ''; restart(); };
    new IntersectionObserver(([e]) => e.isIntersecting && page && next(), { rootMargin: '900px' }).observe(tail);
    restart();
  } },
  mine: { name: tide.t('tab.mine'), async render(box) { this.refresh(box); }, refresh(box) {
    const follows = Store.follows(), history = Store.history();
    box.innerHTML = `<header class="big"><h1>${t('tab.mine')}</h1></header>${follows.length ? `<div class="grid">${follows.map(f => card(f, f.fresh ? `<mark>${t('fresh')}</mark>` : '')).join('')}</div>`
      : `<div class="empty"><p>${t('mine.empty')}</p></div>`}
      ${history.length ? `<section><h2>${t('watched')}<a role="button" data-clear>${t('watched.clear')}</a></h2><div class="rows">${history.map(h => `<a role="button" data-open="${h.id}"><b>${esc(h.title)}</b><small>${t('watched.at', { episode: episodeName(h.episode) })}</small><button class="forget" data-forget="${h.id}" aria-label="${t('watched.remove')}">${icons.close}</button></a>`).join('')}</div></section>` : ''}`;
    paint(box);
  } },
};
let tab = '';
function showTab(name) {
  if (tab === name) return $(`#tab-${name}`).scrollTo({ top: 0, behavior: 'smooth' });
  tab = name;
  let box = $(`#tab-${name}`);
  if (!box) { box = el(`<div class="page" id="tab-${name}"></div>`); $('#tabs').append(box); Tabs[name].render(box); }
  else Tabs[name].refresh?.(box);
  document.querySelectorAll('#tabs > .page').forEach(p => p.classList.toggle('on', p === box));
  drawBar();
}
const drawBar = () => { const fresh = Store.follows().some(f => f.fresh);
  $('#bar').innerHTML = Object.entries(Tabs).map(([key, page]) => `<button data-tab="${key}" class="${key === tab ? 'on' : ''}">${icons[key]}<span>${esc(page.name)}</span>${key === 'mine' && fresh ? '<i></i>' : ''}</button>`).join(''); };

// ---------- Pushed pages: a real stack, so going back is instant and keeps its scroll position ----------
function push(node) {
  history.pushState({ depth: $('#stack').children.length + 1 }, '');
  $('#stack').append(node);
  node.getBoundingClientRect();
  node.classList.add('on');
}
addEventListener('popstate', event => {
  const depth = event.state?.depth || 0;
  while ($('#stack').children.length > depth) $('#stack').lastElementChild.remove();
  Tabs[tab]?.refresh?.($(`#tab-${tab}`)); drawBar();
});

function openSearch() {
  const page = el(`<div class="page push"><header class="bar"><button class="back" data-back aria-label="${t('back')}">${icons.back}</button><form><input type="search" enterkeyhint="search" placeholder="${t('search')}" aria-label="${t('search')}" autocapitalize="off" autocorrect="off"></form></header><div class="body"></div></div>`);
  const input = $('input', page), body = $('.body', page);
  let timer, run = 0;
  const go = () => { const word = input.value.trim(), mine = ++run; if (!word) return body.replaceChildren();
    body.innerHTML = skeleton;
    Site.search(word).then(items => { if (mine !== run) return;
      body.innerHTML = items.length ? `<div class="grid">${items.map(c => card(c)).join('')}</div>` : `<div class="empty"><p>${t('search.none', { word })}</p></div>`; paint(body); },
      error => mine === run && body.replaceChildren(failure(error, go))); };
  input.oninput = event => { if (event.isComposing) return; clearTimeout(timer); timer = setTimeout(go, 350); };
  input.addEventListener('compositionend', () => { clearTimeout(timer); timer = setTimeout(go, 350); });
  $('form', page).onsubmit = e => { e.preventDefault(); clearTimeout(timer); input.blur(); go(); };
  push(page); input.focus();
}

// ---------- A series ----------
let now = null; // { series, line, index, state } of the episode in the player
function openSeries(id, resume) {
  const page = el(`<div class="page push" data-series="${id}"><header class="bar"><button class="back" data-back aria-label="${t('back')}">${icons.back}</button><strong></strong></header><div class="body">${skeleton}</div></div>`);
  push(page);
  let line = -1, block = null;
  fill($('.body', page), `detail:${id}`, () => Site.detail(id), series => {
    const last = Store.read('history')[id];
    const follows = Store.read('follows');
    if (follows[id]) { Object.assign(follows[id], { note: series.note, fresh: 0 }); Store.write('follows', follows); }
    if (!series.lines[line]) line = Math.max(0, series.lines.findIndex(l => l.name === last?.line));
    $('.bar strong', page).textContent = series.title;
    const node = el(`<div><div class="hero"><div class="poster" data-src="${esc(series.cover)}"></div><div><h1>${esc(series.title)}</h1><p>${series.facts.map(esc).join(' · ')}</p><p class="note">${esc(series.note)}</p></div></div>
      <div class="acts"><button class="main"></button><button class="soft follow"></button></div>
      <div class="lines seg"></div><div class="blocks chips"></div><div class="eps"></div>
      ${series.plot ? `<section class="intro"><h2>${t('intro')}</h2><p>${esc(series.plot)}</p></section>` : ''}
      ${series.related.length ? `<section><h2>${t('related')}</h2><div class="rail">${series.related.map(c => card(c)).join('')}</div></section>` : ''}</div>`);
    const draw = () => {
      const { episodes } = series.lines[line] || { episodes: [] }, done = seen(id), last = Store.read('history')[id];
      const active = now?.series.id === id ? now : null;
      const at = Math.max(0, episodes.findIndex(e => e.title === (active ? active.series.lines[active.line].episodes[active.index].title : last?.episode)));
      block ??= Math.floor(at / 60);
      $('.main', node).innerHTML = icons.play + (active ? (active.state === 'loading' ? t('play.loading') : t('play.now', { episode: episodeName(episodes[at]?.title) })) : last ? t('play.resume', { episode: episodeName(episodes[at]?.title) }) : t('play.start'));
      $('.main', node).disabled = !episodes.length;
      $('.main', node).onclick = () => !active && play(series, line, at);
      $('.follow', node).textContent = tide.t(Store.read('follows')[id] ? 'followed' : 'follow');
      $('.lines', node).innerHTML = series.lines.length > 1 ? series.lines.map((l, i) => `<button data-line="${i}" class="${i === line ? 'on' : ''}">${esc(l.name)}</button>`).join('') : '';
      $('.blocks', node).innerHTML = episodes.length > 60 ? Array.from({ length: Math.ceil(episodes.length / 60) }, (_, i) => `<button class="chip ${i === block ? 'on' : ''}" data-block="${i}">${esc(episodes[i * 60].title)}–${esc(episodes[Math.min(episodes.length, i * 60 + 60) - 1].title)}</button>`).join('') : '';
      $('.eps', node).innerHTML = episodes.slice(block * 60, block * 60 + 60).map((e, i) => { const n = block * 60 + i, s = done[e.title];
        return `<button data-ep="${n}" class="${active && n === at ? 'on ' + active.state : ''} ${s && s[1] && s[0] / s[1] > .9 ? 'done' : ''}">${esc(e.title)}${s && s[1] ? `<em style="width:${Math.min(100, s[0] / s[1] * 100)}%"></em>` : ''}</button>`; }).join('');
    };
    page.redraw = draw;
    node.addEventListener('click', event => {
      const target = event.target.closest('button'); if (!target) return;
      if (target.dataset.ep) play(series, line, +target.dataset.ep);
      else if (target.dataset.line) { line = +target.dataset.line; block = null; draw(); }
      else if (target.dataset.block) { block = +target.dataset.block; draw(); }
      else if (target.matches('.follow')) { const all = Store.read('follows'); if (all[id]) delete all[id]; else all[id] = { id, title: series.title, cover: series.cover, note: series.note, at: Date.now() }; Store.write('follows', all); draw(); }
    });
    draw();
    if (resume && last) { resume = false; $('.main', node).click(); }
    return node;
  });
}

const redraw = series => document.querySelectorAll('.page.push').forEach(p => p.dataset.series === series.id && p.redraw?.());
function play(series, line, index) {
  const { episodes } = series.lines[line];
  const title = episodes[index].title, [at = 0, total = 0] = seen(series.id)[title] || [];
  now = { series, line, index, state: 'loading' };
  redraw(series);
  tide.player.open({ title: series.title, episodes: episodes.map(e => ({ title: episodeName(e.title) })), index,
    position: total && at / total > .95 ? 0 : at, source: i => Site.source(episodes[i].path) }).catch(error => { now = null; redraw(series); toast(reason(error)); });
}
tide.player.onchange = ({ state, index, position, duration, message }) => {
  if (!now) return;
  const { series, line } = now, changed = now.index !== index || now.state !== state, { episodes, name } = series.lines[line];
  now.index = index; now.state = state;
  if (duration > 0 && position > 1) { const episode = episodes[index].title;
    markSeen(series.id, episode, position, duration); Store.watch(series, { episode, line: name, position, duration }); }
  if (state === 'failed') toast(tide.t('play.failed', { episode: episodeName(episodes[index].title), message: message || '' }));
  if (state === 'failed' || state === 'closed') now = null;
  if (changed) redraw(series);
};

// Clearing everything cannot be undone, so the button asks once more before it does.
function clearHistory(button) {
  if (button.dataset.sure) { Store.forget(); Tabs.mine.refresh($('#tab-mine')); toast(tide.t('watched.cleared')); return; }
  button.dataset.sure = 1; button.textContent = tide.t('watched.sure');
  setTimeout(() => { delete button.dataset.sure; button.textContent = tide.t('watched.clear'); }, 3000);
}

// ---------- Start ----------
document.addEventListener('click', event => {
  const target = event.target.closest('[data-forget],[data-clear],[data-open],[data-tab],[data-search],[data-back]'); if (!target) return;
  if (target.dataset.forget) { Store.forget(target.dataset.forget); return Tabs.mine.refresh($('#tab-mine')); }
  if (target.dataset.clear !== undefined) return clearHistory(target);
  const { open, tab: name, search, back, resume } = target.dataset;
  if (open) openSeries(open, resume); else if (name) showTab(name); else if (search !== undefined) openSearch(); else if (back !== undefined) history.back();
});
document.documentElement.lang = tide.locale;
document.title = tide.t('name');
history.replaceState({ depth: 0 }, '');
showTab('home');

// What a web page cannot do for its visitor: look at every followed series and say which has a new episode.
async function checkFollows() {
  for (const { id, note } of Store.follows()) {
    try {
      const series = await Site.detail(id);
      tide.cache.set(`detail:${id}`, series).catch(() => {});
      const all = Store.read('follows');
      if (series.note === note || !all[id]) continue;
      Object.assign(all[id], { note: series.note, fresh: 1 });
      Store.write('follows', all);
      drawBar();
      if (tab === 'mine') Tabs.mine.refresh($('#tab-mine'));
    } catch (error) {
      if (error.code === 'verification') return;
    }
  }
}
checkFollows();
tide.app.onresume = ({ away }) => { if (away > 3 * 60e3) checkFollows(); };
