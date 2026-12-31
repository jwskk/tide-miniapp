// Pieces that every screen uses: texts, icons, what the user keeps, how a video looks in a list, and the pages over the tabs.
const $ = (sel, root = document) => root.querySelector(sel);
const el = html => {
  const box = document.createElement('template');
  box.innerHTML = html.trim();
  return box.content.firstElementChild;
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const t = (key, values) => esc(tide.t(key, values)); // a text for HTML
const reason = err => ({ verification: tide.t('error.verify'), network: tide.t('error.network'), timeout: tide.t('error.timeout') })[err?.code] || err?.message || tide.t('error.load');

const icon = (d, fill) => `<svg viewBox="0 0 24 24" aria-hidden="true" ${fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"'}><path d="${d}"/></svg>`;
const star = 'M12 3.5l2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.8-5.4 2.8 1-6-4.3-4.2 6-.9z';
const icons = {
  home: icon('M4 10.5L12 4l8 6.5V20h-5.5v-5.5h-5V20H4z'),
  subs: icon('M4 9.5h16V20H4zM6.5 6.5h11M8.5 3.5h7M10.5 12.5v4.5l4-2.25z'),
  search: icon('M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4'),
  me: icon('M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6'),
  back: icon('M15 5l-7 7 7 7'),
  close: icon('M6 6l12 12M18 6L6 18'),
  star: icon(star),
  starFill: icon(star, true),
  play: icon('M7 4.5v15l12.5-7.5z', true),
  out: icon('M13.5 4.5H19.5V10.5M19.5 4.5L11 13M17 14v5.5H4.5V7H10'),
  clock: icon('M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l3 2'),
  list: icon('M4 6h16M4 11h10M4 16h7M15.5 13.5v6l5-3z'),
  like: icon('M7.5 10.5L11.5 3.5c1.7 0 2.5 1.2 2.2 2.8L13 9.5h5.5c1.3 0 2.1 1.2 1.8 2.4l-1.5 6.2c-.3 1.2-1.2 1.9-2.4 1.9H7.5zM7.5 10.5H4V20h3.5'),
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
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { toast(tide.t('error.full')); }
  },
  list: name => Store.read(name, []),
  has: (name, id) => Store.list(name).some(item => item.id === id),
  /** Puts a video at the top of `seen` or `saved`. */
  add(name, { id, type, title, channel, channelId, length }) {
    Store.write(name, [{ id, type, title, channel, channelId, length, at: Date.now() }, ...Store.list(name).filter(item => item.id !== id)].slice(0, 500));
  },
  drop: (name, id) => Store.write(name, Store.list(name).filter(item => item.id !== id)),
  clear: name => localStorage.removeItem(name),
};
const ago = at => {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 864e5);
  if (days < 7) return new Intl.RelativeTimeFormat(tide.locale, { numeric: 'auto' }).format(-days, 'day');
  return new Date(at).toLocaleDateString(tide.locale);
};

// ---- Small pieces

let toastTimer;
function toast(message, time = 2600) {
  $('#toast').textContent = message;
  $('#toast').classList.add('on');
  $('#toast').classList.remove('player');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('on'), time);
}
const state = (title, detail, action, name) => `<div class="state"><strong>${esc(title)}</strong>${detail ? `<p>${esc(detail)}</p>` : ''}${action ? `<button class="btn" data-act="${action}">${esc(name)}</button>` : ''}</div>`;
const failed = err => state(tide.t('error.title'), reason(err), 'retry', tide.t('retry'));

function chips(box, items, current, choose) {
  box.innerHTML = items.map(([id, name]) => `<button class="chip${id === current ? ' on' : ''}" data-id="${esc(id)}" aria-pressed="${id === current}">${esc(name)}</button>`).join('');
  box.onclick = event => {
    const chip = event.target.closest('.chip');
    if (!chip || chip.classList.contains('on')) return;
    for (const one of box.children) {
      one.classList.toggle('on', one === chip);
      one.setAttribute('aria-pressed', one === chip);
    }
    choose(chip.dataset.id);
  };
  const on = $('.on', box);
  if (on) box.scrollLeft = on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2;
}

/** A question at the bottom of the screen. The player steps aside for it: nothing can lie over it. */
function ask(title, detail, actions) {
  const sheet = $('#sheet');
  return new Promise(resolve => {
    sheet.innerHTML = `<div class="panel" role="dialog" aria-modal="true"><h2>${esc(title)}</h2><p>${esc(detail)}</p>${actions.map(([id, name, kind]) => `<button class="btn ${kind || ''}" data-id="${id}">${esc(name)}</button>`).join('')}</div>`;
    sheet.hidden = false;
    settle();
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
  settle();
}

/** A page of the site over the mini app, as in the browser. Has to come first in the handler of a tap. */
async function openSite(url) {
  try {
    await (typeof tide.openPage === 'function' && tide.version >= 7 ? tide.openPage(url) : tide.openURL(url));
    tellHowToGoOn();
    return true;
  } catch (err) {
    if (err.code !== 'limit' && err.code !== 'cancelled') toast(reason(err));
    return false;
  }
}

// ---- Videos, channels and playlists in lists

const known = new Map(); // what a tap on something in a list opens
const thumb = item => {
  const badge = item.live ? `<em class="live">${t('live')}</em>` : item.soon ? `<em>${t('soon')}</em>` : item.type === 'short' ? '<em>Shorts</em>'
    : item.type === 'list' || item.type === 'mix' ? `<em class="many">${icons.list}${esc(item.count || (item.type === 'mix' ? tide.t('mix') : tide.t('list')))}</em>` : item.length ? `<em>${esc(item.length)}</em>` : '';
  return `<span class="thumb"><img loading="lazy" referrerpolicy="no-referrer" alt="" src="${esc(item.thumb || Site.still(item.id))}">${badge}</span>`;
};
// Without a referrer: with the address of a mini app in it, Google now and then refuses the pictures of channels (429).
const face = (src, name) => `<span class="face"><i>${esc([...(name || '?').replace(/^@/, '')][0])}</i>${src ? `<img loading="lazy" referrerpolicy="no-referrer" alt="" src="${esc(src)}">` : ''}</span>`;
const under = item => [item.channel, item.meta].filter(Boolean).join(' · ');
const open = item => { known.set(`${item.type}/${item.id}`, item); return `data-open="${esc(`${item.type}/${item.id}`)}"`; };

const person = item => `<button class="row person" ${open(item)}>${face(item.thumb, item.title)}<span class="info"><b>${esc(item.title)}</b><small>${esc(item.meta)}</small></span></button>`;
const views = {
  big: item => item.type === 'channel' ? person(item) : `<button class="card" ${open(item)}>${thumb(item)}<span class="line">${item.avatar ? face(item.avatar, item.channel) : ''}<span class="info"><b>${esc(item.title)}</b><small>${esc(under(item))}</small></span></span></button>`,
  row: item => item.type === 'channel' ? person(item) : `<button class="row" ${open(item)}>${thumb(item)}<span class="info"><b>${esc(item.title)}</b>${item.channel ? `<small>${esc(item.channel)}</small>` : ''}${item.meta ? `<small>${esc(item.meta)}</small>` : ''}</span></button>`,
  tile: item => item.type === 'channel' ? `<button class="tile who" ${open(item)}>${face(item.thumb, item.title)}<b>${esc(item.title)}</b></button>`
    : `<button class="tile${item.type === 'short' ? ' tall' : ''}" ${open(item)}>${thumb(item)}<b>${esc(item.title)}</b><small>${esc(under(item))}</small></button>`,
};
const GROUP = { big: 'cards', row: 'rows' };
const ghosts = (style, n = 6) => `<div class="${GROUP[style]}">${(style === 'big' ? '<div class="ghost card"><span class="thumb"></span><b></b><small></small></div>' : '<div class="ghost row"><span class="thumb"></span><span class="info"><b></b><small></small></span></div>').repeat(n)}</div>`;

/** Many parts with a title of their own stand side by side to be looked through; a few of them stand one below the other. */
function drawParts(parts, style, isShelves) {
  return parts.map(({ title, items }) => {
    const isShorts = items.every(item => item.type === 'short'), isRail = isShelves || (isShorts && style !== 'shorts') ;
    const head = title || (isShorts && style !== 'shorts' ? 'Shorts' : '');
    if (style === 'shorts') return `<div class="talls">${items.map(views.tile).join('')}</div>`;
    return `${head ? `<h2>${esc(head)}</h2>` : ''}${isRail ? `<div class="rail">${items.map(views.tile).join('')}</div>` : `<div class="${GROUP[style]}">${items.map(views[style]).join('')}</div>`}`;
  }).join('');
}

/**
 * Draws `{ sections, next }` and asks for more when the end comes near. `kind` is the part of the site that knows how it goes on.
 * `site`: the address of the same list at YouTube, for lists of an account: the site does not give a mini app all of those.
 */
function drawFeed(box, feed, { style = 'row', kind = 'browse', site = '', empty } = {}) {
  const isShelves = style === 'big' && feed.sections.length > 2 && feed.sections.filter(part => part.title).length > 1;
  box.innerHTML = feed.sections.length ? drawParts(feed.sections, style, isShelves) : empty || state(tide.t('empty.title'), tide.t('empty.hint'));
  box.grown = false;
  if (feed.next) goOn(box, feed.next, { style, kind, site });
}
function goOn(box, next, how) {
  const end = el('<div class="end"><div class="spin"></div></div>'), turn = box.turn;
  box.append(end);
  const load = async () => {
    try {
      const { sections, next: after } = await Site.more(how.kind, next);
      if (!end.isConnected || box.turn !== turn) return;
      if (!sections.length && how.site) return siteEnd(end, how.site);
      // Goes on in the same grid, so that no row stays half empty.
      const last = end.previousElementSibling, [start] = sections, name = how.style === 'shorts' ? 'talls' : GROUP[how.style];
      if (start && !start.title && last?.className === name && (how.style === 'shorts' || !start.items.every(item => item.type === 'short'))) {
        last.insertAdjacentHTML('beforeend', start.items.map(views[how.style === 'shorts' ? 'tile' : how.style]).join(''));
        sections.shift();
      }
      end.insertAdjacentHTML('beforebegin', drawParts(sections, how.style, false));
      box.grown = true;
      end.remove();
      if (after && after !== next) goOn(box, after, how);
    } catch (err) {
      if (!end.isConnected) return;
      if (how.site) return siteEnd(end, how.site);
      end.innerHTML = `<button class="btn">${t('retry')}</button>`;
      end.firstElementChild.onclick = () => { end.innerHTML = '<div class="spin"></div>'; load(); };
      toast(reason(err));
    }
  };
  new IntersectionObserver((seen, watch) => {
    if (!seen.some(one => one.isIntersecting)) return;
    watch.disconnect();
    load();
  }, { root: box.closest('.page, .scroll'), rootMargin: '700px' }).observe(end);
}
function siteEnd(end, url) {
  end.innerHTML = `<button class="btn">${icons.out}${t('more.site')}</button>`;
  end.firstElementChild.onclick = () => openSite(url);
}

/** What was there last time at once, then what the site says now. Draws the second one only if the user would not lose their place. */
async function present(box, key, load, draw, { ghost = 'row', fresh = 0, isQuiet = false } = {}) {
  const turn = box.turn = (box.turn || 0) + 1, isHere = () => box.turn === turn && box.isConnected;
  const page = box.closest('.scroll, .page');
  let isDrawn = false;
  box.retry = () => present(box, key, load, draw, { ghost });
  if (!isQuiet) box.innerHTML = ghosts(ghost);
  try {
    await tide.cache.show(key, load, (value, info) => {
      if (!isHere()) return;
      if (info.error) {
        if (info.error.code !== 'account') toast(reason(info.error));
        if (isDrawn) return;
      }
      if (isDrawn && (box.grown || page.scrollTop > 240)) return;
      const y = page.scrollTop;
      draw(value);
      if (isDrawn) page.scrollTop = y;
      isDrawn = true;
    }, { fresh });
  } catch (err) {
    if (isHere() && err.code !== 'account') box.innerHTML = err.code === 'login' ? loginState() : failed(err);
  }
}

// ---- Pages over the tabs

const stack = []; // { el, closed?, watch? }
let pushedAt = -Infinity;
function push(entry) {
  if (performance.now() - pushedAt < 400) return false; // a second quick tap
  pushedAt = performance.now();
  stack.push(entry);
  $('#stack').append(entry.el);
  history.pushState({ depth: stack.length }, '');
  entry.el.getBoundingClientRect(); // so that it slides in
  entry.el.classList.add('on');
  settle();
  return true;
}
addEventListener('popstate', event => {
  closeSheet();
  while (stack.length > (event.state?.depth || 0)) {
    const { el: page, closed } = stack.pop();
    page.classList.remove('on');
    setTimeout(() => page.remove(), 320);
    closed?.();
  }
  settle();
  if (!stack.length) shown();
});
const pageHead = title => `<header class="top"><button class="back" data-act="back" aria-label="${t('back')}">${icons.back}</button><strong>${esc(title)}</strong></header>`;

const setTheme = color => {
  $('meta[name=theme-color]')?.remove();
  if (color) document.head.append(el(`<meta name="theme-color" content="${color}">`));
};
