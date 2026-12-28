'use strict'
// 界面的零件：图片、瀑布流、分批加载的列表、页面栈和提示。
const $ = (selector, root = document) => root.querySelector(selector)
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c])
const make = html => {
  const box = document.createElement('template')
  box.innerHTML = html.trim()
  return box.content.firstElementChild
}
const clamp = (n, low, high) => Math.min(high, Math.max(low, n))
const calm = matchMedia('(prefers-reduced-motion: reduce)')

const paths = {
  rank: 'M5 20v-7h4v7M10 20V5h4v15M15 20v-10h4v10M3 20h18',
  foryou: 'M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2zM19 17v4M17 19h4',
  follow: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6.5 7-6.5s7 2.5 7 6.5M16 3.5a4 4 0 0 1 0 7.5M18.5 15c2.2 1 3.5 3 3.5 6',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
  me: 'M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM4 21c0-4.5 3.5-7 8-7s8 2.5 8 7',
  back: 'M15 5l-7 7 7 7', next: 'M9 6l6 6-6 6', close: 'M6 6l12 12M18 6L6 18',
  refresh: 'M20 11a8 8 0 1 0-1.5 6M20 4v7h-7',
  heart: 'M12 20.5S3 15 3 8.7C3 3.5 9.8 2.8 12 7.3c2.2-4.5 9-3.8 9 1.4 0 6.3-9 11.8-9 11.8z',
  view: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  like: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.5 10v.5M15.5 10v.5M8 14.5c2 2.5 6 2.5 8 0',
  out: 'M14 4h6v6M20 4l-9 9M10 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4',
  pages: 'M8 4h12v12H8zM16 16v4H4V8h4', play: 'M8 5l11 7-11 7z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.5 2', retry: 'M20 11a8 8 0 1 0-1.5 6M20 4v7h-7',
}
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`
const short = new Intl.NumberFormat(tide.locale, {notation: 'compact', maximumFractionDigits: 1})
const amount = n => short.format(Number(n) || 0)
const button = (act, label, cls = '') => `<button class="btn ${cls}" data-act="${act}">${esc(label)}</button>`

let toastTimer
function toast(text) {
  const node = $('#toast')
  node.textContent = text
  node.classList.add('on')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => node.classList.remove('on'), 2600)
}

// 每种错误说清楚发生了什么。
function reason(error) {
  switch (error?.code) {
    case 'rate': return tide.t('error.rate', {n: error.seconds || 30})
    case 'verification': return tide.t('error.verification')
    case 'network': return tide.t('error.network')
    case 'timeout': return tide.t('error.timeout')
    case 'missing': return tide.t('error.missing')
    case 'restricted': return tide.t('error.restricted')
    case 'changed': return tide.t('error.changed')
    case 'login': return tide.t('error.login')
    case 'session': return tide.t('error.refused')
    case 'http': return tide.t('error.http', {code: error.status})
    default: return tide.t('error.other')
  }
}
function errorHTML(error, href = Site.home) {
  const title = {verification: tide.t('title.verification'), rate: tide.t('title.rate'),
    login: tide.t('title.login'), restricted: tide.t('title.restricted')}[error?.code] || tide.t('title.error')
  const first = error?.code === 'login' ? button('login', tide.t('login'), 'primary')
    : error?.code === 'restricted' ? '' : button('retry', tide.t('retry'), 'primary')
  const outside = error?.code === 'restricted' ? '' : `<button class="btn" data-href="${esc(href)}">${esc(tide.t('openSite'))}</button>`
  return `<div class="state" role="alert" data-error="${esc(error?.code || 'other')}"><strong>${esc(title)}</strong>
    <p>${esc(reason(error))}</p><div class="acts">${first}${outside}</div></div>`
}

// ----- 图片 -----
// 每张图最多试三次，间隔递增；最后一次改用列表给的原始小图。仍失败就留下占位，点一下再试。
const Pics = {
  make(urls, cls = '') {
    const [first, spare] = urls.filter(Boolean)
    const el = document.createElement('span')
    el.className = 'pic ' + cls
    el.innerHTML = '<img alt="" decoding="async" draggable="false">'
    el.tries = first ? [first, first, spare || first] : []
    return el
  },
  start(el) {
    if (el.on) return
    el.on = true
    this.attempt(el, 0)
  },
  attempt(el, n) {
    const img = el.firstElementChild
    if (!el.tries[n]) return this.giveUp(el)
    img.onload = () => {
      el.classList.add('ready')
      el.onready?.()
    }
    img.onerror = () => {
      if (!el.on) return
      img.removeAttribute('src')
      if (n + 1 >= el.tries.length) return this.giveUp(el)
      el.timer = setTimeout(() => this.attempt(el, n + 1), [600, 1800][n])
    }
    img.src = Site.image(el.tries[n])
  },
  giveUp(el) {
    el.classList.add('failed')
    if (!el.classList.contains('quiet')) el.insertAdjacentHTML('beforeend', `<span class="broken">${icon('retry')}<i>${esc(tide.t('image.retry'))}</i></span>`)
  },
  // 离屏很远时放掉图片，只留下同样大小的占位。
  stop(el) {
    if (!el.on) return
    el.on = false
    clearTimeout(el.timer)
    const img = el.firstElementChild
    img.onload = img.onerror = null
    img.removeAttribute('src')
    el.classList.remove('ready', 'failed')
    $('.broken', el)?.remove()
  },
  retry(el) {
    this.stop(el)
    this.start(el)
  },
}

function avatar(page, user, cls = '') {
  const el = Pics.make([user.avatar], 'avatar quiet ' + cls)
  el.dataset.letter = [...(user.name || '?')][0]
  page.watch(el)
  return el
}

// ----- 瀑布流 -----
// 高度由宽高比预先算出，图片到达时不会跳动。极端比例的图在列表里裁短，作品页里看完整的。
class Wall {
  constructor(host, build) {
    this.el = make('<div class="wall"></div>')
    this.build = build
    this.cards = []
    this.columns = []
    host.append(this.el)
    this.watcher = new ResizeObserver(() => this.fit())
    this.watcher.observe(this.el)
    this.fit()
  }
  fit() {
    const width = this.el.clientWidth || innerWidth - 16
    const count = clamp(Math.round(width / 190), 2, 8)
    if (count === this.columns.length) return
    this.columns = Array.from({length: count}, () => ({el: make('<div class="col"></div>'), tall: 0}))
    this.cards.forEach(card => this.place(card))
    this.el.replaceChildren(...this.columns.map(column => column.el))
  }
  place(card) {
    const column = this.columns.reduce((best, next) => next.tall < best.tall - 0.01 ? next : best)
    column.el.append(card.el)
    column.tall += card.tall
  }
  add(items) {
    for (const item of items) {
      const ratio = clamp(item.w / item.h, 0.5, 1.9)
      const card = {el: this.build(item, ratio), tall: 1 / ratio + 0.28}
      this.cards.push(card)
      this.place(card)
    }
  }
}

const ghosts = kind => kind === 'rows'
  ? `<div class="ghosts">${'<div class="ghost-row"><i></i><b></b></div>'.repeat(7)}</div>`
  : `<div class="wall ghosts" role="status" aria-label="${esc(tide.t('loading'))}">${[[1, 0.72, 1.4], [0.7, 1.2, 0.8]]
    .map(col => `<div class="col">${col.map(r => `<div class="ghost" style="aspect-ratio:${r}"></div>`).join('')}</div>`).join('')}</div>`

// ----- 分批加载的列表 -----
// 先画缓存，再静默刷新；滚到底部附近才取下一批。整批都被过滤时自动往后找，最多连续五批。
class Feed {
  constructor(page, host, options) {
    Object.assign(this, {page, start: 1, fresh: 60_000, kind: 'wall', ...options})
    this.el = make('<section class="feed"><div class="note" hidden></div><div class="stale"></div><div class="body"></div><div class="tail"></div></section>')
    this.el.feed = this
    this.note = $('.note', this.el)
    this.body = $('.body', this.el)
    this.tail = $('.tail', this.el)
    host.replaceChildren(this.el)
    this.sentinel = new IntersectionObserver(rows => {
      if (rows.at(-1).isIntersecting && this.next != null && !this.busy && !this.halted) this.more()
    }, {root: page.box, rootMargin: '0px 0px 500px 0px'})
    page.feeds.add(this)
    this.reset()
  }
  reset() {
    this.page.forget(this.body)
    this.seen = new Set()
    this.count = 0
    this.hidden = 0
    this.dry = 0
    this.paged = false
    this.next = null
    this.wall = null
    this.body.replaceChildren()
    this.tail.replaceChildren()
    this.note.hidden = true
  }
  async gather(cursor, run) {
    let hidden = 0
    for (let turn = 1; ; turn++) {
      const batch = await this.load(cursor)
      if (run !== this.run) throw Object.assign(new Error('cancelled'), {code: 'cancelled'})
      hidden += batch.hidden
      const paused = !batch.items.length && batch.next != null
      if (!paused || turn >= 5) return {...batch, hidden, paused}
      cursor = batch.next
      await Site.sleep(350)
    }
  }
  async open({force = false} = {}) {
    const run = this.run = Symbol()
    const mine = () => run === this.run && this.el.isConnected
    this.busy = true
    this.halted = false
    $('.stale', this.el).replaceChildren()
    if (!this.count) this.body.innerHTML = ghosts(this.kind)
    try {
      await tide.cache.show(this.key, () => this.gather(this.start, run), (batch, info) => {
        if (!mine()) return
        if (info.error) return this.outdated(info.error)
        // 已经往下看了就不替换，免得正在看的内容忽然消失。
        if (!force && this.count && (this.paged || this.page.box.scrollTop > 60)) return
        this.reset()
        this.draw(batch)
      }, {fresh: force ? 0 : this.fresh})
    } catch (error) {
      if (!mine()) return
      if (await sessionDoubt(error) || !mine()) return
      this.halted = true
      this.body.innerHTML = errorHTML(error, this.href)
    } finally {
      if (run === this.run) {
        this.busy = false
        this.look()
      }
    }
  }
  async outdated(error) {
    if (await sessionDoubt(error) || !this.el.isConnected) return
    $('.stale', this.el).innerHTML = `<div class="strip" role="status"><span>${esc(tide.t('stale'))} ${esc(reason(error))}</span>${button('reload', tide.t('retry'))}</div>`
  }
  async more() {
    const run = this.run
    this.busy = true
    this.tail.innerHTML = `<div class="spin" role="status" aria-label="${esc(tide.t('loading'))}"></div>`
    try {
      const batch = await this.gather(this.next, run)
      if (run !== this.run || !this.el.isConnected) return
      this.paged = true
      this.draw(batch)
    } catch (error) {
      if (run !== this.run || await sessionDoubt(error) || !this.el.isConnected) return
      this.halted = true
      this.tail.innerHTML = `<div class="tail-error" role="alert"><p>${esc(reason(error))}</p>${button('more', tide.t('retry'))}</div>`
    } finally {
      if (run === this.run) {
        this.busy = false
        this.look()
      }
    }
  }
  draw(batch) {
    const items = batch.items.filter(item => !this.seen.has(item.id) && this.seen.add(item.id))
    this.count += items.length
    // 推荐没有尽头：连续两批都没有新作品就停下。
    this.dry = items.length || batch.paused ? 0 : this.dry + 1
    this.next = this.dry >= 2 ? null : batch.next
    this.tell(batch.hidden)
    if (items.length) {
      if (this.kind === 'wall') {
        this.wall ||= new Wall(this.body, (item, ratio) => workCard(this.page, item, ratio))
        this.wall.add(items)
      } else this.body.append(...items.map(this.row))
    }
    this.halted = Boolean(batch.paused)
    if (batch.paused) {
      this.tail.innerHTML = `<div class="tail-error"><p>${esc(tide.t('filter.paused'))}</p>${button('more', tide.t('filter.continue'))}</div>`
    } else if (this.next != null) this.tail.innerHTML = '<div class="spin"></div>'
    else if (this.count) this.tail.innerHTML = `<p class="end">${esc(tide.t('end'))}</p>`
    else this.tail.innerHTML = this.empty?.() ?? `<div class="state"><strong>${esc(tide.t('empty'))}</strong></div>`
  }
  // 说明出现在列表上方，已经往下滚动时补回它的高度，画面不动。
  tell(more) {
    if (!more) return
    const box = this.page.box
    const before = this.el.offsetHeight
    this.hidden += more
    this.note.textContent = this.hidden === 1 ? tide.t('hidden.one') : tide.t('hidden', {n: this.hidden})
    this.note.hidden = false
    if (box.scrollTop > 0) box.scrollTop += this.el.offsetHeight - before
  }
  look() {
    this.sentinel.disconnect()
    if (this.next != null && !this.halted) this.sentinel.observe(this.tail)
  }
  close() {
    this.run = null
    this.sentinel.disconnect()
    this.wall?.watcher.disconnect()
    this.page.feeds.delete(this)
  }
}

// ----- 页面 -----
// 每一页记住自己的图片：离屏一屏以上就放掉，被压到更深处时全部放掉，回来再装上。
function makePage(cls, head) {
  const el = make(`<section class="page ${cls}">${head ? `<header>${head}</header>` : ''}<div class="scroll"></div></section>`)
  const box = $('.scroll', el)
  const pics = new Set()
  // 潮汐一次只装六张，所以先要眼前的，再要上下一屏之内的。
  const near = new IntersectionObserver(rows => {
    const away = row => Math.max(0, row.boundingClientRect.top - innerHeight, -row.boundingClientRect.bottom)
    rows.sort((a, b) => away(a) - away(b) || a.boundingClientRect.top - b.boundingClientRect.top)
    for (const row of rows) row.isIntersecting ? Pics.start(row.target) : Pics.stop(row.target)
  }, {root: box, rootMargin: '100% 0px'})
  const late = new IntersectionObserver(rows => {
    for (const row of rows) if (row.isIntersecting) {
      late.unobserve(row.target)
      row.target.onnear()
    }
  }, {root: box, rootMargin: '0px 0px 200px 0px'})
  return {
    el, box, feeds: new Set(),
    watch(pic) {
      pics.add(pic)
      near.observe(pic)
    },
    forget(root) {
      for (const pic of pics) if (root.contains(pic)) {
        near.unobserve(pic)
        Pics.stop(pic)
        pics.delete(pic)
      }
    },
    // 滚到附近才执行，例如评论和相关作品。
    lazy(node, run) {
      node.onnear = run
      late.observe(node)
    },
    sleep() {
      near.disconnect()
      pics.forEach(pic => Pics.stop(pic))
    },
    // 被盖住的页不再占用下载名额，已经装好的图留着，返回时立刻可见。
    pause() {
      near.disconnect()
      pics.forEach(pic => pic.classList.contains('ready') || Pics.stop(pic))
    },
    wake() {
      pics.forEach(pic => near.observe(pic))
    },
    destroy() {
      this.sleep()
      late.disconnect()
      for (const feed of [...this.feeds]) feed.close()
      this.onclose?.()
      el.remove()
    },
  }
}

const backHead = title => `<button class="round" data-act="back" aria-label="${esc(tide.t('back'))}">${icon('back')}</button><h1>${esc(title)}</h1>`

const stack = []
let root = null // 当前栏目的页面
const topPage = () => stack.at(-1) || root

function settle() {
  const pages = [root, ...stack].filter(Boolean)
  pages.forEach((page, i) => {
    // 看图和确认框是浮层，下面的页仍要看得见。
    const above = pages.slice(i + 1).filter(other => !other.overlay).length
    page.el.classList.toggle('under', above > 0)
    page.el.inert = i < pages.length - 1
    const rest = ['', 'pause', 'sleep'][Math.min(above, 2)]
    if (rest !== (page.rest || '')) page[rest || 'wake']?.()
    page.rest = rest
  })
  $('#bar').inert = stack.length > 0
}

function push(page) {
  stack.push(page)
  history.pushState({depth: stack.length}, '')
  $('#stack').append(page.el)
  page.el.getBoundingClientRect()
  page.el.classList.add('on')
  settle()
  return page
}

// 左滑返回和按钮都走历史记录。系统手势自带动画，按钮则先滑出再后退。
let leaving = false
function goBack() {
  const page = stack.at(-1)
  if (!page || leaving) return
  if (calm.matches || !page.el.classList.contains('page')) return history.back()
  leaving = true
  const below = stack.at(-2) || root
  below?.el.classList.remove('under')
  page.el.classList.remove('on')
  setTimeout(() => {
    leaving = false
    if (stack.at(-1) === page) history.back()
  }, 230)
}

addEventListener('popstate', event => {
  const depth = event.state?.depth || 0
  if (depth > stack.length) return history.go(stack.length - depth)
  const closed = stack.splice(depth)
  closed.reverse().forEach(page => page.destroy())
  settle()
  if (closed.length) topPage()?.onshow?.()
})

function clearStack() {
  if (!stack.length) return
  const depth = stack.length
  stack.splice(0).reverse().forEach(page => page.destroy())
  history.go(-depth)
}

// 底部的确认框，左滑返回等于取消。
function ask(text, yes, danger = false) {
  return new Promise(resolve => {
    let answer = false
    const el = make(`<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(text)}"><div class="sheet-card">
      <p>${esc(text)}</p><button class="btn ${danger ? 'danger' : 'primary'}" data-yes>${esc(yes)}</button>
      <button class="btn" data-no>${esc(tide.t('cancel'))}</button></div></div>`)
    el.addEventListener('click', event => {
      event.stopPropagation()
      const chosen = event.target.closest('[data-yes]')
      if (el.done || !(chosen || event.target === el || event.target.closest('[data-no]'))) return
      el.done = true
      answer = Boolean(chosen)
      history.back()
    })
    push({el, overlay: true, destroy() {
      el.remove()
      resolve(answer)
    }})
    $('[data-no]', el).focus({preventScroll: true})
  })
}
