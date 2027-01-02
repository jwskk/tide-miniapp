(function (global) {
  'use strict';

  const BASE = 'https://huggingface.co';
  const THUMB_BASE = 'https://cdn-thumbnails.huggingface.co/social-thumbnails/papers';
  const ARXIV_BASE = 'https://arxiv.org';
  const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif)(?:\?|#|$)/i;

  function cleanText(s) {
    return String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  }

  function safeHttpUrl(raw) {
    if (!raw || typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed) return '';
    try {
      const u = new URL(trimmed);
      if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
      return '';
    } catch {
      return '';
    }
  }

  function normalizeAvatar(raw) {
    if (!raw || typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (trimmed.startsWith('/')) return BASE + trimmed;
    return safeHttpUrl(trimmed);
  }

  function decodeHtmlEntities(str) {
    const txt = document.createElement('textarea');
    txt.innerHTML = str;
    return txt.value;
  }

  function htmlToPlainText(html) {
    if (!html || typeof html !== 'string') return '';
    try {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const body = doc.body;
      return String(body ? body.textContent : '').replace(/\n{3,}/g, '\n\n').trim();
    } catch {
      return cleanText(html.replace(/<[^>]+>/g, ' '));
    }
  }

  function makeHttpError(status) {
    const err = new Error('HTTP ' + status);
    err.code = 'http';
    err.status = status;
    return err;
  }

  function makeFormatError(msg) {
    const err = new Error(msg || 'Invalid response format');
    err.code = 'format';
    return err;
  }

  async function fetchJson(url) {
    const res = await tide.fetch(url, {
      method: 'GET',
      headers: { accept: 'application/json' },
      timeout: 20000,
    });
    if (res.status !== 200) throw makeHttpError(res.status);
    try {
      return JSON.parse(res.text);
    } catch {
      throw makeFormatError('JSON parse failed');
    }
  }

  async function fetchHtml(url) {
    const res = await tide.fetch(url, {
      method: 'GET',
      headers: { accept: 'text/html' },
      timeout: 20000,
    });
    if (res.status !== 200) throw makeHttpError(res.status);
    return res.text || '';
  }

  function thumbnailFor(id, explicit) {
    const exp = safeHttpUrl(explicit);
    if (exp) return exp;
    return id ? THUMB_BASE + '/' + encodeURIComponent(id) + '.png' : '';
  }

  function filterImageUrls(urls, primaryThumb) {
    if (!Array.isArray(urls)) return [];
    const seen = new Set();
    if (primaryThumb) seen.add(primaryThumb);
    const out = [];
    for (const raw of urls) {
      const url = safeHttpUrl(raw);
      if (!url || !IMAGE_EXT_RE.test(url) || seen.has(url)) continue;
      seen.add(url);
      out.push(url);
    }
    return out;
  }

  function normalizeOrg(org) {
    if (!org || typeof org !== 'object') return null;
    const name = cleanText(org.fullname || org.name);
    if (!name) return null;
    return {
      name,
      handle: cleanText(org.name),
      avatar: normalizeAvatar(org.avatar || org.avatarUrl),
    };
  }

  function normalizeAuthors(list) {
    if (!Array.isArray(list)) return [];
    return list
      .filter((a) => a && !a.hidden)
      .map((a) => ({
        name: cleanText(a.name || (a.user && (a.user.fullname || a.user.name))),
        verified: a.status === 'claimed_verified',
      }))
      .filter((a) => a.name);
  }

  function normalizePaperEntry(entry) {
    if (!entry || typeof entry !== 'object') return null;
    const p = entry.paper && typeof entry.paper === 'object' ? entry.paper : entry;
    const id = cleanText(p.id || entry.id);
    if (!id) return null;

    const thumb = thumbnailFor(id, entry.thumbnail);
    const mediaRaw = Array.isArray(entry.mediaUrls) && entry.mediaUrls.length
      ? entry.mediaUrls
      : (Array.isArray(p.mediaUrls) ? p.mediaUrls : []);
    const org = normalizeOrg(entry.organization || p.organization);
    const authors = normalizeAuthors(p.authors);
    const submittedBy = entry.submittedBy || p.submittedOnDailyBy || null;

    return {
      id,
      title: cleanText(entry.title || p.title),
      summary: String(entry.summary || p.summary || '').trim(),
      aiSummary: String(p.ai_summary || entry.ai_summary || '').trim(),
      aiKeywords: Array.isArray(p.ai_keywords)
        ? p.ai_keywords.map(cleanText).filter(Boolean)
        : (Array.isArray(entry.ai_keywords) ? entry.ai_keywords.map(cleanText).filter(Boolean) : []),
      publishedAt: entry.publishedAt || p.publishedAt || '',
      submittedOnDailyAt: p.submittedOnDailyAt || '',
      thumbnail: thumb,
      mediaUrls: filterImageUrls(mediaRaw, thumb),
      numComments: Number(entry.numComments) || 0,
      upvotes: Number(p.upvotes) || 0,
      discussionId: cleanText(p.discussionId),
      githubRepo: safeHttpUrl(p.githubRepo),
      githubStars: Number(p.githubStars) || 0,
      projectPage: safeHttpUrl(p.projectPage),
      organization: org,
      authors,
      submittedBy: submittedBy ? cleanText(submittedBy.fullname || submittedBy.name) : '',
      url: BASE + '/papers/' + encodeURIComponent(id),
      arxivUrl: ARXIV_BASE + '/abs/' + encodeURIComponent(id),
      pdfUrl: ARXIV_BASE + '/pdf/' + encodeURIComponent(id) + '.pdf',
      linkedModels: Array.isArray(p.linkedModels) ? p.linkedModels.map((m) => ({
        id: cleanText(m.id),
        likes: Number(m.likes) || 0,
        downloads: Number(m.downloads) || 0,
        url: BASE + '/' + m.id,
      })).filter((m) => m.id) : [],
      linkedDatasets: Array.isArray(p.linkedDatasets) ? p.linkedDatasets.map((d) => ({
        id: cleanText(d.id),
        likes: Number(d.likes) || 0,
        downloads: Number(d.downloads) || 0,
        url: BASE + '/datasets/' + d.id,
      })).filter((d) => d.id) : [],
      linkedSpaces: Array.isArray(p.linkedSpaces) ? p.linkedSpaces.map((s) => ({
        id: cleanText(s.id),
        emoji: cleanText(s.emoji),
        shortDescription: cleanText(s.shortDescription),
        url: BASE + '/spaces/' + s.id,
      })).filter((s) => s.id) : [],
      numTotalModels: Number(p.numTotalModels) || 0,
      numTotalDatasets: Number(p.numTotalDatasets) || 0,
      numTotalSpaces: Number(p.numTotalSpaces) || 0,
    };
  }

  function extractCommentsFromHtml(html) {
    if (!html || typeof html !== 'string') return [];
    const match = html.match(/data-target="PaperContent"\s+data-props="([^"]+)"/);
    if (!match) return [];
    let props;
    try {
      props = JSON.parse(decodeHtmlEntities(match[1]));
    } catch {
      return [];
    }
    if (!props || !Array.isArray(props.comments)) return [];

    const out = [];
    for (const c of props.comments) {
      if (!c || c.type !== 'comment' || !c.data || c.data.hidden) continue;
      const latest = c.data.latest || {};
      const raw = typeof latest.raw === 'string' ? latest.raw.trim() : '';
      const text = raw || htmlToPlainText(latest.html || '');
      if (!text) continue;
      const author = c.author || latest.author || {};
      const reactions = Array.isArray(c.data.reactions)
        ? c.data.reactions
            .filter((r) => r && r.reaction && Number(r.count) > 0)
            .map((r) => ({ emoji: String(r.reaction), count: Number(r.count) }))
        : [];
      out.push({
        id: cleanText(c.id),
        authorName: cleanText(author.fullname || author.name || 'Anonymous'),
        authorHandle: cleanText(author.name),
        authorAvatar: normalizeAvatar(author.avatarUrl),
        isHf: Boolean(author.isHf),
        createdAt: c.createdAt || latest.updatedAt || '',
        text,
        reactions,
      });
    }
    return out;
  }

  async function dailyPapers(opts) {
    const options = opts || {};
    const params = new URLSearchParams();
    params.set('limit', String(options.limit || 50));
    if (options.date) params.set('date', options.date);
    const url = BASE + '/api/daily_papers?' + params.toString();
    const data = await fetchJson(url);
    if (!Array.isArray(data)) throw makeFormatError('Expected array from daily_papers');
    const items = data.map(normalizePaperEntry).filter(Boolean);
    let latestDate = '';
    if (!options.date && items.length) {
      for (const item of items) {
        const dt = String(item.submittedOnDailyAt || item.publishedAt || '').slice(0, 10);
        if (/^\d{4}-\d{2}-\d{2}$/.test(dt) && dt > latestDate) latestDate = dt;
      }
    }
    return { items, latestDate };
  }

  async function searchPapers(query) {
    const q = cleanText(query);
    if (!q) return { items: [], totalCount: 0 };
    const url = BASE + '/api/quicksearch?q=' + encodeURIComponent(q) + '&type=paper';
    const data = await fetchJson(url);
    if (!data || !Array.isArray(data.papers)) throw makeFormatError('Expected papers array from quicksearch');
    const items = data.papers
      .map((p) => {
        const id = cleanText(p._id);
        const title = cleanText(p.id);
        if (!id || !title) return null;
        return {
          id,
          title,
          summary: '',
          aiSummary: '',
          aiKeywords: [],
          publishedAt: '',
          submittedOnDailyAt: '',
          thumbnail: thumbnailFor(id),
          mediaUrls: [],
          numComments: 0,
          upvotes: 0,
          discussionId: '',
          githubRepo: '',
          githubStars: 0,
          projectPage: '',
          organization: null,
          authors: [],
          submittedBy: '',
          url: BASE + '/papers/' + encodeURIComponent(id),
          arxivUrl: ARXIV_BASE + '/abs/' + encodeURIComponent(id),
          pdfUrl: ARXIV_BASE + '/pdf/' + encodeURIComponent(id) + '.pdf',
          isQuickResult: true,
        };
      })
      .filter(Boolean);
    return {
      items,
      totalCount: Number(data.papersCount) || items.length,
    };
  }

  async function paperDetail(id) {
    const cleanId = cleanText(id);
    if (!cleanId) throw makeFormatError('Missing paper id');
    const url = BASE + '/api/papers/' + encodeURIComponent(cleanId);
    const data = await fetchJson(url);
    const paper = normalizePaperEntry(data);
    if (!paper) throw makeFormatError('Invalid paper detail');
    return paper;
  }

  async function paperComments(id) {
    const cleanId = cleanText(id);
    if (!cleanId) return [];
    const html = await fetchHtml(BASE + '/papers/' + encodeURIComponent(cleanId));
    return extractCommentsFromHtml(html);
  }

  global.Site = {
    BASE,
    THUMB_BASE,
    ARXIV_BASE,
    safeHttpUrl,
    thumbnailFor,
    dailyPapers,
    searchPapers,
    paperDetail,
    paperComments,
  };
})(window);
