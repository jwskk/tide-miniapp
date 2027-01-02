'use strict';

/**
 * Wallhaven API client & parser.
 * STRICT SAFETY RULE: purity=100 (pure SFW public mode) is hardcoded on EVERY
 * API request and never configurable from UI, state, or parameters.
 */
const Site = (() => {
  const BASE = 'https://wallhaven.cc';
  const API = `${BASE}/api/v1`;
  const SAFE_PURITY = '100';

  const SORT_OPTIONS = ['toplist', 'hot', 'date_added', 'random'];
  const RES_OPTIONS = [
    { value: '', labelKey: 'res.all' },
    { value: '1920x1080', labelKey: 'res.1080p' },
    { value: '2560x1440', labelKey: 'res.2k' },
    { value: '3840x2160', labelKey: 'res.4k' },
  ];

  // Official Wallhaven color filter palette (29 swatches, hex6 without '#')
  const PALETTE = [
    '660000', '990000', 'cc0000', 'cc3333', 'ea4c88', '993399', '663399',
    '333399', '0066cc', '0099cc', '66cccc', '77cc33', '669900', '336600',
    '666600', '999900', 'cccc33', 'ffff00', 'ffcc33', 'ff9900', 'ff6600',
    'cc6633', '996633', '663300', '000000', '999999', 'cccccc', 'ffffff',
    '424153',
  ];

  function normalizeHex(raw) {
    if (typeof raw !== 'string') return '';
    const cleaned = raw.trim().replace(/^#/, '').toLowerCase();
    return /^[0-9a-f]{6}$/.test(cleaned) ? cleaned : '';
  }

  function sanitizeCategories(cats) {
    if (!cats || typeof cats !== 'object') return '111';
    const bits = `${cats.general ? 1 : 0}${cats.anime ? 1 : 0}${cats.people ? 1 : 0}`;
    return bits === '000' ? '111' : bits;
  }

  function safeHttpsUrl(raw) {
    if (typeof raw !== 'string') return '';
    const s = raw.trim();
    if (!s) return '';
    if (s.startsWith('https://')) return s;
    if (s.startsWith('//')) return `https:${s}`;
    return '';
  }

  function normalizeSort(sort) {
    return SORT_OPTIONS.includes(sort) ? sort : 'toplist';
  }

  function buildSearchUrl(opts = {}) {
    const params = new URLSearchParams();
    // Hardcoded SFW-only public mode — never override or expose.
    params.set('purity', SAFE_PURITY);
    params.set('sorting', normalizeSort(opts.sorting));
    params.set('categories', sanitizeCategories(opts.categories));

    const atleast = typeof opts.atleast === 'string' && /^\d{3,5}x\d{3,5}$/.test(opts.atleast)
      ? opts.atleast
      : '';
    if (atleast) params.set('atleast', atleast);

    const color = normalizeHex(opts.color);
    if (color) params.set('colors', color);

    const q = typeof opts.q === 'string' ? opts.q.trim() : '';
    if (q) params.set('q', q);

    const page = Number.isInteger(opts.page) && opts.page > 0 ? opts.page : 1;
    params.set('page', String(page));

    if (normalizeSort(opts.sorting) === 'random' && typeof opts.seed === 'string' && /^[a-zA-Z0-9]{4,16}$/.test(opts.seed)) {
      params.set('seed', opts.seed);
    }

    return `${API}/search?${params.toString()}`;
  }

  function cacheKeyForSearch(opts = {}) {
    const sorting = normalizeSort(opts.sorting);
    const cats = sanitizeCategories(opts.categories);
    const atleast = opts.atleast || '';
    const color = normalizeHex(opts.color);
    const q = (opts.q || '').trim().toLowerCase();
    const page = Number.isInteger(opts.page) && opts.page > 0 ? opts.page : 1;
    return `wh:v1:s:${sorting}:${cats}:${atleast}:${color}:${page}:${q}`;
  }

  function cacheKeyForDetail(id) {
    return `wh:v1:w:${String(id || '').trim()}`;
  }

  function makeError(kind, status, message) {
    const err = new Error(message || kind);
    err.kind = kind;
    if (status != null) err.status = status;
    return err;
  }

  async function fetchJson(url) {
    let res;
    try {
      res = await tide.fetch(url, {
        method: 'GET',
        headers: { accept: 'application/json' },
        timeout: 15000,
      });
    } catch (err) {
      if (err && err.code === 'verification') throw makeError('verification', 403, err.message);
      if (err && err.code === 'timeout') throw makeError('timeout', 0, err.message);
      throw makeError('network', 0, err?.message || 'network');
    }

    if (res.status === 429) throw makeError('ratelimit', 429, 'HTTP 429');
    if (res.status === 502 || res.status === 503 || res.status === 504) {
      throw makeError('server', res.status, `HTTP ${res.status}`);
    }
    if (res.status !== 200) throw makeError('http', res.status, `HTTP ${res.status}`);

    let json;
    try {
      json = JSON.parse(res.text);
    } catch {
      throw makeError('server', res.status, 'Invalid JSON');
    }
    if (!json || typeof json !== 'object' || !('data' in json)) {
      throw makeError('server', res.status, 'Unexpected payload');
    }
    return json;
  }

  function normalizeItem(raw) {
    if (!raw || typeof raw !== 'object') return null;
    // Defensive SFW enforcement
    if (raw.purity !== 'sfw') return null;
    const id = typeof raw.id === 'string' && /^[a-z0-9]{4,16}$/i.test(raw.id) ? raw.id : '';
    if (!id) return null;

    const dx = Number(raw.dimension_x) || 0;
    const dy = Number(raw.dimension_y) || 0;
    const ratio = dx > 0 && dy > 0 ? dx / dy : (parseFloat(raw.ratio) || 1.6);

    const thumbs = raw.thumbs && typeof raw.thumbs === 'object' ? raw.thumbs : {};
    const thumbLarge = safeHttpsUrl(thumbs.large) || safeHttpsUrl(thumbs.original) || safeHttpsUrl(thumbs.small);
    const thumbSmall = safeHttpsUrl(thumbs.small) || thumbLarge;
    const fullPath = safeHttpsUrl(raw.path) || thumbLarge;
    if (!thumbLarge && !fullPath) return null;

    const colors = Array.isArray(raw.colors)
      ? raw.colors.map(normalizeHex).filter(Boolean).map(h => `#${h}`)
      : [];

    return {
      id,
      url: safeHttpsUrl(raw.url) || `${BASE}/w/${encodeURIComponent(id)}`,
      views: Number(raw.views) || 0,
      favorites: Number(raw.favorites) || 0,
      source: safeHttpsUrl(raw.source),
      purity: 'sfw',
      category: ['general', 'anime', 'people'].includes(raw.category) ? raw.category : 'general',
      dimensionX: dx,
      dimensionY: dy,
      resolution: typeof raw.resolution === 'string' && raw.resolution ? raw.resolution : (dx && dy ? `${dx}x${dy}` : ''),
      ratio,
      fileSize: Number(raw.file_size) || 0,
      fileType: typeof raw.file_type === 'string' ? raw.file_type : '',
      createdAt: typeof raw.created_at === 'string' ? raw.created_at : '',
      colors,
      path: fullPath,
      thumbs: {
        small: thumbSmall,
        large: thumbLarge,
        original: safeHttpsUrl(thumbs.original) || thumbLarge,
      },
    };
  }

  function normalizeDetail(raw) {
    const base = normalizeItem(raw);
    if (!base) return null;

    const up = raw.uploader && typeof raw.uploader === 'object' ? raw.uploader : null;
    const uploader = up && typeof up.username === 'string'
      ? {
          username: up.username,
          group: typeof up.group === 'string' ? up.group : '',
          avatar: safeHttpsUrl(up.avatar?.['128px']) || safeHttpsUrl(up.avatar?.['32px']),
        }
      : null;

    const tags = Array.isArray(raw.tags)
      ? raw.tags
          .filter(t => t && typeof t.name === 'string' && (!t.purity || t.purity === 'sfw'))
          .map(t => ({
            id: Number(t.id) || 0,
            name: t.name.trim(),
            category: typeof t.category === 'string' ? t.category : '',
          }))
          .filter(t => t.name)
      : [];

    return { ...base, uploader, tags };
  }

  async function search(opts = {}) {
    const url = buildSearchUrl(opts);
    const json = await fetchJson(url);
    const rawList = Array.isArray(json.data) ? json.data : [];
    const items = rawList.map(normalizeItem).filter(Boolean);
    const meta = json.meta && typeof json.meta === 'object' ? json.meta : {};
    return {
      items,
      meta: {
        currentPage: Number(meta.current_page) || (opts.page || 1),
        lastPage: Number(meta.last_page) || 1,
        total: Number(meta.total) || items.length,
        seed: typeof meta.seed === 'string' ? meta.seed : null,
      },
    };
  }

  async function detail(id) {
    const cleanId = String(id || '').trim();
    if (!/^[a-z0-9]{4,16}$/i.test(cleanId)) {
      throw makeError('http', 400, 'Invalid wallpaper id');
    }
    const url = `${API}/w/${encodeURIComponent(cleanId)}`;
    const json = await fetchJson(url);
    const item = normalizeDetail(json.data);
    if (!item) throw makeError('unsafe', 403, 'Filtered non-SFW item');
    return item;
  }

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n <= 0) return '—';
    if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(n >= 10 * 1024 * 1024 ? 1 : 2)} MB`;
    if (n >= 1024) return `${Math.round(n / 1024)} KB`;
    return `${n} B`;
  }

  function formatNumber(num) {
    const n = Number(num) || 0;
    if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
    if (n >= 10000) return `${(n / 1000).toFixed(1)}k`;
    return n.toLocaleString(typeof tide !== 'undefined' && tide.locale ? tide.locale : 'en');
  }

  function formatFileType(mime) {
    if (!mime) return '—';
    const part = mime.split('/')[1] || mime;
    return part.toUpperCase().replace('JPEG', 'JPG');
  }

  return {
    BASE,
    SORT_OPTIONS,
    RES_OPTIONS,
    PALETTE,
    normalizeHex,
    sanitizeCategories,
    normalizeSort,
    buildSearchUrl,
    cacheKeyForSearch,
    cacheKeyForDetail,
    search,
    detail,
    formatBytes,
    formatNumber,
    formatFileType,
  };
})();
