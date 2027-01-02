(function () {
  'use strict';

  const BASE = 'https://sspai.com';
  const CDN_FILE = 'https://cdnfile.sspai.com/';
  const CDN_STATIC_AVATAR = 'https://cdn-static.sspai.com/ui/otter_avatar_placeholder_240511.png';
  const PAGE_SIZE = 10;
  const SEARCH_PAGE_SIZE = 15;
  const TIMEOUT = 20000;

  const CHANNELS = [
    { id: 'apps', tag: '应用推荐', mode: 'tag', labelKey: 'channel.apps' },
    { id: 'efficiency', tag: '效率技巧', mode: 'special', labelKey: 'channel.efficiency' },
    { id: 'lifestyle', tag: '生活方式', mode: 'tag', labelKey: 'channel.lifestyle' },
    { id: 'hardware', tag: '硬件', mode: 'tag', labelKey: 'channel.hardware' },
    { id: 'ai', tag: 'AI', mode: 'tag', labelKey: 'channel.ai' },
    { id: 'ios', tag: 'iOS', mode: 'tag', labelKey: 'channel.ios' },
    { id: 'macos', tag: 'macOS', mode: 'tag', labelKey: 'channel.macos' },
    { id: 'morning', tag: '派早报', mode: 'tag', labelKey: 'channel.morning' },
    { id: 'reviews', tag: '派评', mode: 'tag', labelKey: 'channel.reviews' },
    { id: 'podcast', tag: '少数派播客', mode: 'tag', labelKey: 'channel.podcast' }
  ];

  const PROMO_PATTERNS = [
    /关注.*小红书/,
    /关注.*少数派.*微信公众号/,
    /下载少数派客户端/,
    /实用、好用的正版软件，少数派为你呈现/,
    /成为少数派会员/,
    /欢迎订阅.*Matrix/
  ];

  function createError(code, status, message) {
    const err = new Error(message || code);
    err.code = code;
    if (status) err.status = status;
    return err;
  }

  function fullUrl(pathOrUrl, query) {
    if (!pathOrUrl) return '';
    let url = String(pathOrUrl).trim();
    if (!url) return '';
    if (/^https?:\/\//i.test(url)) {
      url = url.replace(/^http:\/\//i, 'https://');
    } else if (url.startsWith('//')) {
      url = 'https:' + url;
    } else if (url.startsWith('/')) {
      url = BASE + url;
    } else {
      url = CDN_FILE + url.replace(/^\/+/, '');
    }
    // Strip existing image processing query before applying ours when resizing
    if (query && url.startsWith(CDN_FILE)) {
      const baseOnly = url.split('?')[0];
      return baseOnly + query;
    }
    return url;
  }

  function imageSrc(rawUrl, kind) {
    if (!rawUrl) return '';
    let query = '';
    if (kind === 'banner') {
      query = '?imageMogr2/auto-orient/quality/85/thumbnail/!720x405r/gravity/Center/crop/720x405/format/jpg';
    } else if (kind === 'hero') {
      query = '?imageView2/2/w/1080/q/85/format/jpg';
    } else if (kind === 'body') {
      query = '?imageView2/2/w/1080/q/85/format/jpg';
    } else if (kind === 'avatar') {
      query = '?imageView2/1/w/96/h/96/q/85/format/jpg';
    }
    const url = fullUrl(rawUrl, query);
    if (!url) return '';
    if (url.includes('cdnfile.sspai.com')) {
      if (typeof tide !== 'undefined' && typeof tide.image === 'function') {
        try {
          return tide.image(url, { referer: BASE + '/' });
        } catch (e) {
          return '';
        }
      }
      return '';
    }
    return url;
  }

  function originalImageUrl(rawUrl) {
    if (!rawUrl) return '';
    return fullUrl(rawUrl, '?imageView2/2/w/1600/q/90/format/jpg');
  }

  function safeHref(raw) {
    if (!raw) return '';
    const trimmed = String(raw).trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('/')) return BASE + trimmed;
    try {
      const u = new URL(trimmed);
      if (u.protocol === 'https:' || u.protocol === 'http:') return u.href;
    } catch (e) {
      return '';
    }
    return '';
  }

  function articleUrl(id, slug, isMember) {
    if (isMember && slug) return BASE + '/prime/story/' + encodeURIComponent(slug);
    return BASE + '/post/' + encodeURIComponent(String(id));
  }

  function searchPageUrl(query) {
    return BASE + '/search/post/' + encodeURIComponent(query || '');
  }

  async function fetchJson(url) {
    const res = await tide.fetch(url, {
      method: 'GET',
      headers: { accept: 'application/json' },
      timeout: TIMEOUT
    });
    if (res.status !== 200) {
      throw createError('http', res.status, 'HTTP ' + res.status);
    }
    let data;
    try {
      data = JSON.parse(res.text);
    } catch (e) {
      throw createError('parse', res.status, 'Invalid JSON');
    }
    return data;
  }

  function normalizeArticle(item) {
    if (!item || !item.id) return null;
    const author = item.author || {};
    const corner = item.corner || {};
    const tags = Array.isArray(item.tags)
      ? item.tags.map(t => (typeof t === 'string' ? t : t && t.title ? t.title : '')).filter(Boolean)
      : [];
    return {
      id: Number(item.id),
      title: String(item.title || '').trim(),
      summary: String(item.summary || '').trim(),
      banner: item.banner ? fullUrl(item.banner) : '',
      authorName: String(author.nickname || '').trim() || 'SSPAI',
      authorAvatar: author.avatar ? fullUrl(author.avatar) : CDN_STATIC_AVATAR,
      releasedAt: Number(item.released_time || item.created_time || 0),
      likeCount: Number(item.like_count || 0),
      commentCount: Number(item.comment_count || 0),
      free: item.free !== false,
      member: Boolean(item.belong_to_member),
      isMatrix: Boolean(item.is_matrix),
      corner: String(corner.name || '').trim(),
      podcast: Number(item.podcast_duration || 0) > 0,
      slug: String(item.slug || '').trim(),
      tags
    };
  }

  async function getFeed(kind, offset) {
    const off = Number(offset || 0);
    let url = '';
    if (kind === 'home') {
      url = `${BASE}/api/v1/article/index/page/get?limit=${PAGE_SIZE}&offset=${off}&created_at=0`;
    } else if (kind === 'matrix') {
      url = `${BASE}/api/v1/article/matrix/page/get?limit=${PAGE_SIZE}&offset=${off}`;
    } else {
      throw createError('bad_request', 0, 'Unknown feed: ' + kind);
    }
    const json = await fetchJson(url);
    if (json.error && json.error !== 0) {
      throw createError('http', json.error, json.msg || 'API error');
    }
    const raw = Array.isArray(json.data) ? json.data : [];
    const items = raw.map(normalizeArticle).filter(Boolean);
    const total = Number(json.total || 0);
    return {
      items,
      total,
      hasMore: raw.length >= PAGE_SIZE && (!total || off + raw.length < total)
    };
  }

  async function getChannel(channelId, offset) {
    const ch = CHANNELS.find(c => c.id === channelId) || CHANNELS[0];
    const off = Number(offset || 0);
    const encoded = encodeURIComponent(ch.tag);
    const url = ch.mode === 'special'
      ? `${BASE}/api/v1/article/tag/special/page/get?limit=${PAGE_SIZE}&offset=${off}&created_at=0&tag=${encoded}&released=false`
      : `${BASE}/api/v1/article/tag/page/get?limit=${PAGE_SIZE}&offset=${off}&created_at=0&tag=${encoded}`;
    const json = await fetchJson(url);
    if (json.error && json.error !== 0) {
      throw createError('http', json.error, json.msg || 'API error');
    }
    const raw = Array.isArray(json.data) ? json.data : [];
    const items = raw.map(normalizeArticle).filter(Boolean);
    const total = Number(json.total || 0);
    return {
      items,
      total,
      hasMore: raw.length >= PAGE_SIZE && (!total || off + raw.length < total)
    };
  }

  async function searchArticles(query, offset) {
    const q = String(query || '').trim();
    if (!q) return { items: [], total: 0, hasMore: false };
    const off = Number(offset || 0);
    const url = `${BASE}/api/v1/search/article/page/get?limit=${SEARCH_PAGE_SIZE}&offset=${off}&title=${encodeURIComponent(q)}&type=article`;
    const json = await fetchJson(url);
    if (json.error && json.error !== 0) {
      throw createError('http', json.error, json.msg || 'API error');
    }
    const raw = Array.isArray(json.data) ? json.data : [];
    const items = raw.map(normalizeArticle).filter(Boolean);
    const total = Number(json.total || 0);
    return {
      items,
      total,
      hasMore: raw.length >= SEARCH_PAGE_SIZE && (!total || off + raw.length < total)
    };
  }

  async function getArticle(id) {
    const url = `${BASE}/api/v1/article/info/get?id=${encodeURIComponent(String(id))}&view=second&support_webp=true`;
    const json = await fetchJson(url);
    if (json.error === 3001) {
      return {
        id: Number(id),
        paywalled: true,
        slug: json.data && json.data.slug ? String(json.data.slug) : ''
      };
    }
    if (json.error && json.error !== 0) {
      throw createError('http', json.error, json.msg || 'API error');
    }
    const d = json.data;
    if (!d || typeof d !== 'object') {
      throw createError('parse', 0, 'Missing article data');
    }
    const author = d.author || {};
    const counts = d.article_count || {};
    const tags = Array.isArray(d.tags)
      ? d.tags.map(t => (typeof t === 'string' ? t : t && t.title ? t.title : '')).filter(Boolean)
      : [];
    const isMember = Boolean(d.is_pay && !d.is_free);
    return {
      id: Number(d.id || id),
      paywalled: isMember && (!d.body || !String(d.body).trim()),
      title: String(d.title || '').trim(),
      summary: String(d.summary || '').trim(),
      banner: d.banner ? fullUrl(d.banner) : '',
      body: String(d.body || ''),
      authorName: String(author.nickname || '').trim() || 'SSPAI',
      authorAvatar: author.avatar ? fullUrl(author.avatar) : CDN_STATIC_AVATAR,
      releasedAt: Number(d.released_time || 0),
      dateLabel: String(d.rtime || '').trim(),
      likeCount: Number(counts.like_count || 0),
      commentCount: Number(counts.comment_count || counts.article_normal_comment_count || 0),
      free: d.is_free !== false,
      member: Boolean(d.is_pay),
      slug: String(d.slug || '').trim(),
      tags
    };
  }

  function normalizeComment(c) {
    if (!c || !c.id || c.blocked || c.hide) return null;
    const u = c.user || {};
    const replyTo = c.author && c.author.nickname ? String(c.author.nickname).trim() : '';
    const replies = Array.isArray(c.reply)
      ? c.reply.map(normalizeComment).filter(Boolean)
      : [];
    return {
      id: Number(c.id),
      text: String(c.comment || '').trim(),
      createdAt: Number(c.created_at || 0),
      likes: Number(c.likes_count || 0),
      isAuthor: Boolean(c.is_author),
      chosen: Boolean(c.chosen),
      userName: String(u.nickname || '').trim() || 'SSPAI',
      userAvatar: u.avatar ? fullUrl(u.avatar) : CDN_STATIC_AVATAR,
      replyTo,
      replies
    };
  }

  async function getComments(articleId, sort, offset) {
    const mode = sort === 'new' ? 'new' : 'hot';
    const off = Number(offset || 0);
    const url = `${BASE}/api/v1/comment/user/article/${mode}/page/get?limit=20&offset=${off}&article_id=${encodeURIComponent(String(articleId))}`;
    const json = await fetchJson(url);
    if (json.error && json.error !== 0) {
      throw createError('http', json.error, json.msg || 'API error');
    }
    const raw = Array.isArray(json.data) ? json.data : [];
    const items = raw.map(normalizeComment).filter(Boolean);
    return {
      items,
      total: Number(json.total || items.length),
      hasMore: raw.length >= 20
    };
  }

  function isPromoText(text) {
    const t = String(text || '').trim();
    if (!t || t.length > 140) return false;
    return PROMO_PATTERNS.some(re => re.test(t));
  }

  function isMatrixIntroParagraph(text) {
    const t = String(text || '').trim();
    return t === 'Matrix 首页推荐'
      || t.startsWith('Matrix 是少数派的写作社区')
      || t.startsWith('Matrix\u00a0是少数派的写作社区')
      || t === '文章代表作者个人观点，少数派仅对标题和排版略作修改。';
  }

  // Safely convert scraped HTML into clean semantic DOM nodes via DOMParser.
  // Never uses innerHTML on the live document.
  function renderSanitizedBody(html, opts) {
    const options = opts || {};
    const frag = document.createDocumentFragment();
    if (!html || !String(html).trim()) return frag;
    const parser = new DOMParser();
    const doc = parser.parseFromString(String(html), 'text/html');
    const root = doc.body;
    if (!root) return frag;

    const ALLOWED_INLINE = new Set(['STRONG', 'B', 'EM', 'I', 'CODE', 'S', 'DEL', 'MARK', 'SUB', 'SUP', 'BR']);
    const BLOCK_TAGS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'UL', 'OL', 'PRE', 'FIGURE', 'HR', 'TABLE', 'DIV', 'SECTION', 'ARTICLE', 'IFRAME']);

    function appendInline(srcNode, target) {
      for (const child of srcNode.childNodes) {
        if (child.nodeType === 3) {
          target.appendChild(document.createTextNode(child.textContent));
          continue;
        }
        if (child.nodeType !== 1) continue;
        const tag = child.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'SVG') continue;
        if (tag === 'BR') {
          target.appendChild(document.createElement('br'));
          continue;
        }
        if (tag === 'A') {
          const href = safeHref(child.getAttribute('href'));
          if (href) {
            const a = document.createElement('a');
            a.setAttribute('href', href);
            a.dataset.external = href;
            a.className = 'article-link';
            appendInline(child, a);
            if (!a.textContent.trim()) a.textContent = href;
            target.appendChild(a);
          } else {
            appendInline(child, target);
          }
          continue;
        }
        if (tag === 'IMG') {
          const imgNode = buildImageBlock(child, '');
          if (imgNode) target.appendChild(imgNode);
          continue;
        }
        if (ALLOWED_INLINE.has(tag)) {
          const mapTag = tag === 'B' ? 'strong' : tag === 'I' ? 'em' : tag === 'DEL' ? 's' : tag.toLowerCase();
          const el = document.createElement(mapTag);
          appendInline(child, el);
          target.appendChild(el);
          continue;
        }
        appendInline(child, target);
      }
    }

    function buildImageBlock(imgEl, captionText) {
      const rawSrc = imgEl.getAttribute('data-original') || imgEl.getAttribute('src') || '';
      const src = imageSrc(rawSrc, 'body');
      const full = originalImageUrl(rawSrc);
      const fig = document.createElement('figure');
      fig.className = 'article-figure';
      if (!src) {
        const note = document.createElement('div');
        note.className = 'img-fallback';
        note.textContent = typeof tide !== 'undefined' && typeof tide.image !== 'function'
          ? options.oldTideLabel || ''
          : options.imgFailLabel || '';
        fig.appendChild(note);
        return fig;
      }
      const img = document.createElement('img');
      img.className = 'article-img';
      img.setAttribute('loading', 'lazy');
      img.setAttribute('decoding', 'async');
      img.alt = String(imgEl.getAttribute('alt') || captionText || '').trim();
      img.src = src;
      img.dataset.full = full || src;
      img.dataset.caption = captionText || img.alt || '';
      fig.appendChild(img);
      if (captionText) {
        const cap = document.createElement('figcaption');
        cap.textContent = captionText;
        fig.appendChild(cap);
      }
      return fig;
    }

    function buildVideoCard(srcAttr) {
      const href = safeHref(srcAttr);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'video-embed-card';
      btn.dataset.external = options.articleUrl || href || BASE;
      const badge = document.createElement('span');
      badge.className = 'video-embed-badge';
      badge.textContent = '▶';
      const label = document.createElement('span');
      label.className = 'video-embed-text';
      label.textContent = options.videoLabel || 'Open video on SSPAI';
      btn.appendChild(badge);
      btn.appendChild(label);
      return btn;
    }

    function walkBlock(node, out) {
      if (node.nodeType === 3) {
        const txt = node.textContent.trim();
        if (txt && !isPromoText(txt)) {
          const p = document.createElement('p');
          p.textContent = txt;
          out.appendChild(p);
        }
        return;
      }
      if (node.nodeType !== 1) return;
      const tag = node.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'SVG' || tag === 'FORM' || tag === 'BUTTON') {
        return;
      }
      if (tag === 'IFRAME') {
        out.appendChild(buildVideoCard(node.getAttribute('src')));
        return;
      }
      if (tag === 'HR') {
        const prev = out.lastElementChild;
        if (prev && prev.classList && prev.classList.contains('matrix-removed-marker')) return;
        out.appendChild(document.createElement('hr'));
        return;
      }
      if (tag === 'H1' || tag === 'H2' || tag === 'H3' || tag === 'H4' || tag === 'H5' || tag === 'H6') {
        const lvl = tag === 'H1' ? 'h2' : tag.toLowerCase();
        const h = document.createElement(lvl);
        appendInline(node, h);
        if (h.textContent.trim()) out.appendChild(h);
        return;
      }
      if (tag === 'P') {
        const plain = node.textContent.trim();
        if (isMatrixIntroParagraph(plain) || isPromoText(plain)) return;
        // Skip empty paragraphs that only hold nbsp unless containing an image
        if (!plain && !node.querySelector('img')) return;
        if (node.children.length === 1 && node.children[0].tagName === 'IMG' && !plain) {
          const fig = buildImageBlock(node.children[0], '');
          if (fig) out.appendChild(fig);
          return;
        }
        const p = document.createElement('p');
        appendInline(node, p);
        if (p.textContent.trim() || p.querySelector('img')) out.appendChild(p);
        return;
      }
      if (tag === 'FIGURE') {
        const img = node.querySelector('img');
        const capEl = node.querySelector('figcaption');
        const capText = capEl ? capEl.textContent.trim() : '';
        if (img) {
          const fig = buildImageBlock(img, capText);
          if (fig) out.appendChild(fig);
          return;
        }
        const iframe = node.querySelector('iframe');
        if (iframe) {
          out.appendChild(buildVideoCard(iframe.getAttribute('src')));
          return;
        }
      }
      if (tag === 'IMG') {
        const fig = buildImageBlock(node, '');
        if (fig) out.appendChild(fig);
        return;
      }
      if (tag === 'BLOCKQUOTE') {
        const bq = document.createElement('blockquote');
        for (const ch of node.childNodes) {
          walkBlock(ch, bq);
        }
        if (bq.textContent.trim() || bq.querySelector('img')) out.appendChild(bq);
        return;
      }
      if (tag === 'UL' || tag === 'OL') {
        const list = document.createElement(tag.toLowerCase());
        for (const liNode of node.children) {
          if (liNode.tagName !== 'LI') continue;
          const li = document.createElement('li');
          appendInline(liNode, li);
          if (li.textContent.trim() || li.querySelector('img')) list.appendChild(li);
        }
        if (list.children.length) out.appendChild(list);
        return;
      }
      if (tag === 'PRE') {
        const pre = document.createElement('pre');
        const code = document.createElement('code');
        code.textContent = node.textContent.replace(/\n$/, '');
        pre.appendChild(code);
        out.appendChild(pre);
        return;
      }
      if (tag === 'TABLE') {
        const wrap = document.createElement('div');
        wrap.className = 'table-scroll';
        const tbl = document.createElement('table');
        const rows = node.querySelectorAll('tr');
        rows.forEach((trNode, idx) => {
          const tr = document.createElement('tr');
          for (const cell of trNode.children) {
            if (cell.tagName !== 'TD' && cell.tagName !== 'TH') continue;
            const c = document.createElement(cell.tagName === 'TH' || idx === 0 && trNode.parentElement && trNode.parentElement.tagName === 'THEAD' ? 'th' : 'td');
            appendInline(cell, c);
            tr.appendChild(c);
          }
          if (tr.children.length) tbl.appendChild(tr);
        });
        if (tbl.children.length) {
          wrap.appendChild(tbl);
          out.appendChild(wrap);
        }
        return;
      }
      // Generic containers (div, section, article)
      let hasBlock = false;
      for (const ch of node.children) {
        if (BLOCK_TAGS.has(ch.tagName)) { hasBlock = true; break; }
      }
      if (hasBlock) {
        for (const ch of node.childNodes) walkBlock(ch, out);
      } else {
        const plain = node.textContent.trim();
        if (!plain && !node.querySelector('img')) return;
        if (isPromoText(plain) || isMatrixIntroParagraph(plain)) return;
        const p = document.createElement('p');
        appendInline(node, p);
        if (p.textContent.trim() || p.querySelector('img')) out.appendChild(p);
      }
    }

    for (const ch of root.childNodes) walkBlock(ch, frag);
    // Drop leading <hr> left over after stripping Matrix intro
    while (frag.firstChild && frag.firstChild.nodeType === 1 && frag.firstChild.tagName === 'HR') {
      frag.removeChild(frag.firstChild);
    }
    return frag;
  }

  window.SSPAI = {
    BASE,
    CHANNELS,
    CDN_STATIC_AVATAR,
    imageSrc,
    originalImageUrl,
    articleUrl,
    searchPageUrl,
    getFeed,
    getChannel,
    searchArticles,
    getArticle,
    getComments,
    renderSanitizedBody,
    safeHref
  };
})();
