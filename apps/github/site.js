(function (global) {
  'use strict';

  const WEB_BASE = 'https://github.com';
  const API_BASE = 'https://api.github.com';

  const LANGUAGES = [
    { id: '', labelKey: 'lang.all', label: '', color: '' },
    { id: 'typescript', label: 'TypeScript', color: '#3178c6' },
    { id: 'javascript', label: 'JavaScript', color: '#f1e05a' },
    { id: 'python', label: 'Python', color: '#3572A5' },
    { id: 'swift', label: 'Swift', color: '#F05138' },
    { id: 'rust', label: 'Rust', color: '#dea584' },
    { id: 'go', label: 'Go', color: '#00ADD8' },
    { id: 'java', label: 'Java', color: '#b07219' },
    { id: 'c++', label: 'C++', color: '#f34b7d' },
    { id: 'kotlin', label: 'Kotlin', color: '#A97BFF' },
    { id: 'html', label: 'HTML', color: '#e34c26' },
    { id: 'css', label: 'CSS', color: '#663399' },
  ];

  const LANG_COLORS = Object.fromEntries(
    LANGUAGES.filter((l) => l.id).map((l) => [l.label.toLowerCase(), l.color])
  );
  LANG_COLORS['c'] = '#555555';
  LANG_COLORS['c#'] = '#178600';
  LANG_COLORS['shell'] = '#89e051';
  LANG_COLORS['vue'] = '#41b883';
  LANG_COLORS['ruby'] = '#701516';
  LANG_COLORS['php'] = '#4F5D95';
  LANG_COLORS['dart'] = '#00B4AB';
  LANG_COLORS['zig'] = '#ec915c';
  LANG_COLORS['jupyter notebook'] = '#DA5B0B';

  function colorForLanguage(name) {
    if (!name) return '#8b949e';
    return LANG_COLORS[String(name).toLowerCase()] || '#8b949e';
  }

  function parseNumber(text) {
    if (!text) return 0;
    const digits = String(text).replace(/[^\d]/g, '');
    return digits ? Number(digits) : 0;
  }

  function decodeBase64Utf8(b64) {
    const clean = String(b64 || '').replace(/\s+/g, '');
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  }

  function makeHttpError(res) {
    const status = res.status;
    const headers = res.headers || {};
    const remaining = headers['x-ratelimit-remaining'];
    const resetRaw = headers['x-ratelimit-reset'];
    const err = new Error('HTTP ' + status);
    err.status = status;

    let bodyMsg = '';
    if (res.text) {
      try {
        const j = JSON.parse(res.text);
        if (j && j.message) bodyMsg = String(j.message);
      } catch {
        // ignore non-JSON body
      }
    }

    if (
      status === 429 ||
      (status === 403 && (remaining === '0' || /rate limit/i.test(bodyMsg)))
    ) {
      err.code = 'rate_limit';
      if (resetRaw && /^\d+$/.test(resetRaw)) {
        const secLeft = Number(resetRaw) - Math.floor(Date.now() / 1000);
        if (secLeft > 0) err.retryMinutes = Math.max(1, Math.ceil(secLeft / 60));
      }
      return err;
    }

    err.code = 'http';
    if (bodyMsg) err.detail = bodyMsg;
    return err;
  }

  async function fetchJson(url) {
    const res = await tide.fetch(url, {
      method: 'GET',
      headers: { accept: 'application/vnd.github+json' },
      timeout: 25000,
    });
    if (res.status !== 200) throw makeHttpError(res);
    try {
      return JSON.parse(res.text);
    } catch {
      const err = new Error('Invalid JSON');
      err.code = 'format';
      throw err;
    }
  }

  function normalizeRepo(raw) {
    const fullName = raw.full_name || '';
    const parts = fullName.split('/');
    return {
      fullName,
      owner: parts[0] || (raw.owner && raw.owner.login) || '',
      name: parts[1] || raw.name || fullName,
      avatar: (raw.owner && raw.owner.avatar_url) || '',
      description: raw.description ? String(raw.description).slice(0, 600) : '',
      language: raw.language || '',
      languageColor: colorForLanguage(raw.language),
      stars: Number(raw.stargazers_count) || 0,
      forks: Number(raw.forks_count) || 0,
      openIssues: Number(raw.open_issues_count) || 0,
      license: raw.license ? (raw.license.spdx_id && raw.license.spdx_id !== 'NOASSERTION' ? raw.license.spdx_id : raw.license.name || '') : '',
      homepage: raw.homepage || '',
      topics: Array.isArray(raw.topics) ? raw.topics.slice(0, 12) : [],
      defaultBranch: raw.default_branch || 'main',
      updatedAt: raw.updated_at || raw.pushed_at || '',
      url: raw.html_url || WEB_BASE + '/' + fullName,
    };
  }

  async function fetchTrending({ language = '', period = 'daily' } = {}) {
    const safePeriod = ['daily', 'weekly', 'monthly'].includes(period) ? period : 'daily';
    const langPath = language ? '/' + encodeURIComponent(language) : '';
    const url = WEB_BASE + '/trending' + langPath + '?since=' + encodeURIComponent(safePeriod);
    const res = await tide.fetch(url, {
      method: 'GET',
      headers: { accept: 'text/html' },
      timeout: 25000,
    });
    if (res.status !== 200) throw makeHttpError(res);

    const doc = new DOMParser().parseFromString(res.text || '', 'text/html');
    const articles = doc.querySelectorAll('article.Box-row');
    if (!articles.length) {
      // Distinguish legitimate empty filter result vs broken markup
      const hasBlank = Boolean(doc.querySelector('.blankslate'));
      if (hasBlank) return [];
      const err = new Error('Trending structure not found');
      err.code = 'format';
      throw err;
    }

    const items = [];
    articles.forEach((art, idx) => {
      const link = art.querySelector('h2 a[href]');
      if (!link) return;
      const href = (link.getAttribute('href') || '').trim().replace(/^\/+|\/+$/g, '');
      const parts = href.split('/');
      if (parts.length < 2) return;
      const owner = parts[0];
      const name = parts[1];
      const fullName = owner + '/' + name;

      const descEl = art.querySelector('p');
      const description = descEl ? descEl.textContent.replace(/\s+/g, ' ').trim().slice(0, 600) : '';

      const langEl = art.querySelector('[itemprop="programmingLanguage"]');
      const languageName = langEl ? langEl.textContent.trim() : '';
      const dotEl = art.querySelector('.repo-language-color');
      const dotStyle = dotEl ? dotEl.getAttribute('style') || '' : '';
      const colorMatch = dotStyle.match(/background-color\s*:\s*(#[0-9a-f]{3,8})/i);
      const languageColor = colorMatch ? colorMatch[1] : colorForLanguage(languageName);

      const starLink = art.querySelector('a[href$="/stargazers"]');
      const forkLink = art.querySelector('a[href$="/forks"]');
      const stars = parseNumber(starLink ? starLink.textContent : '');
      const forks = parseNumber(forkLink ? forkLink.textContent : '');

      const periodEl = art.querySelector('span.float-sm-right');
      const periodStars = parseNumber(periodEl ? periodEl.textContent : '');

      const avatarEl = art.querySelector('img.avatar');
      const avatar = avatarEl ? (avatarEl.getAttribute('src') || '').trim() : '';

      items.push({
        rank: idx + 1,
        fullName,
        owner,
        name,
        avatar: avatar.startsWith('https://') ? avatar : '',
        description,
        language: languageName,
        languageColor,
        stars,
        forks,
        periodStars,
        period: safePeriod,
        url: WEB_BASE + '/' + fullName,
      });
    });

    return items;
  }

  async function searchRepos({ q, sort = 'best', page = 1 } = {}) {
    const query = String(q || '').trim();
    if (!query) return { totalCount: 0, items: [], hasMore: false };
    const params = new URLSearchParams();
    params.set('q', query);
    if (sort && sort !== 'best') params.set('sort', sort);
    params.set('per_page', '20');
    params.set('page', String(page));

    const data = await fetchJson(API_BASE + '/search/repositories?' + params.toString());
    if (!data || !Array.isArray(data.items)) {
      const err = new Error('Unexpected search payload');
      err.code = 'format';
      throw err;
    }
    const items = data.items.map(normalizeRepo);
    const totalCount = Number(data.total_count) || 0;
    const cappedTotal = Math.min(totalCount, 1000);
    return {
      totalCount,
      items,
      hasMore: page * 20 < cappedTotal && items.length === 20,
    };
  }

  async function fetchRepo(fullName) {
    const data = await fetchJson(API_BASE + '/repos/' + fullName);
    return normalizeRepo(data);
  }

  async function fetchReadme(fullName) {
    const res = await tide.fetch(API_BASE + '/repos/' + fullName + '/readme', {
      method: 'GET',
      headers: { accept: 'application/vnd.github+json' },
      timeout: 25000,
    });
    if (res.status === 404) {
      return { missing: true, text: '', path: '', dir: '', htmlUrl: '' };
    }
    if (res.status !== 200) throw makeHttpError(res);

    let data;
    try {
      data = JSON.parse(res.text);
    } catch {
      const err = new Error('Invalid README JSON');
      err.code = 'format';
      throw err;
    }

    const path = data.path || data.name || 'README.md';
    const slash = path.lastIndexOf('/');
    const dir = slash > 0 ? path.slice(0, slash) : '';
    let text = '';
    if (data.encoding === 'base64' && data.content) {
      text = decodeBase64Utf8(data.content);
    }
    return {
      missing: !text,
      text,
      path,
      dir,
      htmlUrl: data.html_url || WEB_BASE + '/' + fullName,
    };
  }

  async function fetchReleases(fullName) {
    const data = await fetchJson(API_BASE + '/repos/' + fullName + '/releases?per_page=10');
    if (!Array.isArray(data)) {
      const err = new Error('Unexpected releases payload');
      err.code = 'format';
      throw err;
    }
    return data.map((r) => ({
      id: r.id,
      tag: r.tag_name || '',
      name: r.name || r.tag_name || '',
      body: r.body ? String(r.body) : '',
      prerelease: Boolean(r.prerelease),
      publishedAt: r.published_at || r.created_at || '',
      url: r.html_url || WEB_BASE + '/' + fullName + '/releases',
    }));
  }

  global.Site = {
    WEB_BASE,
    LANGUAGES,
    colorForLanguage,
    fetchTrending,
    searchRepos,
    fetchRepo,
    fetchReadme,
    fetchReleases,
  };
})(window);
