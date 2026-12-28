// Everything that knows the Hacker News Firebase API lives here.
const Site = (() => {
  const BASE = 'https://hacker-news.firebaseio.com/v0';
  const FEEDS = {
    top: 'topstories',
    new: 'newstories',
    best: 'beststories',
    ask: 'askstories',
    show: 'showstories',
  };

  const feedCache = new Map();
  const itemCache = new Map();
  const TTL = 2 * 60e3;

  async function getJSON(path, maxAge = TTL) {
    const now = Date.now();
    const cached = itemCache.get(path);
    if (cached && now - cached.at < maxAge) return cached.data;
    const res = await tide.fetch(BASE + path, { headers: { accept: 'application/json' }, timeout: 20000 });
    if (res.status !== 200) throw new Error(tide.t('error.http', { status: res.status }));
    const data = JSON.parse(res.text);
    itemCache.set(path, { at: now, data });
    return data;
  }

  async function mapLimit(list, limit, worker) {
    const out = new Array(list.length);
    let idx = 0;
    const runners = Array.from({ length: Math.min(limit, list.length) }, async () => {
      while (idx < list.length) {
        const cur = idx++;
        out[cur] = await worker(list[cur], cur);
      }
    });
    await Promise.all(runners);
    return out;
  }

  function hostOf(url) {
    if (!url) return 'news.ycombinator.com';
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return '';
    }
  }

  // Safely turn HN's limited HTML subset (<p>, <a>, <i>, <code>, <pre>) into structured blocks without raw innerHTML.
  function parseRichText(rawHtml) {
    if (!rawHtml) return [];
    const doc = new DOMParser().parseFromString(`<div>${rawHtml}</div>`, 'text/html');
    const root = doc.body.firstElementChild;
    if (!root) return [];
    const blocks = [];
    let current = [];

    const pushPara = () => {
      if (current.length) {
        blocks.push({ type: 'p', runs: current });
        current = [];
      }
    };

    function walk(node) {
      if (node.nodeType === Node.TEXT_NODE) {
        if (node.textContent) current.push({ type: 'text', text: node.textContent });
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const tag = node.tagName.toLowerCase();
      if (tag === 'p') {
        pushPara();
        for (const child of node.childNodes) walk(child);
        pushPara();
      } else if (tag === 'pre') {
        pushPara();
        blocks.push({ type: 'pre', text: node.textContent || '' });
      } else if (tag === 'code') {
        current.push({ type: 'code', text: node.textContent || '' });
      } else if (tag === 'a') {
        const href = node.getAttribute('href') || '';
        if (/^https?:\/\//i.test(href)) {
          current.push({ type: 'link', href, text: node.textContent || href });
        } else {
          current.push({ type: 'text', text: node.textContent || '' });
        }
      } else {
        for (const child of node.childNodes) walk(child);
      }
    }

    for (const child of root.childNodes) walk(child);
    pushPara();
    return blocks;
  }

  async function item(id, fresh = false) {
    const raw = await getJSON(`/item/${id}.json`, fresh ? 0 : TTL);
    if (!raw || typeof raw !== 'object') throw new Error(tide.t('error.format'));
    return {
      id: raw.id,
      title: raw.title || tide.t('untitled'),
      by: raw.by || tide.t('unknown'),
      score: Number(raw.score) || 0,
      time: Number(raw.time) || 0,
      url: raw.url || `https://news.ycombinator.com/item?id=${raw.id}`,
      hnUrl: `https://news.ycombinator.com/item?id=${raw.id}`,
      host: hostOf(raw.url),
      descendants: Number(raw.descendants) || 0,
      kids: Array.isArray(raw.kids) ? raw.kids : [],
      blocks: parseRichText(raw.text),
      deleted: Boolean(raw.deleted || raw.dead),
    };
  }

  async function feed(kind = 'top', page = 0, pageSize = 20, fresh = false) {
    const name = FEEDS[kind] || FEEDS.top;
    const now = Date.now();
    let entry = feedCache.get(name);
    if (fresh || !entry || now - entry.at >= TTL) {
      const ids = await getJSON(`/${name}.json`, fresh ? 0 : TTL);
      if (!Array.isArray(ids)) throw new Error(tide.t('error.format'));
      entry = { at: now, ids };
      feedCache.set(name, entry);
    }
    const start = page * pageSize;
    const slice = entry.ids.slice(start, start + pageSize);
    const items = (await mapLimit(slice, 6, async id => {
      try { return await item(id, fresh); } catch { return null; }
    })).filter(Boolean);
    return { items, more: start + pageSize < entry.ids.length };
  }

  async function comments(kidIds, maxCount = 35) {
    const out = [];
    async function visit(ids, depth) {
      if (!ids.length || out.length >= maxCount || depth > 3) return;
      const batch = ids.slice(0, Math.max(1, maxCount - out.length));
      const nodes = await mapLimit(batch, 6, async id => {
        try { return await item(id); } catch { return null; }
      });
      for (const node of nodes) {
        if (!node || node.deleted || !node.blocks.length) continue;
        out.push({ ...node, depth });
        if (out.length >= maxCount) break;
        if (node.kids.length && depth < 3) {
          await visit(node.kids.slice(0, 4), depth + 1);
        }
      }
    }
    await visit(kidIds, 0);
    return out;
  }

  return {
    feeds: Object.keys(FEEDS).map(key => ({ key })),
    feed,
    item,
    comments,
    clearCache() {
      feedCache.clear();
      itemCache.clear();
    },
  };
})();
