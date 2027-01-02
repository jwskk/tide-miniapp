// Everything that knows GCORES URLs, JSON:API schemas, CDN paths, and Draft.js parsing lives here.
const Site = (() => {
  const BASE = 'https://www.gcores.com';
  const API = `${BASE}/gapi/v1`;
  const IMG_CDN = 'https://image.gcores.com';
  const AUDIO_CDN = 'https://alioss.gcores.com/uploads/audio';
  const PAGE_SIZE = 20;

  const ARTICLE_CATEGORIES = [
    { id: 'all', labelKey: 'all' },
    { id: '2', labelKey: 'news' },
    { id: '56', labelKey: 'thoughts' },
    { id: '20', labelKey: 'knowledge' },
    { id: '55', labelKey: 'notes' },
    { id: '18', labelKey: 'recommend' },
    { id: '27', labelKey: 'creative' },
    { id: '35', labelKey: 'story' },
  ];

  const RADIO_CATEGORIES = [
    { id: 'all', labelKey: 'all' },
    { id: '12', labelKey: 'pro' },
    { id: '45', labelKey: 'news' },
    { id: '84', labelKey: 'spec' },
    { id: '53', labelKey: 'story' },
    { id: '90', labelKey: 'heshi' },
    { id: '89', labelKey: 'teahouse' },
    { id: '94', labelKey: 'radio' },
    { id: '93', labelKey: 'guest' },
  ];

  const HOT_SEARCH_TERMS = ['黑神话', '任天堂', '魂', '核市奇谭', '独立游戏', '生化危机'];

  function imageUrl(path, width = 800) {
    if (!path || typeof path !== 'string') return '';
    const trimmed = path.trim();
    if (!trimmed) return '';
    let full = trimmed;
    if (trimmed.startsWith('//')) {
      full = 'https:' + trimmed;
    } else if (!/^https?:\/\//i.test(trimmed)) {
      full = `${IMG_CDN}/${trimmed.replace(/^\/+/, '')}`;
    }
    if (full.startsWith('http://')) {
      full = 'https://' + full.slice(7);
    }
    if (
      width > 0 &&
      full.startsWith(IMG_CDN + '/') &&
      !full.includes('x-oss-process=') &&
      !/\.gif($|\?)/i.test(full)
    ) {
      return `${full}?x-oss-process=image/resize,limit_1,m_lfit,w_${Math.round(width)}/quality,q_85`;
    }
    return full;
  }

  function audioUrl(audioPath) {
    if (!audioPath || typeof audioPath !== 'string') return '';
    const trimmed = audioPath.trim();
    if (!trimmed) return '';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (trimmed.startsWith('//')) return 'https:' + trimmed;
    return `${AUDIO_CDN}/${trimmed.replace(/^\/+/, '')}`;
  }

  function safeHttpUrl(raw) {
    if (!raw || typeof raw !== 'string') return '';
    const s = raw.trim();
    if (!s) return '';
    if (s.startsWith('//')) return 'https:' + s;
    if (/^https?:\/\//i.test(s)) return s;
    if (s.startsWith('/')) return BASE + s;
    return '';
  }

  function articleUrl(id) {
    return `${BASE}/articles/${encodeURIComponent(id)}`;
  }

  function radioUrl(id) {
    return `${BASE}/radios/${encodeURIComponent(id)}`;
  }

  function parseGcoresInternal(rawUrl) {
    const url = safeHttpUrl(rawUrl);
    if (!url) return null;
    try {
      const u = new URL(url);
      if (u.hostname !== 'www.gcores.com' && u.hostname !== 'gcores.com') return null;
      const m = u.pathname.match(/^\/(articles|radios)\/(\d+)\/?$/);
      if (!m) return null;
      return { kind: m[1] === 'radios' ? 'radio' : 'article', id: m[2] };
    } catch {
      return null;
    }
  }

  function buildIncludeIndex(included) {
    const map = new Map();
    if (!Array.isArray(included)) return map;
    for (const item of included) {
      if (item && item.type && item.id != null) {
        map.set(`${item.type}:${item.id}`, item);
      }
    }
    return map;
  }

  function resolveRel(rel, index) {
    const ref = rel && rel.data;
    if (!ref || Array.isArray(ref) || !ref.type || ref.id == null) return null;
    return index.get(`${ref.type}:${ref.id}`) || null;
  }

  function resolveRelList(rel, index) {
    const refs = rel && rel.data;
    if (!Array.isArray(refs)) return [];
    const out = [];
    for (const ref of refs) {
      if (ref && ref.type && ref.id != null) {
        const hit = index.get(`${ref.type}:${ref.id}`);
        if (hit) out.push(hit);
      }
    }
    return out;
  }

  function normalizeUser(node) {
    if (!node || !node.attributes) return null;
    const a = node.attributes;
    return {
      id: String(node.id),
      name: a.nickname || a.name || '',
      avatar: imageUrl(a.thumb || '', 120),
    };
  }

  function normalizeCategory(node) {
    if (!node || !node.attributes) return null;
    return {
      id: String(node.id),
      name: node.attributes.name || '',
    };
  }

  function normalizeSummary(a) {
    const text = (a.desc || a.summary || a.excerpt || '').replace(/\s+/g, ' ').trim();
    return text.length > 160 ? text.slice(0, 159) + '…' : text;
  }

  function normalizeArticle(node, index, withContent = false) {
    const a = node.attributes || {};
    const rel = node.relationships || {};
    const user = normalizeUser(resolveRel(rel.user, index));
    const category = normalizeCategory(resolveRel(rel.category, index));
    const thumbRaw = a.thumb || a.cover || a['app-cover'] || '';
    const coverRaw = a.cover || a.thumb || a['app-cover'] || '';
    const item = {
      kind: 'article',
      id: String(node.id),
      title: (a.title || '').trim(),
      desc: normalizeSummary(a),
      thumb: imageUrl(thumbRaw, 720),
      cover: imageUrl(coverRaw, 1080),
      publishedAt: a['published-at'] || a['created-at'] || '',
      likesCount: Number(a['likes-count'] || 0),
      commentsCount: Number(a['comments-count'] || 0),
      bookmarksCount: Number(a['bookmarks-count'] || 0),
      isOfficial: Boolean(a['is-official'] || a['option-is-official']),
      isCommentHidden: Boolean(a['is-comment-hidden']),
      hasAiContent: Boolean(a['has-ai-content']),
      isFree: a['is-free'] !== false,
      isProtected: Boolean(a['is-require-privilege'] && a['is-free'] === false),
      author: user,
      category,
      url: articleUrl(node.id),
    };
    if (withContent) {
      item.blocks = parseDraftContent(a.content);
      item.summary = (a.summary || '').trim();
      item.rawDesc = (a.desc || '').trim();
    }
    return item;
  }

  function normalizeTimeline(node) {
    const a = node.attributes || {};
    return {
      id: String(node.id),
      at: Math.max(0, Math.floor(Number(a.at || 0))),
      title: (a.title || '').trim(),
      content: (a.content || '').trim(),
      image: a.asset ? imageUrl(a.asset, 480) : '',
      imageFull: a.asset ? imageUrl(a.asset, 1280) : '',
      quoteHref: safeHttpUrl(a['quote-href'] || ''),
      spoiler: Boolean(a.spoiler),
    };
  }

  function normalizeRadio(node, index, withDetail = false) {
    const a = node.attributes || {};
    const rel = node.relationships || {};
    const user = normalizeUser(resolveRel(rel.user, index));
    const category = normalizeCategory(resolveRel(rel.category, index));
    const mediaNode = resolveRel(rel.media, index);
    const ma = (mediaNode && mediaNode.attributes) || {};
    const mediaType = ma['media-type'] || 'audio';
    const isFree = a['is-free'] !== false;
    const isPriv = Boolean(a['is-require-privilege']);
    const isProtected = mediaType === 'protected_audio' || (!isFree && isPriv);
    const directAudio = isProtected ? '' : audioUrl(ma.audio || '');
    const duration = Math.max(0, Math.floor(Number(ma.duration || a.duration || 0)));
    const coverRaw = a.cover || a.thumb || a['app-cover'] || '';
    const thumbRaw = a.thumb || a.cover || a['app-cover'] || '';
    const item = {
      kind: 'radio',
      id: String(node.id),
      title: (a.title || '').trim(),
      desc: normalizeSummary(a),
      cover: imageUrl(coverRaw, 480),
      coverLarge: imageUrl(coverRaw, 960),
      thumb: imageUrl(thumbRaw, 720),
      publishedAt: a['published-at'] || a['created-at'] || '',
      duration,
      plays: Number(a.plays || 0),
      likesCount: Number(a['likes-count'] || 0),
      commentsCount: Number(a['comments-count'] || 0),
      isOfficial: Boolean(a['is-official'] || a['option-is-official']),
      isCommentHidden: Boolean(a['is-comment-hidden']),
      isFree,
      isProtected,
      hasAudio: Boolean(directAudio),
      audio: directAudio,
      mediaId: mediaNode ? String(mediaNode.id) : '',
      author: user,
      category,
      url: radioUrl(node.id),
    };
    if (withDetail) {
      item.blocks = parseDraftContent(a.content);
      item.summary = (a.summary || '').trim();
      item.rawDesc = (a.desc || '').trim();
      const djs = resolveRelList(rel.djs, index).map(normalizeUser).filter(Boolean);
      const albums = resolveRelList(rel.albums, index).map(al => ({
        id: String(al.id),
        title: (al.attributes && al.attributes.title) || '',
      })).filter(al => al.title);
      item.djs = djs;
      item.album = albums[0] || null;
      const tls = mediaNode && mediaNode.relationships
        ? resolveRelList(mediaNode.relationships.timelines, index).map(normalizeTimeline)
        : [];
      tls.sort((x, y) => x.at - y.at);
      item.timelines = tls;
    }
    return item;
  }

  function normalizeComment(node, index) {
    const a = node.attributes || {};
    const user = normalizeUser(resolveRel(node.relationships && node.relationships.user, index));
    return {
      id: String(node.id),
      body: (a.body || '').trim(),
      likesCount: Number(a['likes-count'] || 0),
      createdAt: a['created-at'] || '',
      radioTimestamp: a['radio-timestamp'] != null ? Number(a['radio-timestamp']) : null,
      author: user,
      descendantsCount: Number(a['descendants-count'] || 0),
    };
  }

  function extractEmbedSrc(htmlStr) {
    if (!htmlStr || typeof htmlStr !== 'string') return '';
    try {
      const doc = new DOMParser().parseFromString(htmlStr, 'text/html');
      const iframe = doc.querySelector('iframe[src]');
      if (iframe) return safeHttpUrl(iframe.getAttribute('src') || '');
      const a = doc.querySelector('a[href]');
      if (a) return safeHttpUrl(a.getAttribute('href') || '');
    } catch {}
    return '';
  }

  function splitInlineSegments(text, inlineStyleRanges, entityRanges, entityMap) {
    if (!text) return [];
    const len = text.length;
    const cuts = new Set([0, len]);
    const styles = Array.isArray(inlineStyleRanges) ? inlineStyleRanges : [];
    const ents = Array.isArray(entityRanges) ? entityRanges : [];
    for (const r of styles) {
      const s = Math.max(0, Math.min(len, Number(r.offset) || 0));
      const e = Math.max(s, Math.min(len, s + (Number(r.length) || 0)));
      cuts.add(s);
      cuts.add(e);
    }
    for (const r of ents) {
      const s = Math.max(0, Math.min(len, Number(r.offset) || 0));
      const e = Math.max(s, Math.min(len, s + (Number(r.length) || 0)));
      cuts.add(s);
      cuts.add(e);
    }
    const pts = [...cuts].sort((a, b) => a - b);
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const start = pts[i];
      const end = pts[i + 1];
      if (end <= start) continue;
      const chunk = text.slice(start, end);
      let bold = false;
      let italic = false;
      let strike = false;
      let code = false;
      for (const r of styles) {
        const rs = Number(r.offset) || 0;
        const re = rs + (Number(r.length) || 0);
        if (start >= rs && end <= re) {
          if (r.style === 'BOLD') bold = true;
          else if (r.style === 'ITALIC') italic = true;
          else if (r.style === 'STRIKETHROUGH') strike = true;
          else if (r.style === 'CODE') code = true;
        }
      }
      let href = '';
      for (const r of ents) {
        const rs = Number(r.offset) || 0;
        const re = rs + (Number(r.length) || 0);
        if (start >= rs && end <= re) {
          const ent = entityMap && entityMap[String(r.key)];
          if (ent && ent.type === 'LINK' && ent.data) {
            href = safeHttpUrl(ent.data.url || ent.data.href || '');
          }
        }
      }
      out.push({ text: chunk, bold, italic, strike, code, href });
    }
    return out;
  }

  function parseDraftContent(raw) {
    if (!raw || typeof raw !== 'string') return [];
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return raw.split(/\n+/).map(t => t.trim()).filter(Boolean).map(t => ({
        type: 'unstyled',
        segments: [{ text: t, bold: false, italic: false, strike: false, code: false, href: '' }],
        spoiler: false,
      }));
    }
    const blocks = Array.isArray(parsed && parsed.blocks) ? parsed.blocks : [];
    const entityMap = (parsed && parsed.entityMap) || {};
    const out = [];
    for (const b of blocks) {
      const type = b.type || 'unstyled';
      const data = b.data || {};
      const spoiler = Boolean(data.spoiler);
      if (type === 'atomic') {
        const er = Array.isArray(b.entityRanges) ? b.entityRanges[0] : null;
        const ent = er ? entityMap[String(er.key)] : null;
        if (!ent || !ent.data) continue;
        const ed = ent.data;
        if (ent.type === 'IMAGE' && ed.path) {
          out.push({
            type: 'image',
            src: imageUrl(ed.path, 1080),
            full: imageUrl(ed.path, 0),
            caption: (ed.caption || '').trim(),
            width: Number(ed.width || 0),
            height: Number(ed.height || 0),
            spoiler,
          });
        } else if (ent.type === 'GALLERY' && Array.isArray(ed.images)) {
          const imgs = ed.images.filter(im => im && im.path).map(im => ({
            src: imageUrl(im.path, 900),
            full: imageUrl(im.path, 0),
            caption: (im.caption || '').trim(),
          }));
          if (imgs.length) out.push({ type: 'gallery', images: imgs, spoiler });
        } else if (ent.type === 'EMBED') {
          const url = extractEmbedSrc(ed.content || '');
          if (url) {
            out.push({
              type: 'embed',
              url,
              caption: (ed.caption || '').trim(),
              spoiler,
            });
          }
        } else if (ent.type === 'WIDGET') {
          const url = safeHttpUrl(ed.url || '');
          if (url && (ed.title || ed.info)) {
            out.push({
              type: 'widget',
              title: (ed.title || '').trim(),
              info: (ed.info || '').trim(),
              image: ed.image ? imageUrl(ed.image, 360) : '',
              url,
              spoiler,
            });
          }
        }
        continue;
      }
      const text = typeof b.text === 'string' ? b.text : '';
      if (!text.trim()) continue;
      out.push({
        type,
        segments: splitInlineSegments(text, b.inlineStyleRanges, b.entityRanges, entityMap),
        spoiler,
      });
    }
    return out;
  }

  async function requestJSON(path) {
    let res;
    try {
      res = await tide.fetch(API + path, {
        headers: { accept: 'application/vnd.api+json, application/json' },
        timeout: 20000,
      });
    } catch (err) {
      throw err;
    }
    if (res.status !== 200) {
      const e = new Error(tide.t('error.http', { status: res.status }));
      e.status = res.status;
      throw e;
    }
    let data;
    try {
      data = JSON.parse(res.text);
    } catch {
      throw new Error(tide.t('error.parse'));
    }
    if (!data || typeof data !== 'object' || !Array.isArray(data.data) && !data.data) {
      throw new Error(tide.t('error.parse'));
    }
    return data;
  }

  async function listArticles({ categoryId = 'all', offset = 0, limit = PAGE_SIZE } = {}) {
    const base = categoryId && categoryId !== 'all'
      ? `/categories/${encodeURIComponent(categoryId)}/articles`
      : '/articles';
    const qs = `?page[limit]=${limit}&page[offset]=${offset}&sort=-published-at&include=category,user`;
    const json = await requestJSON(base + qs);
    const index = buildIncludeIndex(json.included);
    const items = (json.data || []).map(n => normalizeArticle(n, index, false));
    const total = json.meta && json.meta['record-count'] != null ? Number(json.meta['record-count']) : null;
    const hasMore = total != null ? offset + items.length < total : items.length >= limit;
    return { items, hasMore, offset: offset + items.length };
  }

  async function articleDetail(id) {
    const json = await requestJSON(`/articles/${encodeURIComponent(id)}?include=category,user`);
    const index = buildIncludeIndex(json.included);
    return normalizeArticle(json.data, index, true);
  }

  async function listRadios({ categoryId = 'all', offset = 0, limit = PAGE_SIZE } = {}) {
    const base = categoryId && categoryId !== 'all'
      ? `/categories/${encodeURIComponent(categoryId)}/radios`
      : '/radios';
    const qs = `?page[limit]=${limit}&page[offset]=${offset}&sort=-published-at&include=media,category,user`;
    const json = await requestJSON(base + qs);
    const index = buildIncludeIndex(json.included);
    const items = (json.data || []).map(n => normalizeRadio(n, index, false));
    const total = json.meta && json.meta['record-count'] != null ? Number(json.meta['record-count']) : null;
    const hasMore = total != null ? offset + items.length < total : items.length >= limit;
    return { items, hasMore, offset: offset + items.length };
  }

  async function radioDetail(id) {
    const json = await requestJSON(`/radios/${encodeURIComponent(id)}?include=media.timelines,category,user,djs,albums`);
    const index = buildIncludeIndex(json.included);
    return normalizeRadio(json.data, index, true);
  }

  async function listComments(kind, id, { offset = 0, limit = 20 } = {}) {
    const path = kind === 'radio' ? 'radios' : 'articles';
    const json = await requestJSON(
      `/${path}/${encodeURIComponent(id)}/comments?page[limit]=${limit}&page[offset]=${offset}&sort=-score&include=user`
    );
    const index = buildIncludeIndex(json.included);
    const items = (json.data || []).map(n => normalizeComment(n, index));
    const total = json.meta && json.meta['record-count'] != null ? Number(json.meta['record-count']) : items.length;
    return { items, total, hasMore: offset + items.length < total };
  }

  async function search(kind, query, { offset = 0, limit = PAGE_SIZE } = {}) {
    const type = kind === 'radio' ? 'radios' : 'articles';
    const inc = kind === 'radio' ? 'media,category,user' : 'category,user';
    const qs = `?type=${type}&query=${encodeURIComponent(query)}&page[limit]=${limit}&page[offset]=${offset}&include=${inc}`;
    const json = await requestJSON('/search' + qs);
    const index = buildIncludeIndex(json.included);
    const items = (json.data || []).map(n =>
      kind === 'radio' ? normalizeRadio(n, index, false) : normalizeArticle(n, index, false)
    );
    const total = json.meta && json.meta['record-count'] != null ? Number(json.meta['record-count']) : null;
    const hasMore = total != null ? offset + items.length < total : items.length >= limit;
    return { items, hasMore, offset: offset + items.length };
  }

  return {
    ARTICLE_CATEGORIES,
    RADIO_CATEGORIES,
    HOT_SEARCH_TERMS,
    PAGE_SIZE,
    imageUrl,
    audioUrl,
    safeHttpUrl,
    articleUrl,
    radioUrl,
    parseGcoresInternal,
    listArticles,
    articleDetail,
    listRadios,
    radioDetail,
    listComments,
    search,
  };
})();
