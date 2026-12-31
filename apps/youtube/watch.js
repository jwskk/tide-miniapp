// A video: YouTube's own player at the top, and below it what belongs to the video, which scrolls by itself.
//
// `tide.embed` leaves only the player of the page, but the player keeps 48 points free above itself, for the header of the site. So the stage reaches
// up behind the header of this page, the background stays see-through, and the header shows there. What lies there gets the taps, though: a tap in
// that strip comes back through `ontap`. When Tide shows all of the site's page instead, the stage moves below the header.
const canEmbed = typeof tide.embed === 'function' && tide.version >= 8; // before 8 the player would only be half as high

let view = null;   // the player there is: only one at a time
let viewOf = null; // the page it belongs to
const isWatch = entry => Boolean(entry?.watch);
const topWatch = () => stack.at(-1)?.watch;

/** `listId`: the playlist it is played from; YouTube then goes on with the next one by itself. */
function openWatch(item, listId = '') {
  const now = topWatch();
  if (now) return play(now, item, listId);
  const me = { item, listId, info: null, turn: 0, part: 'related', isReady: false };
  me.el = el(`<section class="page push watch">
    ${pageHead('')}
    <div class="stage"><img class="poster" referrerpolicy="no-referrer" alt=""><div class="spin"></div><button class="start" aria-label="${t('play')}" hidden>${icons.play}</button></div>
    <div class="scroll"><div class="notice" hidden></div><div class="about"></div><div class="parts"></div><div class="body"></div></div>
  </section>`);
  me.stage = $('.stage', me.el);
  me.el.addEventListener('click', event => watchTap(me, event));
  if (!push({ el: me.el, watch: me, closed: () => stop(me) })) return;
  enter(me, item);
  if (canEmbed) setTimeout(() => stack.some(entry => entry.watch === me) && topWatch() === me && viewOf !== me && start(me), 300);
  else fallBack(me);
}
function play(me, item, listId) {
  me.listId = listId;
  enter(me, item);
  $('.scroll', me.el).scrollTop = 0;
  if (!canEmbed) return fallBack(me);
  if (viewOf !== me) return start(me);
  phase(me, 'loading');
  view.load(Site.videoURL(item.id, listId)).catch(err => { if (viewOf === me) trouble(me, err); });
}

// ---- The player

async function start(me) {
  view?.close();
  viewOf = me;
  view = null;
  phase(me, 'loading');
  try {
    const made = await tide.embed(Site.videoURL(me.item.id, me.listId), { into: me.stage, ...Site.player });
    if (viewOf !== me) return made.close();
    view = made;
    made.onchange = ({ state, url, overlay }) => {
      if (view !== made) return;
      if (overlay) dropHint(); // a sheet of the player covers the screen now
      const id = Site.idIn(url);
      // The next one of a playlist, or one the user chose in the player itself.
      if (state !== 'loading' && id && id !== me.item.id) enter(me, { type: 'video', id, title: '' });
      phase(me, state);
    };
    made.ontap = ({ x, y }) => {
      const box = me.stage.getBoundingClientRect();
      if (y * box.height < Site.playerTop && x * box.width < 60) history.back();
    };
    phase(me, made.state);
  } catch (err) {
    if (viewOf === me) trouble(me, err);
  }
}
function stop(me) {
  if (viewOf !== me) return;
  view?.close();
  view = viewOf = null;
}
function trouble(me, err) {
  phase(me, 'none');
  toast(reason(err));
  fallBack(me);
}
/** An older Tide, or a player that did not come: the video opens on YouTube. */
function fallBack(me) {
  phase(me, 'none');
  $('.start', me.el).hidden = false;
}
function phase(me, name) {
  if (name !== 'ready') dropHint();
  me.isReady = name === 'ready';
  me.stage.classList.toggle('wait', name === 'loading');
  me.stage.classList.toggle('ready', name === 'ready');
  me.stage.classList.toggle('whole', name === 'page' || name === 'failed');
  $('.start', me.el).hidden = true;
  const notice = $('.notice', me.el);
  notice.hidden = name !== 'page';
  if (name === 'page') notice.innerHTML = `<p>${t(account ? 'watch.page' : 'watch.page.guest')}</p>${account ? '' : `<button class="btn" data-act="login">${t('login')}</button>`}`;
  note(me);
}
/** Into the history, once it plays and its title is there. */
function note(me) {
  if (me.isReady && me.item.title && me.noted !== me.item.id) {
    me.noted = me.item.id;
    Store.add('seen', me.item);
  }
}

/**
 * Tide holds the video while something covers the mini app. One that played with sound may show a spinner afterwards
 * until the user touches its progress bar, and nothing in the mini app can reach into the player.
 */
function tellHowToGoOn() {
  if (!viewOf?.isReady || topWatch() !== viewOf || view?.overlay) return;
  toast(tide.t('watch.goOn'), 4500);
  $('#toast').classList.add('player');
}

function dropHint() {
  if ($('#toast').classList.contains('player')) $('#toast').classList.remove('on');
}

// ---- What belongs to the video

function enter(me, item) {
  const turn = ++me.turn;
  me.item = item;
  me.info = null;
  me.part = 'related';
  me.el.classList.toggle('upright', item.type === 'short');
  const poster = $('.poster', me.stage);
  if (poster.dataset.id !== item.id) {
    poster.classList.remove('ready', 'broken');
    poster.dataset.id = item.id;
    poster.src = Site.still(item.id);
  }
  drawAbout(me);
  $('.parts', me.el).innerHTML = '';
  settle();
  present($('.body', me.el), `watch:${item.id}:${tide.locale}`, () => Site.watch(item.id), info => {
    if (me.turn !== turn) return;
    me.info = info;
    const { channel } = info;
    me.item = { ...me.item, title: info.title || me.item.title, channel: channel?.title || me.item.channel, channelId: channel?.id || me.item.channelId };
    drawAbout(me);
    settle();
    drawPart(me);
    note(me);
  }, { fresh: 3 * 60e3 });
}
function drawAbout(me) {
  const { item, info } = me, box = $('.about', me.el), isSaved = Store.has('saved', item.id), isAll = $('.more', box)?.classList.contains('all');
  $('.top strong', me.el).textContent = item.title || '';
  const facts = info ? [info.views, info.date, info.likes].filter(Boolean).join(' · ') : item.meta || '';
  const channel = info?.channel;
  box.innerHTML = `
    <h1>${esc(item.title)}</h1>
    <p class="facts">${esc(facts)}</p>
    ${channel?.id ? `<button class="row person" ${open({ type: 'channel', id: channel.id, title: channel.title, thumb: channel.thumb, meta: '' })}>${face(channel.thumb, channel.title)}<span class="info"><b>${esc(channel.title)}</b><small>${channel.subscribers ? t('subscribers', { n: channel.subscribers }) : ''}</small></span></button>` : '<div class="row person"></div>'}
    <div class="acts"><button class="btn${isSaved ? ' on' : ''}" data-act="save" aria-pressed="${isSaved}">${isSaved ? icons.starFill : icons.star}${t(isSaved ? 'saved.is' : 'save')}</button><button class="btn" data-act="site">${icons.like}${t('watch.site')}</button></div>
    ${info?.about.length ? `<div class="more${isAll ? ' all' : ''}"><p>${info.about.map(part => part.url ? `<a role="link" data-url="${esc(part.url)}">${esc(part.text)}</a>` : esc(part.text)).join('')}</p><button data-act="more">${t(isAll ? 'about.less' : 'about.more')}</button></div>` : ''}`;
  const more = $('.more', box);
  if (more && !isAll && $('p', more).scrollHeight <= $('p', more).clientHeight + 2) $('button', more).hidden = true;
}
function drawPart(me) {
  const { info } = me, talk = info.comments, box = $('.body', me.el);
  chips($('.parts', me.el), [['related', tide.t('related')], ['comments', talk.count ? tide.t('comments.count', { n: talk.count }) : tide.t('comments')]], me.part, id => { me.part = id; box.turn++; drawPart(me); });
  if (me.part === 'comments') return drawComments(me, box, talk.next);
  drawFeed(box, { sections: info.related.items.length ? [{ title: '', items: info.related.items }] : [], next: info.related.next }, { kind: 'next', empty: state(tide.t('related.none'), '') });
}

// ---- Comments

const comment = one => `<div class="comment">${face(one.avatar, one.author)}<div class="info">
  <small>${one.pinned ? `${esc(one.pinned)} · ` : ''}<span${one.owner ? ' class="owner"' : ''}>${esc(one.author)}</span> · ${esc(one.date)}</small>
  <p>${esc(one.text)}</p>
  ${one.likes || one.more ? `<div class="under">${one.likes ? `<small>${icons.like}${esc(one.likes)}</small>` : ''}${one.more ? `<button data-replies="${esc(one.more)}">${one.replies ? t('replies', { n: one.replies }) : t('replies.some')}</button>` : ''}</div>` : ''}
  </div></div>`;

async function drawComments(me, box, next) {
  const turn = ++box.turn, isHere = () => box.turn === turn && box.isConnected;
  if (!next) return void (box.innerHTML = state(tide.t(me.item.live ? 'comments.live' : 'comments.off'), ''));
  box.innerHTML = `<div class="comments">${'<div class="ghost comment"><span class="face"></span><div class="info"><b></b><small></small></div></div>'.repeat(5)}</div>`;
  box.retry = () => drawComments(me, box, next);
  try {
    const first = await Site.comments(next);
    if (!isHere()) return;
    box.innerHTML = first.items.length ? `<div class="comments">${first.items.map(comment).join('')}</div>` : state(tide.t('comments.none'), '');
    moreComments(box, first.next, isHere);
  } catch (err) {
    if (isHere()) box.innerHTML = failed(err);
  }
}
function moreComments(box, next, isHere) {
  if (!next) return;
  const end = el('<div class="end"><div class="spin"></div></div>');
  box.append(end);
  const load = async () => {
    try {
      const { items, next: after } = await Site.comments(next);
      if (!isHere()) return;
      $('.comments', box)?.insertAdjacentHTML('beforeend', items.map(comment).join(''));
      end.remove();
      box.grown = true;
      if (items.length) moreComments(box, after, isHere);
    } catch (err) {
      if (!isHere()) return;
      end.innerHTML = `<button class="btn">${t('retry')}</button>`;
      end.firstElementChild.onclick = () => { end.innerHTML = '<div class="spin"></div>'; load(); };
      toast(reason(err));
    }
  };
  new IntersectionObserver((seen, watch) => {
    if (!seen.some(one => one.isIntersecting)) return;
    watch.disconnect();
    load();
  }, { root: box.closest('.scroll'), rootMargin: '500px' }).observe(end);
}
async function drawReplies(button) {
  const label = button.textContent;
  button.disabled = true;
  button.textContent = tide.t('loading');
  try {
    const { items, next } = await Site.comments(button.dataset.replies);
    if (!button.isConnected) return;
    const under = button.closest('.under'), list = button.closest('.replies');
    const html = items.map(comment).join('') + (next ? `<button class="onward" data-replies="${esc(next)}">${t('replies.more')}</button>` : '');
    if (list) {
      button.remove();
      list.insertAdjacentHTML('beforeend', html);
    } else {
      button.remove();
      under.insertAdjacentHTML('afterend', `<div class="replies">${html}</div>`);
    }
  } catch (err) {
    button.disabled = false;
    button.textContent = label;
    toast(reason(err));
  }
}

// ---- Taps

function watchTap(me, event) {
  const link = event.target.closest('[data-url]'), replies = event.target.closest('[data-replies]');
  if (link) return openSite(link.dataset.url);
  if (replies) return drawReplies(replies);
  if (event.target.closest('.start')) return visit(me);
  switch (event.target.closest('[data-act]')?.dataset.act) {
    case 'site': return visit(me);
    case 'more': $('.more', me.el).classList.toggle('all'); return drawAbout(me);
    case 'login': return login(() => { if (viewOf === me && topWatch() === me) view?.load(Site.videoURL(me.item.id, me.listId)).catch(err => toast(reason(err))); });
    case 'save': {
      const isSaved = Store.has('saved', me.item.id);
      if (isSaved) Store.drop('saved', me.item.id); else Store.add('saved', me.item);
      toast(tide.t(isSaved ? 'saved.undone' : 'saved.done'));
      return drawAbout(me);
    }
  }
}
/** Likes, comments and subscriptions happen on YouTube itself, over the mini app. */
async function visit(me) {
  if (!canEmbed && me.item.title) Store.add('seen', me.item);
  if (await openSite(Site.videoURL(me.item.id, me.listId))) checkAccount();
}

// ---- Where the player is to be seen

/** Called whenever something comes over the page of a video, or goes. The player lies over everything, so it hides at once and comes back after the slide. */
let settling;
function settle() {
  const top = stack.at(-1), isAsking = !$('#sheet').hidden;
  clearTimeout(settling);
  if (topWatch() !== viewOf) dropHint();
  for (const { watch: me } of stack.filter(isWatch)) {
    const isHidden = top.watch !== me || isAsking;
    if (isHidden) me.stage.classList.add('away');
    else settling = setTimeout(() => {
      me.stage.classList.remove('away');
      if (canEmbed && viewOf !== me && me.turn) start(me); // the player went to another video meanwhile
    }, me.stage.classList.contains('away') && !isAsking ? 280 : 0);
  }
  setTheme(isWatch(top) ? '#000000' : '');
  // Goes on playing while the user looks at a channel, as in YouTube's own app.
  const now = $('#now'), me = viewOf, isOver = Boolean(me && view && top && top.watch !== me);
  now.hidden = !isOver;
  document.body.classList.toggle('playing', isOver);
  if (isOver) now.innerHTML = `<button data-act="return"><img referrerpolicy="no-referrer" alt="" src="${esc(Site.still(me.item.id))}"><span class="info"><small>${t('now')}</small><b>${esc(me.item.title)}</b></span></button><button class="drop" data-act="stop" aria-label="${t('now.stop')}">${icons.close}</button>`;
}
$('#now').addEventListener('click', event => {
  const action = event.target.closest('[data-act]')?.dataset.act;
  if (action === 'stop') {
    const me = viewOf;
    stop(me);
    settle();
  }
  if (action === 'return') {
    const at = stack.findIndex(entry => entry.watch === viewOf);
    if (at >= 0) history.go(at + 1 - stack.length);
  }
});

// In Tide 1.17.0 (78) an embedded page keeps the whole mini app as wide as it was when the phone is turned upright. So the player steps aside until
// the new width is there. That is there for a moment before it goes wrong, hence at least 300 ms.
addEventListener('orientationchange', async () => {
  const me = topWatch();
  if (!me || !screen.orientation?.type.startsWith('portrait')) return;
  me.stage.classList.add('turning');
  for (let i = 0; i < 40 && (i < 6 || innerWidth > screen.width); i++) await new Promise(done => setTimeout(done, 50));
  me.stage.classList.remove('turning');
});
