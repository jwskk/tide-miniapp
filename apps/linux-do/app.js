'use strict'
const root = document.querySelector('#app')
const toast = document.querySelector('#toast')
document.documentElement.lang = tide.locale
document.title = tide.t('name')
const tabs = {latest: tide.t('latest'), top: tide.t('top'), categories: tide.t('categories'), saved: tide.t('saved'), account:tide.t('account')}
const publicCategories = [4,98,14,42,27,32,34,92,36,11,110,2].map(id => [id, tide.t('cat.' + id)])
// 译文只有英文，其他语言的界面会退回中文。中文界面以网站的分类名为准，英文界面优先用译名。
const translated = new Map(/^en\b/i.test(tide.locale) ? publicCategories : [])
let categoryNames = new Map(publicCategories)
const icons = {
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  refresh: 'M20 10a8 8 0 1 0-1 7M20 4v6h-6',
  back: 'M15 5l-7 7 7 7', next: 'M9 6l6 6-6 6', down: 'M6 9l6 6 6-6',
  save: 'M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16l-6-4z',
  original: 'M14 4h6v6M20 4l-10 10M10 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4',
  views: 'M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  replies: 'M4 19l1-4a8 8 0 0 1-1.5-4.5c0-4.2 3.8-7.5 8.5-7.5s8.5 3.3 8.5 7.5S16.7 18 12 18a10 10 0 0 1-4-1z',
  pin: 'M8 4h8M9 4v5l-4 5h14l-4-5V4M12 14v7',
  likes: 'M12 20S3 14 3 8.5C3 3 10 3 12 7c2-4 9-4 9 1.5C21 14 12 20 12 20Z',
}
const icon = key => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[key]}"/></svg>`
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const control = (key, label) => `<button class="control" data-act="${key}" aria-label="${esc(label)}">${icon(key)}</button>`
const action = (key, label) => `<button class="action" data-act="${key}">${esc(label)}</button>`
const outbound = (href, label) => `<button class="out" data-href="${esc(href)}">${esc(label)}${icon('original')}</button>`
const formatCount = new Intl.NumberFormat(tide.locale, {notation:'compact',maximumFractionDigits:1})
const library = new Map()
const screens = new Map()
const stack = []
const freshTime = 45000
let account = null
let checking = false
let resumeCount = 0
let sessionError
let writing
let current
let toastTimer

function notify(message) {
  clearTimeout(toastTimer)
  toast.textContent = message
  toast.hidden = false
  toastTimer = setTimeout(() => { toast.hidden = true }, 2000)
}

function ago(time) {
  if (!time) return ''
  const minutes = Math.floor((Date.now() - Date.parse(time)) / 60000)
  if (minutes < 1) return tide.t('now')
  if (minutes < 60) return tide.t('minutes', {n: minutes})
  if (minutes < 1440) return tide.t('hours', {n: Math.floor(minutes / 60)})
  if (minutes < 10080) return tide.t('days', {n: Math.floor(minutes / 1440)})
  return new Date(time).toLocaleDateString(tide.locale, {month:'short',day:'numeric'})
}

function metric(key, value) {
  if (value == null) return ''
  return `<span class="metric" aria-label="${esc(tide.t(key,{n:value}))}">${icon(key)}${esc(formatCount.format(value))}</span>`
}

function topicRow(item, source) {
  const saved = source === 'saved'
  const name = categoryNames.get(item.category) || tide.t('genericCategory')
  const tags = item.tags.slice(0,2).map(name => esc(tide.t('tag',{name}))).join('　')
  const label = saved && (item.type === 'Topic' ? tide.t('wholeTopic') : tide.t('floor',{n:item.number}))
  return `<button class="topic" data-id="${item.id}"${saved?' data-mark="'+item.markId+'"':''}>
    <span class="meta"><i class="mark c${Number(item.category)}"></i>
      <b>${esc(name)}</b>${item.author ? `<span class="author">${esc(item.author)}</span>` : ''}
      <time>${esc(ago(item.time))}</time></span>
    <strong>${esc(item.title)}</strong>
    ${saved ? `<span class="stats"><b class="mark-label">${esc(label)}</b><span class="tags">${esc(item.name || '')}</span></span>`
      : `<span class="stats"><span class="tags">${tags}</span>${metric('views',item.views)}${metric('replies',item.replies)}</span>`}
  </button>`
}

function skeleton() {
  return `<div class="loading" role="status" aria-label="${esc(tide.t('loading'))}">${'<div class="ghost"><i></i><i></i><i></i></div>'.repeat(6)}</div>`
}

function failure(err, href, retry='retry') {
  const messages = {verification:tide.t('error.verification'), network:tide.t('error.network'),
    timeout:tide.t('error.timeout'), forbidden:tide.t('error.forbidden'), limit:tide.t('error.limit'),
    denied:tide.t('error.denied'), too_large:tide.t('error.large'), accountChanged:tide.t('accountChanged')}
  const reason = err.code ? messages[err.code] || tide.t('error.other') : err.message
  if (retry === 'check' || err.code === 'verification' || err.code === 'forbidden') {
    const needsCheck = err.code === 'verification' || err.code === 'forbidden'
    return `<div class="error auth" role="alert">
      <strong>${esc(needsCheck ? tide.t('verifyTitle') : tide.t('error.session'))}</strong>
      <p>${esc(needsCheck ? tide.t('verifyHelp') : reason)}</p>
      ${action('login', tide.t('loginVerify'))}
      <div>${action(retry,tide.t('retry'))}${outbound(href,tide.t('site'))}</div>
      ${retry === 'check' ? action('guest',tide.t('continueGuest')) : ''}</div>`
  }
  return `<div class="error" role="alert"><strong>${esc(tide.t('error'))}</strong>
    <p>${esc(reason)}</p>${action(retry,tide.t('retry'))}${outbound(href,tide.t('site'))}</div>`
}

function accountPage() {
  if (sessionError) return failure(sessionError,Site.home,'check')
  const title = account ? '@'+account.username : tide.t('guest')
  return `<div class="profile">
    <img width="56" height="56" src="icon.png" alt="">
    <h2>${esc(title)}</h2>
    ${account ? `<b>${esc(tide.t('signed'))}</b>` : ''}
    <p>${esc(account ? tide.t('signedHint') : tide.t('accountHint'))}</p>
    ${account ? outbound(Site.home,tide.t('manage')) : action('login',tide.t('login'))}
    ${action('check',tide.t('check'))}</div>`
}

// 切换身份时同时清空已渲染的页面、内存搜索索引和过往账号的分类名称。
function resetSession(user, error, tab, prepared) {
  account = user
  writing = null
  sessionError = error
  categoryNames = new Map(publicCategories)
  library.clear()
  screens.clear()
  if (stack.length > 1) history.go(1 - stack.length)
  stack.length = 0
  // 旧请求可能在回到前台、正在复核账号时结束。临时视图由复核流程负责移除。
  root.querySelectorAll('.view:not(.cover)').forEach(view => view.remove())
  if (prepared) screens.set('latest', makeView('latest',{prepared}))
  selectTab(tab)
}

// 提示只记录上次首页是否携带登录，不保存身份，也不能用它选择个人缓存。
async function warmLatest(view, generation) {
  const hint = await tide.cache.get('latest-mode')
  if (generation !== resumeCount || !view.el.isConnected || !hint || Date.now() - hint.savedAt < freshTime) return
  view.prepared = Site.prepareLatest(hint.value)
}

// 原生窗口是否关闭只决定取消提示。账号信息一律由站点重新确认。
async function checkSession(mode) {
  if (checking) return
  checking = true
  toast.hidden = true
  const starting = mode === 'start'
  const startedAt = resumeCount
  let cover
  if (starting) {
    selectTab('latest')
    warmLatest(current,startedAt).catch(error => console.warn(error))
  } else {
    // 复用原页面和滚动位置，核对身份期间只显示不含账号信息的临时视图。
    root.inert = true
    cover = makeView(Object.hasOwn(tabs,current.type) ? current.type : 'latest')
    cover.el.classList.add('cover')
    cover.el.hidden = false
    cover.box.innerHTML = skeleton()
  }
  let user, completed, problem
  try {
    if (mode === 'login') completed = await Site.login()
    // 期间又离开过小程序时，之前发出的会话查询和预取都不能代表当前浏览器账号。
    let generation
    do {
      generation = resumeCount
      user = await Site.currentUser()
    } while (generation !== resumeCount)
  } catch (error) {
    problem = error
  } finally {
    checking = false
    root.inert = false
    cover?.el.remove()
  }
  if (problem) return resetSession(null,problem,'account')
  if (mode === 'resume' && !sessionError && account?.id === user?.id) return
  const guestLogin = mode === 'login' && !user
  // 开发模式下能够核对登录结果和加载进度，无需记录用户名、搜索词或帖子内容。
  console.info(user ? 'session: signed in' : 'session: guest')
  const keepTab = starting || (mode === 'login' && current.type === 'saved')
  const tab = keepTab ? current.type : guestLogin ? 'account' : 'latest'
  const prepared = starting && tab === 'latest' && startedAt === resumeCount
  resetSession(user,null,tab,prepared ? current.prepared : null)
  if (mode === 'login') {
    notify(user ? tide.t('loginConfirmed') : completed ? tide.t('guestAfterLogin') : tide.t('loginCancelled'))
  }
}

function makeView(type, data = {}) {
  const el = document.createElement('section')
  el.className = 'view ' + type
  el.hidden = true
  const isTab = Object.hasOwn(tabs, type)
  const title = isTab ? `<img src="icon.png" width="33" height="33" alt=""><h1>${esc(tide.t('name'))}</h1>` :
    control('back', tide.t('back')) + `<h1>${esc(data.title)}</h1>`
  let tools = control('search',tide.t('search'))
  if (type === 'detail') tools = (account ? control('save',tide.t('save')) : '') + control('original',tide.t('open'))
  else if (type === 'search') tools = ''
  else if ((type !== 'saved' || account) && type !== 'account') tools += control('refresh',tide.t('refresh'))
  const nav = isTab ? `<nav>${Object.entries(tabs).map(([key,label]) =>
    `<button data-tab="${key}" class="${account && !checking && key==='account'?'signed':''}" aria-current="${type===key?'page':'false'}">${esc(label)}</button>`).join('')}</nav>` : ''
  const form = type === 'search' ? `<form><input type="search" required maxlength="100" enterkeyhint="search"
    placeholder="${esc(tide.t('placeholder'))}" aria-label="${esc(tide.t('search'))}">${action('submit',tide.t('goSearch'))}</form>` : ''
  el.innerHTML = `<header>${title}<div class="tools">${tools}</div></header>${nav}${form}
    <main class="scroll ${['latest','top','branch'].includes(type)?'feed':''}"></main>`
  root.append(el)
  const view = {type, el, box:el.querySelector('main'), ...data}
  if (type === 'search') {
    const input = el.querySelector('input')
    input.addEventListener('input', () => {
      view.request = null
      view.q = input.value.trim()
      view.box.scrollTop = 0
      view.box.innerHTML = localResults(view.q)
    })
    el.querySelector('form').addEventListener('submit', e => {
      e.preventDefault()
      if (!view.q) return
      input.blur()
      view.box.scrollTop = 0
      load(view)
    })
    view.box.innerHTML = localResults('')
  }
  return view
}

// 用同一个视图节点保存各栏的滚动位置，只有弹出的子页才销毁。
function show(view) {
  const fromTopic = current?.type === 'detail'
  if (current) current.el.hidden = true
  current = view
  view.el.hidden = false
  toast.hidden = true
  if (checking && !root.inert) {
    view.el.querySelectorAll('.tools button').forEach(button => { button.disabled = true })
    view.box.innerHTML = skeleton()
    return
  }
  if (view.type === 'account') {
    view.box.innerHTML = accountPage()
  } else if (view.type === 'saved') {
    if (!fromTopic || view.dirty || !view.rows) showSaved(view)
  } else if (view.type === 'search') {
    if (!view.q) view.el.querySelector('input').focus()
  } else if (!view.box.hasChildNodes()) {
    load(view)
  }
}

function selectTab(type) {
  if (!screens.has(type)) screens.set(type, makeView(type))
  const view = screens.get(type)
  if (view === current) {
    view.box.scrollTop = 0
    if (type === 'saved' && !checking) showSaved(view)
    return
  }
  stack[0] = view
  show(view)
}

function push(type, data) {
  history.pushState({depth:stack.length}, '')
  const view = makeView(type, data)
  stack.push(view)
  show(view)
}

history.replaceState({depth:0}, '')
window.addEventListener('popstate', e => {
  const depth = e.state?.depth || 0
  while (stack.length > depth + 1) stack.pop().el.remove()
  show(stack.at(-1))
})

function localResults(q) {
  if (!q) return `<p class="hint">${esc(tide.t('searchHint'))}</p>`
  const hits = [...library.values()].filter(item =>
    [item.title,item.author,categoryNames.get(item.category),...item.tags].join(' ').toLowerCase().includes(q.toLowerCase()))
  return `<h2>${esc(tide.t('localHits'))}</h2>` + (hits.length ? hits.map(topicRow).join('') :
    `<p class="hint">${esc(tide.t('searchHint'))}</p>`) + outbound(Site.searchURL(q),tide.t('searchSite'))
}

async function showSaved(v, append=false) {
  const user = account
  if (!user) {
    v.box.innerHTML = `<div class="empty">${icon('save')}<strong>${esc(tide.t('loginToSave'))}</strong>
      <p>${esc(tide.t('savedHint'))}</p>${action('login',tide.t('login'))}</div>`
    return
  }
  const request = v.request = Symbol()
  const tools = v.el.querySelector('[data-act=refresh]')
  const empty = `<div class="empty">${icon('save')}<strong>${esc(tide.t('emptySaved'))}</strong>
    <p>${esc(tide.t('emptyTip'))}</p>${action('browse',tide.t('browse'))}</div>`
  let page = append ? v.page+1 : 0
  const last = append || !v.rows ? page : v.page
  const y = v.box.scrollTop
  tools.disabled = true
  if (append) v.box.querySelector('[data-act=moreSaved]').disabled = true
  else if (!v.box.querySelector('[data-mark]')) v.box.innerHTML = skeleton()
  const active = () => v.el.isConnected && user === account && request === v.request
  try {
    const rows = new Map((append ? v.rows : []).map(item=>[item.markId,item]))
    // 刷新只取先前展开过的页，切号或发起新请求时丢弃旧结果。
    let result
    while (true) {
      result = await Site.bookmarks(user,page)
      if (!active()) return
      for (const item of result.items) rows.set(item.markId,item)
      if (!result.more || page >= last) break
      page++
    }
    v.page = page
    v.dirty = false
    v.rows = [...rows.values()]
    v.box.innerHTML = v.rows.map(item=>topicRow(item,'saved')).join('') +
      (result.more ? action('moreSaved',tide.t('moreSaved')) : v.rows.length ? '' : empty)
    v.box.scrollTop = y
    console.info('loaded: bookmarks')
  } catch (err) {
    if (user !== account || !v.el.isConnected) return
    if (err.code === 'accountChanged') return resetSession(null,err,'account')
    if (!active()) return
    const message = failure(err,Site.savedURL(user),append?'moreSaved':'reloadSaved')
    if (append) {
      const more = v.box.querySelector('[data-act=moreSaved]')
      const target = more.closest('.error') || more
      target.outerHTML = message
    } else v.box.innerHTML = message
  } finally {
    if (active()) tools.disabled = false
  }
}

function drawList(v, result, previous) {
  const all = new Map(previous.map(item => [item.id,item]))
  for (const item of result.items) {
    library.set(item.id,item)
    all.set(item.id,item)
  }
  v.items = [...all.values()]
  const isSearch = v.type === 'search'
  const pinned = isSearch ? [] : v.items.filter(i => i.pinned)
  const regular = isSearch ? v.items : v.items.filter(i => !i.pinned)
  const expanded = v.box.querySelector('.pins')?.open
  const banner = pinned.length ? `<details class="pins" ${expanded?'open':''}><summary>${icon('pin')}
    <b>${esc(tide.t('pin'))}</b><span>${esc(pinned[0].title)}</span>${icon('down')}</summary>
    ${pinned.map(topicRow).join('')}</details>` : ''
  let html = isSearch ? `<h2>${esc(tide.t('allHits'))}</h2>` : ''
  html += banner + `<div class="regular">${regular.map(topicRow).join('')}</div>`
  if (!v.items.length) {
    html += `<div class="empty"><strong>${esc(isSearch?tide.t('emptySearch'):tide.t('none'))}</strong>
      ${isSearch?action('edit',tide.t('newQuery')):action('retry',tide.t('retry'))}</div>`
  }
  if (result.more && result.items.length) html += action('more', tide.t('more'))
  if (isSearch) html += outbound(Site.searchURL(v.q),tide.t('searchSite'))
  v.box.innerHTML = html
}

function drawCategories(v, categories) {
  v.categories = categories.map(c => ({...c,name:translated.get(c.id) || c.name}))
  v.box.innerHTML = v.categories.map(c => {
    categoryNames.set(c.id,c.name)
    return `<button class="category" data-cat="${c.id}"><i class="mark c${c.id}"></i>
      <span><strong>${esc(c.name)}</strong><small>${esc(c.description || '')}</small></span>${icon('next')}</button>`
  }).join('') || `<div class="empty">${esc(tide.t('none'))}${action('retry',tide.t('retry'))}</div>`
}

// 楼层里会变的部分，刷新时用来判断要不要重画。
const versionOf = p => JSON.stringify([p.html,p.likes])

function postNode(p, first) {
  const el = document.createElement('article')
  el.className = first ? 'article' : 'reply'
  el.dataset.floor = p.id
  el.version = versionOf(p)
  const author = p.author || tide.t('genericCategory')
  el.innerHTML = `<div class="byline">
    <b class="initial">${esc([...author][0].toUpperCase())}</b>
    <div><strong>${esc(author)}</strong><time>${esc(ago(p.time))}</time></div>
    ${p.replyTo ? `<small>${esc(tide.t('replyTo',{n:p.replyTo}))}</small>` : ''}
    <span>${esc(first?tide.t('author'):tide.t('floor',{n:p.number}))}</span>
    </div><div class="prose"></div><div class="post-actions">
      <button class="out" data-act="reply" data-floor-number="${p.number}" aria-label="${esc(tide.t('reply') + ' ' + tide.t('floor',{n:p.number}))}">${icon('replies')}${esc(tide.t('reply'))}</button>
      ${p.likes ? metric('likes',p.likes) : ''}
      ${account ? `<button class="control" data-act="savePost" data-post="${p.id}" disabled>${icon('save')}</button>` : ''}
    </div>`
  el.querySelector('.prose').append(Site.content(p.html))
  return el
}

function addPosts(v, posts) {
  const replies = v.box.querySelector('.replies')
  replies.append(...posts.map(p => postNode(p,false)))
  v.box.querySelector('footer').innerHTML = v.remaining.length
    ? action('morePosts',tide.t('morePosts'))
    : `<p class="hint">${esc(replies.childElementCount?tide.t('end'):tide.t('emptyReplies'))}</p>`
  updateBookmark(v)
}

function drawTopic(v, data) {
  const {posts, remaining, title} = data
  v.remaining = remaining
  v.asked = new Set()
  v.box.innerHTML = `<h2 class="headline">${esc(title)}</h2><div class="lead"></div>
    <h2 class="reply-title">${esc(tide.t('comment'))}</h2><div class="replies"></div><footer></footer>`
  v.box.querySelector('.lead').append(postNode(posts[0],true))
  addPosts(v,posts.slice(1))
}

function updateBookmark(v) {
  for (const button of v.el.querySelectorAll('[data-act=save],[data-act=savePost]')) {
    const post = button.dataset.post
    const active = Boolean(v.marks?.[post ? 'Post:'+post : 'Topic:'+v.item.id])
    button.disabled = !v.marks || Boolean(writing)
    button.setAttribute('aria-pressed',String(active))
    const label = post ? (active?'removePost':'savePost') : (active?'remove':'save')
    button.setAttribute('aria-label',tide.t(label))
  }
}

// 只在官网确认后更新图标。提交前如遇到切号或重新回到前台，放弃旧会话的操作。
async function toggleBookmark(v, post) {
  const user = account
  if (!user || writing || !v.marks) return
  const generation = resumeCount
  const op = writing = Symbol()
  const type = post ? 'Post' : 'Topic'
  const target = post ? Number(post) : v.item.id
  const key = type + ':' + target
  const markId = v.marks[key]
  const saved = screens.get('saved')
  if (saved) saved.dirty = true
  const active = () => user === account && resumeCount === generation && !checking && op === writing
  updateBookmark(v)
  try {
    const id = await Site.changeBookmark(user,{type,target,markId},active)
    if (!active()) return
    if (id) v.marks[key] = id
    else delete v.marks[key]
    console.info(id ? 'bookmark: added' : 'bookmark: removed')
    if (current === v) notify(tide.t(id?'added':'removed'))
  } catch (err) {
    if (!active()) return
    if (err.code === 'accountChanged') return resetSession(null,err,'account')
    console.warn('bookmark: '+ (err.code || 'rejected'))
    notify(tide.t(err.code === 'forbidden' ? 'syncDenied' : 'syncFail'))
    if (current === v) refreshMarks(v)
  } finally {
    if (writing === op) {
      writing = null
      if (!checking && current.type === 'detail') {
        if (current !== v || generation !== resumeCount) refreshMarks(current)
        else updateBookmark(v)
      }
      if (!checking && current.type === 'saved') showSaved(current)
    }
  }
}

// 屏幕顶端的那一楼和它的位置。keep 用来跳过即将移除的楼层。
function topFloor(v, keep = () => true) {
  const top = v.box.getBoundingClientRect().top
  for (const el of v.box.querySelectorAll('[data-floor]')) {
    const box = el.getBoundingClientRect()
    if (box.bottom > top + 1 && keep(Number(el.dataset.floor))) return {id:Number(el.dataset.floor),y:box.top}
  }
}

// 改动内容，但让屏幕上正看着的那一楼留在原处。
function inPlace(v, change, keep) {
  const place = topFloor(v,keep)
  change()
  const el = place && v.box.querySelector('[data-floor="'+place.id+'"]')
  if (el) v.box.scrollTop += el.getBoundingClientRect().top - place.y
}

// 从原帖回来后更新回复：已翻到的楼层都留着，只重画有变化的，移除已删除的。
async function mergePosts(v, data, active) {
  const find = id => v.box.querySelector('[data-floor="'+id+'"]')
  const added = data.remaining.filter(id=>!v.asked.has(id) && !v.remaining.includes(id) && !find(id))
  // 已经读到末尾就把新回复接上，否则留给「继续加载回复」，不打乱顺序。
  const batch = v.remaining.length ? [] : added.slice(0,20)
  const extra = batch.length ? await Site.posts(v.item.id,batch,account) : []
  if (!active()) return
  batch.forEach(id=>v.asked.add(id))
  const alive = new Set([...data.posts.map(p=>p.id),...data.remaining])
  let grown = added.length > 0
  inPlace(v,() => {
    for (const el of v.box.querySelectorAll('.reply')) if (!alive.has(Number(el.dataset.floor))) el.remove()
    const replies = v.box.querySelector('.replies')
    for (const p of [...data.posts,...extra]) {
      const old = find(p.id)
      if (old?.version === versionOf(p)) continue
      const el = postNode(p,p.number === 1)
      if (old) {
        el.classList.toggle('focused',old.classList.contains('focused'))
        old.replaceWith(el)
        continue
      }
      grown = true
      const before = [...replies.children].findLast(row=>Number(row.dataset.floor) < p.id)
      if (before) before.after(el)
      else replies.prepend(el)
    }
    v.remaining = data.remaining.filter(id=>!v.asked.has(id) && !find(id))
    addPosts(v,[])
  },id=>alive.has(id))
  tide.cache.set(cacheKey('topic:' + v.item.id),data).catch(error=>console.warn(error))
  if (grown && current === v) notify(tide.t('newReplies'))
}

// 返回前台只刷新书签，看过原站页面后（v.stale）连同回复一起刷新，都保留已经翻到的楼层和滚动位置。
async function refreshMarks(v) {
  // 首屏还没显示出来，直接重新加载。
  if (v.stale && !v.box.querySelector('.replies')) {
    v.stale = false
    return load(v,{refresh:true})
  }
  const token = v.markRequest = Symbol()
  const active = () => v.el.isConnected && token === v.markRequest
  const withPosts = v.stale
  // 迟到的首屏刷新会重画整页，丢掉已翻到的楼层。
  if (withPosts) v.request = null
  v.marks = null
  updateBookmark(v)
  inPlace(v,() => v.box.querySelector('.mark-error')?.remove())
  try {
    const data = await Site.topic(v.item.id,account)
    if (!active()) return
    if (withPosts) {
      await mergePosts(v,data,active)
      if (!active()) return
      v.stale = false
    }
    v.marks = data.marks
    updateBookmark(v)
    if (v.focusPost) await focusSavedPost(v)
  } catch (err) {
    if (!active()) return
    if (err.code === 'accountChanged') return resetSession(null,err,'account')
    const label = tide.t(withPosts ? 'retryReplies' : 'retryMarks')
    inPlace(v,() => v.box.insertAdjacentHTML('afterbegin',`<div class="mark-error">${action('retryMarks',label)}</div>`))
    if (withPosts && current === v) notify(tide.t('refreshFailed'))
  }
}

async function morePosts(v) {
  // 已开始追加回复时，迟到的首屏刷新不应覆盖当前的楼层流。
  v.request = null
  const footer = v.box.querySelector('footer')
  footer.textContent = tide.t('loading')
  const batch = v.remaining.slice(0,20)
  try {
    const posts = await Site.posts(v.item.id,batch,account)
    if (!v.el.isConnected) return
    // 定位收藏楼层也可能取回同一条回复，使用本批 ID 而非数组下标推进。
    v.remaining = v.remaining.filter(id=>!batch.includes(id))
    batch.forEach(id=>v.asked.add(id))
    addPosts(v,posts.filter(post=>!v.box.querySelector('[data-floor="'+post.id+'"]')))
  } catch (err) {
    if (!v.el.isConnected) return
    if (err.code === 'accountChanged') return resetSession(null,err,'account')
    footer.innerHTML = failure(err,Site.original(v.item.id),'morePosts')
  }
}

// 官网可收藏数百楼后的回复。按 ID 单独读取目标，避免为定位它遍历所有中间页。
async function focusSavedPost(v) {
  const id = v.focusPost
  const selector = '[data-floor="'+id+'"]'
  v.box.querySelector('.focus-error')?.remove()
  let el = v.box.querySelector(selector)
  if (!el) {
    try {
      const [post] = await Site.posts(v.item.id,[id],account)
      if (!v.el.isConnected || v.focusPost !== id) return
      el = v.box.querySelector(selector)
      if (!el) {
        if (!post) return notify(tide.t('postMissing'))
        el = postNode(post,false)
        v.box.querySelector('.replies').prepend(el)
        v.remaining = v.remaining.filter(n=>n!==id)
        if (!v.remaining.length) v.box.querySelector('footer').textContent=tide.t('end')
        updateBookmark(v)
      }
    } catch (err) {
      if (!v.el.isConnected) return
      if (err.code === 'accountChanged') return resetSession(null,err,'account')
      v.box.insertAdjacentHTML('afterbegin',`<div class="focus-error">${action('retryFocus',tide.t('retryFocus'))}</div>`)
      return
    }
  }
  el.classList.add('focused')
  el.scrollIntoView({block:'start'})
  v.focusPost = null
}

// 登录后的内容按账号分开缓存。
const cacheKey = resource => account ? 'u' + account.id + ':' + resource : resource

// 只有本次请求仍属于此页时才接纳结果，旧搜索和后台刷新不能覆盖新内容。
async function load(v, {append=false, refresh=false} = {}) {
  const {box,type,item,category,q} = v
  const detail = type === 'detail'
  const search = type === 'search'
  const kind = category || type
  // 缓存页和最新响应各绘制一次，都从同一份前页列表开始合并。
  const previous = append ? v.items : []
  const page = append ? v.page + 1 : search ? 1 : 0
  const user = account
  const resource = detail ? 'topic:' + item.id : search ? 'search:' + page + ':' + q :
    category ? 'category:' + category.id + ':' + page : type + ':' + page
  const key = cacheKey(resource)
  const prepared = v.prepared
  delete v.prepared
  const href = detail ? Site.original(item.id) : search ? Site.searchURL(q) : Site.url(kind)
  const fetchPage = async () => {
    if (user !== account) throw Object.assign(new Error(tide.t('accountChanged')), {code:'accountChanged'})
    if (detail) return Site.topic(item.id,user)
    if (search) return Site.search(q,page,user)
    if (type === 'categories') return Site.categories(user)
    const data = await (prepared ? prepared(user) : Site.feed(kind,page,user))
    // 内容相同时 SDK 只更新缓存时间，不再触发渲染。
    if (type === 'latest' && !page && user === account && v.el.isConnected)
      tide.cache.set('latest-mode',Boolean(user)).catch(error => console.warn(error))
    return data
  }
  const request = Symbol()
  v.request = request
  if (detail && user) {
    v.marks = null
    v.markRequest = request
    updateBookmark(v)
  }
  const refreshButton = v.el.querySelector('[data-act=refresh]')
  if (refreshButton) refreshButton.disabled = true
  if (append) {
    box.querySelector('[data-act=more]').disabled = true
  } else if (!refresh || !v.items?.length) {
    box.innerHTML = skeleton()
  }
  try {
    let stale = false
    const result = await tide.cache.show(key, fetchPage, (result,info) => {
      if (!v.el.isConnected) return
      // 翻页会停止首屏重绘，但不能把复核失败时 SDK 返回的缓存当成有效书签。
      if (info.error?.code === 'accountChanged' && user === account) return resetSession(null,info.error,'account')
      if (info.error) stale = true
      if (v.request !== request) return
      if (info.error) {
        if (['verification','forbidden'].includes(info.error.code)) {
          box.insertAdjacentHTML('afterbegin',failure(info.error,href))
          box.scrollTop = 0
        }
        if (current === v) notify(tide.t('cache'))
        return
      }
      const y = box.scrollTop
      if (detail) drawTopic(v,result)
      else if (type === 'categories') drawCategories(v,result)
      else drawList(v,result,previous)
      if (!info.cached) console.info('loaded: ' + type)
      v.page = page
      box.scrollTop = y
    }, {fresh: refresh || append || (detail && user) ? 0 : freshTime})
    if (detail && user && v.el.isConnected && v.markRequest === request) {
      if (stale) {
        box.insertAdjacentHTML('afterbegin',`<div class="mark-error">${action('retryMarks',tide.t('retryMarks'))}</div>`)
        return
      }
      v.marks = result.marks
      updateBookmark(v)
      if (v.focusPost) await focusSavedPost(v)
    }
  } catch (err) {
    if (!v.el.isConnected || v.request !== request) return
    if (err.code === 'accountChanged') return resetSession(null,err,'account')
    if (append) {
      const more = box.querySelector('[data-act=more]')
      const target = more.closest('.error') || more
      target.outerHTML = failure(err,href,'more')
    } else {
      box.innerHTML = failure(err,href) + (search ? localResults(q) : '')
    }
  } finally {
    if (v.request === request && refreshButton) refreshButton.disabled = false
  }
}

root.addEventListener('click', async event => {
  const button = event.target.closest('button,a[data-href]')
  if (!button) return
  const {tab,id,cat,act,href,mark,post} = button.dataset
  if (tab) return selectTab(tab)
  if (cat) {
    const category = current.categories.find(c => c.id === Number(cat))
    return push('branch',{category,title:category.name})
  }
  if (id) {
    const saved = mark && current.rows.find(row=>row.markId===Number(mark))
    const item = library.get(Number(id)) || saved
    library.set(item.id,item)
    push('detail',{title:tide.t('detail'),item,focusPost:saved?.type === 'Post' ? saved.target : null})
    updateBookmark(current)
    return
  }
  if (href || act === 'original' || act === 'reply') {
    event.preventDefault()
    const post = act === 'reply' ? Number(button.closest('[data-floor]').dataset.floor) : null
    return openSite(href || Site.original(current.item.id,button.dataset.floorNumber),post)
  }
  switch (act) {
    case 'login': await checkSession('login'); break
    case 'check': await checkSession('check'); break
    case 'guest': resetSession(null,null,'latest'); break
    case 'back': history.back(); break
    case 'browse': selectTab('latest'); break
    case 'moreSaved': showSaved(current,true); break
    case 'reloadSaved': showSaved(current); break
    case 'refresh':
      if (current.type === 'saved') return showSaved(current)
      load(current,{refresh:true}); break
    case 'retry': load(current,{refresh:true}); break
    case 'more': load(current,{append:true}); break
    case 'morePosts': morePosts(current); break
    case 'retryMarks': refreshMarks(current); break
    case 'retryFocus': focusSavedPost(current); break
    case 'savePost':
    case 'save': await toggleBookmark(current,post); break
    case 'search': push('search',{title:tide.t('search'),q:''}); break
    case 'edit': current.el.querySelector('input').select(); break
  }
})

// 网页盖在小程序上面，关掉后还在原来的位置。关闭时不会触发 onresume，看过 LINUX DO 自己的页面后要在这里核对。
async function openSite(address, post) {
  const view = current
  try {
    await tide.openPage(address)
  } catch (error) {
    // 连点两下、或小程序已被关掉，都不算打不开。
    if (!['limit','cancelled'].includes(error.code)) notify(tide.t('error.open'))
    return
  }
  if (!Site.owns(address)) return
  if (view.type === 'detail') view.stale = true
  await recheck(post)
}

// 离开过之后重新核对账号，再更新正看着的话题或收藏。post 是点了「去原帖回复」的那一楼。
// 返回 false 表示这一页没有要核对的。
async function recheck(post) {
  resumeCount++
  if (checking) return true
  const previous = current
  // 游客看的都是公开内容，在原帖页面登录后可以回到刚才那一楼。
  const reading = !account && previous.stale && {item:previous.item,
    focusPost:post || (previous.box.scrollTop > 40 ? topFloor(previous)?.id : null)}
  await checkSession('resume')
  if (previous !== current) {
    if (!reading || !account) return true
    // 重置时已经要求退回第一层，等它完成才能再打开话题。
    if (history.state?.depth) await new Promise(done=>window.addEventListener('popstate',done,{once:true}))
    push('detail',{title:tide.t('detail'),...reading})
    updateBookmark(current)
    notify(tide.t('loginConfirmed'))
    return true
  }
  if (account && current.type === 'saved') {
    showSaved(current)
    return true
  }
  if (current.type === 'detail' && (account || current.stale)) {
    const saved = screens.get('saved')
    if (saved) saved.dirty = true
    refreshMarks(current)
    return true
  }
  return false
}

tide.app.onresume = async ({away}) => {
  if (await recheck()) return
  // 已经向下翻页时不替换列表，避免回到程序后丢失当前位置。
  if (away > 180000 && ['latest','top'].includes(current.type) && !current.page && current.box.scrollTop < 40)
    load(current,{refresh:true})
}
checkSession('start')
