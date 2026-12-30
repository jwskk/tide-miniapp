// Everything that knows the addresses and the pages of comic-days.com.
const Site = (() => {
  const BASE = 'https://comic-days.com';
  const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  const PAGE = 50, ALL = 100; // chapters per request: the site takes only these two, and is slow with the larger one

  const changed = () => new Error(tide.t('error.changed'));
  const text = node => (node?.textContent || '').replace(/\s+/g, ' ').trim();
  const episodeId = url => /\/episode\/(\d+)/.exec(url || '')?.[1] || null;
  const episodeURL = id => `${BASE}/episode/${id}`;
  // The address of a cover holds the id of its series.
  const seriesId = image => /%2Fseries(?:-sub)?-thumbnail[a-z-]*%2F(\d+)-/.exec(image || '')?.[1] || null;
  const picture = img => img?.dataset.src || img?.getAttribute('src') || '';

  async function get(path, { missing } = {}) {
    const res = await tide.fetch(BASE + path, { timeout: 30000 });
    if (res.status === 404 && missing !== undefined) return missing;
    if (res.status !== 200) throw new Error(tide.t('error.status', { status: res.status }));
    return res.text;
  }
  const parse = html => new DOMParser().parseFromString(html, 'text/html');

  /** The series that run now, by the day of the week they come out. */
  async function serials() {
    const doc = parse(await get('/series'));
    const days = {};
    for (const day of DAYS) {
      days[day] = [...doc.querySelectorAll(`#${day} .daily-series-item`)].map(item => {
        const links = [...item.querySelectorAll('.daily-series-episode-link-list a')].map(a => episodeId(a.href));
        const cover = picture(item.querySelector('img'));
        return {
          id: item.dataset.seriesId || seriesId(cover),
          title: text(item.querySelector('.daily-series-title')),
          author: text(item.querySelector('.daily-series-author')),
          note: text(item.querySelector('.daily-series-tagline')),
          cover,
          first: links[0] || episodeId(item.querySelector('a')?.href),
        };
      }).filter(item => item.title && item.first);
    }
    if (!DAYS.some(day => days[day].length)) throw changed();
    return days;
  }

  /** Complete short stories, the newest first. */
  async function oneshots() {
    const doc = parse(await get('/oneshot'));
    const items = [...doc.querySelectorAll('.yomikiri-item-box')].map(item => {
      const cover = picture(item.querySelector('img'));
      return {
        id: seriesId(cover),
        title: text(item.querySelector('h4')),
        author: text(item.querySelector('h5')),
        note: [text(item.querySelector('.yomikiri-read-link')), text(item.querySelector('.yomikiri-label-date'))].filter(Boolean).join(' · '),
        cover,
        first: episodeId(item.querySelector('a')?.href),
      };
    }).filter(item => item.title && item.first);
    if (!items.length) throw changed();
    return items;
  }

  /** The site's rankings: { lists: [{ name, ids }], items: { id: item } }. */
  async function rankings() {
    const html = await get('/ranking');
    const json = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1];
    const data = json && JSON.parse(json).props?.pageProps?.data;
    if (!data?.all) throw changed();
    const items = {};
    const read = (name, series) => ({
      name,
      ids: (series?.edges || []).map(({ node }) => {
        const id = /(\d+)$/.exec(atob(node.id))?.[1];
        const first = episodeId(node.firstEpisode?.permalink);
        if (!id || !first) return null;
        items[id] ??= {
          id, first,
          title: node.title,
          note: node.shortDescription || '',
          cover: (node.thumbnailUriTemplate || '').replace('{width}', 240).replace('{height}', 240),
          free: node.freeEpisodeOr0ptEpisodeCount || 0,
        };
        return id;
      }).filter(Boolean),
    });
    const lists = [
      read('ALL', data.all.series),
      read('ORIGINAL', data.originalSeriesRanking?.series),
      read('ONESHOT', data.oneshotAndNewcomer?.series),
      ...(data.genres || []).map(genre => read(genre.name, genre.series)),
    ].filter((list, index) => index === 0 || list.ids.length >= 5);
    if (!lists[0].ids.length) throw changed();
    return { lists, items };
  }

  /** By title or author. The site answers 404 when nothing fits. */
  async function search(words) {
    const html = await get(`/search?q=${encodeURIComponent(words)}`, { missing: '' });
    if (!html) return [];
    const doc = parse(html);
    if (!doc.querySelector('.search-form-container')) throw changed();
    return [...doc.querySelectorAll('.series-list li')].map(item => {
      const cover = picture(item.querySelector('img'));
      return {
        id: seriesId(cover),
        title: text(item.querySelector('.series-title')),
        author: text(item.querySelector('.author')),
        note: text(item.querySelector('.series-magazine-label')),
        cover,
        first: episodeId(item.querySelector('a')?.href),
      };
    }).filter(item => item.title && item.first);
  }

  /** What only the page of a chapter tells about its series. */
  async function series(chapter) {
    const doc = parse(await get(`/episode/${chapter}`));
    const id = doc.querySelector('[data-aggregate-id]')?.dataset.aggregateId;
    if (!id) throw changed();
    return {
      id,
      title: text(doc.querySelector('.series-header-title')),
      author: text(doc.querySelector('.series-header-author')),
      about: text(doc.querySelector('.series-header-description')),
      cover: picture(doc.querySelector('.series-header-image')),
    };
  }

  const api = async (path, query) => JSON.parse(await get(`/api/viewer/${path}?${new URLSearchParams({ type: 'episode', ...query })}`));

  function chapter(item) {
    const status = item.status || {}, access = item.purchase_info || {};
    const isOwned = access.has_purchased || access.has_subscribed || access.has_rented_via_point || access.has_rented_via_ticket;
    const state = access.is_free || status.label === 'is_free' ? 'free'
      : isOwned || access.can_read ? 'open'
      : access.rentable_via_ticket || status.is_support_ticket ? 'ticket'
      : status.buy_price || status.rental_price ? 'points' : 'closed';
    return {
      id: item.readable_product_id,
      title: item.title,
      date: item.display_open_at,
      freeFrom: item.free_term_start_at,
      state,
      price: status.buy_price || status.rental_price || 0,
      hours: status.rental_term || 0,
    };
  }

  /** One page of the chapters of a series. */
  async function chapters(id, { newest = true, offset = 0, limit = PAGE } = {}) {
    const list = await api('pagination_readable_products', { aggregate_id: id, sort_order: newest ? 'desc' : 'asc', offset, limit });
    if (!Array.isArray(list)) throw changed();
    return list.map(chapter);
  }

  /** Every chapter of a series. */
  async function allChapters(id, newest) {
    const { count } = await position(id), pages = [];
    for (let offset = 0; offset === 0 || offset < count; offset += ALL) pages.push(chapters(id, { newest, offset, limit: ALL }));
    return (await Promise.all(pages)).flat();
  }

  /** How many chapters there are, and which one `id` is, counted from the first. */
  async function position(series, id) {
    const info = await api('readable_product_pagination_information', { aggregate_id: series, ...(id && { readable_product_id: id }) });
    return { count: info.readable_products_count || 0, index: info.readable_product_index };
  }

  /** The chapters from the one before `id` on, the first one first, as they are for this user now. */
  async function around(series, id) {
    const { index } = await position(series, id);
    if (!Number.isInteger(index)) throw changed();
    const offset = Math.max(0, index - 1);
    const list = await chapters(series, { newest: false, offset });
    return { list, isStart: offset === 0, isEnd: list.length < PAGE };
  }

  return {
    BASE, DAYS, PAGE, episodeId, episodeURL, serials, oneshots, rankings, search, series, chapters, allChapters, position, around,
    // The comic, over the full height, and the site's own controls under it.
    // Of a chapter that is locked Tide shows the site's whole page, where its login and shop work.
    viewer: {
      // The button that goes to a page is named too: without those in `hide` the row has no height of its own, and `fill` leaves room only for what is named.
      content: 'section.viewer.js-viewer, .js-viewer-controller, .js-viewer-btn-slider-container',
      fill: 'section.viewer.js-viewer',
      whole: '.private-viewer',
      // Its buttons for the height do nothing now. Before version 8 there is no `fill`, and they are the only way to a large page.
      hide: tide.version >= 8 ? '.js-viewer-btn-expand-container, .js-viewer-btn-shrink-container' : undefined,
      background: '#333333',
    },
  };
})();
