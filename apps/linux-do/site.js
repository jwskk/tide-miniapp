// Discourse 的地址、会话查询和响应解析都留在这里。登录凭据由潮汐管理。
const Site = (() => {
  const base = 'https://linux.do'
  const sessionURL = base + '/session/current.json'
  const changed = () => new Error(tide.t('error.changed'))
  const original = (id, floor) => base + '/t/' + id + (floor ? '/' + floor : '')
  const owns = address => new URL(address).hostname === 'linux.do'
  const savedURL = account => base + '/u/' + encodeURIComponent(account.username) + '/bookmarks'
  const searchURL = q => base + '/search?q=' + encodeURIComponent(q)
  const url = kind => typeof kind === 'string'
    ? base + '/' + kind
    : base + '/c/' + encodeURIComponent(kind.slug) + '/' + kind.id

  function request(address, member) {
    return tide.fetch(address, {
      credentials: address === sessionURL || member ? 'include' : 'omit',
      headers: {accept:'application/json', 'x-requested-with':'XMLHttpRequest',
        ...(address === sessionURL || member ? {'cache-control':'no-cache'} : {})},
      timeout: 18000,
    })
  }

  async function get(address, account, prepared) {
    const response = prepared || await request(address, account)
    // Discourse 用空的 404 表示没有会话。帖子本身的 404 仍然是错误。
    if (address === sessionURL && response.status === 404) return null
    if (account && [200,401].includes(response.status)) {
      // 潮汐与其他标签共享会话。响应未标出账号时再向站点确认，避免跨账号写入缓存。
      const username = response.headers['x-discourse-username']
      const matches = response.status === 200 && (username
        ? username === account.username : (await Site.currentUser())?.id === account.id)
      if (!matches) throw Object.assign(new Error(tide.t('accountChanged')), {code:'accountChanged'})
    }
    if (response.status === 429) throw new Error(tide.t('error.rate'))
    if (response.status === 401 || response.status === 403)
      throw Object.assign(new Error(tide.t('error.forbidden')), {code:'forbidden'})
    if (response.status === 404) throw new Error(tide.t('error.missing'))
    if (response.status !== 200) throw new Error(tide.t('error.http', {code: response.status}))
    try {
      return JSON.parse(response.text)
    } catch {
      throw changed()
    }
  }

  // 只在用户点按时打开官方页面。由用户点“完成”，避免登录中途回到首页就关窗。
  function login() {
    return tide.login(base + '/login')
  }

  async function currentUser() {
    const data = await get(sessionURL)
    if (data === null) return null
    const user = data.current_user
    if (!Number.isSafeInteger(user?.id) || user.id <= 0 || typeof user.username !== 'string' || !user.username.trim())
      throw changed()
    return {id:user.id, username:user.username}
  }

  const validId = n => Number.isSafeInteger(n) && n > 0

  // 同一话题可以同时收藏整帖和多个楼层，列表按收藏 ID 分页，不能按话题去重。
  async function bookmarks(account, page) {
    const data = await get(savedURL(account) + '.json?page=' + page,account)
    const list = data?.user_bookmark_list ?? data
    if (!Array.isArray(list?.bookmarks)) throw changed()
    const items = []
    for (const row of list.bookmarks) {
      const type = row.bookmarkable_type
      if (!['Topic','Post'].includes(type) || row.deleted || row.hidden) continue
      const id = type === 'Topic' ? row.bookmarkable_id : row.topic_id
      if (!validId(row.id) || !validId(id) || !validId(row.bookmarkable_id) || !row.title ||
          (type === 'Post' && !validId(row.linked_post_number))) throw changed()
      items.push({id,markId:row.id,type,target:row.bookmarkable_id,number:row.linked_post_number,
        title:row.title,category:row.category_id,author:row.user?.username,time:row.created_at,
        tags:[],name:row.name})
    }
    return {items,more:Boolean(list.more_bookmarks_url)}
  }

  // 潮汐只透传部分请求头，使用 Rails 的标准表单防伪字段。令牌不持久化，不自动重放写入。
  async function changeBookmark(account, {type,target,markId}, active) {
    const token = await get(base + '/session/csrf.json',account)
    if (typeof token?.csrf !== 'string' || !token.csrf) throw changed()
    if (!active()) throw Object.assign(new Error(tide.t('accountChanged')), {code:'cancelled'})
    const address = base + '/bookmarks' + (markId ? '/' + markId : '') + '.json'
    const body = new URLSearchParams({authenticity_token:token.csrf})
    if (!markId) {
      body.set('bookmarkable_type',type)
      body.set('bookmarkable_id',target)
    }
    const response = await tide.fetch(address,{
      method:markId ? 'DELETE' : 'POST',credentials:'include',timeout:18000,
      headers:{accept:'application/json','x-requested-with':'XMLHttpRequest',
        'content-type':'application/x-www-form-urlencoded; charset=UTF-8'},
      body:body.toString(),
    })
    const data = await get(address,account,response)
    if (data?.success !== 'OK' || (!markId && !validId(data.id))) throw changed()
    return markId ? null : data.id
  }

  // 搜索结果和列表都保留可独立展示的摘要，收藏时不存正文。
  function summaries(topics, data) {
    if (!Array.isArray(topics)) throw changed()
    const users = new Map(data.users?.map(user => [user.id, user.username]))
    const matches = new Map(data.posts?.map(post => [post.topic_id, post.username]))
    return topics.map(t => {
      if (!Number.isInteger(t.id) || typeof t.title !== 'string' || !t.title.trim()) throw changed()
      return {
        id: t.id, title: t.title, category: t.category_id,
        author: users.get(t.posters?.[0]?.user_id) || matches.get(t.id),
        tags: (t.tags || []).map(tag => typeof tag === 'string' ? tag : tag.name).filter(Boolean),
        time: t.last_posted_at || t.created_at, pinned: t.pinned,
        replies: t.posts_count == null ? undefined : Math.max(0, t.posts_count - 1),
        views: t.views,
      }
    })
  }

  // 只提前传输，不解析或缓存未确认身份的内容。模式变化时放弃预取，按新身份重发。
  function prepareLatest(member) {
    const ready = request(base + '/latest.json', member).then(response => ({response}), error => ({error}))
    return async account => {
      if (Boolean(account) !== member) return feed('latest',0,account)
      const {response,error} = await ready
      if (error) throw error
      // 提前发出的响应若没有账号标记，事后查到的新会话无法证明这份数据归谁。
      if (account && response.status === 200 && !response.headers['x-discourse-username'])
        return feed('latest',0,account)
      return readFeed(await get(base + '/latest.json',account,response))
    }
  }

  async function feed(kind, page, account) {
    const params = new URLSearchParams()
    if (kind === 'top') params.set('period', 'daily')
    if (page) params.set('page', page)
    return readFeed(await get(url(kind) + '.json' + (params.size ? '?' + params : ''), account))
  }

  function readFeed(data) {
    const items = summaries(data?.topic_list?.topics, data)
    return {items, more: Boolean(data.topic_list.more_topics_url)}
  }

  async function categories(account) {
    const data = await get(base + '/categories.json', account)
    const list = data?.category_list?.categories
    if (!Array.isArray(list)) throw changed()
    return list.map(c => {
      if (!Number.isInteger(c.id) || !c.name || !c.slug) throw changed()
      return {id: c.id, name: c.name, slug: c.slug, description: c.description_text}
    })
  }

  async function search(q, page, account) {
    const data = await get(base + '/search.json?' + new URLSearchParams({q, page}), account)
    const items = summaries(data?.topics, data)
    return {items: [...new Map(items.map(item => [item.id, item])).values()],
      more: Boolean(data.grouped_search_result?.more_posts) && page < 10}
  }

  function readPosts(stream) {
    if (!Array.isArray(stream?.posts)) throw changed()
    return stream.posts.filter(p => !p.deleted_at && p.post_type !== 3).map(p => {
      if (!Number.isInteger(p.id) || !Number.isInteger(p.post_number) || typeof p.cooked !== 'string') throw changed()
      return {id: p.id, number: p.post_number, author: p.username, time: p.created_at,
        likes: p.actions_summary?.find(action => action.id === 2)?.count || 0,
        replyTo: p.reply_to_post_number, html: p.cooked}
    })
  }

  async function topic(id, account) {
    const data = await get(original(id) + '.json', account)
    const stream = data?.post_stream
    if (data?.id !== id || !data.title || !Array.isArray(stream?.stream)) throw changed()
    const posts = readPosts(stream)
    if (posts[0]?.number !== 1) throw changed()
    // 系统通知和已删除楼层也占据流中的位置，不能按屏幕上可见的回复数切片。
    const loaded = new Set(stream.posts.map(p => p.id))
    const marks = {}
    if (account) {
      if (!Array.isArray(data.bookmarks)) throw changed()
      for (const mark of data.bookmarks) {
        if (!validId(mark.id) || !validId(mark.bookmarkable_id)) throw changed()
        marks[mark.bookmarkable_type + ':' + mark.bookmarkable_id] = mark.id
      }
      for (const p of stream.posts) {
        if (validId(p.bookmark_id)) marks['Post:' + p.id] = p.bookmark_id
      }
    }
    return {title: data.title, posts, marks, remaining: stream.stream.filter(id => !loaded.has(id))}
  }

  async function posts(id, ids, account) {
    const params = new URLSearchParams()
    for (const postId of ids) params.append('post_ids[]', postId)
    const data = await get(original(id) + '/posts.json?' + params, account)
    const byId = new Map(readPosts(data?.post_stream).map(p => [p.id, p]))
    return ids.map(id => byId.get(id)).filter(Boolean)
  }

  function link(raw) {
    if (!raw || !URL.canParse(raw, base)) return null
    const target = new URL(raw, base)
    if (!['http:', 'https:'].includes(target.protocol) || target.username || target.password) return null
    return target.href
  }

  // 仅自动请求社区图片，不向第三方图床暴露读者。
  const community = src => src.startsWith('https:') && /(^|[.])(linux[.]do|ldstatic[.]com)$/.test(new URL(src).hostname)

  // 自定义表情没有对应的 Unicode，只能显示图片。不能加载时退回文字代码。
  function emoji(node) {
    const label = node.getAttribute('alt') || node.getAttribute('title') || ''
    const src = link(node.getAttribute('src'))
    if (!src || !community(src)) return label
    const image = new Image()
    image.className = 'emoji'
    image.loading = 'lazy'
    image.referrerPolicy = 'no-referrer'
    image.alt = label
    image.addEventListener('error', () => image.replaceWith(label))
    image.src = src
    return image
  }

  // 只从离线解析树中取文本和明确允许的结构，不复制网站节点、样式或事件属性。
  const allowed = new Set('p br strong b i em s del ul ol li blockquote pre code h1 h2 h3 h4 hr table thead tbody tr th td details summary'.split(' '))
  function content(html) {
    const parsed = new DOMParser().parseFromString('<template>' + html + '</template>', 'text/html')
    const body = document.createDocumentFragment()
    function copy(source, parent) {
      for (const node of source.childNodes) {
        if (node.nodeType === Node.TEXT_NODE) {
          parent.append(node.textContent)
          continue
        }
        if (node.nodeType !== Node.ELEMENT_NODE) continue
        const tag = node.localName
        if (['script','style','iframe','object','svg','form','template','noscript'].includes(tag)
          || node.matches('.meta, .quote-controls, .avatar, .lightbox-wrapper .informations')) continue
        if (tag === 'img') {
          if (node.classList.contains('emoji')) {
            parent.append(emoji(node))
            continue
          }
          const src = link(node.getAttribute('src'))
          if (!src) continue
          const photo = document.createElement('button')
          photo.className = 'photo'
          photo.dataset.href = src
          photo.textContent = tide.t('viewImage')
          // 第三方托管的图片由读者点按后打开。
          if (community(src)) {
            const image = new Image()
            image.loading = 'lazy'
            image.referrerPolicy = 'no-referrer'
            image.alt = node.getAttribute('alt') || tide.t('viewImage')
            image.addEventListener('load', () => photo.classList.add('ready'))
            image.addEventListener('error', () => image.remove())
            image.src = src
            photo.append(image)
          }
          parent.append(photo)
          continue
        }
        if (tag === 'a' && !node.querySelector('img')) {
          const href = link(node.getAttribute('href'))
          if (href && node.textContent.trim()) {
            const a = document.createElement('a')
            a.href = href
            a.dataset.href = href
            a.textContent = node.textContent
            parent.append(a)
            continue
          }
        }
        const safeTag = tag === 'aside' ? 'blockquote' : tag
        if (allowed.has(safeTag)) {
          const child = document.createElement(safeTag)
          copy(node, child)
          parent.append(child)
        } else {
          copy(node, parent)
        }
      }
    }
    copy(parsed.querySelector('template').content, body)
    return body
  }
  return {home:base + '/', login, currentUser, bookmarks, savedURL, changeBookmark,
    prepareLatest, feed, categories, topic, posts, url, original, owns, search, searchURL, link, content}
})()
