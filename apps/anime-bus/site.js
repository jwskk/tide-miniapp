// Everything that knows how dm84's pages are built. When the site changes, only this file has to change.
const Site = (() => {
  const mirrors = ['https://dm84.tv', 'https://dm84.net', 'https://dm84.top', 'https://dm84.vip'];
  let base = mirrors[0];

  // The site's own words for its genres. The app only knows the ids; their labels are in i18n.json.
  const genreWords = {
    fantasy: '奇幻', battle: '战斗', xuanhuan: '玄幻', isekai: '穿越', scifi: '科幻', wuxia: '武侠', passion: '热血',
    comedy: '搞笑', motion: '动态漫画', adventure: '冒险', uplifting: '励志', school: '校园', mecha: '机战', mystery: '悬疑',
    healing: '治愈', horror: '恐怖', romance: '恋爱', detective: '推理', humor: '喜剧', action: '动作', love: '爱情',
  };
  // Type 1–4 on the site, with the genres each one can be filtered by.
  const types = [
    { id: 'chinese', number: 1, genres: ['fantasy', 'battle', 'xuanhuan', 'isekai', 'scifi', 'wuxia', 'passion', 'comedy', 'motion'] },
    { id: 'japanese', number: 2, genres: ['adventure', 'fantasy', 'battle', 'passion', 'uplifting', 'comedy', 'school', 'mecha', 'mystery', 'healing', 'horror', 'romance', 'detective'] },
    { id: 'western', number: 3, genres: ['scifi', 'adventure', 'battle', 'fantasy', 'passion', 'comedy'] },
    { id: 'movies', number: 4, genres: ['comedy', 'fantasy', 'healing', 'scifi', 'humor', 'adventure', 'action', 'love'] },
  ];
  const sorts = { popular: 'hits', newest: 'time', rating: 'score' };

  async function load(path) {
    let last;
    // The working address first, then the others: a blocked domain costs one retry, not the whole app.
    for (const root of [base, ...mirrors.filter(m => m !== base)]) {
      try {
        const reply = await tide.fetch(root + path);
        if (reply.status !== 200) throw new Error(tide.t('error.http', { status: reply.status }));
        base = root;
        return new DOMParser().parseFromString(reply.text, 'text/html');
      } catch (error) {
        // The user closed the site's check: do not open the next address's check on top of it.
        if (error.code === 'verification') throw error;
        last = error;
      }
    }
    throw last;
  }

  const text = (root, selector) => root.querySelector(selector)?.textContent.trim() ?? '';
  const id = href => href?.match(/\/v\/(\d+)/)?.[1];
  const picture = raw => (raw || '').replace(/^http:/, 'https:');

  const cards = root => [...root.querySelectorAll('.v_list .item')].map(item => {
    const link = item.querySelector('a.title');
    return { id: id(link?.getAttribute('href')), title: link?.textContent.trim(),
      cover: picture(item.querySelector('.cover')?.dataset.bg), note: text(item, '.desc') };
  }).filter(card => card.id);

  const week = doc => [...doc.querySelectorAll('.tab_v_list')].slice(0, 7).map(list =>
    [...list.querySelectorAll('li')].map(row => ({ id: id(row.querySelector('a')?.getAttribute('href')),
      title: text(row, 'a'), note: text(row, 'span') })).filter(row => row.id));

  const changed = () => new Error(tide.t('error.changed'));

  return {
    types, sorts: Object.keys(sorts),
    async home() {
      const doc = await load('/');
      const sections = [...doc.querySelectorAll('.card')].map(card => ({
        title: text(card, '.c_title'), items: cards(card) })).filter(s => s.title && s.items.length);
      if (!sections.length) throw changed();
      return { week: week(doc), sections };
    },
    async timeline() {
      const days = week(await load('/timeline.html'));
      if (!days.some(day => day.length)) throw changed();
      return days;
    },
    async browse({ type, sort, genre, year, page }) {
      const number = types.find(t => t.id === type).number, word = encodeURIComponent(genreWords[genre] || '');
      const doc = await load(`/show-${number}--${sorts[sort]}-${word}--${year}-${page}.html`);
      const next = [...doc.querySelectorAll('.pages a')].find(a => a.textContent === '下一页');
      return { items: cards(doc), more: /^\//.test(next?.getAttribute('href') ?? '') };
    },
    search: async word => cards(await load('/s----------.html?wd=' + encodeURIComponent(word))),
    async detail(series) {
      const doc = await load(`/v/${series}.html`);
      if (!text(doc, 'h1.v_title')) throw changed();
      const lines = [...doc.querySelectorAll('#play_list ul.play_list')].map((list, i) => ({
        name: doc.querySelectorAll('.play_from li')[i]?.textContent.trim() || tide.t('line', { n: i + 1 }),
        // The site lists the newest first; episodes are kept in watching order.
        episodes: [...list.querySelectorAll('a')].map(a => ({ title: a.textContent.trim(), path: a.getAttribute('href') })).reverse(),
      })).filter(line => line.episodes.length);
      const facts = text(doc, 'p.v_desc').split('|').map(s => s.trim()).filter(Boolean);
      const intro = [...doc.querySelectorAll('#intro p')].map(p => p.textContent.trim());
      return { id: series, title: text(doc, 'h1.v_title'), note: text(doc, 'p.v_desc .desc'), facts: facts.slice(1),
        cover: picture(doc.querySelector('.v_content .cover img')?.getAttribute('src')),
        plot: (intro.find(p => p.startsWith('剧情')) || '').replace(/^剧情：/, ''),
        people: intro.filter(p => !p.startsWith('剧情')), lines, related: cards(doc).slice(0, 9) };
    },
    async source(path) {
      const embed = (await load(path)).querySelector('.p_box iframe')?.getAttribute('src');
      if (!embed) throw new Error(tide.t('error.noVideo'));
      return { embed, referer: base + path };
    },
  };
})();
