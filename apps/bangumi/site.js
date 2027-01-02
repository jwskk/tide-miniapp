/* Site adapter for Bangumi (api.bgm.tv / bgm.tv / lain.bgm.tv) */
(function (root) {
  'use strict';

  const BASE = 'https://bgm.tv';
  const API = 'https://api.bgm.tv';

  const SUBJECT_TYPES = [
    { id: 2, key: 'cat.anime' },
    { id: 1, key: 'cat.book' },
    { id: 4, key: 'cat.game' },
    { id: 3, key: 'cat.music' },
    { id: 6, key: 'cat.real' },
  ];

  const TYPE_KEY_MAP = {
    1: 'cat.book',
    2: 'cat.anime',
    3: 'cat.music',
    4: 'cat.game',
    6: 'cat.real',
  };

  const STAFF_PRIORITY = [
    '原作',
    '导演',
    '监督',
    '总导演',
    '系列构成',
    '脚本',
    '人物设定',
    '角色设计',
    '音乐',
    '作曲',
    '编曲',
    '动画制作',
    '制作',
    '开发',
    '发行',
    '作者',
    '插图',
    '演唱',
    '艺术家',
    '主演',
  ];

  const ROLE_PRIORITY = {
    '主角': 0,
    '配角': 1,
    '客串': 2,
  };

  function siteError(code, message, status) {
    const err = new Error(message || code);
    err.code = code;
    if (status) err.status = status;
    return err;
  }

  function upgradeHttps(url) {
    if (!url) return '';
    const s = String(url).trim();
    if (!s || /^javascript:/i.test(s) || /^data:/i.test(s) || /^vbscript:/i.test(s)) return '';
    if (s.startsWith('//')) return 'https:' + s;
    if (s.startsWith('http://')) return 'https://' + s.slice(7);
    if (s.startsWith('https://')) return s;
    if (s.startsWith('/')) return BASE + s;
    return '';
  }

  function pickCover(images, mode) {
    if (!images || typeof images !== 'object') return '';
    const order = mode === 'large'
      ? ['large', 'common', 'medium', 'small', 'grid']
      : mode === 'small'
        ? ['small', 'common', 'medium', 'grid', 'large']
        : ['common', 'medium', 'large', 'small', 'grid'];
    for (const k of order) {
      const upgraded = upgradeHttps(images[k]);
      if (upgraded) return upgraded;
    }
    return '';
  }

  function imageFallback(url) {
    const safe = upgradeHttps(url);
    if (!safe) return '';
    if (typeof tide !== 'undefined' && typeof tide.image === 'function') {
      try {
        return tide.image(safe, { referer: BASE + '/' });
      } catch (_) {
        return '';
      }
    }
    return '';
  }

  function subjectUrl(id) {
    return BASE + '/subject/' + encodeURIComponent(String(id));
  }

  function typeLabelKey(typeId) {
    return TYPE_KEY_MAP[Number(typeId)] || 'cat.anime';
  }

  function todayWeekdayId() {
    const d = new Date().getDay();
    return d === 0 ? 7 : d;
  }

  async function requestJson(url, opts) {
    const options = opts || {};
    const headers = Object.assign({ accept: 'application/json' }, options.headers);
    const req = {
      method: options.method || 'GET',
      headers,
      timeout: options.timeout || 20000,
    };
    if (options.body !== undefined) {
      req.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
      if (!headers['content-type']) headers['content-type'] = 'application/json';
    }
    const res = await tide.fetch(url, req);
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
    try {
      return JSON.parse(res.text || '');
    } catch (_) {
      throw siteError('changed', 'Invalid JSON');
    }
  }

  function normalizeRating(rating, fallbackRank) {
    const r = rating && typeof rating === 'object' ? rating : {};
    const score = Number(r.score || 0);
    const total = Number(r.total || 0);
    const rank = Number(r.rank || fallbackRank || 0);
    const countMap = r.count && typeof r.count === 'object' ? r.count : {};
    const bars = [];
    let maxCount = 0;
    for (let s = 10; s >= 1; s--) {
      const c = Math.max(0, Number(countMap[String(s)] || 0));
      if (c > maxCount) maxCount = c;
      bars.push({ score: s, count: c, pct: 0, ratio: 0 });
    }
    for (const b of bars) {
      b.pct = total > 0 ? Math.round((b.count / total) * 100) : 0;
      b.ratio = maxCount > 0 ? Math.max(b.count > 0 ? 0.03 : 0, b.count / maxCount) : 0;
    }
    return { score, total, rank, bars };
  }

  function normalizeSummary(item) {
    if (!item || !item.id) return null;
    const rating = normalizeRating(item.rating, item.rank);
    const name = String(item.name || '').trim();
    const nameCn = String(item.name_cn || '').trim();
    const date = String(item.date || item.air_date || '').trim();
    const typeId = Number(item.type || 2);
    return {
      id: Number(item.id),
      type: typeId,
      name,
      nameCn,
      title: nameCn || name || String(item.id),
      subtitle: nameCn && name && nameCn !== name ? name : '',
      cover: pickCover(item.images, 'common'),
      coverLarge: pickCover(item.images, 'large'),
      score: rating.score,
      votes: rating.total,
      rank: rating.rank,
      date,
      platform: String(item.platform || '').trim(),
      eps: Number(item.eps || item.total_episodes || 0),
      volumes: Number(item.volumes || 0),
      url: subjectUrl(item.id),
    };
  }

  function flattenInfoValue(val) {
    if (val === null || val === undefined) return '';
    if (typeof val === 'string' || typeof val === 'number') return String(val).trim();
    if (Array.isArray(val)) {
      const parts = [];
      for (const entry of val) {
        if (typeof entry === 'string') {
          const t = entry.trim();
          if (t) parts.push(t);
        } else if (entry && typeof entry === 'object') {
          const k = entry.k ? String(entry.k).trim() : '';
          const v = entry.v !== undefined ? String(entry.v).trim() : '';
          if (k && v) parts.push(k + ': ' + v);
          else if (v) parts.push(v);
        }
      }
      return parts.join(' / ');
    }
    return '';
  }

  function normalizeDetail(raw) {
    if (!raw || !raw.id) throw siteError('changed', 'Missing subject id');
    const base = normalizeSummary(raw);
    const rating = normalizeRating(raw.rating, raw.rank);
    const tags = Array.isArray(raw.tags)
      ? raw.tags
          .filter(t => t && t.name)
          .map(t => ({ name: String(t.name).trim(), count: Number(t.count || 0) }))
          .filter(t => t.name)
          .slice(0, 24)
      : [];
    const infobox = Array.isArray(raw.infobox)
      ? raw.infobox
          .map(row => ({
            key: row && row.key ? String(row.key).trim() : '',
            value: row ? flattenInfoValue(row.value) : '',
          }))
          .filter(row => row.key && row.value)
      : [];
    const col = raw.collection && typeof raw.collection === 'object' ? raw.collection : {};
    return Object.assign({}, base, {
      rating,
      summary: String(raw.summary || '').trim(),
      tags,
      infobox,
      eps: Number(raw.total_episodes || raw.eps || 0),
      volumes: Number(raw.volumes || 0),
      collection: {
        wish: Number(col.wish || 0),
        collect: Number(col.collect || 0),
        doing: Number(col.doing || 0),
        onHold: Number(col.on_hold || 0),
        dropped: Number(col.dropped || 0),
      },
    });
  }

  function normalizeEpisode(ep) {
    if (!ep || !ep.id) return null;
    const epNum = Number(ep.ep || 0);
    const sortNum = Number(ep.sort || 0);
    return {
      id: Number(ep.id),
      type: Number(ep.type || 0),
      ep: epNum,
      sort: sortNum,
      label: sortNum > 0 ? String(sortNum) : epNum > 0 ? String(epNum) : '?',
      name: String(ep.name || '').trim(),
      nameCn: String(ep.name_cn || '').trim(),
      airdate: String(ep.airdate || '').trim(),
      duration: String(ep.duration || '').trim(),
      comment: Number(ep.comment || 0),
    };
  }

  function normalizeCharacter(c) {
    if (!c || !c.id) return null;
    const actors = Array.isArray(c.actors)
      ? c.actors.filter(a => a && a.name).map(a => String(a.name).trim())
      : [];
    return {
      id: Number(c.id),
      name: String(c.name || '').trim(),
      relation: String(c.relation || '').trim(),
      image: pickCover(c.images, 'small'),
      actor: actors[0] || '',
    };
  }

  function normalizePerson(p) {
    if (!p || !p.id) return null;
    return {
      id: Number(p.id),
      name: String(p.name || '').trim(),
      relation: String(p.relation || '').trim(),
      image: pickCover(p.images, 'small'),
    };
  }

  function staffRank(relation) {
    const idx = STAFF_PRIORITY.indexOf(relation);
    return idx === -1 ? 999 : idx;
  }

  async function fetchCalendar() {
    const data = await requestJson(API + '/calendar');
    if (!Array.isArray(data) || data.length === 0) {
      throw siteError('changed', 'Empty calendar');
    }
    const days = data
      .map(bucket => {
        const wid = Number(bucket && bucket.weekday && bucket.weekday.id);
        if (!wid || wid < 1 || wid > 7) return null;
        const items = Array.isArray(bucket.items)
          ? bucket.items.map(normalizeSummary).filter(Boolean)
          : [];
        return {
          id: wid,
          items,
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.id - b.id);
    if (!days.length) throw siteError('changed', 'Invalid calendar format');
    return days;
  }

  async function fetchSubjects(opts) {
    const o = opts || {};
    const type = Number(o.type || 2);
    const sort = o.sort === 'date' ? 'date' : 'rank';
    const limit = Math.min(50, Math.max(1, Number(o.limit || 20)));
    const offset = Math.max(0, Number(o.offset || 0));
    const url = API + '/v0/subjects?type=' + encodeURIComponent(String(type)) +
      '&sort=' + encodeURIComponent(sort) +
      '&limit=' + encodeURIComponent(String(limit)) +
      '&offset=' + encodeURIComponent(String(offset));
    const data = await requestJson(url);
    if (!data || !Array.isArray(data.data)) {
      throw siteError('changed', 'Invalid subjects response');
    }
    const items = data.data.map(normalizeSummary).filter(Boolean);
    const total = Number(data.total || items.length);
    return {
      items,
      total,
      offset,
      hasMore: offset + items.length < total && items.length > 0,
    };
  }

  async function searchSubjects(opts) {
    const o = opts || {};
    const keyword = String(o.keyword || '').trim();
    if (!keyword) return { items: [], total: 0, offset: 0, hasMore: false };
    const type = Number(o.type || 0);
    const limit = Math.min(50, Math.max(1, Number(o.limit || 20)));
    const offset = Math.max(0, Number(o.offset || 0));
    const body = { keyword };
    if (type > 0) body.filter = { type: [type] };
    const url = API + '/v0/search/subjects?limit=' + encodeURIComponent(String(limit)) +
      '&offset=' + encodeURIComponent(String(offset));
    try {
      const data = await requestJson(url, { method: 'POST', body });
      if (!data || !Array.isArray(data.data)) {
        throw siteError('changed', 'Invalid search response');
      }
      const items = data.data.map(normalizeSummary).filter(Boolean);
      const total = Number(data.total || items.length);
      return {
        items,
        total,
        offset,
        hasMore: offset + items.length < total && items.length > 0,
      };
    } catch (err) {
      if (err && (err.status === 404 || err.status === 405 || err.status === 501)) {
        const legacyUrl = API + '/search/subject/' + encodeURIComponent(keyword) +
          '?responseGroup=large&max_results=' + encodeURIComponent(String(limit)) +
          '&start=' + encodeURIComponent(String(offset)) +
          (type > 0 ? '&type=' + encodeURIComponent(String(type)) : '');
        const legacy = await requestJson(legacyUrl);
        const list = legacy && Array.isArray(legacy.list) ? legacy.list : [];
        const items = list.map(normalizeSummary).filter(Boolean);
        const total = Number((legacy && legacy.results) || items.length);
        return {
          items,
          total,
          offset,
          hasMore: offset + items.length < total && items.length > 0,
        };
      }
      throw err;
    }
  }

  async function fetchSubject(id) {
    const numId = Number(id);
    if (!numId) throw siteError('bad_request', 'Invalid subject id');
    const data = await requestJson(API + '/v0/subjects/' + encodeURIComponent(String(numId)));
    return normalizeDetail(data);
  }

  async function fetchEpisodes(id) {
    const numId = Number(id);
    if (!numId) return { items: [], total: 0 };
    const url = API + '/v0/episodes?subject_id=' + encodeURIComponent(String(numId)) + '&limit=100&offset=0';
    const data = await requestJson(url);
    const items = data && Array.isArray(data.data)
      ? data.data.map(normalizeEpisode).filter(Boolean)
      : [];
    items.sort((a, b) => (a.type - b.type) || (a.sort - b.sort) || (a.ep - b.ep));
    return {
      items,
      total: Number((data && data.total) || items.length),
    };
  }

  async function fetchCharacters(id) {
    const numId = Number(id);
    if (!numId) return [];
    const data = await requestJson(API + '/v0/subjects/' + encodeURIComponent(String(numId)) + '/characters');
    if (!Array.isArray(data)) return [];
    return data
      .map(normalizeCharacter)
      .filter(Boolean)
      .sort((a, b) => {
        const ra = ROLE_PRIORITY[a.relation] !== undefined ? ROLE_PRIORITY[a.relation] : 9;
        const rb = ROLE_PRIORITY[b.relation] !== undefined ? ROLE_PRIORITY[b.relation] : 9;
        return ra - rb;
      });
  }

  async function fetchPersons(id) {
    const numId = Number(id);
    if (!numId) return [];
    const data = await requestJson(API + '/v0/subjects/' + encodeURIComponent(String(numId)) + '/persons');
    if (!Array.isArray(data)) return [];
    return data
      .map(normalizePerson)
      .filter(Boolean)
      .sort((a, b) => staffRank(a.relation) - staffRank(b.relation));
  }

  root.BangumiSite = {
    BASE,
    API,
    SUBJECT_TYPES,
    upgradeHttps,
    pickCover,
    imageFallback,
    subjectUrl,
    typeLabelKey,
    todayWeekdayId,
    fetchCalendar,
    fetchSubjects,
    searchSubjects,
    fetchSubject,
    fetchEpisodes,
    fetchCharacters,
    fetchPersons,
  };
})(window);
