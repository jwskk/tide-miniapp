/* Steam Store API & safe HTML parsing layer */
const Site = (() => {
  const STORE_ORIGIN = 'https://store.steampowered.com';
  const API_ORIGIN = 'https://api.steampowered.com';
  const REGION_KEY = 'steam:region:v1';

  const REGIONS = [
    { cc: 'cn', apiCC: 'CN', currency: 'CNY', symbol: '¥ ', shortKey: 'region.short.cn', nameKey: 'region.name.cn' },
    { cc: 'hk', apiCC: 'HK', currency: 'HKD', symbol: 'HK$', shortKey: 'region.short.hk', nameKey: 'region.name.hk' },
    { cc: 'tw', apiCC: 'TW', currency: 'TWD', symbol: 'NT$', shortKey: 'region.short.tw', nameKey: 'region.name.tw' },
    { cc: 'us', apiCC: 'US', currency: 'USD', symbol: '$', shortKey: 'region.short.us', nameKey: 'region.name.us' },
    { cc: 'jp', apiCC: 'JP', currency: 'JPY', symbol: '¥', shortKey: 'region.short.jp', nameKey: 'region.name.jp' },
    { cc: 'de', apiCC: 'DE', currency: 'EUR', symbol: '€', shortKey: 'region.short.de', nameKey: 'region.name.de' },
    { cc: 'gb', apiCC: 'GB', currency: 'GBP', symbol: '£', shortKey: 'region.short.gb', nameKey: 'region.name.gb' },
    { cc: 'ua', apiCC: 'UA', currency: 'UAH', symbol: '₴', shortKey: 'region.short.ua', nameKey: 'region.name.ua' },
    { cc: 'kz', apiCC: 'KZ', currency: 'KZT', symbol: '₸', shortKey: 'region.short.kz', nameKey: 'region.name.kz' },
    { cc: 'sg', apiCC: 'SG', currency: 'SGD', symbol: 'S$', shortKey: 'region.short.sg', nameKey: 'region.name.sg' },
  ];

  const CURRENCY_SYMBOLS = {
    CNY: '¥ ',
    HKD: 'HK$',
    TWD: 'NT$',
    USD: '$',
    JPY: '¥',
    EUR: '€',
    GBP: '£',
    UAH: '₴',
    KZT: '₸',
    SGD: 'S$',
    KRW: '₩',
    CAD: 'CA$',
    AUD: 'A$',
  };

  function isChinese() {
    const loc = String(typeof tide !== 'undefined' ? tide.locale : 'zh-Hans').toLowerCase();
    return loc.startsWith('zh');
  }

  function defaultRegionCode() {
    return isChinese() ? 'cn' : 'us';
  }

  function findRegion(cc) {
    const code = String(cc || '').trim().toLowerCase();
    return REGIONS.find(r => r.cc === code) || null;
  }

  function savedRegionCode() {
    try {
      const raw = localStorage.getItem(REGION_KEY);
      const found = findRegion(raw);
      return found ? found.cc : '';
    } catch {
      return '';
    }
  }

  function region() {
    const saved = savedRegionCode();
    const preset = findRegion(saved || defaultRegionCode()) || REGIONS[0];
    const lang = isChinese() ? 'schinese' : 'english';
    return {
      l: lang,
      apiLang: lang,
      cc: preset.cc,
      apiCC: preset.apiCC,
      currency: preset.currency,
      symbol: preset.symbol,
      shortKey: preset.shortKey,
      nameKey: preset.nameKey,
      isCustom: Boolean(saved),
    };
  }

  function setRegion(cc) {
    const code = String(cc || '').trim().toLowerCase();
    try {
      if (!code || code === 'default') {
        localStorage.removeItem(REGION_KEY);
      } else {
        const found = findRegion(code);
        if (found) localStorage.setItem(REGION_KEY, found.cc);
      }
    } catch {
      // Ignore storage errors
    }
    return region();
  }

  function resetRegion() {
    return setRegion('');
  }

  function regionBadgeText(r = region()) {
    return tide.t('region.badge_fmt', {
      name: tide.t(r.shortKey),
      currency: r.currency,
    });
  }

  function regionName(r = region()) {
    return tide.t(r.nameKey);
  }

  function cacheKey(prefix, extra = '') {
    const r = region();
    return extra ? `${prefix}:${r.l}_${r.cc}:${extra}` : `${prefix}:${r.l}_${r.cc}`;
  }

  function safeHttpsUrl(raw) {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed) return '';
    try {
      const u = new URL(trimmed);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
      return u.href;
    } catch {
      return '';
    }
  }

  function storePageUrl(appId) {
    const id = Number(appId);
    if (!Number.isInteger(id) || id <= 0) return STORE_ORIGIN + '/';
    return `${STORE_ORIGIN}/app/${id}/`;
  }

  function formatMoney(cents, currency) {
    const num = Number(cents);
    if (!Number.isFinite(num) || num < 0) return '';
    const code = String(currency || region().currency).toUpperCase();
    const sym = CURRENCY_SYMBOLS[code];
    const zeroDecimal = code === 'JPY' || code === 'KRW';
    let value;
    if (zeroDecimal) {
      const whole = Math.round(num / 100);
      try {
        value = whole.toLocaleString(typeof tide !== 'undefined' ? tide.locale : undefined);
      } catch {
        value = String(whole);
      }
    } else {
      value = (num / 100).toFixed(2);
    }
    if (sym) return `${sym}${value}`;
    try {
      return new Intl.NumberFormat(typeof tide !== 'undefined' ? tide.locale : undefined, {
        style: 'currency',
        currency: code,
        minimumFractionDigits: zeroDecimal ? 0 : 2,
        maximumFractionDigits: zeroDecimal ? 0 : 2,
      }).format(num / 100);
    } catch {
      return `${code} ${value}`;
    }
  }

  function formatCount(n) {
    const num = Number(n) || 0;
    try {
      return num.toLocaleString(typeof tide !== 'undefined' ? tide.locale : undefined);
    } catch {
      return String(num);
    }
  }

  function formatExpiry(unixSeconds) {
    const ts = Number(unixSeconds);
    if (!Number.isFinite(ts) || ts <= 0) return '';
    const nowSec = Date.now() / 1000;
    if (ts < nowSec) return '';
    const d = new Date(ts * 1000);
    try {
      return d.toLocaleDateString(typeof tide !== 'undefined' ? tide.locale : undefined, {
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return `${d.getMonth() + 1}/${d.getDate()}`;
    }
  }

  async function fetchJson(url, timeout = 20000) {
    const res = await tide.fetch(url, {
      method: 'GET',
      headers: { accept: 'application/json' },
      timeout,
    });
    if (res.status !== 200) {
      const err = new Error(tide.t('error.http', { status: res.status }));
      err.status = res.status;
      throw err;
    }
    try {
      return JSON.parse(res.text);
    } catch {
      throw new Error(tide.t('error.format'));
    }
  }

  function normalizePlatforms(obj) {
    if (!obj || typeof obj !== 'object') return { windows: false, mac: false, linux: false };
    return {
      windows: Boolean(obj.windows ?? obj.windows_available),
      mac: Boolean(obj.mac ?? obj.mac_available),
      linux: Boolean(obj.linux ?? obj.linux_available),
    };
  }

  function dedupeItems(items) {
    const seen = new Set();
    const out = [];
    for (const item of items || []) {
      const id = Number(item?.id);
      if (!Number.isInteger(id) || id <= 0 || seen.has(id)) continue;
      seen.add(id);
      out.push(item);
    }
    return out;
  }

  function mapFeaturedItem(raw, feedKey) {
    const discountPercent = Number(raw.discount_percent) || 0;
    const finalPrice = Number(raw.final_price);
    const originalPrice = Number(raw.original_price);
    const currency = raw.currency || region().currency;
    const hasPrice = Number.isFinite(finalPrice) && finalPrice > 0;
    const isDiscounted = Boolean(raw.discounted) && discountPercent > 0 && hasPrice;
    const isComingSoon = feedKey === 'coming_soon' && !hasPrice && !isDiscounted;
    const isFree = !isComingSoon && !hasPrice && !isDiscounted;
    const image = safeHttpsUrl(raw.large_capsule_image || raw.header_image || raw.small_capsule_image);
    const headerImage = safeHttpsUrl(raw.header_image || raw.large_capsule_image);
    return {
      id: Number(raw.id),
      name: String(raw.name || '').trim(),
      image,
      headerImage,
      currency,
      discounted: isDiscounted,
      discountPercent: isDiscounted ? discountPercent : 0,
      originalPrice: isDiscounted && originalPrice > 0 ? originalPrice : 0,
      finalPrice: hasPrice ? finalPrice : 0,
      originalFormatted: isDiscounted && originalPrice > 0
        ? (raw.original_formatted || formatMoney(originalPrice, currency))
        : '',
      finalFormatted: hasPrice
        ? (raw.final_formatted || formatMoney(finalPrice, currency))
        : '',
      discountExpiration: isDiscounted ? Number(raw.discount_expiration) || 0 : 0,
      isFree,
      isComingSoon,
      platforms: normalizePlatforms(raw),
      review: null,
    };
  }

  async function loadFeatured() {
    const r = region();
    const url = `${STORE_ORIGIN}/api/featuredcategories/?l=${r.l}&cc=${r.cc}`;
    const data = await fetchJson(url, 20000);
    if (!data || typeof data !== 'object') {
      throw new Error(tide.t('error.format'));
    }
    const keys = ['specials', 'top_sellers', 'new_releases', 'coming_soon'];
    const feeds = {};
    for (const k of keys) {
      const items = dedupeItems(data[k]?.items);
      feeds[k] = items.map(it => mapFeaturedItem(it, k));
    }
    return {
      region: `${r.l}_${r.cc}`,
      currency: r.currency,
      feeds,
      fetchedAt: Date.now(),
    };
  }

  function normalizeReviewBlock(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const count = Number(raw.review_count) || 0;
    const pct = Number.isFinite(Number(raw.percent_positive)) ? Number(raw.percent_positive) : null;
    const score = Number.isFinite(Number(raw.review_score)) ? Number(raw.review_score) : 0;
    const label = String(raw.review_score_label || '').trim();
    if (count <= 0 && !label) return null;
    return { count, pct, score, label };
  }

  function buildBrowseReviewsUrl(appIds) {
    const r = region();
    const ids = [...new Set(appIds.map(n => Number(n)).filter(n => Number.isInteger(n) && n > 0))].slice(0, 40);
    if (!ids.length) return '';
    const input = {
      ids: ids.map(appid => ({ appid })),
      context: { language: r.apiLang, country_code: r.apiCC },
      data_request: { include_reviews: true },
    };
    return `${API_ORIGIN}/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(JSON.stringify(input))}`;
  }

  async function loadReviewSummaries(appIds) {
    const url = buildBrowseReviewsUrl(appIds);
    if (!url) return {};
    const data = await fetchJson(url, 15000);
    const items = data?.response?.store_items;
    if (!Array.isArray(items)) return {};
    const map = {};
    for (const it of items) {
      const id = Number(it?.appid ?? it?.id);
      if (!Number.isInteger(id) || id <= 0) continue;
      const rev = it?.reviews;
      if (!rev) continue;
      const overall = normalizeReviewBlock(rev.summary_filtered || rev.summary_unfiltered);
      const local = normalizeReviewBlock(rev.summary_language_specific);
      if (overall || local) {
        map[id] = { overall, local };
      }
    }
    return map;
  }

  function mapSearchItem(raw) {
    const p = raw?.price && typeof raw.price === 'object' ? raw.price : null;
    const currency = p?.currency || region().currency;
    const initial = p ? Number(p.initial) || 0 : 0;
    const final = p ? Number(p.final) || 0 : 0;
    const hasPrice = Boolean(p) && final > 0;
    const isDiscounted = hasPrice && initial > final;
    const discountPercent = isDiscounted ? Math.max(1, Math.round((1 - final / initial) * 100)) : 0;
    const isFree = !p || final === 0;
    const metaNum = Number(raw?.metascore);
    return {
      id: Number(raw.id),
      name: String(raw.name || '').trim(),
      image: safeHttpsUrl(raw.tiny_image),
      currency,
      discounted: isDiscounted,
      discountPercent,
      originalPrice: isDiscounted ? initial : 0,
      finalPrice: hasPrice ? final : 0,
      originalFormatted: isDiscounted
        ? (p?.initial_formatted || formatMoney(initial, currency))
        : '',
      finalFormatted: hasPrice
        ? (p?.final_formatted || formatMoney(final, currency))
        : '',
      isFree,
      metascore: Number.isFinite(metaNum) && metaNum > 0 ? metaNum : null,
      platforms: normalizePlatforms(raw.platforms),
    };
  }

  async function search(term) {
    const q = String(term || '').trim();
    if (!q) return [];
    const r = region();
    const url = `${STORE_ORIGIN}/api/storesearch/?term=${encodeURIComponent(q)}&l=${r.l}&cc=${r.cc}`;
    const data = await fetchJson(url, 15000);
    if (!data || !Array.isArray(data.items)) {
      throw new Error(tide.t('error.format'));
    }
    return dedupeItems(data.items)
      .filter(it => it.type === 'app' || it.type === undefined)
      .map(mapSearchItem);
  }

  function parseHtmlDoc(html) {
    const parser = new DOMParser();
    return parser.parseFromString(String(html || ''), 'text/html');
  }

  function cleanText(text) {
    return String(text || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function parseLanguages(rawHtml) {
    if (!rawHtml) return { list: [], hasAudioNote: false };
    const doc = parseHtmlDoc(rawHtml);
    doc.querySelectorAll('script, style').forEach(el => el.remove());
    let hasAudioNote = false;
    const br = doc.querySelector('br');
    if (br) {
      let cur = br.nextSibling;
      while (cur) {
        if (cleanText(cur.textContent).includes('*')) hasAudioNote = true;
        const next = cur.nextSibling;
        cur.remove();
        cur = next;
      }
      br.remove();
    }
    const text = cleanText(doc.body.textContent);
    if (text.includes('*')) hasAudioNote = true;
    const list = text
      .split(/[,，]/)
      .map(s => s.trim())
      .filter(Boolean);
    return { list, hasAudioNote };
  }

  function parseRequirementSection(rawHtml) {
    if (!rawHtml || typeof rawHtml !== 'string') return [];
    const doc = parseHtmlDoc(rawHtml);
    doc.querySelectorAll('script, style').forEach(el => el.remove());
    const rows = [];
    const lis = doc.querySelectorAll('li');
    if (lis.length) {
      lis.forEach(li => {
        const strong = li.querySelector('strong, b');
        if (strong) {
          const label = cleanText(strong.textContent).replace(/[:：]\s*$/, '');
          const clone = li.cloneNode(true);
          const cloneStrong = clone.querySelector('strong, b');
          if (cloneStrong) cloneStrong.remove();
          const value = cleanText(clone.textContent).replace(/^[:：]\s*/, '');
          if (label || value) rows.push({ label, value });
        } else {
          const line = cleanText(li.textContent);
          if (line) rows.push({ label: '', value: line });
        }
      });
    } else {
      const parts = doc.body.innerHTML.split(/<br\s*\/?>/i);
      for (const part of parts) {
        const partDoc = parseHtmlDoc(part);
        const line = cleanText(partDoc.body.textContent);
        if (!line) continue;
        const idx = line.search(/[:：]/);
        if (idx > 0 && idx < 22) {
          rows.push({
            label: line.slice(0, idx).trim(),
            value: line.slice(idx + 1).trim(),
          });
        } else {
          rows.push({ label: '', value: line });
        }
      }
    }
    return rows.filter(r => {
      const low = (r.label + ' ' + r.value).toLowerCase();
      if (!low.trim()) return false;
      if (/^(最低配置|推荐配置|minimum|recommended)$/i.test(r.label.trim()) && !r.value) return false;
      if (/^(最低配置|推荐配置|minimum|recommended)[:：]?$/i.test(r.value.trim()) && !r.label) return false;
      return true;
    });
  }

  function parseRequirements(obj) {
    if (!obj || Array.isArray(obj) || typeof obj !== 'object') return null;
    const min = parseRequirementSection(obj.minimum);
    const rec = parseRequirementSection(obj.recommended);
    if (!min.length && !rec.length) return null;
    return { min, rec };
  }

  function parseRichBlocks(rawHtml) {
    if (!rawHtml || typeof rawHtml !== 'string') return [];
    const doc = parseHtmlDoc(rawHtml);
    doc.querySelectorAll('script, style, iframe, object, embed, noscript').forEach(el => el.remove());
    const blocks = [];

    function pushParagraph(text) {
      const cleaned = cleanText(text);
      if (cleaned) blocks.push({ type: 'p', text: cleaned });
    }

    function walk(node) {
      if (node.nodeType === 3) {
        const t = cleanText(node.textContent);
        if (t) pushParagraph(t);
        return;
      }
      if (node.nodeType !== 1) return;
      const tag = node.tagName.toLowerCase();
      if (tag === 'img' || tag === 'video' || tag === 'source' || tag === 'br') return;
      if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
        const t = cleanText(node.textContent);
        if (t) blocks.push({ type: 'h', text: t });
        return;
      }
      if (tag === 'ul' || tag === 'ol') {
        const items = [];
        node.querySelectorAll(':scope > li').forEach(li => {
          const t = cleanText(li.textContent);
          if (t) items.push(t);
        });
        if (items.length) blocks.push({ type: 'list', items });
        return;
      }
      if (tag === 'p' || tag === 'blockquote') {
        const t = cleanText(node.textContent);
        if (t) blocks.push({ type: 'p', text: t });
        return;
      }
      const hasBlockChild = [...node.children].some(ch => {
        const ct = ch.tagName.toLowerCase();
        return ['div', 'p', 'ul', 'ol', 'h1', 'h2', 'h3', 'h4', 'blockquote', 'table'].includes(ct);
      });
      if (hasBlockChild) {
        node.childNodes.forEach(walk);
      } else {
        const html = node.innerHTML || '';
        if (/<br\s*\/?>/i.test(html)) {
          html.split(/<br\s*\/?>/i).forEach(seg => {
            const d = parseHtmlDoc(seg);
            pushParagraph(d.body.textContent);
          });
        } else {
          pushParagraph(node.textContent);
        }
      }
    }

    doc.body.childNodes.forEach(walk);

    // Collapse duplicate consecutive paragraphs and empty leading noise
    const out = [];
    for (const b of blocks) {
      const prev = out[out.length - 1];
      if (prev && prev.type === b.type && b.type !== 'list' && prev.text === b.text) continue;
      out.push(b);
      if (out.length >= 40) break;
    }
    return out;
  }

  function parseMovies(rawMovies) {
    const playable = [];
    let total = 0;
    for (const m of rawMovies || []) {
      total++;
      const hls = safeHttpsUrl(m.hls_h264);
      const mp4Max = safeHttpsUrl(m.mp4?.max || m.mp4?.['480']);
      const url = hls || mp4Max;
      if (!url) continue;
      playable.push({
        id: Number(m.id) || playable.length,
        name: cleanText(m.name) || tide.t('detail.trailers'),
        thumb: safeHttpsUrl(m.thumbnail),
        url,
        kind: hls ? 'hls' : 'mp4',
      });
    }
    return {
      list: playable.slice(0, 10),
      total,
      unavailable: total > 0 && playable.length === 0,
    };
  }

  function mapAppDetail(appId, raw, reviews) {
    const po = raw.price_overview && typeof raw.price_overview === 'object' ? raw.price_overview : null;
    const isComingSoon = Boolean(raw.release_date?.coming_soon) && !po;
    const discountPercent = po ? Number(po.discount_percent) || 0 : 0;
    const isDiscounted = Boolean(po) && discountPercent > 0;
    const currency = po?.currency || region().currency;

    const screenshots = (raw.screenshots || [])
      .map(s => ({
        id: Number(s.id) || 0,
        thumb: safeHttpsUrl(s.path_thumbnail),
        full: safeHttpsUrl(s.path_full || s.path_thumbnail),
      }))
      .filter(s => s.thumb && s.full)
      .slice(0, 24);

    const movies = parseMovies(raw.movies);
    const aboutBlocks = parseRichBlocks(raw.about_the_game || raw.detailed_description || raw.short_description);
    const languages = parseLanguages(raw.supported_languages);

    const requirements = {};
    const pcReq = parseRequirements(raw.pc_requirements);
    const macReq = parseRequirements(raw.mac_requirements);
    const linuxReq = parseRequirements(raw.linux_requirements);
    if (pcReq) requirements.windows = pcReq;
    if (macReq) requirements.mac = macReq;
    if (linuxReq) requirements.linux = linuxReq;

    const metaScore = Number(raw.metacritic?.score);
    return {
      id: Number(appId),
      name: cleanText(raw.name) || String(appId),
      headerImage: safeHttpsUrl(raw.header_image || raw.capsule_image),
      capsuleImage: safeHttpsUrl(raw.capsule_image || raw.header_image),
      shortDescription: cleanText(raw.short_description),
      developers: Array.isArray(raw.developers) ? raw.developers.filter(Boolean).map(cleanText) : [],
      publishers: Array.isArray(raw.publishers) ? raw.publishers.filter(Boolean).map(cleanText) : [],
      releaseDate: cleanText(raw.release_date?.date),
      comingSoonFlag: Boolean(raw.release_date?.coming_soon),
      isFree: Boolean(raw.is_free),
      isComingSoon,
      currency,
      discounted: isDiscounted,
      discountPercent,
      originalFormatted: isDiscounted
        ? (po.initial_formatted || formatMoney(po.initial, currency))
        : '',
      finalFormatted: po
        ? (po.final_formatted || formatMoney(po.final, currency))
        : '',
      finalPrice: po ? Number(po.final) || 0 : 0,
      originalPrice: po ? Number(po.initial) || 0 : 0,
      platforms: normalizePlatforms(raw.platforms),
      genres: Array.isArray(raw.genres) ? raw.genres.map(g => cleanText(g.description)).filter(Boolean) : [],
      categories: Array.isArray(raw.categories) ? raw.categories.map(c => cleanText(c.description)).filter(Boolean).slice(0, 12) : [],
      languages,
      metacritic: Number.isFinite(metaScore) && metaScore > 0 ? metaScore : null,
      screenshots,
      movies,
      aboutBlocks,
      requirements,
      reviews: reviews || null,
      storeUrl: storePageUrl(appId),
      fetchedAt: Date.now(),
    };
  }

  async function loadAppDetail(appId) {
    const id = Number(appId);
    if (!Number.isInteger(id) || id <= 0) {
      throw new Error(tide.t('error.not_found'));
    }
    const r = region();
    const detailUrl = `${STORE_ORIGIN}/api/appdetails?appids=${id}&l=${r.l}&cc=${r.cc}`;

    const [detailSettled, reviewSettled] = await Promise.allSettled([
      fetchJson(detailUrl, 20000),
      loadReviewSummaries([id]),
    ]);

    if (detailSettled.status === 'rejected') {
      throw detailSettled.reason;
    }

    const payload = detailSettled.value;
    const entry = payload?.[String(id)];
    if (!entry || !entry.success || !entry.data) {
      throw new Error(tide.t('error.not_found'));
    }

    const reviews = reviewSettled.status === 'fulfilled' ? (reviewSettled.value?.[id] || null) : null;
    return mapAppDetail(id, entry.data, reviews);
  }

  return {
    REGIONS,
    defaultRegionCode,
    savedRegionCode,
    region,
    setRegion,
    resetRegion,
    regionBadgeText,
    regionName,
    cacheKey,
    safeHttpsUrl,
    storePageUrl,
    formatMoney,
    formatCount,
    formatExpiry,
    loadFeatured,
    loadReviewSummaries,
    search,
    loadAppDetail,
  };
})();
