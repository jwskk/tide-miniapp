// Everything that knows the addresses and the answers of YouTube.
// What anybody may see comes from the JSON of its mobile site. What belongs to an account comes from its pages instead: the JSON only takes a login
// together with a signature that a mini app cannot give, while a page is answered to whoever is logged in.
const Site = (() => {
  const BASE = 'https://m.youtube.com';
  const HL = ({ 'zh-Hans': 'zh-CN', 'zh-Hant': 'zh-TW' })[tide.locale] || tide.locale;
  // Only until the site has told its own.
  const KNOWN = { key: 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8', version: '2.20261222.00.00', visitor: '', region: '' };

  const problem = (message, code) => Object.assign(new Error(message), { code });
  const changed = () => problem(tide.t('error.changed'));
  const statusError = status => status === 429 ? problem(tide.t('error.busy'), 'busy') : problem(tide.t('error.status', { status }));

  // ---- Reading the answers

  /** Every value with this name, in the order of the page. */
  function* all(node, name) {
    if (!node || typeof node !== 'object') return;
    for (const key in node) {
      if (key === name) yield node[key];
      yield* all(node[key], name);
    }
  }
  const first = (node, name) => all(node, name).next().value;
  /** The three ways the site writes a text. */
  const text = value => (value?.content ?? value?.simpleText ?? value?.runs?.map(run => run.text).join('') ?? (typeof value === 'string' ? value : '')).trim();
  const picture = (list, width = 320) => {
    const items = list?.thumbnails || list?.sources || list || [];
    const found = Array.isArray(items) ? items.find(item => item.width >= width) || items.at(-1) : null;
    return found?.url?.replace(/^\/\//, 'https://') || '';
  };
  const dots = (...parts) => parts.map(part => typeof part === 'string' ? part : text(part)).filter(Boolean).join(' · ');
  const still = id => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

  const VIDEO = 'video', SHORT = 'short', MIX = 'mix', LIST = 'list', CHANNEL = 'channel';

  function video(one) {
    const id = one.videoId || one.navigationEndpoint?.watchEndpoint?.videoId, byline = one.shortBylineText || one.longBylineText || one.bylineText;
    const title = text(one.headline || one.title);
    if (!id || !title) return null;
    const time = first(one.thumbnailOverlays, 'thumbnailOverlayTimeStatusRenderer'), style = time?.style;
    const isLive = style === 'LIVE' || [...all(one.badges, 'style')].includes('BADGE_STYLE_TYPE_LIVE_NOW');
    return {
      type: style === 'SHORTS' ? SHORT : VIDEO,
      id, title,
      channel: text(byline),
      channelId: first(byline, 'browseId') || '',
      avatar: picture(first(one.channelThumbnail, 'thumbnails'), 48),
      thumb: picture(one.thumbnail) || still(id),
      meta: one.metadataText ? text(one.metadataText) : dots(one.shortViewCountText || one.viewCountText, one.publishedTimeText),
      length: isLive || style === 'UPCOMING' || style === 'SHORTS' ? '' : text(one.lengthText || time?.text),
      live: isLive || undefined,
      soon: style === 'UPCOMING' || undefined,
    };
  }
  function short(one) {
    const id = first(one.onTap, 'videoId') || one.entityId?.replace('shorts-shelf-item-', ''), words = one.overlayMetadata;
    // On the page of a channel the title is only in the text for VoiceOver: "title, 7.4 thousand views - play Short".
    const title = text(words?.primaryText) || one.accessibilityText?.replace(/[,,]\s*[^,,]*$/, '') || '';
    if (!id || !title) return null;
    return { type: SHORT, id, title, meta: text(first(words?.secondRow, 'text')), thumb: picture(first(one.thumbnailViewModel, 'sources')) || picture(first(one.onTap, 'thumbnail')) || still(id) };
  }
  function list(one, type = LIST) {
    const id = one.playlistId, title = text(one.title);
    if (!id || !title) return null;
    return {
      type, id, title,
      videoId: first(one.navigationEndpoint, 'watchEndpoint')?.videoId || '',
      thumb: picture(one.thumbnail || first(one.thumbnailRenderer, 'thumbnail') || one.thumbnails?.[0]),
      count: text(one.videoCountText || one.videoCountShortText || one.thumbnailText),
      meta: type === MIX ? '' : text(one.shortBylineText || one.longBylineText),
    };
  }
  /** A list of songs that YouTube put together. */
  const station = one => list({ ...one, playlistId: first(one.navigationEndpoint, 'browseId')?.replace(/^VL/, '') });
  function channel(one) {
    const id = one.channelId, title = text(one.displayName || one.title);
    if (!id || !title) return null;
    // The number of subscribers is where the number of videos would be.
    return { type: CHANNEL, id, title, thumb: picture(one.thumbnail, 88), meta: dots(one.subscriberCountText, one.videoCountText) };
  }
  function lockup(one) {
    const id = one.contentId, words = one.metadata?.lockupMetadataViewModel, title = text(words?.title);
    if (!id || !title) return null;
    const rows = (words.metadata?.contentMetadataViewModel?.metadataRows || []).map(row => (row.metadataParts || []).map(part => text(part.text) || text(first(part.avatarStack, 'text'))).filter(Boolean));
    const badges = [...all(one.contentImage, 'thumbnailBadgeViewModel')], thumb = picture(first(one.contentImage, 'sources'));
    if (one.contentType === 'LOCKUP_CONTENT_TYPE_VIDEO' || (!one.contentType && id.length === 11)) {
      const isLive = badges.some(badge => /LIVE/.test(badge.badgeStyle));
      const isNamed = rows.length > 1;
      return {
        type: VIDEO, id, title, thumb: thumb || still(id),
        channel: isNamed ? rows[0].join(' · ') : '',
        channelId: first(words.image, 'browseId') || '',
        avatar: picture(first(words.image, 'sources'), 48),
        meta: rows.slice(isNamed ? 1 : 0).flat().join(' · '),
        length: isLive ? '' : badges.map(badge => badge.text).find(badge => /\d:\d\d/.test(badge)) || '',
        live: isLive || undefined,
      };
    }
    if (one.contentType === 'LOCKUP_CONTENT_TYPE_CHANNEL') return { type: CHANNEL, id, title, thumb, meta: rows.flat().join(' · ') };
    return { type: /^RD(?!CLAK)/.test(id) ? MIX : LIST, id, title, thumb, videoId: first(one.rendererContext, 'watchEndpoint')?.videoId || '', count: badges[0]?.text || '', meta: rows.flat().slice(0, 2).join(' · ') };
  }

  const KINDS = {
    videoWithContextRenderer: video, compactVideoRenderer: video, gridVideoRenderer: video, videoCardRenderer: video, videoRenderer: video, playlistVideoRenderer: video,
    shortsLockupViewModel: short, lockupViewModel: lockup,
    compactPlaylistRenderer: list, playlistRenderer: list, gridPlaylistRenderer: list, compactRadioRenderer: one => list(one, MIX), radioRenderer: one => list(one, MIX), compactStationRenderer: station,
    compactChannelRenderer: channel, channelRenderer: channel,
  };
  const SHELVES = ['shelfRenderer', 'richShelfRenderer', 'reelShelfRenderer', 'gridShelfViewModel', 'horizontalCardListRenderer', 'cardShelfRenderer'];
  const TITLES = ['title', 'header'];
  const SKIP = /^(adSlotRenderer|promoted|companion|menu$|menuOnTap|header$|topbar$|engagementPanels$|playerOverlays$|searchFilter|chipBarViewModel|feedFilterChipBarRenderer)/;

  /**
   * The parts of an answer, in its order: `{ sections: [{ title, items }], next }`. Things of no shelf stand in parts without a title.
   * `next` asks for what follows.
   */
  function read(answer) {
    const sections = [], seen = new Set();
    let next = '';
    const add = (item, shelf) => {
      if (!item) return;
      const mark = item.type + item.id + (shelf ? sections.length : '');
      if (seen.has(mark)) return;
      seen.add(mark);
      if (shelf) return shelf.items.push(item);
      let last = sections.at(-1);
      if (!last || last.title !== null) sections.push(last = { title: null, items: [] });
      last.items.push(item);
    };
    const walk = (node, shelf) => {
      if (!node || typeof node !== 'object') return;
      for (const key in node) {
        const value = node[key];
        if (KINDS[key]) add(KINDS[key](value), shelf);
        else if (key === 'continuationItemRenderer' || key === 'continuationItemViewModel') { if (!shelf) next = first(value, 'continuationCommand')?.token || first(first(value, 'innertubeCommand'), 'token') || next; }
        else if (key === 'nextContinuationData') { if (!shelf) next = value.continuation || next; }
        else if (SHELVES.includes(key) && !shelf) {
          const part = { title: '', items: [] };
          for (const name of TITLES) part.title ||= text(value[name]) || text(first(value[name], 'title')) || text(first(value[name], 'headline')) || text(first(value[name], 'text'));
          sections.push(part);
          walk(value, part);
          if (!part.items.length) sections.splice(sections.indexOf(part), 1);
        } else if (!SKIP.test(key)) walk(value, shelf);
      }
    };
    walk(answer);
    return { sections: sections.map(part => ({ ...part, title: part.title || '' })), next };
  }
  /** A description in pieces: `{ text, url? }`. The site shortens its links and leads them over a page of its own. */
  function pieces(body) {
    const words = body?.content || '', parts = [];
    let at = 0;
    for (const run of body?.commandRuns || []) {
      const address = first(run.onTap, 'urlEndpoint')?.url;
      if (!address || run.startIndex < at) continue;
      let url = address;
      try { url = new URL(address, BASE).searchParams.get('q') || new URL(address, BASE).href; } catch { continue; }
      if (!/^https?:/.test(url)) continue;
      parts.push({ text: words.slice(at, run.startIndex) }, { text: words.slice(run.startIndex, run.startIndex + run.length).trim(), url });
      at = run.startIndex + run.length;
    }
    return [...parts, { text: words.slice(at) }].filter(part => part.text);
  }
  const chips = answer => [...all(answer, 'chipCloudChipRenderer')].map(chip => ({
    title: text(chip.text), token: first(chip.navigationEndpoint, 'token') || '', on: Boolean(chip.isSelected),
  })).filter(chip => chip.title && (chip.token || chip.on));

  // ---- Asking

  let config = null;
  try { config = JSON.parse(localStorage.getItem('config')); } catch { /* asked again */ }

  function readConfig(html) {
    const value = name => new RegExp(`"${name}":"([^"]*)"`).exec(html)?.[1] || '';
    const key = value('INNERTUBE_API_KEY'), version = value('INNERTUBE_CLIENT_VERSION');
    if (!key || !version) return;
    config = { key, version, visitor: decodeURIComponent(value('VISITOR_DATA')), region: value('GL'), at: Date.now() };
    try { localStorage.setItem('config', JSON.stringify(config)); } catch { /* only asked again next time */ }
  }
  /** The data in a page of the site, which writes it as a text of JavaScript. */
  function initial(html) {
    const start = html.indexOf('var ytInitialData = ');
    if (start < 0) return null;
    const from = start + 20;
    if (html[from] === '{') return JSON.parse(html.slice(from, html.indexOf(';</script>', from)));
    let end = from + 1;
    while (html[end] !== "'" && end < html.length) end += html[end] === '\\' ? 2 : 1;
    const names = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', 0: '\0' };
    return JSON.parse(html.slice(from + 1, end).replace(/\\(?:x([0-9a-f]{2})|u([0-9a-f]{4})|([\s\S]))/gi, (_, x, u, one) => one === undefined ? String.fromCharCode(parseInt(x || u, 16)) : names[one] ?? one));
  }
  /** Something short that differs from account to account and does not tell who it is. */
  const mark = id => { let sum = 5381; for (const letter of id) sum = (sum * 33 ^ letter.charCodeAt(0)) >>> 0; return sum.toString(36); };

  /** A page as the logged-in user sees it. `account` is empty for a guest. */
  async function page(path) {
    const res = await tide.fetch(`${BASE}${path}${path.includes('?') ? '&' : '?'}hl=${HL}`, { headers: { 'accept-language': HL }, timeout: 30000 });
    if (res.status !== 200) throw statusError(res.status);
    readConfig(res.text);
    const isLoggedIn = /"LOGGED_IN":true/.test(res.text);
    return { data: initial(res.text), account: isLoggedIn ? mark(/"DATASYNC_ID":"([^"]*)"/.exec(res.text)?.[1] || 'one') : '' };
  }

  let asking = null;
  const front = () => asking ||= page('/').finally(() => { asking = null; });

  async function api(name, body) {
    if (!config || Date.now() - config.at > 864e5) {
      // The values above do if the site does not tell them, as when it asks about cookies first.
      try { await front(); } catch (err) { if (err.code === 'verification' || err.code === 'network') throw err; }
    }
    const { key, version, visitor, region } = config || KNOWN;
    const res = await tide.fetch(`${BASE}/youtubei/v1/${name}?prettyPrint=false&key=${key}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'accept-language': HL },
      body: JSON.stringify({ context: { client: { clientName: 'MWEB', clientVersion: version, hl: HL, ...(region && { gl: region }), ...(visitor && { visitorData: visitor }) } }, ...body }),
      credentials: 'omit',
      timeout: 30000,
    });
    if (res.status !== 200) throw statusError(res.status);
    try { return JSON.parse(res.text); } catch { throw changed(); }
  }

  // ---- What the screens ask for

  const CATEGORIES = {
    music: { browseId: 'UC-9-kyTW8ZkZNDHQJ6FgpwQ' },
    gaming: { browseId: 'UCOpNcN46UbXVtpKMrmU4Abg' },
    news: { browseId: 'UCYfdidRxbB8Qhf0Nx7ioOYw' },
    sports: { browseId: 'UCEgdi0XIXXZ-qJOFPf4JSKw' },
    live: { browseId: 'UC4R8DWoMoI7CAwX8_LjQHig' },
    learning: { browseId: 'UCtFRv9O2AHqOZjjynzrv-xg' },
    podcasts: { browseId: 'FEpodcasts_destination', params: 'qgcCCAE%3D' },
    movies: { browseId: 'UClgRkhTL3_hImCAmdLfDE4g' },
  };
  const FEEDS = { subs: '/feed/subscriptions', history: '/feed/history', later: '/playlist?list=WL', liked: '/playlist?list=LL' };
  const FILTERS = { all: undefined, video: 'EgIQAQ==', live: 'EgJAAQ==', channel: 'EgIQAg==', list: 'EgIQAw==' };

  async function category(id, name) {
    const { sections } = read((await api('browse', CATEGORIES[id])).contents);
    if (sections.length) return { sections };
    // Some countries have no such page, for example no news in Hong Kong: then what a search for it finds.
    const found = await search(name, 'video');
    if (!found.sections.length) throw changed();
    return { sections: [{ title: tide.t('category.found', { name }), items: found.sections.flatMap(part => part.items) }] };
  }
  /** Who is logged in, with the page that belongs to them: recommendations and the site's own filters for them. */
  async function home() {
    const { data, account } = await front();
    return { account, feed: account ? { ...read(data?.contents), chips: chips(data?.contents?.singleColumnBrowseResultsRenderer || data) } : null };
  }
  async function feed(id) {
    const { data, account } = await page(FEEDS[id]);
    if (!account) throw problem(tide.t('error.login'), 'login');
    if (!data) throw changed();
    return { ...read(data.contents), account };
  }
  /** What follows in a list. `kind` is the part of the site that gave it: browse, search or next. */
  async function more(kind, token) {
    const answer = await api(kind, { continuation: token });
    return read([answer.onResponseReceivedActions, answer.onResponseReceivedCommands, answer.onResponseReceivedEndpoints, answer.continuationContents]);
  }

  const search = async (query, filter) => read((await api('search', { query, params: FILTERS[filter] })).contents);
  async function suggest(words) {
    const res = await tide.fetch(`https://suggestqueries-clients6.youtube.com/complete/search?client=youtube&ds=yt&ie=utf-8&oe=utf-8&hl=${HL}&q=${encodeURIComponent(words)}`, { credentials: 'omit', timeout: 8000 });
    if (res.status !== 200) return [];
    return JSON.parse(res.text.slice(res.text.indexOf('(') + 1, res.text.lastIndexOf(')')))[1].map(one => one[0]);
  }

  async function watch(id) {
    const answer = await api('next', { videoId: id });
    const about = first(answer.contents, 'videoMetadataViewModel'), words = about?.videoSubtitle?.videoSubtitleViewModel, bar = first(answer.contents, 'channelBarHeaderViewModel');
    const panels = (answer.engagementPanels || []).map(panel => panel.engagementPanelSectionListRenderer).filter(Boolean);
    const talk = panels.find(panel => panel.panelIdentifier === 'engagement-panel-comments-section' || panel.targetId === 'engagement-panel-comments-section');
    const related = first(answer.contents, 'results')?.results?.contents?.find(part => part.itemSectionRenderer?.sectionIdentifier === 'related-items');
    const { sections, next } = read(related);
    const details = first(panels, 'videoDescriptionHeaderRenderer');
    return {
      id,
      title: text(about?.title) || text(details?.title),
      views: text(words?.viewCount) || text(details?.views), date: text(details?.publishDate) || text(words?.date), likes: text(words?.likeCountIfIndifferent?.likeCount),
      channel: bar ? { id: first(bar.onTap, 'browseId') || '', title: text(bar.title), thumb: picture(first(bar.avatar, 'sources'), 48), subscribers: text(bar.subtitle) } : null,
      about: pieces(first(panels, 'expandableVideoDescriptionBodyRenderer')?.attributedDescriptionBodyText),
      comments: { count: text(talk?.header?.engagementPanelTitleHeaderRenderer?.contextualInfo), next: first(talk?.content, 'continuationCommand')?.token || '' },
      related: { items: sections.flatMap(part => part.items), next },
    };
  }

  async function comments(token) {
    const answer = await api('next', { continuation: token }), items = [];
    let next = '';
    const parts = (answer.onResponseReceivedEndpoints || []).flatMap(one => Object.values(one).flatMap(part => part?.continuationItems || []));
    for (const part of parts) {
      const one = part.commentThreadRenderer?.comment?.commentRenderer || part.commentRenderer;
      if (one) items.push({
        id: one.commentId, author: text(one.authorText), avatar: picture(one.authorThumbnail, 48), text: text(one.contentText), date: text(one.publishedTimeText),
        likes: text(one.voteCount), owner: Boolean(one.authorIsChannelOwner), pinned: text(one.pinnedCommentBadge && first(one.pinnedCommentBadge, 'label')),
        replies: Number(one.replyCount) || 0, more: first(part.commentThreadRenderer?.replies, 'continuationCommand')?.token || '',
      });
      if (part.continuationItemRenderer) next = first(part.continuationItemRenderer, 'continuationCommand')?.token || '';
    }
    return { items, next };
  }

  // The tabs of a channel have names in the user's language; what they are stands in their address.
  const tabKind = params => { try { return /[a-z]{4,}/.exec(atob(decodeURIComponent(params).replace(/-/g, '+').replace(/_/g, '/')))?.[0] || ''; } catch { return ''; } };
  const TABS = ['featured', 'videos', 'shorts', 'streams', 'releases', 'podcasts', 'playlists'];
  async function channelPage(id, params = 'EgZ2aWRlb3PyBgQKAjoA') {
    const answer = await api('browse', { browseId: id, params });
    const head = answer.header?.pageHeaderRenderer?.content?.pageHeaderViewModel, about = answer.metadata?.channelMetadataRenderer;
    const tabs = [...all(answer.contents, 'tabRenderer')], shown = tabs.find(tab => tab.selected);
    const title = text(head?.title?.dynamicTextViewModel?.text) || about?.title || answer.header?.pageHeaderRenderer?.pageTitle || '';
    if (!title) throw problem(text(first(answer.alerts, 'text')) || tide.t('error.changed'));
    return {
      id, title,
      thumb: picture(first(head?.image, 'sources'), 120) || picture(about?.avatar),
      banner: picture(first(head?.banner, 'sources'), 640),
      meta: (head?.metadata?.contentMetadataViewModel?.metadataRows || []).flatMap(row => row.metadataParts || []).map(part => text(part.text)).filter(Boolean),
      about: about?.description?.trim() || '',
      tabs: tabs.map(tab => ({ title: tab.title, params: tab.endpoint?.browseEndpoint?.params || '', kind: tabKind(tab.endpoint?.browseEndpoint?.params || ''), on: tab === shown })).filter(tab => TABS.includes(tab.kind)),
      ...read(shown?.content),
    };
  }
  async function listPage(id) {
    const answer = await api('browse', { browseId: `VL${id}` });
    const head = answer.header?.pageHeaderRenderer?.content?.pageHeaderViewModel, parts = read(answer.contents);
    const title = text(head?.title?.dynamicTextViewModel?.text) || answer.header?.pageHeaderRenderer?.pageTitle || text(first(answer.header, 'title'));
    if (!title && !parts.sections.length) throw problem(text(first(answer.alerts, 'text')) || tide.t('error.changed'));
    const rows = head?.metadata?.contentMetadataViewModel?.metadataRows || [];
    return { id, title, meta: rows.flatMap(row => row.metadataParts || []).map(part => text(part.text) || text(first(part.avatarStack, 'text'))).filter(Boolean).join(' · '), ...parts };
  }

  const videoURL = (id, listId) => `${BASE}/watch?v=${encodeURIComponent(id)}${listId ? `&list=${encodeURIComponent(listId)}` : ''}`;
  const idIn = url => { try { const { pathname, searchParams } = new URL(url); return searchParams.get('v') || /^\/shorts\/([\w-]+)/.exec(pathname)?.[1] || ''; } catch { return ''; } };

  return {
    CATEGORIES: Object.keys(CATEGORIES), FILTERS: Object.keys(FILTERS),
    home, category, feed, more, search, suggest, watch, comments, channel: channelPage, list: listPage,
    still, videoURL, idIn, channelURL: id => `${BASE}/channel/${id}`, listURL: id => `${BASE}/playlist?list=${id}`, feedURL: id => BASE + (FEEDS[id] || '/'),
    login: { url: `${BASE}/signin?next=%2F`, until: `${BASE}/` },
    // The player keeps 48 points free above itself for the header of the site, which nothing can take away. They stay see-through here, and
    // the header of the mini app shows there: see watch.js. `whole`: a login, an age check, a video that is gone, and the question about cookies.
    // `overlay`: the settings of the player (quality, speed, captions) come in a sheet outside of it. A Tide before `tide.version` 9 leaves that out.
    player: { content: '#player-container-id', fill: '#player', whole: '.player-error-overlay, ytm-consent-bump-v2-renderer', overlay: 'bottom-sheet-container', background: 'transparent' },
    playerTop: 48,
  };
})();
