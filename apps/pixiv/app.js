'use strict'
document.documentElement.lang = tide.locale
document.title = tide.t('name')

// ----- 本机保存的内容：浏览记录和最近搜索 -----
const Store = {
  get(key) {
    try {
      const rows = JSON.parse(localStorage.getItem(key))
      return Array.isArray(rows) ? rows : []
    } catch {
      return []
    }
  },
  set(key, rows) {
    try {
      localStorage.setItem(key, JSON.stringify(rows))
    } catch (error) {
      console.warn('storage: ' + error.name)
    }
  },
  visit(item) {
    const {id, title, kind, w, h, pages, ai, rating, thumb, square, user} = item
    const row = {id, title, kind, w, h, pages, ai, rating, thumb, square, user, seen: Date.now()}
    this.set('history', [row, ...this.get('history').filter(old => old.id !== id)].slice(0, 300))
  },
  searched(word) {
    this.set('searches', [word, ...this.get('searches').filter(old => old !== word)].slice(0, 20))
  },
  drop(key, test) {
    this.set(key, this.get(key).filter(row => !test(row)))
  },
}

// ----- 登录状态 -----
// 只相信网站的回答。上次的状态只用来提前读取首页，确认之前什么也不显示。缓存键带账号编号、浏览设置和语言，换账号或改设置后看不到之前的内容。
const Session = {user: null, state: 'checking', expired: false, error: null, turn: 0}
// 开头的 2 是缓存的版本：1.1.0 及以前存的列表去掉了 R-18，不能再用。
const key = name => `2:${Session.user ? `u${Session.user.id}.${Session.user.level}` : 'guest'}:${Site.lang}:${name}`

let settled
Session.ready = new Promise(done => { settled = done })

async function checkSession(why) {
  const turn = ++Session.turn
  const before = Session.user
  let user = null
  let error = null
  try {
    user = await Site.currentUser()
  } catch (problem) {
    error = problem
  }
  if (turn !== Session.turn) return
  // 回到前台时网络可能还没恢复，不因此当作退出登录。
  if (error && why === 'resume') return
  Object.assign(Session, {user, error, state: error ? 'error' : user ? 'in' : 'guest'})
  Session.expired = Boolean(before && !user && !error) || Session.expired && !user
  if (!error) localStorage.setItem('last', user?.id || 'guest')
  settled()
  const same = before?.id === user?.id && !error
  if (same && before?.level === user?.level && why !== 'start') return drawMe()
  if (before && !same) clearStack()
  Marks.reset()
  resetTabs(before && before.id !== user?.id ? ['follow', 'marks', 'search', 'me'] : ['follow', 'marks', 'me'])
  tabs.get('home')?.onsession()
  // 同一个人在网站上改了浏览设置：正看着的页按新设置重来。
  if (before && same) stack.at(-1)?.onlogin?.()
}

// 回应说明登录可能变了：再问一次网站。真的变了就由上面的流程重画，返回 true。
async function sessionDoubt(error) {
  if (error?.code !== 'session') return false
  const before = Session.user?.id
  await checkSession('doubt')
  return before !== Session.user?.id
}

async function login() {
  if (login.busy) return
  login.busy = true
  let finished = false
  try {
    finished = await Site.login()
  } catch (error) {
    toast(reason(error))
  }
  await checkSession('login')
  login.busy = false
  if (Session.user) {
    toast(tide.t('login.done'))
    topPage()?.onlogin?.()
  } else if (finished) toast(tide.t('login.not'))
}

const gate = text => `<div class="state gate">${icon('me')}
  <strong>${esc(Session.expired ? tide.t('title.expired') : tide.t('title.login'))}</strong>
  <p>${esc(Session.expired ? tide.t('login.expired') : text)}</p>
  <div class="acts">${button('login', tide.t('login'), 'primary')}</div></div>`

// 需要登录的页面共用：检查中、出错、未登录、已登录。
function member(host, text, show, kind = 'wall') {
  if (Session.state === 'checking') host.innerHTML = ghosts(kind)
  else if (Session.state === 'error') host.innerHTML = errorHTML(Session.error).replace('data-act="retry"', 'data-act="recheck"')
  else if (!Session.user) host.innerHTML = gate(text)
  else show()
}

// ----- 卡片 -----
const kinds = item => item.kind === 2 ? `<i class="badge">${icon('play')}</i>`
  : item.pages > 1 ? `<i class="badge">${icon('pages')}${item.pages}</i>` : ''

const ratings = ['', 'R-18', 'R-18G']
const rated = item => ratings[item.rating] || ''

function workCard(page, item, ratio) {
  const title = item.title || tide.t('untitled')
  const el = make(`<div class="card" role="link" tabindex="0" data-work="${esc(item.id)}" aria-label="${esc(tide.t('by', {title, name: item.user.name}))}${rated(item) && ' ' + rated(item)}">
    <div class="frame" style="aspect-ratio:${ratio}">${kinds(item)}${item.rank ? `<i class="rank r${item.rank}">${item.rank}</i>` : ''}<span class="flags">${rated(item) && `<i>${rated(item)}</i>`}${item.ai ? '<i>AI</i>' : ''}</span></div>
    <b>${esc(title)}</b><small>${esc(item.user.name)}</small></div>`)
  el.item = item
  if (item.veiled) $('.frame', el).insertAdjacentHTML('afterbegin', `<span class="pic veiled">${esc(tide.t('veiled'))}</span>`)
  else {
    const pic = Pics.make([item.thumb, item.square])
    $('.frame', el).prepend(pic)
    page.watch(pic)
  }
  return el
}

const workFeed = (page, host, options) => {
  const feed = new Feed(page, host, options)
  feed.open()
  return feed
}

// ----- 栏目 -----
const segments = (name, list, current) => `<div class="seg" role="tablist">${list.map(([value, label]) =>
  `<button role="tab" data-${name}="${value}" aria-selected="${value === current}">${esc(label)}</button>`).join('')}</div>`
const chips = (name, list, current) => `<div class="chips" role="tablist">${list.map(([value, label]) =>
  `<button class="chip" role="tab" data-${name}="${value}" aria-selected="${value === current}">${esc(label)}</button>`).join('')}</div>`
const choose = (box, name, value) => box.querySelectorAll(`[data-${name}]`).forEach(el =>
  el.setAttribute('aria-selected', String(el.dataset[name] === value)))
const typeNames = {foryou: tide.t('type.foryou'), all: tide.t('type.all'), illust: tide.t('type.illust'), manga: tide.t('type.manga'), ugoira: tide.t('type.ugoira')}
const modeNames = {daily: tide.t('mode.daily'), weekly: tide.t('mode.weekly'), monthly: tide.t('mode.monthly'),
  rookie: tide.t('mode.rookie'), original: tide.t('mode.original'), male: tide.t('mode.male'), female: tide.t('mode.female'),
  daily_ai: tide.t('mode.daily_ai'), daily_r18: tide.t('mode.daily_r18'), weekly_r18: tide.t('mode.weekly_r18'), male_r18: tide.t('mode.male_r18'),
  female_r18: tide.t('mode.female_r18'), daily_r18_ai: tide.t('mode.daily_r18_ai'), r18g: tide.t('mode.r18g')}

const Tabs = {
  home: {
    label: tide.t('tab.home'),
    build() {
      const page = makePage('tab home', `<h1>${esc(tide.t('tab.home'))}</h1>` + segments('type', ['foryou', 'all', 'illust', 'manga'].map(type => [type, typeNames[type]]), ''))
      const bar = make('<div class="chip-bar"></div>')
      page.box.before(bar)
      let [picked, type, mode, feed] = ['', '', 'daily', null]
      // 按上次的登录状态提前要第一批，等确认了身份再决定用不用，省掉一次往返。
      const last = localStorage.getItem('last')
      let early = last && {who: last, batch: last === 'guest' ? Site.ranking('all', 'daily', 1) : Site.discover({id: last}, 0)}
      early?.batch.catch(() => {})
      const first = (who, load) => {
        const ready = early?.who === who && early.batch
        early = null
        return ready || load()
      }
      const drawModes = () => {
        const list = Site.modes(type, Session.user)
        if (!list.includes(mode)) mode = 'daily'
        bar.innerHTML = chips('mode', list.map(name => [name, modeNames[name]]), mode)
        $('[aria-selected=true]', bar).scrollIntoView({block: 'nearest', inline: 'center'})
      }
      const show = next => {
        type = next
        choose(page.el, 'type', type)
        bar.hidden = type === 'foryou' || !type
        feed?.close()
        feed = null
        page.forget(page.box)
        page.box.scrollTop = 0
        if (!type) page.box.innerHTML = ghosts()
        else if (type === 'foryou') member(page.box, tide.t('gate.foryou'), () => {
          const user = Session.user
          feed = workFeed(page, page.box, {key: key('foryou'), start: 0, fresh: 1_800_000,
            load: round => round ? Site.discover(user, round) : first(user.id, () => Site.discover(user, 0))})
        })
        else {
          drawModes()
          const [kind, list, user] = [type, mode, Session.user]
          const name = `rank:${kind}:${list}`
          feed = workFeed(page, page.box, {key: Site.adult(list) ? key(name) : `2:${Site.lang}:${name}`, fresh: 600_000, href: Site.home + 'ranking.php',
            load: n => n === 1 && kind === 'all' && list === 'daily' ? first('guest', () => Site.ranking(kind, list, 1)) : Site.ranking(kind, list, n, user)})
        }
      }
      page.el.addEventListener('click', event => {
        const next = event.target.closest('[data-type],[data-mode]')
        if (!next || next.getAttribute('aria-selected') === 'true') return
        mode = next.dataset.mode || mode
        if (next.dataset.type) picked = next.dataset.type
        show(next.dataset.type || type)
      })
      // 没有手动选过时：登录了看推荐，游客看榜单。选过就留在原处，只有推荐的内容随账号重来。
      page.onsession = () => {
        const next = picked || (Session.state === 'checking' ? '' : Session.user ? 'foryou' : 'all')
        // R-18 榜单随账号出现和消失；正看着的榜单还在，就只换按钮。
        const kept = next !== 'foryou' && Site.modes(next || 'all', Session.user).includes(mode) && !Site.adult(mode)
        if (next !== type || !kept) show(next)
        else if (next) drawModes()
      }
      show(Session.state === 'checking' ? '' : Session.user ? 'foryou' : 'all')
      return page
    },
  },
  follow: {
    label: tide.t('tab.follow'),
    build() {
      const page = makePage('tab', `<h1>${esc(tide.t('tab.follow'))}</h1>`)
      member(page.box, tide.t('gate.follow'), () => workFeed(page, page.box, {key: key('follow'), fresh: 60_000,
        load: n => Site.following(Session.user, n), href: Site.home + 'bookmark_new_illust.php',
        empty: () => `<div class="state"><strong>${esc(tide.t('follow.empty'))}</strong><p>${esc(tide.t('follow.hint'))}</p></div>`}))
      return page
    },
  },
  marks: {label: tide.t('tab.marks'), build: marksTab},
  search: {label: tide.t('tab.search'), build: searchTab},
  me: {label: tide.t('tab.me'), build: meTab},
}

const tabs = new Map()
let current = ''

function showTab(name) {
  if (name === current) {
    const box = root.box
    // 再点一次回到顶部；已经在顶部就刷新。
    if (box.scrollTop > 4) box.scrollTo({top: 0, behavior: calm.matches ? 'instant' : 'smooth'})
    else root.feeds.forEach(feed => feed.busy || feed.open({force: true}))
    return
  }
  current = name
  root?.sleep()
  if (!tabs.has(name)) {
    const page = Tabs[name].build()
    tabs.set(name, page)
    $('#tabs').append(page.el)
    // 离开文档时算不出栏数，放进来以后再量。
    page.feeds.forEach(feed => feed.wall?.fit())
  } else tabs.get(name).wake()
  root = tabs.get(name)
  root.rest = ''
  tabs.forEach(page => page.el.classList.toggle('on', page === root))
  drawBar()
  settle()
  root.onshow?.()
}

function drawBar() {
  $('#bar').innerHTML = Object.entries(Tabs).map(([name, tab]) =>
    `<button data-tab="${name}" ${name === current ? 'aria-current="page"' : ''}>${icon(name)}<span>${esc(tab.label)}</span></button>`).join('')
}

function resetTabs(names) {
  for (const name of names) {
    const page = tabs.get(name)
    if (!page) continue
    page.destroy()
    tabs.delete(name)
    if (root === page) root = null
  }
  if (!root && current) {
    const name = current
    current = ''
    showTab(name)
  }
}

// ----- 搜索 -----
function searchTab() {
  const page = makePage('tab search', `<form class="find" action="#"><label>${icon('search')}<input type="search" enterkeyhint="search" maxlength="100"
    autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${esc(tide.t('search.hint'))}" aria-label="${esc(tide.t('tab.search'))}"></label></form>`)
  const input = $('input', page.el)
  let timer
  let turn = 0
  const recent = () => {
    const words = Store.get('searches')
    page.box.innerHTML = words.length ? `<div class="line"><h2>${esc(tide.t('recent'))}</h2><button class="text" data-act="clearSearches">${esc(tide.t('clear'))}</button></div>
      ${words.map(word => `<div class="row"><button class="main" data-word="${esc(word)}">${icon('clock')}<span>${esc(word)}</span></button>
        <button class="round" data-forget="${esc(word)}" aria-label="${esc(tide.t('remove.item', {name: word}))}">${icon('close')}</button></div>`).join('')}`
      : `<div class="state">${icon('search')}<strong>${esc(tide.t('search.title'))}</strong><p>${esc(tide.t('search.text'))}</p></div>`
  }
  const row = (word, name, note) => `<div class="row"><button class="main" data-word="${esc(word)}">${icon('search')}<span>${esc(name)}${note ? `<small>${esc(note)}</small>` : ''}</span></button></div>`
  const suggest = async () => {
    const mine = ++turn
    const words = input.value.trim().split(/\s+/)
    const last = words.pop()
    try {
      const list = await Site.suggest(last)
      if (mine !== turn) return
      const typed = input.value.trim()
      page.box.innerHTML = row(typed, tide.t('search.for', {word: typed})) + list.map(tag => row([...words, tag.name].join(' '), tag.name, tag.translation)).join('')
    } catch (error) {
      // 联想失败不妨碍搜索，只有需要用户处理的才说明。
      if (mine === turn && ['verification', 'rate'].includes(error.code)) toast(reason(error))
    }
  }
  input.addEventListener('input', () => {
    clearTimeout(timer)
    turn++
    const typed = input.value.trim()
    if (!typed) return recent()
    page.box.innerHTML = row(typed, tide.t('search.for', {word: typed}))
    timer = setTimeout(suggest, 300)
  })
  $('form', page.el).addEventListener('submit', event => {
    event.preventDefault()
    if (input.value.trim()) openSearch(input.value)
  })
  page.el.addEventListener('click', async event => {
    const {forget, act} = event.target.closest('button')?.dataset || {}
    if (forget) {
      Store.drop('searches', word => word === forget)
      recent()
    }
    if (act === 'clearSearches' && await ask(tide.t('clear.searches'), tide.t('clear'), true)) {
      Store.set('searches', [])
      recent()
    }
  })
  page.onshow = () => { if (!input.value.trim()) recent() }
  recent()
  return page
}

function openSearch(raw) {
  const word = raw.trim().replace(/\s+/g, ' ')
  if (!word) return
  document.activeElement?.blur()
  Store.searched(word)
  const page = makePage('push', backHead(word))
  const bar = make(`<div class="chip-bar">${chips('kind', Object.entries(typeNames).slice(1), 'all')}</div>`)
  page.box.before(bar)
  let feed
  const show = async type => {
    choose(bar, 'kind', type)
    feed?.close()
    feed = null
    page.box.scrollTop = 0
    page.box.innerHTML = ghosts()
    const mine = page.type = type
    await Session.ready
    if (page.type !== mine || !page.el.isConnected) return
    feed = workFeed(page, page.box, {key: key(`search:${type}:${word}`.slice(0, 160)), fresh: 120_000,
      load: n => Site.search(word, type, n, Session.user), href: Site.home + 'tags/' + encodeURIComponent(word) + '/artworks',
      empty: () => `<div class="state"><strong>${esc(tide.t('search.empty'))}</strong><p>${esc(tide.t('search.tip'))}</p></div>`})
  }
  bar.addEventListener('click', event => {
    const type = event.target.closest('[data-kind]')?.dataset.kind
    if (type && type !== page.type) show(type)
  })
  push(page)
  show('all')
}

// ----- 作品 -----
function openWork(id, seed) {
  const page = makePage('push work', backHead(seed?.title || tide.t('work')))
  const box = page.box
  box.innerHTML = '<div class="stale"></div><div class="pictures"></div><div class="info"></div>'
  const [stale, pictures, info] = box.children
  let reel = null
  let work = null
  let film = null
  const heart = make(`<button class="heart" data-act="mark" hidden>${icon('heart')}</button>`)
  page.el.append(heart)
  page.onclose = () => {
    film?.close()
    reel?.close()
  }
  page.onhalt = deep => reel?.halt(deep)
  page.onwake = () => reel?.resume()
  page.oncover = () => film?.update()

  const picture = item => {
    reel ||= new Reel(pictures, item, full)
  }
  const full = index => Viewer.open(work.sheets, index, last => {
    if (!page.el.isConnected || !reel) return
    reel.go(last)
    film?.back()
  }, film)
  const paintHeart = () => {
    heart.hidden = !work?.canMark
    heart.setAttribute('aria-pressed', String(Boolean(work?.marked)))
    heart.setAttribute('aria-label', work?.marked ? tide.t('mark.remove') : tide.t('mark.add'))
    const count = $('[data-count=marks]', info)
    if (count) count.textContent = amount(work.marks)
  }

  if (seed?.thumb) picture(seed)
  else pictures.innerHTML = '<div class="ghost" style="aspect-ratio:1"></div>'
  info.innerHTML = '<div class="ghosts lines"><i></i><i></i><i></i></div>'

  const draw = item => {
    const first = !work
    work = item
    if (!reel) pictures.replaceChildren()
    picture(item)
    reel.count = item.sheets.length
    reel.set(item.sheets)
    $('h1', page.el).textContent = item.title || tide.t('untitled')
    // 第二次绘制只换信息，评论和相关作品不重来。
    if (first) {
      info.innerHTML = '<div class="facts"></div><section class="talk"></section><section class="more-works"></section>'
      page.lazy($('.talk', info), () => talk(item))
      page.lazy($('.more-works', info), () => {
        const host = $('.more-works', info)
        host.innerHTML = `<h2>${esc(tide.t('related'))}</h2><div></div>`
        workFeed(page, host.lastElementChild, {key: key('related:' + id), start: null, fresh: 1_800_000, load: cursor => Site.related(id, cursor, Session.user)})
      })
      Store.visit(item)
      if (item.kind === 2) {
        film = new Film(page, reel, item, () => full(0))
        reel.film = film
      }
    }
    const facts = $('.facts', info)
    page.forget(facts)
    facts.innerHTML = `
      <h2 class="title">${esc(item.title || tide.t('untitled'))}</h2>
      <button class="author" data-author="${esc(item.user.id)}"><b>${esc(item.user.name)}</b>${icon('next')}</button>
      <p class="meta"><time>${esc(new Date(item.time).toLocaleString(tide.locale, {dateStyle: 'medium', timeStyle: 'short'}))}</time>
        ${rated(item) && `<span class="flag">${rated(item)}</span>`}${item.ai ? `<span class="flag">${esc(tide.t('ai'))}</span>` : ''}</p>
      <p class="meta counts"><span aria-label="${esc(tide.t('views', {n: item.views}))}">${icon('view')}${amount(item.views)}</span>
        <span aria-label="${esc(tide.t('likes', {n: item.likes}))}">${icon('like')}${amount(item.likes)}</span>
        <span aria-label="${esc(tide.t('marks', {n: item.marks}))}">${icon('heart')}<b data-count="marks">${amount(item.marks)}</b></span></p>
      ${item.kind === 2 ? `<div class="strip"><span>${esc(tide.t('ugoira'))}</span><button class="btn" data-href="${esc(Site.workURL(id))}">${esc(tide.t('ugoira.open'))}</button></div>` : ''}
      <div class="about"></div>
      <div class="tags">${item.tags.map(tag => `<button data-word="${esc(tag.name)}"><span>#${esc(tag.name)}</span>${tag.translation && tag.translation !== tag.name ? `<small>${esc(tag.translation)}</small>` : ''}</button>`).join('')}</div>
      <button class="btn wide" data-href="${esc(Site.workURL(id))}">${esc(tide.t('openSite'))}${icon('out')}</button>`
    $('.author', facts).prepend(avatar(page, item.user))
    const about = $('.about', facts)
    about.append(Site.content(item.about))
    fold(about)
    paintHeart()
  }

  const talk = async item => {
    const host = $('.talk', info)
    host.innerHTML = `<h2>${esc(tide.t('comments'))}</h2>`
    if (item.commentsOff) return host.insertAdjacentHTML('beforeend', `<p class="faint">${esc(tide.t('comments.off'))}</p>`)
    const list = make('<div class="spin"></div>')
    host.append(list)
    try {
      const found = await Site.comments(id, 0, 4, Session.user)
      if (!page.el.isConnected) return
      if (!found.items.length) return list.replaceWith(make(`<p class="faint">${esc(tide.t('comments.none'))}</p>`))
      const shown = found.items.slice(0, 3)
      list.replaceWith(...shown.map(row => commentRow(page, row)))
      if (found.next != null || found.items.length > 3) host.insertAdjacentHTML('beforeend', button('comments', tide.t('comments.all'), 'wide'))
    } catch (error) {
      if (await sessionDoubt(error) || !page.el.isConnected) return
      list.replaceWith(make(`<div class="tail-error" role="alert"><p>${esc(reason(error))}</p>${button('talk', tide.t('retry'))}</div>`))
    }
  }

  const load = async () => {
    stale.replaceChildren()
    await Session.ready
    if (!page.el.isConnected) return
    try {
      await tide.cache.show(key('work:' + id), () => Site.work(id, Session.user), async (item, state) => {
        if (!page.el.isConnected) return
        if (!state.error) return draw(item)
        // 作品已删除或账号不再能看时，不能继续显示缓存。
        if (['missing', 'limited', 'login'].includes(state.error.code)) return gone(state.error)
        if (await sessionDoubt(state.error)) return
        stale.innerHTML = `<div class="strip"><span>${esc(tide.t('stale'))} ${esc(reason(state.error))}</span>${button('retry', tide.t('retry'))}</div>`
      })
    } catch (error) {
      if (await sessionDoubt(error) || !page.el.isConnected) return
      if (['missing', 'limited', 'login'].includes(error.code)) return gone(error)
      info.innerHTML = errorHTML(error, Site.workURL(id))
    }
  }
  const gone = error => {
    work = null
    heart.hidden = true
    page.forget(box)
    film?.close()
    reel?.close()
    film = reel = null
    pictures.replaceChildren()
    info.innerHTML = errorHTML(error, Site.workURL(id))
    tide.cache.delete(key('work:' + id)).catch(() => {})
  }

  const mark = async () => {
    if (!work || heart.disabled) return
    if (!Session.user) {
      if (await ask(tide.t('gate.mark'), tide.t('login'))) login()
      return
    }
    const wanted = !work.marked
    const user = Session.user
    const change = on => {
      work.marked = on
      work.marks = Math.max(0, (Number(work.marks) || 0) + (on ? 1 : -1))
      paintHeart()
    }
    change(wanted)
    heart.disabled = true
    try {
      await Site.setBookmark(id, wanted, user)
      if (Session.user !== user) return
      Marks.changed(work, wanted)
      tide.cache.delete(key('work:' + id)).catch(() => {})
      toast(wanted ? tide.t('mark.added') : tide.t('mark.removed'))
    } catch (error) {
      if (await sessionDoubt(error)) return
      change(!wanted)
      toast(`${tide.t('mark.failed')} ${reason(error)}`)
    } finally {
      heart.disabled = false
    }
  }

  // 改完网站设置回来再试：先重新读取账号的设置，变了就由它带着这一页重来。
  const retry = async () => {
    const level = Session.user?.level
    if (!work && Session.user) await checkSession('resume')
    if (level === Session.user?.level) load()
  }
  page.act = {retry, mark, talk: () => talk(work), comments: () => openComments(id)}
  page.onlogin = load
  push(page)
  load()
}

// 太长的说明先收起。
function fold(node) {
  node.nextElementSibling?.matches('.unfold') && node.nextElementSibling.remove()
  node.classList.add('folded')
  if (node.scrollHeight <= node.clientHeight + 4) return node.classList.remove('folded')
  const more = make(`<button class="text unfold">${esc(tide.t('expand'))}</button>`)
  more.addEventListener('click', () => {
    node.classList.remove('folded')
    more.remove()
  })
  node.after(more)
}

// ----- 评论（只读） -----
function commentRow(page, row, small = false) {
  const el = make(`<article class="comment ${small ? 'small' : ''}"><div><button class="name" data-author="${esc(row.user.id)}">${esc(row.user.name)}</button>
    <p></p><time>${esc(row.time)}</time>${row.replies ? `<button class="text" data-replies="${esc(row.id)}">${esc(tide.t('replies'))}</button>` : ''}</div></article>`)
  el.prepend(avatar(page, row.user, 'tiny'))
  if (row.to) $('p', el).append(tide.t('replyTo', {name: row.to}) + ' ')
  $('p', el).append(Site.speech(row.text))
  if (row.stamp) {
    const stamp = Pics.make([Site.stamp(row.stamp)], 'stamp')
    $('p', el).append(stamp)
    page.watch(stamp)
  }
  return el
}

async function openReplies(target) {
  const page = topPage()
  const number = Number(target.dataset.page) || 1
  target.disabled = true
  try {
    const found = await Site.replies(target.dataset.replies, number, Session.user)
    if (!target.isConnected) return
    let host = target.previousElementSibling
    if (!host.matches('.replies')) {
      host = make('<div class="replies"></div>')
      target.before(host)
    }
    host.prepend(...found.items.map(row => commentRow(page, {...row, replies: false}, true)))
    if (found.next == null) return target.remove()
    target.dataset.page = found.next
    target.textContent = tide.t('replies.more')
  } catch (error) {
    if (!await sessionDoubt(error)) toast(reason(error))
  } finally {
    target.disabled = false
  }
}

function openComments(id) {
  const page = makePage('push narrow', backHead(tide.t('comments')))
  push(page)
  workFeed(page, page.box, {key: key('comments:' + id), start: 0, kind: 'rows', load: offset => Site.comments(id, offset, 20, Session.user),
    row: row => commentRow(page, row), href: Site.workURL(id)})
}

// ----- 作者 -----
function openAuthor(id, seed) {
  if (!/^[1-9]\d*$/.test(id)) return
  const page = makePage('push', backHead(seed?.name || tide.t('author')))
  page.box.innerHTML = '<div class="stale"></div><div class="profile"><div class="ghosts lines"><i></i><i></i></div></div><div class="works"></div>'
  const [stale, head, works] = page.box.children
  works.innerHTML = ghosts()
  let person = null
  let feed = null
  let type = ''
  const show = next => {
    type = next
    choose(head, 'works', type)
    feed?.close()
    const list = person[type]
    feed = workFeed(page, works, {key: key(`author:${id}:${type}`), start: 0, fresh: 300_000, href: Site.authorURL(id),
      load: offset => Site.authorWorks(id, list, offset, Session.user)})
  }
  const draw = (next, saved) => {
    const same = person && person.illust.join() === next.illust.join() && person.manga.join() === next.manga.join()
    person = next
    $('h1', page.el).textContent = next.name
    page.forget(head)
    const types = ['illust', 'manga'].filter(name => next[name].length)
    head.innerHTML = `<div class="who"><div><h2>${esc(next.name)}</h2><small>${esc(tide.t('following', {n: next.following}))}</small></div></div>
      <div class="about"></div>
      <div class="links">${next.link ? `<button class="btn" data-href="${esc(next.link)}">${esc(tide.t('website'))}${icon('out')}</button>` : ''}
      <button class="btn" data-href="${esc(Site.authorURL(id))}">${esc(tide.t('openSite'))}${icon('out')}</button></div>
      ${types.length ? segments('works', types.map(name => [name, `${typeNames[name]} ${next[name].length}`]), type || types[0]) : ''}`
    $('.who', head).prepend(avatar(page, next, 'large'))
    $('.about', head).textContent = next.about
    fold($('.about', head))
    if (!types.length) works.innerHTML = `<div class="state"><strong>${esc(tide.t('author.empty'))}</strong></div>`
    else if (!same && (!feed || page.box.scrollTop < 60)) {
      // 有新作品时，第一批的缓存已经过时。
      if (feed && !saved) tide.cache.delete(key(`author:${id}:${type}`)).finally(() => page.el.isConnected && show(type))
      else show(types.includes(type) ? type : types[0])
    }
  }
  const load = async () => {
    stale.replaceChildren()
    await Session.ready
    if (!page.el.isConnected) return
    try {
      await tide.cache.show(key('author:' + id), () => Site.author(id, Session.user), async (next, state) => {
        if (!page.el.isConnected) return
        if (!state.error) return draw(next, state.cached)
        if (await sessionDoubt(state.error)) return
        stale.innerHTML = `<div class="strip"><span>${esc(tide.t('stale'))} ${esc(reason(state.error))}</span>${button('load', tide.t('retry'))}</div>`
      }, {fresh: 120_000})
    } catch (error) {
      if (await sessionDoubt(error) || !page.el.isConnected) return
      head.innerHTML = errorHTML(error, Site.authorURL(id)).replace('data-act="retry"', 'data-act="load"')
      works.replaceChildren()
    }
  }
  page.act = {load: () => {
    if (!person) head.innerHTML = '<div class="ghosts lines"><i></i><i></i></div>'
    load()
  }}
  page.el.addEventListener('click', event => {
    const next = event.target.closest('[data-works]')?.dataset.works
    if (next && next !== type) show(next)
  })
  push(page)
  load()
}

// ----- 我的 -----
function meTab() {
  const page = makePage('tab narrow', `<h1>${esc(tide.t('tab.me'))}</h1>`)
  const row = (act, name, label, note = '') => `<button class="entry" data-act="${act}">${icon(name)}<span>${esc(label)}</span><small>${esc(note)}</small>${icon('next')}</button>`
  page.onshow = () => {
    page.forget(page.box)
    const seen = Store.get('history').length
    page.box.innerHTML = `<div class="account"></div>
      ${Session.user ? `<div class="group">${row('people', 'follow', tide.t('my.people'))}</div>` : ''}
      <div class="group">${row('history', 'clock', tide.t('my.history'), seen ? String(seen) : '')}</div>
      <p class="fine">${esc(tide.t('unofficial'))}</p>`
    const account = $('.account', page.box)
    member(account, tide.t('gate.me'), () => {
      account.innerHTML = `<div class="who"><div><h2>${esc(Session.user.name)}</h2><small>${esc(tide.t('signed'))}</small></div></div>`
      $('.who', account).prepend(avatar(page, Session.user, 'large'))
    }, 'rows')
    if (Session.state === 'checking') account.innerHTML = '<div class="ghosts lines"><i></i><i></i></div>'
  }
  page.onshow()
  return page
}
const drawMe = () => tabs.get('me')?.onshow()

// ----- 收藏 -----
// 在作品页收藏或取消后，回到这一栏时就地增减，不重新读取。新收藏要排在最前，等用户回到顶部才放进去，正在看的位置不动。
const Marks = {
  feed: null, changes: new Map(),
  changed(item, on) {
    tide.cache.delete(key('marks')).catch(() => {})
    this.changes.delete(item.id)
    this.changes.set(item.id, {item, on, at: performance.now()})
  },
  reset() {
    this.changes.clear()
  },
  sync() {
    const feed = this.feed
    if (!feed?.el.isConnected || !this.changes.size) return
    if (!feed.busy && !feed.count && [...this.changes.values()].some(change => change.on && change.at > feed.began)) return feed.open({force: true})
    if (!feed.wall) return
    for (const [id, {item, on, at}] of this.changes) {
      // 变动之后才读取的列表已经包含它。
      if (feed.began > at) this.changes.delete(id)
      else if (!on && feed.seen.has(id)) feed.remove(id)
      else if (on && !feed.seen.has(id) && feed.page.box.scrollTop < 8) feed.lead(item)
    }
    if (!feed.count && feed.next == null) feed.draw({items: [], next: null})
    feed.look()
  },
}

function marksTab() {
  const page = makePage('tab', `<h1>${esc(tide.t('tab.marks'))}</h1>`)
  member(page.box, tide.t('gate.marks'), () => {
    const user = Session.user
    Marks.feed = workFeed(page, page.box, {key: key('marks'), start: 0, fresh: 60_000, load: offset => Site.bookmarks(user, offset),
      href: Site.authorURL(user.id) + '/bookmarks/artworks', ondraw: () => Marks.sync(),
      empty: () => `<div class="state">${icon('heart')}<strong>${esc(tide.t('marks.empty'))}</strong><p>${esc(tide.t('marks.hint'))}</p></div>`})
  })
  page.box.addEventListener('scroll', () => { if (page.box.scrollTop < 8) Marks.sync() }, {passive: true})
  page.onshow = () => Marks.sync()
  return page
}

function openPeople() {
  const page = makePage('push narrow', backHead(tide.t('my.people')))
  push(page)
  workFeed(page, page.box, {key: key('people'), start: 0, kind: 'rows', load: offset => Site.people(Session.user, offset),
    row: user => {
      const el = make(`<button class="person" data-author="${esc(user.id)}"><span><b>${esc(user.name)}</b><small>${esc(user.about)}</small></span>${icon('next')}</button>`)
      el.prepend(avatar(page, user))
      return el
    },
    empty: () => `<div class="state"><strong>${esc(tide.t('people.empty'))}</strong></div>`})
}

function openHistory() {
  const page = makePage('push narrow', backHead(tide.t('my.history')))
  const day = time => new Date(time).toLocaleDateString(tide.locale, {month: 'long', day: 'numeric'})
  const draw = () => {
    const rows = Store.get('history')
    page.forget(page.box)
    page.box.innerHTML = rows.length ? `<div class="line"><h2>${esc(tide.t('history.count', {n: rows.length}))}</h2><button class="text" data-act="clear">${esc(tide.t('clear'))}</button></div>`
      : `<div class="state">${icon('clock')}<strong>${esc(tide.t('history.empty'))}</strong><p>${esc(tide.t('history.hint'))}</p></div>`
    let last = ''
    for (const item of rows) {
      if (day(item.seen) !== last) page.box.insertAdjacentHTML('beforeend', `<h3>${esc(last = day(item.seen))}</h3>`)
      const title = item.title || tide.t('untitled')
      const el = make(`<div class="row past"><div class="main" role="link" tabindex="0" data-work="${esc(item.id)}"><span>${esc(title)}<small>${rated(item) && `<b class="flag">${rated(item)}</b> `}${esc(item.user.name)}</small></span></div>
        <button class="round" data-drop="${esc(item.id)}" aria-label="${esc(tide.t('remove.item', {name: title}))}">${icon('close')}</button></div>`)
      const link = $('.main', el)
      link.item = item
      const pic = Pics.make([item.thumb, item.square], 'quiet')
      link.prepend(pic)
      page.watch(pic)
      page.box.append(el)
    }
  }
  page.el.addEventListener('click', event => {
    const id = event.target.closest('[data-drop]')?.dataset.drop
    if (!id) return
    Store.drop('history', row => row.id === id)
    const y = page.box.scrollTop
    draw()
    page.box.scrollTop = y
  })
  page.act = {clear: async () => {
    if (!await ask(tide.t('clear.history'), tide.t('clear'), true)) return
    Store.set('history', [])
    draw()
  }}
  page.onshow = draw
  push(page)
  draw()
}

// ----- 点按 -----
const actions = {
  back: goBack, login,
  recheck: () => {
    Session.state = 'checking'
    resetTabs(['follow', 'marks', 'me'])
    tabs.get('home')?.onsession()
    checkSession('start')
  },
  people: openPeople, history: openHistory,
}

document.addEventListener('click', event => {
  const target = event.target.closest('button, a[data-href], [data-work]')
  if (!target) return
  const {tab, act, href, word, work, author, replies} = target.dataset
  const page = topPage()
  if (tab) return showTab(tab)
  if (href) {
    event.preventDefault()
    const inside = Site.inside(href)
    // 正文里的站内链接留在小程序里，按钮则总是去原站。
    if (inside && target.localName === 'a') return inside.type === 'work' ? openWork(inside.id) : openAuthor(inside.id)
    return tide.openURL(href).catch(() => toast(tide.t('error.open')))
  }
  if (work) {
    const failed = event.target.closest('.pic.failed')
    if (failed && !failed.classList.contains('quiet')) return Pics.retry(failed)
    return openWork(work, target.item)
  }
  if (author) return openAuthor(author)
  if (word) return openSearch(word)
  if (replies) return openReplies(target)
  if (!act) return
  const feed = target.closest('.feed')?.feed
  if (feed && act === 'retry') return feed.open()
  if (feed && act === 'reload') return feed.open({force: true})
  if (feed && act === 'more') {
    feed.halted = false
    return feed.more()
  }
  (page.act?.[act] || actions[act])?.()
})
document.addEventListener('keydown', event => {
  if (event.key === 'Enter' && event.target.matches('[role=link]')) event.target.click()
})

tide.app.onresume = async ({away}) => {
  Film.all.forEach(film => film.update())
  await checkSession('resume')
  if (away < 600_000 || stack.length || !root || root.box.scrollTop > 60) return
  root.feeds.forEach(feed => feed.paged || feed.busy || feed.open())
}

// ----- 启动 -----
history.replaceState({depth: 0}, '')
if (typeof tide.image === 'function') {
  showTab('home')
  checkSession('start')
} else {
  document.body.classList.add('old')
  $('#tabs').innerHTML = `<div class="state full"><img src="icon.png" width="72" height="72" alt=""><strong>${esc(tide.t('update.title'))}</strong><p>${esc(tide.t('update.text'))}</p></div>`
}
