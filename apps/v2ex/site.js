/* Site adapter for V2EX (www.v2ex.com) and Sov2ex public search index (www.sov2ex.com) */
(function (root) {
  'use strict';

  const BASE = 'https://www.v2ex.com';
  const SOV2EX = 'https://www.sov2ex.com';

  const FEATURED_NODES = [
    { name: 'tech', labelKey: 'feed.tech', isTab: true },
    { name: 'creative', labelKey: 'feed.creative', isTab: true },
    { name: 'play', labelKey: 'feed.play', isTab: true },
    { name: 'apple', labelKey: 'feed.apple', isTab: false },
    { name: 'programmer', labelKey: 'feed.programmer', isTab: false },
    { name: 'qna', labelKey: 'feed.qna', isTab: false },
    { name: 'jobs', labelKey: 'feed.jobs', isTab: false },
    { name: 'deals', labelKey: 'feed.deals', isTab: false },
    { name: 'share', labelKey: 'feed.share', isTab: false },
    { name: 'create', labelKey: 'feed.create', isTab: false },
  ];

  const HOME_FEEDS = [
    { id: 'hot', type: 'api', labelKey: 'feed.hot' },
    { id: 'latest', type: 'api', labelKey: 'feed.latest' },
    { id: 'tech', type: 'tab', labelKey: 'feed.tech' },
    { id: 'creative', type: 'tab', labelKey: 'feed.creative' },
    { id: 'apple', type: 'node', labelKey: 'feed.apple' },
    { id: 'programmer', type: 'node', labelKey: 'feed.programmer' },
    { id: 'qna', type: 'node', labelKey: 'feed.qna' },
    { id: 'jobs', type: 'node', labelKey: 'feed.jobs' },
    { id: 'deals', type: 'node', labelKey: 'feed.deals' },
    { id: 'share', type: 'node', labelKey: 'feed.share' },
  ];

  const QUICK_NODES = [
    { name: 'apple', title: 'Apple' },
    { name: 'programmer', title: '程序员' },
    { name: 'qna', title: '问与答' },
    { name: 'share', title: '分享发现' },
    { name: 'create', title: '分享创造' },
    { name: 'jobs', title: '酷工作' },
    { name: 'deals', title: '二手交易' },
    { name: 'iphone', title: 'iPhone' },
    { name: 'macos', title: 'macOS' },
    { name: 'python', title: 'Python' },
    { name: 'career', title: '职场话题' },
    { name: 'bb', title: '宽带症候群' },
  ];

  function siteError(code, message, status) {
    const err = new Error(message || code);
    err.code = code;
    if (status) err.status = status;
    return err;
  }

  function absUrl(href) {
    if (!href) return '';
    const s = String(href).trim();
    if (!s) return '';
    if (s.startsWith('//')) return 'https:' + s;
    if (/^https?:\/\//i.test(s)) return s;
    if (s.startsWith('/')) return BASE + s;
    return '';
  }

  function safeHref(href) {
    if (!href) return '';
    const s = String(href).trim();
    if (!s || /^javascript:/i.test(s) || /^data:/i.test(s) || /^vbscript:/i.test(s)) return '';
    if (s.startsWith('//')) return 'https:' + s;
    if (/^https?:\/\//i.test(s)) return s;
    if (s.startsWith('/')) return BASE + s;
    return '';
  }

  function parseHtml(html) {
    return new DOMParser().parseFromString(html || '', 'text/html');
  }

  async function requestText(url, opts) {
    const res = await tide.fetch(url, {
      method: 'GET',
      headers: Object.assign(
        { 'accept-language': (tide.locale || 'zh-Hans').startsWith('en') ? 'en-US,en;q=0.9' : 'zh-CN,zh;q=0.9,en;q=0.8' },
        opts && opts.headers
      ),
      timeout: (opts && opts.timeout) || 20000,
    });
    if (res.status === 429) throw siteError('rate', 'HTTP 429', 429);
    if (res.status === 404) throw siteError('missing', 'HTTP 404', 404);
    if (res.status === 403 || res.status === 503) {
      if (res.headers && res.headers['cf-mitigated'] === 'challenge') {
        throw siteError('verification', 'Verification required', res.status);
      }
      throw siteError('forbidden', 'HTTP ' + res.status, res.status);
    }
    if (res.status < 200 || res.status >= 300) {
      throw siteError('http', 'HTTP ' + res.status, res.status);
    }
    return res.text || '';
  }

  async function requestJson(url, opts) {
    const text = await requestText(url, {
      headers: Object.assign({ accept: 'application/json' }, opts && opts.headers),
      timeout: opts && opts.timeout,
    });
    try {
      return JSON.parse(text);
    } catch (_) {
      throw siteError('changed', 'Invalid JSON');
    }
  }

  function mapApiTopic(item) {
    if (!item || !item.id) return null;
    const node = item.node || {};
    const member = item.member || {};
    return {
      id: String(item.id),
      title: String(item.title || '').trim(),
      url: absUrl(item.url) || BASE + '/t/' + item.id,
      nodeName: String(node.name || ''),
      nodeTitle: String(node.title || node.name || ''),
      author: String(member.username || ''),
      avatar: absUrl(member.avatar_normal || member.avatar_large || member.avatar_mini || ''),
      replies: Number(item.replies || 0),
      created: Number(item.created || 0),
      lastTouched: Number(item.last_touched || item.last_modified || item.created || 0),
      lastReplyBy: String(item.last_reply_by || ''),
      timeText: '',
      viewsText: '',
      excerpt: String(item.content || '').replace(/\s+/g, ' ').trim().slice(0, 140),
      contentHtml: String(item.content_rendered || ''),
      contentText: String(item.content || ''),
    };
  }

  function parseMetaFromCell(metaText) {
    const clean = (metaText || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    const viewsMatch = clean.match(/(\d[\d,]*)\s*(?:views|次点击|次浏览)/i);
    const timeMatch = clean.match(/(\d+\s*(?:mins?|minutes?|hrs?|hours?|h|d|days?|s|secs?|seconds?|分钟|小时|天)(?:\s*\d+\s*(?:mins?|m|分钟))?\s*(?:ago|前)|刚刚|just now)/i);
    const replyByMatch = clean.match(/(?:Lastly replied by|最后回复来自)\s+([^\s•·]+)/i);
    return {
      viewsText: viewsMatch ? viewsMatch[1].replace(/,/g, '') : '',
      timeText: timeMatch ? timeMatch[1].trim() : '',
      lastReplyBy: replyByMatch ? replyByMatch[1].trim() : '',
    };
  }

  function parseTopicListHtml(html, forcedNode) {
    const doc = parseHtml(html);
    const cells = doc.querySelectorAll('.cell');
    const items = [];
    const seen = new Set();
    for (const cell of cells) {
      const link = cell.querySelector('.item_title a.topic-link, .item_title a[href^="/t/"]');
      if (!link) continue;
      const href = link.getAttribute('href') || '';
      const idMatch = href.match(/\/t\/(\d+)/);
      if (!idMatch) continue;
      const id = idMatch[1];
      if (seen.has(id)) continue;
      seen.add(id);

      const nodeEl = cell.querySelector('a.node');
      const nodeHref = nodeEl ? (nodeEl.getAttribute('href') || '') : '';
      const nodeSlugMatch = nodeHref.match(/\/go\/([^/?#]+)/);
      const nodeName = (nodeSlugMatch ? decodeURIComponent(nodeSlugMatch[1]) : '') || (forcedNode && forcedNode.name) || '';
      const nodeTitle = (nodeEl ? nodeEl.textContent.trim() : '') || (forcedNode && forcedNode.title) || nodeName;

      const avatarImg = cell.querySelector('img.avatar');
      const authorEl = cell.querySelector('a[href^="/member/"]');
      const strongs = cell.querySelectorAll('.small.fade strong');
      const author =
        (authorEl ? authorEl.getAttribute('href').replace(/^\/member\//, '').split(/[/?#]/)[0] : '') ||
        (avatarImg ? avatarImg.getAttribute('alt') : '') ||
        (strongs.length ? strongs[0].textContent.trim() : '');

      const countEl = cell.querySelector('.count_livid, .count_orange');
      const replies = countEl ? parseInt(countEl.textContent.trim(), 10) || 0 : 0;

      const metaSpans = cell.querySelectorAll('.small.fade');
      const metaText = Array.from(metaSpans).map(el => el.textContent).join(' • ');
      const meta = parseMetaFromCell(metaText);

      items.push({
        id,
        title: link.textContent.trim(),
        url: BASE + '/t/' + id,
        nodeName,
        nodeTitle,
        author: author.trim(),
        avatar: avatarImg ? absUrl(avatarImg.getAttribute('src')) : '',
        replies,
        created: 0,
        lastTouched: 0,
        lastReplyBy: meta.lastReplyBy,
        timeText: meta.timeText,
        viewsText: meta.viewsText,
        excerpt: '',
      });
    }

    let page = 1;
    let totalPages = 1;
    const pagerEl = doc.querySelector('.page_current');
    if (pagerEl) page = parseInt(pagerEl.textContent.trim(), 10) || 1;
    const fadePager = Array.from(doc.querySelectorAll('strong.fade')).find(el => /^\d+\/\d+$/.test(el.textContent.trim()));
    if (fadePager) {
      const parts = fadePager.textContent.trim().split('/');
      page = parseInt(parts[0], 10) || 1;
      totalPages = parseInt(parts[1], 10) || 1;
    } else {
      const pageLinks = doc.querySelectorAll('.page_normal');
      for (const pl of pageLinks) {
        const n = parseInt(pl.textContent.trim(), 10);
        if (n > totalPages) totalPages = n;
      }
      if (page > totalPages) totalPages = page;
    }

    let nodeHeader = '';
    const descEl = doc.querySelector('.node-header .intro, .header .intro, #Main .box .header span.f12');
    if (descEl) nodeHeader = descEl.textContent.replace(/\s+/g, ' ').trim();

    let nodeTopicsCount = 0;
    const headerStrong = doc.querySelector('.node-header .topic-count strong, .header .fr strong');
    if (headerStrong) nodeTopicsCount = parseInt(headerStrong.textContent.replace(/,/g, ''), 10) || 0;

    return { items, page, totalPages, nodeHeader, nodeTopicsCount };
  }

  async function hotTopics() {
    const data = await requestJson(BASE + '/api/topics/hot.json');
    if (!Array.isArray(data)) throw siteError('changed', 'Expected array');
    return { items: data.map(mapApiTopic).filter(Boolean), page: 1, totalPages: 1 };
  }

  async function latestTopics() {
    const data = await requestJson(BASE + '/api/topics/latest.json');
    if (!Array.isArray(data)) throw siteError('changed', 'Expected array');
    return { items: data.map(mapApiTopic).filter(Boolean), page: 1, totalPages: 1 };
  }

  async function tabTopics(tab) {
    const html = await requestText(BASE + '/?tab=' + encodeURIComponent(tab));
    const parsed = parseTopicListHtml(html);
    if (!parsed.items.length) throw siteError('changed', 'No topics found for tab ' + tab);
    return parsed;
  }

  async function nodeTopics(nodeName, page, nodeTitle) {
    const p = Math.max(1, Number(page) || 1);
    try {
      const html = await requestText(BASE + '/go/' + encodeURIComponent(nodeName) + '?p=' + p);
      const parsed = parseTopicListHtml(html, { name: nodeName, title: nodeTitle || nodeName });
      if (parsed.items.length) return parsed;
    } catch (err) {
      if (p > 1 || err.code === 'verification' || err.code === 'missing') throw err;
    }
    const data = await requestJson(BASE + '/api/topics/show.json?node_name=' + encodeURIComponent(nodeName));
    if (!Array.isArray(data)) throw siteError('changed', 'Expected array');
    return { items: data.map(mapApiTopic).filter(Boolean), page: 1, totalPages: 1 };
  }

  async function allNodes() {
    const data = await requestJson(BASE + '/api/nodes/all.json', { timeout: 25000 });
    if (!Array.isArray(data)) throw siteError('changed', 'Expected node array');
    return data
      .filter(n => n && n.name)
      .map(n => ({
        id: Number(n.id || 0),
        name: String(n.name),
        title: String(n.title || n.name),
        alt: String(n.title_alternative || ''),
        topics: Number(n.topics || 0),
        parent: String(n.parent_node_name || ''),
        avatar: absUrl(n.avatar_normal || n.avatar_mini || ''),
      }))
      .sort((a, b) => b.topics - a.topics);
  }

  function extractTopicMetaFromHeader(headerEl) {
    if (!headerEl) return {};
    const h1 = headerEl.querySelector('h1');
    const title = h1 ? h1.textContent.trim() : '';
    const nodeLink = headerEl.querySelector('a[href^="/go/"]');
    const nodeHref = nodeLink ? (nodeLink.getAttribute('href') || '') : '';
    const nodeMatch = nodeHref.match(/\/go\/([^/?#]+)/);
    const nodeName = nodeMatch ? decodeURIComponent(nodeMatch[1]) : '';
    const nodeTitle = nodeLink ? nodeLink.textContent.trim() : nodeName;
    const authorLink = headerEl.querySelector('small a[href^="/member/"], .gray a[href^="/member/"]');
    const avatarImg = headerEl.querySelector('img.avatar');
    const author =
      (authorLink ? authorLink.textContent.trim() : '') ||
      (avatarImg ? (avatarImg.getAttribute('alt') || '').trim() : '');
    const smallEl = headerEl.querySelector('small.gray, .gray');
    const smallText = smallEl ? smallEl.textContent.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim() : '';
    const viewsMatch = smallText.match(/(\d[\d,]*)\s*(?:views|次点击|次浏览)/i);
    const atMatch = smallText.match(/(?:at|·)\s*([^·]+?)(?:\s*·|$)/i);
    return {
      title,
      nodeName,
      nodeTitle,
      author,
      avatar: avatarImg ? absUrl(avatarImg.getAttribute('src')) : '',
      viewsText: viewsMatch ? viewsMatch[1].replace(/,/g, '') : '',
      timeText: atMatch ? atMatch[1].trim() : '',
    };
  }

  function parseRepliesFromDoc(doc, opUsername) {
    const cells = doc.querySelectorAll('div[id^="r_"].cell, div[data-reply-id].cell');
    const replies = [];
    for (const cell of cells) {
      const idAttr = cell.getAttribute('data-reply-id') || (cell.getAttribute('id') || '').replace(/^r_/, '');
      const avatarImg = cell.querySelector('img.avatar');
      const userLink = cell.querySelector('strong a[href^="/member/"], a.dark[href^="/member/"]');
      const member = (userLink ? userLink.textContent.trim() : '') || (avatarImg ? (avatarImg.getAttribute('alt') || '').trim() : '');
      const floorEl = cell.querySelector('.no');
      const floor = floorEl ? parseInt(floorEl.textContent.trim(), 10) || 0 : 0;
      const agoEl = cell.querySelector('.ago, span.fade.small');
      const timeText = agoEl ? agoEl.textContent.replace(/\s+/g, ' ').trim() : '';
      const contentEl = cell.querySelector('.reply_content');
      const contentHtml = contentEl ? contentEl.innerHTML : '';
      const contentText = contentEl ? contentEl.textContent.trim() : '';
      const thanksEl = cell.querySelector('.small.fade');
      let thanks = 0;
      if (thanksEl) {
        const tm = thanksEl.textContent.match(/♥\s*(\d+)/);
        if (tm) thanks = parseInt(tm[1], 10) || 0;
      }
      const badgeEl = cell.querySelector('.badge.op');
      const isOp = Boolean(badgeEl) || (opUsername && member && member.toLowerCase() === opUsername.toLowerCase());
      replies.push({
        id: idAttr || String(floor),
        floor,
        author: member,
        avatar: avatarImg ? absUrl(avatarImg.getAttribute('src')) : '',
        timeText,
        contentHtml,
        contentText,
        isOp,
        thanks,
      });
    }
    return replies;
  }

  function parsePagination(doc) {
    let page = 1;
    let totalPages = 1;
    const cur = doc.querySelector('.page_current');
    if (cur) page = parseInt(cur.textContent.trim(), 10) || 1;
    const normals = doc.querySelectorAll('.page_normal');
    for (const n of normals) {
      const val = parseInt(n.textContent.trim(), 10);
      if (val > totalPages) totalPages = val;
    }
    const input = doc.querySelector('input.page_input[max]');
    if (input) {
      const maxVal = parseInt(input.getAttribute('max'), 10);
      if (maxVal > totalPages) totalPages = maxVal;
    }
    if (page > totalPages) totalPages = page;
    return { page, totalPages };
  }

  function parseTopicHtml(id, html) {
    const doc = parseHtml(html);
    const header = doc.querySelector('#Main .box .header, .header');
    const meta = extractTopicMetaFromHeader(header);
    const mainBox = header ? header.closest('.box') : doc;

    // First .topic_content outside .subtle is the main body
    let contentHtml = '';
    let contentText = '';
    if (mainBox) {
      const contentNodes = mainBox.querySelectorAll('.topic_content');
      for (const node of contentNodes) {
        if (node.closest('.subtle')) continue;
        contentHtml = node.innerHTML;
        contentText = node.textContent.trim();
        break;
      }
    }

    // Supplements / 附言
    const supplements = [];
    const subtleNodes = doc.querySelectorAll('.subtle');
    subtleNodes.forEach((sub, idx) => {
      const labelEl = sub.querySelector('span.fade');
      const bodyEl = sub.querySelector('.topic_content');
      const rawLabel = labelEl ? labelEl.textContent.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim() : '';
      const timeMatch = rawLabel.match(/[·•]\s*(.+)$/);
      supplements.push({
        index: idx + 1,
        label: rawLabel,
        timeText: timeMatch ? timeMatch[1].trim() : rawLabel,
        contentHtml: bodyEl ? bodyEl.innerHTML : '',
        contentText: bodyEl ? bodyEl.textContent.trim() : '',
      });
    });

    const replies = parseRepliesFromDoc(doc, meta.author);
    const paging = parsePagination(doc);

    // Total reply count from reply box header if present
    let replyCount = replies.length;
    const replyHeader = Array.from(doc.querySelectorAll('.cell .gray')).find(el =>
      /\d+\s*(?:replies|条回复)/i.test(el.textContent)
    );
    if (replyHeader) {
      const rm = replyHeader.textContent.match(/(\d+)\s*(?:replies|条回复)/i);
      if (rm) replyCount = Math.max(replyCount, parseInt(rm[1], 10) || 0);
    }

    return {
      id: String(id),
      title: meta.title || '',
      url: BASE + '/t/' + id,
      nodeName: meta.nodeName || '',
      nodeTitle: meta.nodeTitle || meta.nodeName || '',
      author: meta.author || '',
      avatar: meta.avatar || '',
      viewsText: meta.viewsText || '',
      timeText: meta.timeText || '',
      created: 0,
      repliesCount: replyCount,
      contentHtml,
      contentText,
      supplements,
      replies,
      page: paging.page,
      totalPages: paging.totalPages,
    };
  }

  async function topicDetail(id) {
    const cleanId = String(id).replace(/\D+/g, '');
    if (!cleanId) throw siteError('bad_request', 'Invalid topic id');

    try {
      const html = await requestText(BASE + '/t/' + cleanId + '?p=1');
      const parsed = parseTopicHtml(cleanId, html);
      if (parsed.title) return parsed;
    } catch (err) {
      if (err.code === 'verification' || err.code === 'missing') throw err;
    }

    // Fallback to public JSON API if HTML couldn't be parsed
    const [topicArr, repliesArr] = await Promise.all([
      requestJson(BASE + '/api/topics/show.json?id=' + cleanId),
      requestJson(BASE + '/api/replies/show.json?topic_id=' + cleanId).catch(() => []),
    ]);
    const raw = Array.isArray(topicArr) ? topicArr[0] : null;
    if (!raw) throw siteError('missing', 'Topic not found', 404);
    const t = mapApiTopic(raw);
    const op = t.author;
    const replies = (Array.isArray(repliesArr) ? repliesArr : []).map((r, i) => ({
      id: String(r.id || i + 1),
      floor: i + 1,
      author: String((r.member && r.member.username) || ''),
      avatar: absUrl((r.member && (r.member.avatar_normal || r.member.avatar_mini)) || ''),
      timeText: '',
      created: Number(r.created || 0),
      contentHtml: String(r.content_rendered || ''),
      contentText: String(r.content || ''),
      isOp: Boolean(op && r.member && r.member.username && r.member.username.toLowerCase() === op.toLowerCase()),
      thanks: 0,
    }));
    return {
      id: t.id,
      title: t.title,
      url: t.url,
      nodeName: t.nodeName,
      nodeTitle: t.nodeTitle,
      author: t.author,
      avatar: t.avatar,
      viewsText: '',
      timeText: '',
      created: t.created,
      repliesCount: Math.max(t.replies, replies.length),
      contentHtml: t.contentHtml,
      contentText: t.contentText,
      supplements: [],
      replies,
      page: 1,
      totalPages: 1,
    };
  }

  async function topicRepliesPage(id, page, opUsername) {
    const cleanId = String(id).replace(/\D+/g, '');
    const p = Math.max(1, Number(page) || 1);
    const html = await requestText(BASE + '/t/' + cleanId + '?p=' + p);
    const doc = parseHtml(html);
    const replies = parseRepliesFromDoc(doc, opUsername);
    const paging = parsePagination(doc);
    return { replies, page: paging.page, totalPages: paging.totalPages };
  }

  async function searchTopics(query, opts) {
    const q = String(query || '').trim();
    if (!q) return { total: 0, items: [], from: 0 };
    const from = Math.max(0, Number(opts && opts.from) || 0);
    const size = Math.min(30, Math.max(1, Number(opts && opts.size) || 20));
    const sort = opts && opts.sort === 'created' ? 'created' : 'sumup';
    const order = sort === 'created' ? 0 : 0;
    const nodeMap = (opts && opts.nodeMap) || {};

    const url =
      SOV2EX +
      '/api/search?q=' +
      encodeURIComponent(q) +
      '&from=' +
      from +
      '&size=' +
      size +
      '&sort=' +
      sort +
      '&order=' +
      order;
    const data = await requestJson(url, { timeout: 15000 });
    const hits = Array.isArray(data && data.hits) ? data.hits : [];
    const items = hits.map(hit => {
      const s = hit && hit._source ? hit._source : {};
      const id = String(s.id || hit._id || '');
      if (!id) return null;
      const nodeId = s.node;
      const nodeInfo = nodeMap[nodeId] || null;
      const createdMs = s.created ? Date.parse(s.created.endsWith('Z') ? s.created : s.created + 'Z') : 0;
      return {
        id,
        title: String(s.title || '').trim(),
        url: BASE + '/t/' + id,
        nodeName: nodeInfo ? nodeInfo.name : '',
        nodeTitle: nodeInfo ? nodeInfo.title : (nodeId ? String(nodeId) : ''),
        author: String(s.member || ''),
        avatar: '',
        replies: Number(s.replies || 0),
        created: createdMs ? Math.floor(createdMs / 1000) : 0,
        lastTouched: createdMs ? Math.floor(createdMs / 1000) : 0,
        lastReplyBy: '',
        timeText: '',
        viewsText: '',
        excerpt: String(s.content || '').replace(/\s+/g, ' ').trim().slice(0, 140),
      };
    }).filter(Boolean);

    return {
      total: Number((data && data.total) || items.length),
      items,
      from,
      hasMore: from + items.length < Number((data && data.total) || 0) && items.length > 0,
    };
  }

  /* Safe HTML -> DOM DocumentFragment converter (zero raw innerHTML injection) */
  const ALLOWED_TAGS = new Set([
    'p', 'br', 'div', 'span', 'a', 'img', 'pre', 'code', 'blockquote',
    'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'del', 's', 'hr',
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
  ]);

  function extractMentions(text) {
    const out = [];
    const re = /@([A-Za-z0-9_]{1,24})/g;
    let m;
    while ((m = re.exec(text || '')) !== null) {
      if (!out.includes(m[1])) out.push(m[1]);
    }
    return out;
  }

  function appendPlainWithMentions(parent, text, doc) {
    const re = /(@[A-Za-z0-9_]{1,24})/g;
    const parts = String(text || '').split(re);
    for (const part of parts) {
      if (!part) continue;
      if (/^@[A-Za-z0-9_]{1,24}$/.test(part)) {
        const span = doc.createElement('span');
        span.className = 'mention';
        span.textContent = part;
        parent.appendChild(span);
      } else {
        parent.appendChild(doc.createTextNode(part));
      }
    }
  }

  function renderRichContent(html, plainFallback) {
    const frag = document.createDocumentFragment();
    if (!html && plainFallback) {
      const lines = String(plainFallback).split(/\r?\n/);
      let p = document.createElement('p');
      lines.forEach((line, idx) => {
        if (!line.trim()) {
          if (p.childNodes.length) {
            frag.appendChild(p);
            p = document.createElement('p');
          }
          return;
        }
        if (p.childNodes.length) p.appendChild(document.createElement('br'));
        appendPlainWithMentions(p, line, document);
        if (idx === lines.length - 1 && p.childNodes.length) frag.appendChild(p);
      });
      if (p.childNodes.length) frag.appendChild(p);
      return frag;
    }

    const parsed = parseHtml(html);

    function walk(node, target) {
      for (const child of Array.from(node.childNodes)) {
        if (child.nodeType === 3) {
          const val = child.nodeValue || '';
          if (target.tagName === 'PRE' || target.tagName === 'CODE') {
            target.appendChild(document.createTextNode(val));
          } else {
            appendPlainWithMentions(target, val, document);
          }
          continue;
        }
        if (child.nodeType !== 1) continue;
        const tag = child.tagName.toLowerCase();
        if (tag === 'script' || tag === 'style' || tag === 'iframe' || tag === 'object' || tag === 'embed' || tag === 'svg') {
          continue;
        }
        if (!ALLOWED_TAGS.has(tag)) {
          walk(child, target);
          continue;
        }

        if (tag === 'img') {
          const src = safeHref(child.getAttribute('src') || child.getAttribute('data-src') || '');
          if (!src) continue;
          const img = document.createElement('img');
          img.src = src;
          img.loading = 'lazy';
          img.decoding = 'async';
          img.alt = (child.getAttribute('alt') || '').slice(0, 120);
          img.className = 'inline-img';
          img.dataset.preview = src;
          target.appendChild(img);
          continue;
        }

        if (tag === 'a') {
          const rawHref = child.getAttribute('href') || '';
          const href = safeHref(rawHref);
          const text = child.textContent || '';
          // Detect V2EX internal links
          const topicMatch = rawHref.match(/^(?:https?:\/\/(?:www\.)?v2ex\.com)?\/t\/(\d+)/i);
          const nodeMatch = rawHref.match(/^(?:https?:\/\/(?:www\.)?v2ex\.com)?\/go\/([^/?#]+)/i);
          const memberMatch = rawHref.match(/^(?:https?:\/\/(?:www\.)?v2ex\.com)?\/(?:member|u)\/([A-Za-z0-9_]+)/i);

          if (memberMatch) {
            const span = document.createElement('span');
            span.className = 'mention';
            span.textContent = text.startsWith('@') ? text : '@' + memberMatch[1];
            target.appendChild(span);
            continue;
          }

          if (!href) {
            walk(child, target);
            continue;
          }

          const a = document.createElement('a');
          a.href = href;
          a.className = 'content-link';
          if (topicMatch) {
            a.dataset.topicId = topicMatch[1];
          } else if (nodeMatch) {
            a.dataset.nodeName = decodeURIComponent(nodeMatch[1]);
          } else {
            a.dataset.external = href;
          }
          a.rel = 'noopener noreferrer nofollow';
          walk(child, a);
          if (!a.childNodes.length) a.textContent = href;
          target.appendChild(a);
          continue;
        }

        if (tag === 'table') {
          const wrap = document.createElement('div');
          wrap.className = 'table-wrap';
          const tbl = document.createElement('table');
          walk(child, tbl);
          wrap.appendChild(tbl);
          target.appendChild(wrap);
          continue;
        }

        const outTag = tag === 'h1' || tag === 'h2' ? 'h3' : tag;
        const el = document.createElement(outTag);
        if (tag === 'div' && child.classList.contains('markdown_body')) {
          el.className = 'md-body';
        }
        walk(child, el);
        target.appendChild(el);
      }
    }

    walk(parsed.body, frag);
    return frag;
  }

  root.Site = {
    BASE,
    SOV2EX,
    HOME_FEEDS,
    FEATURED_NODES,
    QUICK_NODES,
    hotTopics,
    latestTopics,
    tabTopics,
    nodeTopics,
    allNodes,
    topicDetail,
    topicRepliesPage,
    searchTopics,
    renderRichContent,
    extractMentions,
    topicUrl: id => BASE + '/t/' + encodeURIComponent(String(id)),
    nodeUrl: name => BASE + '/go/' + encodeURIComponent(String(name)),
    searchV2exUrl: q => 'https://www.google.com/search?q=' + encodeURIComponent('site:v2ex.com ' + q),
    searchSov2exUrl: q => SOV2EX + '/?q=' + encodeURIComponent(q),
  };
})(window);
