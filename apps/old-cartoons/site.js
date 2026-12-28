// Everything that knows Archive.org: its queries, its fields and its files. Only cartoons in the public domain or under
// an open licence are let through. What it returns is data; the words for it are in i18n.json.
const Site = (() => {
  const MIRRORS = ['https://archive.org'];
  const TTL_MS = 5 * 60 * 1000;
  const cache = new Map();

  const BASE_FILTER = [
    'collection:animationandcartoons',
    'mediatype:movies',
    '(licenseurl:*publicdomain* OR licenseurl:*creativecommons*)',
    '(format:"512Kb MPEG4" OR format:"MPEG4" OR format:"h.264")',
  ].join(' AND ');

  const ERAS = [
    { id: 'hot', query: '' },
    {
      id: 'series',
      query: '(identifier:MorePopeyeCartoons OR identifier:popeye-pubdomain OR identifier:pdcartooncollection OR identifier:BettyBoopCartoons OR identifier:A_Bosko_Cartoon_Collection_1930-1932 OR identifier:ColorPopeye OR identifier:1960publicdomainanimation OR identifier:19201928publicdomainanimation OR title:collection OR title:cartoons OR title:series)',
    },
    { id: '1920s', query: 'year:[1900 TO 1929]' },
    { id: '1930s', query: 'year:[1930 TO 1939]' },
    { id: '1940s', query: 'year:[1940 TO 1949]' },
    { id: '1950s', query: 'year:[1950 TO 1959]' },
    { id: '1960s', query: `year:[1960 TO ${new Date().getFullYear()}]` },
  ];

  const SORTS = [
    { id: 'popular', solr: 'downloads desc' },
    { id: 'newest', solr: 'year desc' },
    { id: 'oldest', solr: 'year asc' },
  ];

  const HOT_TAGS = ['Popeye', 'Betty Boop', 'Superman', 'Bosko', 'Felix', 'Bugs Bunny', 'Color'];

  const PALETTES = [
    ['#c84b24', '#6d2e1b'],
    ['#2b6cb0', '#1a365d'],
    ['#9b2c2c', '#4a1d1d'],
    ['#2f855a', '#1c4532'],
    ['#b7791f', '#5f370e'],
    ['#553c9a', '#2a1c52'],
  ];

  function paletteFor(id) {
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    return PALETTES[h % PALETTES.length];
  }

  function isAllowedLicense(url) {
    return typeof url === 'string' && /(publicdomain|creativecommons\.org)/i.test(url);
  }

  // The id of a licence; its badge and full name are texts of the app.
  function licenseId(url) {
    const low = String(url || '').toLowerCase();
    if (low.includes('publicdomain/zero')) return 'cc0';
    if (low.includes('publicdomain')) return 'pd';
    return low.match(/licenses\/(by(?:-nc)?(?:-(?:sa|nd))?)\//)?.[1] || 'open';
  }

  function htmlToText(raw) {
    if (raw === undefined || raw === null) return '';
    const joined = Array.isArray(raw) ? raw.join('\n') : String(raw);
    if (!joined.trim()) return '';
    const doc = new DOMParser().parseFromString(joined, 'text/html');
    return (doc.body?.textContent || '')
      .replace(/\r/g, '')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function extractYear(meta) {
    const candidates = [meta?.year, meta?.date];
    for (const val of candidates) {
      const s = Array.isArray(val) ? val[0] : val;
      const m = String(s || '').match(/\b(18\d{2}|19\d{2}|20\d{2})\b/);
      if (m) return m[1];
    }
    return '';
  }

  function extractCreator(meta) {
    const c = Array.isArray(meta?.creator) ? meta.creator[0] : meta?.creator;
    return String(c || '').trim();
  }

  function sanitizeSearchTerms(query) {
    return String(query || '')
      .replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 6);
  }

  function promoteMirror(idx) {
    if (idx > 0 && idx < MIRRORS.length) {
      const [m] = MIRRORS.splice(idx, 1);
      MIRRORS.unshift(m);
    }
  }

  async function fetchJson(pathAndQuery, { fresh = false } = {}) {
    const now = Date.now();
    if (!fresh && cache.has(pathAndQuery)) {
      const hit = cache.get(pathAndQuery);
      if (now - hit.at < TTL_MS) return hit.data;
      cache.delete(pathAndQuery);
    }

    let lastErr;
    for (let i = 0; i < MIRRORS.length; i++) {
      const base = MIRRORS[i];
      try {
        const res = await tide.fetch(`${base}${pathAndQuery}`, {
          headers: { accept: 'application/json' },
          timeout: 30000,
        });
        if (res.status !== 200) {
          throw new Error(tide.t('error.http', { status: res.status }));
        }
        const data = JSON.parse(res.text);
        promoteMirror(i);
        cache.set(pathAndQuery, { at: now, data });
        return data;
      } catch (err) {
        if (err.code === 'verification') throw err;
        lastErr = err;
      }
    }
    throw lastErr;
  }

  function normalizeListDoc(doc) {
    const id = String(doc?.identifier || '').trim();
    if (!id || !isAllowedLicense(doc?.licenseurl)) return null;
    const year = extractYear(doc);
    const creator = extractCreator(doc);
    const title = htmlToText(doc.title) || id;
    return {
      id,
      title,
      year,
      creator,
      downloads: Number(doc.downloads) || 0,
      licenseId: licenseId(doc.licenseurl),
      thumb: `https://archive.org/services/img/${encodeURIComponent(id)}`,
      colors: paletteFor(id),
      pageUrl: `https://archive.org/details/${encodeURIComponent(id)}`,
    };
  }

  async function list({ era = 'hot', query = '', sort = 'popular', page = 1, rows = 24, fresh = false } = {}) {
    const clauses = [BASE_FILTER];
    const eraDef = ERAS.find(e => e.id === era) || ERAS[0];
    if (eraDef.query) clauses.push(`(${eraDef.query})`);

    const terms = sanitizeSearchTerms(query);
    if (terms.length) {
      const termClauses = terms.map(t => {
        if (/^(18|19|20)\d{2}$/.test(t)) {
          return `(title:${t} OR year:${t} OR description:${t} OR identifier:${t})`;
        }
        return `(title:${t} OR creator:${t} OR subject:${t} OR description:${t} OR identifier:${t})`;
      });
      clauses.push(termClauses.join(' AND '));
    }

    const sortDef = SORTS.find(s => s.id === sort) || SORTS[0];
    const fullQuery = clauses.join(' AND ');
    const params = new URLSearchParams({
      q: fullQuery,
      rows: String(rows),
      page: String(page),
      output: 'json',
    });
    for (const f of ['identifier', 'title', 'year', 'date', 'downloads', 'licenseurl', 'creator']) {
      params.append('fl[]', f);
    }
    params.append('sort[]', sortDef.solr);

    const data = await fetchJson(`/advancedsearch.php?${params.toString()}`, { fresh });
    const resp = data?.response;
    if (!resp || !Array.isArray(resp.docs)) {
      throw new Error(tide.t('error.format'));
    }

    const items = resp.docs.map(normalizeListDoc).filter(Boolean);
    return {
      items,
      total: Number(resp.numFound) || items.length,
      page,
      hasMore: page * rows < (Number(resp.numFound) || 0),
    };
  }

  function cleanEpisodeTitle(file, fallbackTitle, index) {
    if (file.title && String(file.title).trim()) {
      return htmlToText(file.title);
    }
    const baseName = String(file.name || '').split('/').pop() || '';
    const cleaned = baseName
      .replace(/\.(mp4|m4v|mov)$/i, '')
      .replace(/_512kb$/i, '')
      .replace(/[_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned) return cleaned;
    return fallbackTitle || String(index + 1);
  }

  function formatRank(file) {
    const fmt = String(file.format || '').toLowerCase();
    if (fmt.includes('h.264')) return 3;
    if (fmt.includes('512kb')) return 2;
    if (fmt.includes('mpeg4')) return 1;
    return 0;
  }

  function extractEpisodes(id, files, fallbackTitle, server, dir) {
    const videoFiles = (Array.isArray(files) ? files : []).filter(f => {
      if (!f || !f.name) return false;
      if (f.source === 'metadata' || String(f.format || '').toLowerCase() === 'metadata') return false;
      return /\.(mp4|m4v)$/i.test(f.name);
    });

    const groups = new Map();
    for (const f of videoFiles) {
      const stemSource = f.original ? String(f.original) : String(f.name);
      const stem = stemSource
        .split('/').pop()
        .replace(/\.[^.]+$/, '')
        .replace(/_512kb$/i, '')
        .toLowerCase();
      const prev = groups.get(stem);
      if (!prev || formatRank(f) > formatRank(prev)) {
        groups.set(stem, f);
      }
    }

    const picked = [...groups.values()];
    picked.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

    const basePrefix = server && dir
      ? `https://${server}${dir.startsWith('/') ? dir : `/${dir}`}`
      : `https://archive.org/download/${encodeURIComponent(id)}`;

    return picked.map((f, idx) => {
      const encodedPath = f.name.split('/').map(encodeURIComponent).join('/');
      const durationSec = Number(f.length) || 0;
      return {
        id: `${id}::${f.name}`,
        itemId: id,
        fileName: f.name,
        title: cleanEpisodeTitle(f, fallbackTitle, idx),
        durationSec,
        format: f.format === '512Kb MPEG4' ? 'sd' : (f.format || 'MP4'),
        size: Number(f.size) || 0,
        url: `${basePrefix}/${encodedPath}`,
      };
    });
  }

  async function detail(id, { fresh = false } = {}) {
    if (!id) throw new Error(tide.t('error.notFound'));
    const data = await fetchJson(`/metadata/${encodeURIComponent(id)}`, { fresh });
    const meta = data?.metadata;
    if (!meta) {
      throw new Error(tide.t('error.notFound'));
    }
    const licUrl = Array.isArray(meta.licenseurl) ? meta.licenseurl[0] : meta.licenseurl;
    if (!isAllowedLicense(licUrl)) {
      throw new Error(tide.t('error.license'));
    }
    const title = htmlToText(meta.title) || id;
    const year = extractYear(meta);
    const creator = extractCreator(meta);
    const summary = htmlToText(meta.description);
    const episodes = extractEpisodes(id, data.files, title, data.server, data.dir);

    return {
      id,
      title,
      year,
      creator,
      summary,
      licenseId: licenseId(licUrl),
      licenseUrl: String(licUrl).trim(),
      thumb: `https://archive.org/services/img/${encodeURIComponent(id)}`,
      colors: paletteFor(id),
      pageUrl: `https://archive.org/details/${encodeURIComponent(id)}`,
      episodes,
    };
  }

  // Asked again for every play: Archive.org moves items between its servers, so an address saved earlier may be gone.
  async function videoUrl(itemId, fileName) {
    const { episodes } = await detail(itemId);
    const episode = episodes.find(ep => ep.fileName === fileName) || episodes[0];
    if (!episode) throw new Error(tide.t('error.noVideo'));
    return episode.url;
  }

  return {
    eras: ERAS.map(e => e.id),
    sorts: SORTS.map(s => s.id),
    hotTags: HOT_TAGS,
    list,
    detail,
    videoUrl,
  };
})();
