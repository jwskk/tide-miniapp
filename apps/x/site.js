const Site = (() => {
  const BASE = 'https://x.com';

  const URLS = {
    home: 'https://x.com/home',
    explore: 'https://x.com/explore',
    notifications: 'https://x.com/notifications',
    bookmarks: 'https://x.com/i/bookmarks',
    login: 'https://x.com/i/flow/login',
  };

  const GROUPS = ['all', 'official', 'tech', 'dev', 'custom'];

  const DEFAULT_SHORTCUTS = [
    { id: 'u:X', kind: 'user', handle: 'X', label: 'X', group: 'official', url: 'https://x.com/X' },
    { id: 'u:Apple', kind: 'user', handle: 'Apple', label: 'Apple', group: 'tech', url: 'https://x.com/Apple' },
    { id: 'u:github', kind: 'user', handle: 'github', label: 'GitHub', group: 'dev', url: 'https://x.com/github' },
    { id: 'u:OpenAI', kind: 'user', handle: 'OpenAI', label: 'OpenAI', group: 'tech', url: 'https://x.com/OpenAI' },
    { id: 'q:WebKit', kind: 'search', query: 'WebKit', label: 'WebKit', group: 'dev', url: 'https://x.com/search?q=WebKit&src=typed_query' },
  ];

  const TRACKING_PARAMS = ['s', 't', 'ref_src', 'ref_url', 'launch_app_store', 'ct'];

  const NORMALIZE_HOSTS = new Set([
    'x.com',
    'www.x.com',
    'm.x.com',
    'mobile.x.com',
    'twitter.com',
    'www.twitter.com',
    'm.twitter.com',
    'mobile.twitter.com',
  ]);

  const RESERVED_SEGMENTS = new Set([
    'home',
    'explore',
    'search',
    'notifications',
    'messages',
    'settings',
    'compose',
    'i',
    'intent',
    'login',
    'signup',
    'logout',
    'tos',
    'privacy',
    'share',
    'hashtag',
    'account',
    'oauth',
    'jobs',
    'grok',
    'lists',
    'communities',
  ]);

  const USER_TABS = new Set([
    'with_replies',
    'media',
    'likes',
    'highlights',
    'articles',
    'reposts',
  ]);

  const HANDLE_RE = /^[A-Za-z0-9_]{1,15}$/;
  const DIGITS_RE = /^\d+$/;
  const SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i;
  const OEMBED_TTL_MS = 86400000;

  function embedOptions(isDark) {
    return {
      content: 'main, body > svg[aria-hidden="true"]',
      hide: 'a[data-slot="xds-button"][href$="launch_app_store=true"]',
      background: isDark ? '#000000' : '#ffffff',
      whole: '[role="dialog"][aria-label="Log in to X"], [data-testid="LoginForm_Login_Button"], [data-testid="ocfEnterTextTextInput"], [data-testid="google_sign_in_container"], [data-testid="apple_sign_in_button"], input[autocomplete="username"], a[href*="apps.apple.com"][href*="x-lite-download"]',
      overlay: '[data-base-ui-portal], #layers [role="menu"], #layers [role="dialog"], #layers [role="listbox"], [data-testid="Dropdown"], [data-testid="sheetDialog"]',
    };
  }

  function searchURL(query) {
    const q = String(query == null ? '' : query).trim();
    return `${BASE}/search?q=${encodeURIComponent(q)}&src=typed_query`;
  }

  function isAllowedHost(hostname) {
    const h = String(hostname || '').toLowerCase().replace(/\.$/, '');
    return (
      h === 'x.com' ||
      h.endsWith('.x.com') ||
      h === 'twitter.com' ||
      h.endsWith('.twitter.com')
    );
  }

  function parseURL(rawUrl) {
    const empty = {
      url: '',
      canonicalUrl: '',
      kind: 'other',
      handle: '',
      tweetId: '',
      query: '',
      key: '',
    };
    if (typeof rawUrl !== 'string') return empty;
    const trimmed = rawUrl.trim();
    if (!trimmed) return empty;

    let u;
    try {
      u = new URL(trimmed);
    } catch {
      return empty;
    }

    if (u.protocol !== 'https:' && u.protocol !== 'http:') {
      return empty;
    }

    const rawHost = u.hostname.toLowerCase().replace(/\.$/, '');
    const isMainX = NORMALIZE_HOSTS.has(rawHost);

    if (isMainX) {
      u.protocol = 'https:';
      u.hostname = 'x.com';
      u.port = '';
    }

    for (let i = 0; i < TRACKING_PARAMS.length; i += 1) {
      u.searchParams.delete(TRACKING_PARAMS[i]);
    }

    const normalizedUrl = u.toString();

    if (!isMainX) {
      return {
        url: normalizedUrl,
        canonicalUrl: normalizedUrl,
        kind: 'other',
        handle: '',
        tweetId: '',
        query: '',
        key: `url:${normalizedUrl}`,
      };
    }

    const path = u.pathname.replace(/\/+$/, '') || '/';
    const segs = path.split('/').filter(Boolean);

    if (segs.length === 0) {
      return {
        url: normalizedUrl,
        canonicalUrl: `${BASE}/`,
        kind: 'login',
        handle: '',
        tweetId: '',
        query: '',
        key: 'login',
      };
    }

    const s0 = segs[0];
    const s0Lower = s0.toLowerCase();
    const s1 = segs[1] || '';
    const s1Lower = s1.toLowerCase();
    const s2 = segs[2] || '';
    const s2Lower = s2.toLowerCase();
    const s3 = segs[3] || '';

    // Login / onboarding paths
    if (
      s0Lower === 'login' ||
      (s0Lower === 'account' && s1Lower === 'access') ||
      (s0Lower === 'i' && s1Lower === 'flow' && s2Lower === 'login') ||
      (s0Lower === 'i' && s1Lower === 'jf' && s2Lower === 'onboarding')
    ) {
      return {
        url: normalizedUrl,
        canonicalUrl: `${BASE}${path}`,
        kind: 'login',
        handle: '',
        tweetId: '',
        query: '',
        key: 'login',
      };
    }

    // Tweet paths: /i/web/status/<digits> or /i/status/<digits>
    if (
      s0Lower === 'i' &&
      s1Lower === 'web' &&
      (s2Lower === 'status' || s2Lower === 'statuses') &&
      DIGITS_RE.test(s3)
    ) {
      const canonical = `${BASE}/i/web/status/${s3}`;
      return {
        url: normalizedUrl,
        canonicalUrl: canonical,
        kind: 'tweet',
        handle: '',
        tweetId: s3,
        query: '',
        key: `tweet:${s3}`,
      };
    }

    if (
      s0Lower === 'i' &&
      (s1Lower === 'status' || s1Lower === 'statuses') &&
      DIGITS_RE.test(s2)
    ) {
      const canonical = `${BASE}/i/web/status/${s2}`;
      return {
        url: normalizedUrl,
        canonicalUrl: canonical,
        kind: 'tweet',
        handle: '',
        tweetId: s2,
        query: '',
        key: `tweet:${s2}`,
      };
    }

    // Tweet paths: /<handle>/status/<digits> or /<handle>/statuses/<digits>
    if (
      HANDLE_RE.test(s0) &&
      !RESERVED_SEGMENTS.has(s0Lower) &&
      (s1Lower === 'status' || s1Lower === 'statuses') &&
      DIGITS_RE.test(s2)
    ) {
      const canonical = `${BASE}/${s0}/status/${s2}`;
      return {
        url: normalizedUrl,
        canonicalUrl: canonical,
        kind: 'tweet',
        handle: s0,
        tweetId: s2,
        query: '',
        key: `tweet:${s2}`,
      };
    }

    // Built-in sections
    if (s0Lower === 'home' && segs.length === 1) {
      return {
        url: normalizedUrl,
        canonicalUrl: URLS.home,
        kind: 'home',
        handle: '',
        tweetId: '',
        query: '',
        key: 'home',
      };
    }

    if (s0Lower === 'explore') {
      return {
        url: normalizedUrl,
        canonicalUrl: URLS.explore,
        kind: 'explore',
        handle: '',
        tweetId: '',
        query: '',
        key: 'explore',
      };
    }

    if (s0Lower === 'search') {
      const query = (u.searchParams.get('q') || '').trim();
      return {
        url: normalizedUrl,
        canonicalUrl: query ? searchURL(query) : `${BASE}/search`,
        kind: 'search',
        handle: '',
        tweetId: '',
        query,
        key: query ? `search:${query.toLowerCase()}` : 'search',
      };
    }

    if (s0Lower === 'notifications') {
      return {
        url: normalizedUrl,
        canonicalUrl: URLS.notifications,
        kind: 'notifications',
        handle: '',
        tweetId: '',
        query: '',
        key: 'notifications',
      };
    }

    if (s0Lower === 'i' && s1Lower === 'bookmarks') {
      return {
        url: normalizedUrl,
        canonicalUrl: URLS.bookmarks,
        kind: 'bookmarks',
        handle: '',
        tweetId: '',
        query: '',
        key: 'bookmarks',
      };
    }

    // User profile & common sub-tabs
    if (
      HANDLE_RE.test(s0) &&
      !RESERVED_SEGMENTS.has(s0Lower) &&
      (segs.length === 1 || (segs.length === 2 && USER_TABS.has(s1Lower)))
    ) {
      return {
        url: normalizedUrl,
        canonicalUrl: `${BASE}/${s0}`,
        kind: 'user',
        handle: s0,
        tweetId: '',
        query: '',
        key: `user:${s0Lower}`,
      };
    }

    return {
      url: normalizedUrl,
      canonicalUrl: normalizedUrl,
      kind: 'other',
      handle: '',
      tweetId: '',
      query: '',
      key: `url:${normalizedUrl}`,
    };
  }

  function isLoginURL(url) {
    return parseURL(url).kind === 'login';
  }

  function normalizeInput(raw) {
    const trimmed = String(raw == null ? '' : raw).trim();
    if (!trimmed) return { ok: false, reason: 'invalid_url' };

    // @handle
    if (trimmed.startsWith('@')) {
      const handle = trimmed.slice(1);
      if (HANDLE_RE.test(handle) && !RESERVED_SEGMENTS.has(handle.toLowerCase())) {
        return { ok: true, ...parseURL(`${BASE}/${handle}`) };
      }
      return { ok: false, reason: 'invalid_url' };
    }

    // bare valid handle
    if (HANDLE_RE.test(trimmed) && !RESERVED_SEGMENTS.has(trimmed.toLowerCase())) {
      return { ok: true, ...parseURL(`${BASE}/${trimmed}`) };
    }

    if (/\s/.test(trimmed)) {
      return { ok: false, reason: 'invalid_url' };
    }

    let candidate = '';
    if (/^https?:\/\//i.test(trimmed)) {
      candidate = trimmed;
    } else if (SCHEME_RE.test(trimmed)) {
      return { ok: false, reason: 'invalid_url' };
    } else if (trimmed.includes('.')) {
      candidate = `https://${trimmed}`;
    } else {
      return { ok: false, reason: 'invalid_url' };
    }

    let u;
    try {
      u = new URL(candidate);
    } catch {
      return { ok: false, reason: 'invalid_url' };
    }

    if ((u.protocol !== 'https:' && u.protocol !== 'http:') || !u.hostname) {
      return { ok: false, reason: 'invalid_url' };
    }

    if (!isAllowedHost(u.hostname)) {
      return { ok: false, reason: 'unsupported_host' };
    }

    const parsed = parseURL(u.toString());
    if (!parsed.url) {
      return { ok: false, reason: 'invalid_url' };
    }
    return { ok: true, ...parsed };
  }

  function extractNodeText(node) {
    if (!node) return '';
    if (node.nodeType === 3) return node.nodeValue || '';
    if (node.nodeType === 1) {
      if (node.nodeName && node.nodeName.toUpperCase() === 'BR') return '\n';
      let out = '';
      const children = node.childNodes || [];
      for (let i = 0; i < children.length; i += 1) {
        out += extractNodeText(children[i]);
      }
      return out;
    }
    return '';
  }

  function parseOEmbedHTML(html) {
    if (!html || typeof html !== 'string') {
      return { text: '', dateText: '' };
    }
    if (typeof DOMParser === 'undefined') {
      throw new Error('DOMParser is unavailable');
    }
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const blockquote = doc.querySelector('blockquote');
    if (!blockquote) {
      return { text: '', dateText: '' };
    }

    const paragraphs = blockquote.querySelectorAll('p');
    const parts = [];
    for (let i = 0; i < paragraphs.length; i += 1) {
      const part = extractNodeText(paragraphs[i]).replace(/\r\n?/g, '\n').replace(/\n{2,}/g, '\n').trim();
      if (part) parts.push(part);
    }
    const text = parts.join('\n').trim();

    let dateText = '';
    const children = blockquote.childNodes || [];
    for (let i = children.length - 1; i >= 0; i -= 1) {
      const child = children[i];
      if (child && child.nodeType === 1 && child.nodeName && child.nodeName.toUpperCase() === 'A') {
        dateText = String(child.textContent || '').trim();
        break;
      }
    }

    return { text, dateText };
  }

  async function fetchOEmbed(tweetUrl, options) {
    const force = Boolean(options && options.force);
    const parsed = parseURL(tweetUrl);
    if (parsed.kind !== 'tweet' || !parsed.tweetId) {
      const err = new Error('Invalid post URL');
      err.code = 'bad_request';
      throw err;
    }

    const cacheKey = `oembed:${parsed.tweetId}`;
    const hasCache = typeof tide !== 'undefined' && tide && tide.cache;

    if (!force && hasCache && typeof tide.cache.get === 'function') {
      try {
        const cached = await tide.cache.get(cacheKey);
        if (
          cached &&
          cached.value &&
          typeof cached.savedAt === 'number' &&
          Date.now() - cached.savedAt < OEMBED_TTL_MS
        ) {
          return cached.value;
        }
      } catch {
        // Ignore cache read failures and fetch fresh data
      }
    }

    const endpoint = `https://publish.x.com/oembed?url=${encodeURIComponent(parsed.canonicalUrl)}&omit_script=true`;
    const res = await tide.fetch(endpoint, {
      credentials: 'omit',
      headers: { accept: 'application/json' },
      timeout: 12000,
    });

    if (!res || res.status !== 200) {
      const err = new Error(`oEmbed failed with status ${res ? res.status : 'unknown'}`);
      err.status = res ? res.status : 0;
      throw err;
    }

    let data;
    try {
      data = JSON.parse(res.text);
    } catch {
      throw new Error('Failed to parse oEmbed JSON');
    }

    if (!data || typeof data !== 'object') {
      throw new Error('Invalid oEmbed payload');
    }

    const parsedHTML = parseOEmbedHTML(data.html || '');
    const authorFromURL = data.author_url ? parseURL(data.author_url).handle : '';
    const result = {
      authorName: String(data.author_name || '').trim(),
      authorHandle: authorFromURL || parsed.handle || '',
      text: parsedHTML.text,
      dateText: parsedHTML.dateText,
      url: parsed.canonicalUrl,
    };

    if (hasCache && typeof tide.cache.set === 'function') {
      try {
        await tide.cache.set(cacheKey, result);
      } catch {
        // Ignore cache write failures
      }
    }

    return result;
  }

  return {
    BASE,
    URLS,
    GROUPS,
    DEFAULT_SHORTCUTS,
    embedOptions,
    searchURL,
    isAllowedHost,
    parseURL,
    isLoginURL,
    normalizeInput,
    parseOEmbedHTML,
    fetchOEmbed,
  };
})();
