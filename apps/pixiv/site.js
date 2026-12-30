'use strict'
// pixiv 的地址、会话、解析和分级过滤都在这里。登录凭据由潮汐管理，小程序看不到。
const Site = (() => {
  const base = 'https://www.pixiv.net'
  const referer = base + '/'
  const lang = /^zh/i.test(tide.locale) ? (/hant|[-_](tw|hk|mo)/i.test(tide.locale) ? 'zh_tw' : 'zh')
    : (/^(ja|ko)/i.exec(tide.locale)?.[0].toLowerCase() || 'en')
  const fail = (code, extra) => Object.assign(new Error(code), {code, ...extra})
  const sleep = ms => new Promise(done => setTimeout(done, ms))
  const enc = encodeURIComponent

  // ----- 请求 -----
  // 同时最多三个请求。遇到 429 后先停一会儿，期间不再打扰网站。
  let running = 0
  let coolUntil = 0
  const waiting = []
  async function slot(run) {
    if (running >= 3) await new Promise(go => waiting.push(go))
    else running++
    try {
      return await run()
    } finally {
      if (waiting.length) waiting.shift()()
      else running--
    }
  }

  async function request(path, {user = null, form, sure = false, accept = 'application/json'} = {}) {
    const left = Math.ceil((coolUntil - Date.now()) / 1000)
    if (left > 0) throw fail('rate', {seconds: left})
    const options = {
      credentials: user ? 'include' : 'omit', timeout: 20000,
      headers: {accept, 'x-requested-with': 'XMLHttpRequest'},
    }
    if (form) {
      options.method = 'POST'
      options.headers['content-type'] = 'application/x-www-form-urlencoded; charset=UTF-8'
      options.body = new URLSearchParams(form).toString()
    }
    const send = () => slot(() => tide.fetch(base + path, options))
    let res
    try {
      res = await send()
    } catch (error) {
      // 读取偶尔会断一次，重试一次就好。写入从不自动重发。
      if (form || error.code !== 'network') throw error
      await sleep(700)
      res = await send()
    }
    if (res.status === 429) {
      const seconds = Math.min(120, Math.max(5, Number(res.headers['retry-after']) || 30))
      coolUntil = Date.now() + seconds * 1000
      throw fail('rate', {seconds})
    }
    // 潮汐与其他标签共享登录。回应属于别的账号时不能使用。
    const owner = res.headers['x-userid']
    if (user?.id && owner && owner !== user.id) throw fail('session')
    // 登录过期时网站照样给游客的回答。结果要当真的，没写明是谁就再问一次。
    if (sure && res.status === 200 && !owner && (await currentUser())?.id !== user.id) throw fail('session')
    if ([400, 401, 403].includes(res.status)) throw fail(user ? 'session' : 'login', {status: res.status})
    if (res.status === 404) throw fail('missing')
    if (res.status !== 200) throw fail('http', {status: res.status})
    return res.text
  }

  async function get(path, options) {
    const text = await request(path + (path.includes('?') ? '&' : '?') + 'lang=' + lang, options)
    let data
    try {
      data = JSON.parse(text)
    } catch {
      throw fail('changed')
    }
    if (data?.error || data?.body == null) throw fail('changed')
    return data.body
  }

  // ----- 图片 -----
  const pic = url => typeof url === 'string' && /^https:\/\/([\w-]+\.)*pximg\.net\//.test(url) ? url : ''
  const image = url => tide.image(url, {referer})
  // 列表给的是裁成方形的小图，换成同一张图保持比例的版本。webp 与网站自己的列表相同，只有 jpg 的三分之一大。
  // 列表、作品页和全屏都用这个地址垫底，装过一次就不用再装。
  function preview(url) {
    const m = /\/img\/((?:\d+\/){6}\d+(?:_p0)?)_[a-z]+1200\.jpg$/.exec(url)
    return m ? 'https://i.pximg.net/c/540x540_10_webp/img-master/img/' + m[1] + '_master1200.jpg' : url
  }

  // ----- 作品 -----
  // pixiv 给什么就显示什么。0 全年龄，1 R-18，2 R-18G；拿不到分级的当作 0。
  const rating = raw => Number(raw.xRestrict ?? raw.x_restrict) || 0
  // 账号设置不允许时，网站用这样的图代替作品。
  const veil = url => /\/common\/images\/limit_(r18g?|sanity_level)/.test(url || '')

  function card(raw) {
    const veiled = veil(raw.url)
    const thumb = veiled ? '' : pic(raw.url)
    return {
      id: String(raw.id), title: String(raw.title || ''),
      kind: Number(raw.illustType ?? raw.type) || 0,
      w: Number(raw.width) || 1, h: Number(raw.height) || 1,
      pages: Number(raw.pageCount ?? raw.page_count) || 1,
      ai: Number(raw.aiType ?? raw.ai_type) === 2,
      rating: rating(raw), veiled, thumb: preview(thumb), square: thumb,
      user: {id: String(raw.userId ?? raw.user_id ?? ''),
        name: String(raw.userName ?? raw.author_details?.user_name ?? ''), avatar: pic(raw.profileImageUrl)},
    }
  }

  // 所有列表都经过这里，只去掉广告和已删除、非公开的空条目。
  function sift(list) {
    if (!Array.isArray(list)) throw fail('changed')
    return list.filter(raw => raw?.id && !raw.isAdContainer && raw.visible !== false && (!raw.isMasked || veil(raw.url))).map(card)
  }

  // ----- 列表 -----
  // 原创、男女和 AI 榜只有“综合”才有。R-18 榜单只给设置里允许的账号，R-18G 要更高一级。
  const modes = (type, user) => [
    ...['daily', 'weekly', 'monthly', 'rookie'], ...(type === 'all' ? ['original', 'male', 'female', 'daily_ai'] : []),
    ...(user?.level >= 1 ? ['daily_r18', 'weekly_r18', ...(type === 'all' ? ['male_r18', 'female_r18', 'daily_r18_ai'] : [])] : []),
    ...(user?.level >= 2 ? ['r18g'] : []),
  ]
  const adult = mode => mode.includes('r18')

  // 普通榜单不带登录，回应与账号无关，因此缓存也不用区分账号。R-18 榜单的内容只给登录的账号。
  async function ranking(type, mode, page, account) {
    const user = adult(mode) ? account : null
    let body
    try {
      body = await get(`/touch/ajax/ranking/illust?mode=${mode}&type=${type}&page=${page}`, {user})
    } catch (error) {
      if (page > 1 && ['missing', 'login', 'http'].includes(error.code)) return {items: [], next: null}
      throw error
    }
    if (!Array.isArray(body.ranking)) throw fail('changed')
    if (!body.ranking.length) return {items: [], next: null}
    const ranks = new Map(body.ranking.map(row => [String(row.illustId), Number(row.rank)]))
    const details = await get('/touch/ajax/illust/details/many?' + ids('illust_ids', ranks.keys()), {user})
    if (user && page === 1 && !details.illust_details?.length) throw fail('limited', {rating: mode === 'r18g' ? 2 : 1})
    const items = sift(details.illust_details).map(item => ({...item, rank: ranks.get(item.id)})).sort((a, b) => a.rank - b.rank)
    return {items, next: details.illust_details.length ? page + 1 : null}
  }

  const ids = (name, list) => [...list].map(id => `${name}%5B%5D=${enc(id)}`).join('&')

  // 类型要靠不同的路径区分：/artworks/ 会忽略 type 参数。
  const searches = {
    all: ['artworks', 'all', 'illustManga'], illust: ['illustrations', 'illust', 'illust'],
    manga: ['manga', 'manga', 'manga'], ugoira: ['illustrations', 'ugoira', 'illust'],
  }
  async function search(word, type, page, user) {
    const [path, kind, field] = searches[type]
    const body = await get(`/ajax/search/${path}/${enc(word)}?word=${enc(word)}&order=date_d&mode=all&p=${page}&s_mode=s_tag&type=${kind}`, {user})
    const result = body[field]
    return {items: sift(result?.data), next: result.data.length && page < (Number(result.lastPage) || 1) ? page + 1 : null}
  }

  async function suggest(word) {
    const body = await get('/touch/ajax/search/autocomplete?keyword=' + enc(word))
    if (!Array.isArray(body.candidates)) throw fail('changed')
    return body.candidates.filter(row => row.tag_name)
      .map(row => ({name: String(row.tag_name), translation: String(row.tag_translation || '')}))
  }

  // 每次请求都是新的一批，没有页码。
  async function discover(user, round) {
    const body = await get('/ajax/discovery/artworks?mode=all&limit=30', {user})
    const items = sift(body.thumbnails?.illust)
    return {items, next: items.length ? round + 1 : null}
  }

  async function following(user, page) {
    const body = await get(`/ajax/follow_latest/illust?p=${page}&mode=all`, {user})
    const byId = new Map(body.thumbnails?.illust?.map(raw => [String(raw.id), raw]))
    if (!Array.isArray(body.page?.ids)) throw fail('changed')
    return {items: sift(body.page.ids.map(id => byId.get(String(id)))), next: body.page.isLastPage || !body.page.ids.length ? null : page + 1}
  }

  async function bookmarks(user, offset) {
    const body = await get(`/ajax/user/${user.id}/illusts/bookmarks?tag=&offset=${offset}&limit=48&rest=show`, {user})
    const items = sift(body.works)
    const next = offset + 48
    return {items, next: body.works.length && next < body.total ? next : null}
  }

  async function people(user, offset) {
    const body = await get(`/ajax/user/${user.id}/following?offset=${offset}&limit=24&rest=show`, {user})
    if (!Array.isArray(body.users)) throw fail('changed')
    const next = offset + 24
    return {
      items: body.users.map(row => ({id: String(row.userId), name: String(row.userName),
        avatar: pic(row.profileImageUrl), about: String(row.userComment || '')})),
      next: body.users.length && next < body.total ? next : null,
    }
  }

  // ----- 作品页 -----
  // 同一作者的全部作品编号，由新到旧，与网页从左到右的顺序相同。网站只给当前作品两侧各六个的内容，其余按编号再取。
  function neighbours(map) {
    const list = Object.keys(map || {}).sort((a, b) => b - a)
    return list.length > 1 ? {ids: list, items: sift(Object.values(map).filter(Boolean))} : null
  }

  async function work(id, user) {
    const raw = await get('/ajax/illust/' + enc(id), {user})
    // 游客看 R-18 时网站给空地址。账号没开 R-18G 时网站仍会给出地址，只是自己不显示，这里同样不显示。
    const picture = raw.urls?.regular
    if (user && (rating(raw) > user.level || veil(picture))) throw fail('limited', {rating: rating(raw)})
    if (!pic(picture) || veil(picture)) throw fail(user ? 'changed' : 'login', {rating: rating(raw)})
    const count = Number(raw.pageCount) || 1
    let sheets = [{urls: raw.urls, width: raw.width, height: raw.height}]
    if (count > 1) sheets = await get(`/ajax/illust/${enc(id)}/pages`, {user})
    if (!Array.isArray(sheets) || !sheets.length) throw fail('changed')
    const item = card({...raw, url: raw.urls.thumb || raw.urls.small})
    return {
      ...item, thumb: preview(pic(raw.urls.small)) || item.thumb,
      // 动图第 0 帧的地址，用来判断扩展名。游客有时拿不到。
      frame: /_ugoira0\.(jpg|png|gif)$/.exec(raw.urls.original || '')?.[1] || '',
      sheets: sheets.map(page => ({small: preview(pic(page.urls.small)), spare: pic(page.urls.small), large: pic(page.urls.regular),
        w: Number(page.width) || 1, h: Number(page.height) || 1})),
      about: String(raw.description || ''), time: raw.createDate,
      tags: (raw.tags?.tags || []).filter(tag => tag.tag).map(tag => ({name: String(tag.tag),
        translation: String(Object.values(tag.translation || {}).find(Boolean) || '')})),
      views: raw.viewCount, likes: raw.likeCount, marks: raw.bookmarkCount,
      commentsOff: Boolean(raw.commentOff), canMark: raw.isBookmarkable !== false,
      marked: Boolean(raw.bookmarkData), near: neighbours(raw.userIllusts),
    }
  }

  // 动图的每帧时长和取帧地址。只接受 work() 给出的作品，账号不能看的在那里已经拦下。
  async function ugoira(item, user) {
    const body = await get(`/ajax/illust/${enc(item.id)}/ugoira_meta`, {user})
    const place = /^https:\/\/i\.pximg\.net\/img-zip-ugoira\/(img\/(?:\d+\/){6}\d+)_ugoira/.exec(body.originalSrc || '')?.[1]
    if (!place || !Array.isArray(body.frames) || !body.frames.length) throw fail('changed')
    return {base: `https://i.pximg.net/img-original/${place}_ugoira`, delays: body.frames.map(row => Math.min(10_000, Math.max(10, Number(row.delay) || 100))),
      files: body.frames.map(row => String(row.file || '')), zip: pic(body.originalSrc), small: pic(body.src)}
  }

  const file = (url, signal) => tide.file(url, {referer, signal})
  // tide.file 不会打开人机验证，要先用普通请求让潮汐显示验证页。
  const check = url => tide.fetch(url, {method: 'HEAD', credentials: 'omit', timeout: 20000})

  async function related(id, cursor, user) {
    if (!cursor) {
      const body = await get(`/ajax/illust/${enc(id)}/recommend/init?limit=18`, {user})
      const rest = (body.nextIds || []).map(String)
      return {items: sift(body.illusts), next: rest.length ? rest : null}
    }
    const body = await get('/ajax/illust/recommend/illusts?' + ids('illust_ids', cursor.slice(0, 18)), {user})
    const rest = cursor.slice(18)
    return {items: sift(body.illusts), next: rest.length ? rest : null}
  }

  // 收藏后的“相似作品”：先用网页手机版收藏后的那个接口，滑到末尾再接上相关作品。
  async function similar(id, cursor, user) {
    if (cursor) return related(id, cursor === 'related' ? null : cursor, user)
    const body = await get(`/touch/ajax/recommender/related/illust?illust_id=${enc(id)}&limit=20&recommend_zone=booster`, {user})
    const byId = new Map(body.illusts?.map(raw => [String(raw.id), raw]))
    if (!Array.isArray(body.related)) throw fail('changed')
    return {items: sift(body.related.map(key => byId.get(String(key)))), next: 'related'}
  }

  const comment = raw => ({id: String(raw.id), user: {id: String(raw.userId), name: String(raw.userName || ''), avatar: pic(raw.img)},
    text: String(raw.comment || ''), stamp: /^\d+$/.test(raw.stampId || '') ? String(raw.stampId) : '',
    time: String(raw.commentDate || ''), replies: Boolean(raw.hasReplies),
    to: String(raw.replyToUserName || '')})

  async function comments(id, offset, limit, user) {
    const body = await get(`/ajax/illusts/comments/roots?illust_id=${enc(id)}&offset=${offset}&limit=${limit}`, {user})
    if (!Array.isArray(body.comments)) throw fail('changed')
    return {items: body.comments.map(comment), next: body.hasNext && body.comments.length ? offset + body.comments.length : null}
  }

  async function replies(id, page, user) {
    const body = await get(`/ajax/illusts/comments/replies?comment_id=${enc(id)}&page=${page}`, {user})
    if (!Array.isArray(body.comments)) throw fail('changed')
    // 网站从新到旧给出，对话要从旧到新读。
    return {items: body.comments.map(comment).reverse(), next: body.hasNext ? page + 1 : null}
  }

  // ----- 作者 -----
  async function author(id, user) {
    const profile = await get(`/ajax/user/${enc(id)}?full=1`, {user})
    if (!profile.name) throw fail('changed')
    const all = await get(`/ajax/user/${enc(id)}/profile/all`, {user})
    const newest = map => Object.keys(map || {}).sort((a, b) => b - a)
    return {id: String(id), name: String(profile.name), avatar: pic(profile.imageBig) || pic(profile.image),
      followed: profile.isFollowed === true, about: String(profile.comment || ''), link: link(profile.webpage) || '', following: Number(profile.following) || 0,
      illust: newest(all.illusts), manga: newest(all.manga)}
  }

  // 作者可能有几千个作品：编号一次拿全，内容按屏幕需要一批批取。
  async function authorWorks(id, list, offset, user) {
    const batch = list.slice(offset, offset + 30)
    if (!batch.length) return {items: [], next: null}
    const body = await get(`/ajax/user/${enc(id)}/profile/illusts?${ids('ids', batch)}&work_category=illustManga&is_first_page=0`, {user})
    return {items: sift(batch.map(key => body.works?.[key])), next: offset + 30 < list.length ? offset + 30 : null}
  }

  // ----- 登录与收藏 -----
  const loginURL = 'https://accounts.pixiv.net/login?return_to=' + enc(base + '/') + '&lang=' + lang
  const login = () => tide.login(loginURL, {until: base + '/'})

  async function currentUser() {
    const state = (await get('/touch/ajax/user/self/status', {user: {}})).user_status
    if (typeof state?.is_logged_in !== 'boolean') throw fail('changed')
    if (!state.is_logged_in) return null
    if (!/^\d+$/.test(state.user_id)) throw fail('changed')
    // level：账号的浏览设置，0 不显示 R-18，1 显示 R-18，2 连 R-18G 也显示。
    return {id: String(state.user_id), name: String(state.user_name || ''), level: Number(state.user_x_restrict) || 0,
      avatar: Object.values(state.profile_img || {}).map(pic).find(Boolean) || ''}
  }

  const markOf = async (id, user) => (await get('/ajax/illust/' + enc(id), {user})).bookmarkData?.id

  // 写入要的令牌在网页里，放进表单的 tt。官网放在 x-csrf-token 请求头，潮汐不会发送。
  async function tokenIn(path, user) {
    const html = await request(path, {user, accept: 'text/html'})
    const token = /\\?"token\\?":\\?"([0-9a-f]{32})\\?"/.exec(html)?.[1]
    if (!token) throw fail('changed')
    return token
  }

  // 官网收藏的新接口只认请求头里的令牌，所以用仍然有效的旧接口。
  // 取消收藏要传“收藏编号”。传作品编号时网站同样回答成功，却什么也没做，因此取消后再确认一次。
  async function setBookmark(id, wanted, user) {
    const before = await markOf(id, user)
    if (Boolean(before) === wanted) return
    const token = await tokenIn('/artworks/' + enc(id), user)
    const form = wanted ? {mode: 'add_bookmark_illust', restrict: '0', tag: '', id, tt: token}
      : {mode: 'delete_bookmark_illust', id: before, tt: token}
    let answer
    try {
      answer = JSON.parse(await request('/touch/ajax_api/ajax_api.php', {user, form}))
    } catch (error) {
      throw error.code ? error : fail('changed')
    }
    if (!answer?.isSucceed || (!wanted && await markOf(id, user))) throw fail('changed')
  }

  async function followed(id, user) {
    const {isFollowed} = await get(`/ajax/user/${enc(id)}?full=0`, {user, sure: true})
    if (typeof isFollowed !== 'boolean') throw fail('changed')
    return isFollowed
  }

  // 关注（公开）用网页的接口，取消用触屏版的：网页取消的那个接口不认表单里的令牌，回答 200 却什么也没做。
  // 网站怎么回答都不算数，写完再读；刚写完可能读到旧的，隔一会儿再读一次。写入不自动重发。
  // 先读一次：已经是想要的状态就不写，免得把非公开的关注改成公开。
  async function setFollow(id, wanted, user) {
    if (await followed(id, user) === wanted) return
    const tt = await tokenIn('/users/' + enc(id), user)
    let problem = null
    try {
      if (wanted) await request('/bookmark_add.php', {user, form: {mode: 'add', type: 'user', user_id: id, tag: '', restrict: '0', format: 'json', tt}})
      else await request('/touch/ajax_api/ajax_api.php', {user, form: {mode: 'delete_bookmark_user', user_id: id, tt}})
    } catch (error) {
      if (['session', 'rate', 'verification'].includes(error.code)) throw error
      problem = error
    }
    if (await followed(id, user) === wanted) return
    await sleep(800)
    if (await followed(id, user) !== wanted) throw problem || fail('refused')
  }

  // ----- 文字 -----
  function link(raw) {
    if (!raw || !URL.canParse(raw, base)) return ''
    let target = new URL(raw, base)
    if (target.hostname === 'www.pixiv.net' && target.pathname === '/jump.php') {
      const inner = target.searchParams.get('url') || decodeURIComponent(target.search.slice(1))
      if (!URL.canParse(inner)) return ''
      target = new URL(inner)
    }
    return ['http:', 'https:'].includes(target.protocol) && !target.username && !target.password ? target.href : ''
  }
  const owns = href => /(^|\.)pixiv\.net$/.test(new URL(href).hostname)
  // 站内的作品和作者留在小程序里打开。
  const inside = href => {
    const m = /^https:\/\/(?:www\.)?pixiv\.net\/(?:en\/)?(artworks|users)\/(\d+)\/?$/.exec(href)
    return m && {type: m[1] === 'users' ? 'author' : 'work', id: m[2]}
  }

  // 从离线解析树里只取文字、换行和链接，不复制网站的任何节点。
  function content(html) {
    const out = document.createDocumentFragment()
    const walk = (from, to) => {
      for (const node of from.childNodes) {
        if (node.nodeType === Node.TEXT_NODE) to.append(node.textContent)
        if (node.nodeType !== Node.ELEMENT_NODE || /^(script|style|template|iframe|object|svg|noscript)$/.test(node.localName)) continue
        const href = node.localName === 'a' && link(node.getAttribute('href'))
        if (node.localName === 'br') to.append(document.createElement('br'))
        else if (href) {
          const a = document.createElement('a')
          a.href = href
          a.dataset.href = href
          a.textContent = node.textContent
          to.append(a)
        } else walk(node, to)
      }
    }
    walk(new DOMParser().parseFromString(html, 'text/html').body, out)
    return out
  }

  // 评论里的表情写成 (heart) 这样的文字。
  const emoji = {normal: 101, surprise: 102, serious: 103, heaven: 104, happy: 105, excited: 106, sing: 107, cry: 108,
    normal2: 201, shame2: 202, love2: 203, interesting2: 204, blush2: 205, fire2: 206, angry2: 207, shine2: 208, panic2: 209,
    normal3: 301, satisfaction3: 302, surprise3: 303, smile3: 304, shock3: 305, gaze3: 306, wink3: 307, happy3: 308,
    excited3: 309, love3: 310, normal4: 401, surprise4: 402, serious4: 403, love4: 404, shine4: 405, sweat4: 406,
    shame4: 407, sleep4: 408, heart: 501, teardrop: 502, star: 503}
  function speech(text) {
    const out = document.createDocumentFragment()
    for (const part of text.split(/(\([a-z]+\d?\))/)) {
      const name = part.slice(1, -1)
      if (!part.startsWith('(') || !Object.hasOwn(emoji, name)) {
        out.append(part)
        continue
      }
      const img = new Image()
      img.className = 'emoji'
      img.alt = part
      img.loading = 'lazy'
      img.addEventListener('error', () => img.replaceWith(part))
      img.src = image(`https://s.pximg.net/common/images/emoji/${emoji[name]}.png`)
      out.append(img)
    }
    return out
  }
  const stamp = id => `https://s.pximg.net/common/images/stamp/generated-stamps/${id}_s.jpg`

  return {lang, modes, adult, sleep, image, ranking, search, suggest, discover, following, bookmarks, people, work, ugoira, file, check, related, similar,
    comments, replies, author, authorWorks, login, currentUser, setBookmark, followed, setFollow, link, owns, inside, content, speech, stamp,
    home: base + '/', settingsURL: base + '/settings/viewing', workURL: id => base + '/artworks/' + id, authorURL: id => base + '/users/' + id}
})()
