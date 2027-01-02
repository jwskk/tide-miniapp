/* Project Gutenberg site adapter: Gutendex API + Gutenberg e-book text parsing */
(() => {
  'use strict';

  const API_BASE = 'https://gutendex.com';
  const WEB_BASE = 'https://www.gutenberg.org';

  function upgradeHttps(url) {
    if (!url || typeof url !== 'string') return '';
    if (url.startsWith('http://')) return 'https://' + url.slice(7);
    return url;
  }

  function formatAuthorName(raw) {
    if (!raw) return '';
    const name = String(raw.name || '').trim();
    // Convert "Austen, Jane" -> "Jane Austen" when it's a single comma-separated personal name
    const parts = name.split(', ');
    if (parts.length === 2 && !/\b(Jr|Sr|II|III|IV|Ed|Trans)\.?$/i.test(parts[1])) {
      return `${parts[1]} ${parts[0]}`.trim();
    }
    return name;
  }

  function formatAuthorYears(raw) {
    if (!raw) return '';
    const b = raw.birth_year;
    const d = raw.death_year;
    if (b != null && d != null) return `${b}–${d}`;
    if (b != null) return `${b}–`;
    if (d != null) return `–${d}`;
    return '';
  }

  function pickTextFormats(formats) {
    if (!formats || typeof formats !== 'object') return { textUrl: '', htmlUrl: '' };
    const entries = Object.entries(formats);

    let textUrl = '';
    const utf8 = entries.find(([k]) => /^text\/plain;\s*charset=utf-8$/i.test(k));
    const plain = entries.find(([k]) => /^text\/plain$/i.test(k));
    const anyPlain = entries.find(([k]) => k.startsWith('text/plain'));
    if (utf8) textUrl = upgradeHttps(utf8[1]);
    else if (plain) textUrl = upgradeHttps(plain[1]);
    else if (anyPlain) textUrl = upgradeHttps(anyPlain[1]);

    let htmlUrl = '';
    const htmlUtf8 = entries.find(([k]) => /^text\/html;\s*charset=utf-8$/i.test(k));
    const htmlPlain = entries.find(([k]) => /^text\/html$/i.test(k));
    const anyHtml = entries.find(([k]) => k.startsWith('text/html'));
    if (htmlUtf8) htmlUrl = upgradeHttps(htmlUtf8[1]);
    else if (htmlPlain) htmlUrl = upgradeHttps(htmlPlain[1]);
    else if (anyHtml) htmlUrl = upgradeHttps(anyHtml[1]);

    return { textUrl, htmlUrl };
  }

  function normalizeBook(raw) {
    if (!raw || raw.id == null) return null;
    const id = Number(raw.id);
    const authors = Array.isArray(raw.authors)
      ? raw.authors.map(a => ({
          name: formatAuthorName(a),
          rawName: String(a.name || ''),
          years: formatAuthorYears(a),
          birthYear: a.birth_year ?? null,
          deathYear: a.death_year ?? null,
        })).filter(a => a.name)
      : [];
    const formats = raw.formats || {};
    const { textUrl, htmlUrl } = pickTextFormats(formats);
    const coverUrl = upgradeHttps(formats['image/jpeg'] || '');
    const languages = Array.isArray(raw.languages)
      ? raw.languages.map(l => String(l).toLowerCase()).filter(Boolean)
      : [];
    const primaryLang = languages[0] || '';
    const summaries = Array.isArray(raw.summaries)
      ? raw.summaries.map(s => String(s || '').trim()).filter(Boolean)
      : [];
    const subjects = Array.isArray(raw.subjects)
      ? raw.subjects.map(s => String(s || '').trim()).filter(Boolean)
      : [];
    const bookshelves = Array.isArray(raw.bookshelves)
      ? raw.bookshelves.map(s => String(s || '').replace(/^Category:\s*/i, '').trim()).filter(Boolean)
      : [];

    return {
      id,
      title: String(raw.title || `#${id}`).replace(/\s+/g, ' ').trim(),
      authors,
      authorLine: authors.map(a => a.name).join(', '),
      summaries,
      subjects,
      bookshelves,
      languages,
      primaryLang,
      downloadCount: Number(raw.download_count || 0),
      coverUrl,
      textUrl,
      htmlUrl,
      webUrl: `${WEB_BASE}/ebooks/${id}`,
    };
  }

  function buildCatalogUrl({ sort = 'popular', languages = '', topic = '', search = '', page = 1 } = {}) {
    const params = new URLSearchParams();
    if (languages && languages !== 'all') params.set('languages', languages);
    if (topic && topic !== 'all') params.set('topic', topic);
    if (search && search.trim()) params.set('search', search.trim());
    // Gutendex defaults to descending download_count ("popular"); omitting redundant
    // sort=popular matches Gutendex's cached canonical URLs much more often.
    if (sort && sort !== 'popular') params.set('sort', sort);
    if (page > 1) params.set('page', String(page));
    const qs = params.toString();
    return qs ? `${API_BASE}/books/?${qs}` : `${API_BASE}/books/`;
  }

  async function requestJson(url, timeout = 35000) {
    const res = await tide.fetch(url, {
      method: 'GET',
      headers: { accept: 'application/json' },
      timeout,
    });
    if (res.status !== 200) {
      const err = new Error(`HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return JSON.parse(res.text);
  }

  async function fetchCatalog(opts = {}) {
    const url = buildCatalogUrl(opts);
    const data = await requestJson(url);
    if (!data || !Array.isArray(data.results)) {
      throw new Error('Unexpected catalog response');
    }
    return {
      count: Number(data.count || 0),
      hasNext: Boolean(data.next),
      results: data.results.map(normalizeBook).filter(Boolean),
    };
  }

  async function fetchBookDetail(id) {
    const url = `${API_BASE}/books/${encodeURIComponent(String(id))}/`;
    const data = await requestJson(url);
    const book = normalizeBook(data);
    if (!book) throw new Error('Book not found');
    return book;
  }

  function stripGutenbergBoilerplate(raw) {
    let text = String(raw || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

    // Standard START marker
    const startPatterns = [
      /\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i,
      /\*\*\*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i,
      /\*END\*THE SMALL PRINT[^\n]*\*END\*/i,
    ];
    for (const re of startPatterns) {
      const m = text.match(re);
      if (m && m.index !== undefined && m.index < text.length * 0.35) {
        text = text.slice(m.index + m[0].length);
        break;
      }
    }

    // Standard END marker
    const endPatterns = [
      /\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i,
      /\*\*\*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i,
      /End of (?:the )?Project Gutenberg(?:'s)? EBook/i,
      /End of Project Gutenberg's /i,
    ];
    for (const re of endPatterns) {
      const m = text.match(re);
      if (m && m.index !== undefined && m.index > text.length * 0.5) {
        text = text.slice(0, m.index);
        break;
      }
    }

    // Strip leading metadata echoes like "Language: Chinese" or "Produced by ..."
    const lines = text.split('\n');
    let startIdx = 0;
    while (startIdx < Math.min(lines.length, 25)) {
      const t = lines[startIdx].trim();
      if (!t || /^(Language:|Encoding:|Character set encoding:|Produced by |Transcribed by |Updated:)/i.test(t)) {
        startIdx++;
        continue;
      }
      break;
    }
    return lines.slice(startIdx).join('\n').trim();
  }

  function removeBracketIllustrations(text) {
    // Strip multi-line [Illustration...] blocks cleanly
    return text.replace(/\[Illustration(?::[\s\S]*?)?\]/gi, '');
  }

  function htmlToPlainText(html) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(String(html || ''), 'text/html');
    const removeSelectors = [
      'script', 'style', 'noscript', 'svg', 'figure', 'img',
      '#pg-header', '#pg-footer', '.pg-boilerplate', '.pgheader', '.pgfooter',
    ];
    for (const sel of removeSelectors) {
      doc.querySelectorAll(sel).forEach(el => el.remove());
    }

    const out = [];
    const blockTags = new Set(['H1', 'H2', 'H3', 'H4', 'H5', 'P', 'BLOCKQUOTE', 'PRE', 'LI', 'DIV']);
    const walk = node => {
      if (!node || node.nodeType !== 1) return;
      const tag = node.tagName;
      if (tag === 'DIV') {
        const hasChildBlock = Array.from(node.children).some(c => blockTags.has(c.tagName));
        if (hasChildBlock) {
          Array.from(node.children).forEach(walk);
          return;
        }
      }
      if (blockTags.has(tag)) {
        const t = (node.textContent || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
        if (t && !/^\[Illustration/i.test(t)) {
          out.push(t);
        }
        return;
      }
      Array.from(node.children).forEach(walk);
    };
    if (doc.body) walk(doc.body);
    return out.join('\n\n');
  }

  function isCjkLang(lang) {
    return /^(zh|ja|ko)/i.test(String(lang || ''));
  }

  function looksLikeChapterHeading(text, lang) {
    const t = text.trim();
    if (!t || t.length > 96) return false;
    // Skip sentence-ending prose lines that happen to start with a keyword
    if (/[.!?。！？;；]$/.test(t) && t.length > 42 && !/^(chapter|book|part|act|scene|letter|chapitre|kapitel)\s/i.test(t)) {
      return false;
    }

    // CJK chapter headings: 第一回 ..., 第1章 ..., 序言, 尾聲
    if (/^第[一二三四五六七八九十百千萬万零〇兩两0-9]+[章回卷節节部篇幕](?:[\s　:：·\-—].*)?$/.test(t)) {
      return true;
    }
    if (/^(?:序[章言曲]?|楔子|引子|尾[聲声]|後[記记]|后[记記]|前言|自序|目錄|目录)$/.test(t)) {
      return true;
    }

    // English / European structural headings
    if (/^(?:CHAPTER|CHAP\.?|BOOK|PART|VOLUME|VOL\.?|LETTER|ACT|SCENE|CANTO|SECTION|CHAPITRE|KAPITEL|CAP[IÍ]TULO|PROLOGUE|EPILOGUE|PREFACE|INTRODUCTION|FOREWORD|AFTERWORD|APPENDIX)\b[\s\dIVXLCDMivxlcdm.:—\-–]*$/i.test(t)) {
      return true;
    }
    if (/^(?:CHAPTER|CHAP\.?|BOOK|PART|LETTER|ACT|SCENE|CANTO|CHAPITRE|KAPITEL|CAP[IÍ]TULO)\s+(?:[IVXLCDM]+|\d+|ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE|TEN|ELEVEN|TWELVE|THIRTEEN|FOURTEEN|FIFTEEN|SIXTEEN|SEVENTEEN|EIGHTEEN|NINETEEN|TWENTY|[A-Z]+)\b/i.test(t) && t.length <= 80) {
      return true;
    }
    if (isCjkLang(lang) && /^[\d一二三四五六七八九十]+[\.、]\s*\S{1,24}$/.test(t)) {
      return true;
    }
    // Standalone Roman numeral heading like "I." or "XIV"
    if (/^(?:M{0,3}(?:CM|CD|D?C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3}))\.?$/.test(t) && t.replace('.', '').length >= 1 && t.replace('.', '').length <= 7) {
      return true;
    }
    return false;
  }

  function cleanParagraphText(rawBlock, lang) {
    let s = rawBlock.replace(/\uFEFF/g, '').trim();
    if (!s) return '';
    // Keep indentation-less single line for reflowed prose
    const lines = s.split('\n').map(l => l.replace(/\s+$/g, ''));
    const cjk = isCjkLang(lang);
    const hasHeadingLead = lines.length > 1 && looksLikeChapterHeading(lines[0], lang);
    if (hasHeadingLead) return lines.map(l => l.trim()).filter(Boolean).join('\n');

    // Join lines nicely: for CJK join without extra spaces; for Latin join with space
    let joined = lines
      .map(l => l.trim())
      .filter(Boolean)
      .join(cjk ? '' : ' ');

    // Remove Gutenberg italic underscores used around words or multi-word phrases
    joined = joined.replace(/(^|[\s([{"'“‘])_([^_]{1,2000})_(?=[\s)\]}"'”’.,;:!?—\-]|$)/g, '$1$2');
    // Second pass for back-to-back emphasis spans separated by a single space
    joined = joined.replace(/(^|[\s([{"'“‘])_([^_]{1,2000})_(?=[\s)\]}"'”’.,;:!?—\-]|$)/g, '$1$2');
    // Normalize horizontal whitespace
    if (!cjk) {
      joined = joined.replace(/\s{2,}/g, ' ');
    } else {
      joined = joined.replace(/[ \t]{2,}/g, ' ').replace(/^[　\s]+/, '');
    }
    return joined.trim();
  }

  function splitOversizedParagraph(p, maxLen = 4000) {
    if (p.length <= maxLen) return [p];
    const parts = [];
    let rest = p;
    while (rest.length > maxLen) {
      const slice = rest.slice(0, maxLen);
      let cut = Math.max(
        slice.lastIndexOf('。'),
        slice.lastIndexOf('！'),
        slice.lastIndexOf('？'),
        slice.lastIndexOf('. '),
        slice.lastIndexOf('! '),
        slice.lastIndexOf('? '),
        slice.lastIndexOf('; '),
        slice.lastIndexOf(' ')
      );
      if (cut < maxLen * 0.4) cut = maxLen;
      else if (slice[cut] === '.' || slice[cut] === '!' || slice[cut] === '?' || slice[cut] === '。' || slice[cut] === '！' || slice[cut] === '？') cut += 1;
      parts.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) parts.push(rest);
    return parts.filter(Boolean);
  }

  function parseBookIntoPages(rawText, lang = '', defaultChapterTitle = '') {
    const cleaned = removeBracketIllustrations(stripGutenbergBoilerplate(rawText));
    const blocks = cleaned.split(/\n{2,}/);
    const items = []; // { type: 'heading' | 'para', text }

    for (const block of blocks) {
      const text = cleanParagraphText(block, lang);
      if (!text) continue;
      // Ignore standalone decorative dividers / empty brackets
      if (/^[\s*\-=~_•·]+$/.test(text)) continue;

      if (text.includes('\n')) {
        const subLines = text.split('\n').map(l => l.trim()).filter(Boolean);
        if (subLines.length >= 2 && looksLikeChapterHeading(subLines[0], lang)) {
          items.push({ type: 'heading', text: subLines[0].replace(/\s{2,}/g, ' ') });
          const body = subLines.slice(1).join(isCjkLang(lang) ? '' : ' ');
          for (const part of splitOversizedParagraph(body)) {
            items.push({ type: 'para', text: part });
          }
          continue;
        }
      }

      if (looksLikeChapterHeading(text, lang)) {
        // Deduplicate consecutive identical headings
        const prev = items[items.length - 1];
        if (!prev || prev.type !== 'heading' || prev.text !== text) {
          items.push({ type: 'heading', text: text.replace(/\s{2,}/g, ' ') });
        }
        continue;
      }

      for (const part of splitOversizedParagraph(text)) {
        items.push({ type: 'para', text: part });
      }
    }

    // Handle books where lines are single-newline separated (no blank lines)
    if (items.length <= 2 && cleaned.length > 4000) {
      items.length = 0;
      for (const line of cleaned.split('\n')) {
        const t = line.trim();
        if (!t) continue;
        if (looksLikeChapterHeading(t, lang)) {
          items.push({ type: 'heading', text: t.replace(/\s{2,}/g, ' ') });
        } else {
          for (const part of splitOversizedParagraph(t)) {
            items.push({ type: 'para', text: part });
          }
        }
      }
    }

    const cjk = isCjkLang(lang);
    const TARGET_PAGE_CHARS = cjk ? 1200 : 2800;
    const MIN_SPLIT_CHARS = cjk ? 350 : 650;

    const chapters = [];
    const pages = [];
    let currentParas = [];
    let currentChars = 0;
    let currentChapterIndex = 0;
    let currentChapterTitle = defaultChapterTitle || '';
    let totalChars = 0;

    const flushPage = () => {
      if (!currentParas.length) return;
      pages.push({
        index: pages.length,
        chapterIndex: currentChapterIndex,
        chapterTitle: currentChapterTitle,
        paragraphs: currentParas,
      });
      currentParas = [];
      currentChars = 0;
    };

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.type === 'heading') {
        // Start a new page on chapter heading if the current page already has substantial content
        if (currentChars >= MIN_SPLIT_CHARS) {
          flushPage();
        }
        const chIndex = chapters.length;
        const pageIndex = pages.length;
        const title = it.text.replace(/\s+/g, ' ').trim();
        chapters.push({ title, pageIndex });
        currentChapterIndex = chIndex;
        currentChapterTitle = title;
        currentParas.push({ type: 'heading', text: title });
        currentChars += title.length;
        totalChars += title.length;
        continue;
      }

      if (currentChars > 0 && currentChars + it.text.length > TARGET_PAGE_CHARS) {
        flushPage();
      }
      currentParas.push({ type: 'para', text: it.text });
      currentChars += it.text.length;
      totalChars += it.text.length;
    }
    flushPage();

    // Ensure at least one page exists
    if (!pages.length) {
      pages.push({
        index: 0,
        chapterIndex: 0,
        chapterTitle: defaultChapterTitle || '',
        paragraphs: [{ type: 'para', text: cleaned.slice(0, 3000) || '' }],
      });
    }

    // Deduplicate TOC entries that only contain short Roman numerals when >100 exist? Keep them clean and usable!
    return {
      chapters,
      pages,
      totalChars,
    };
  }

  async function fetchBookText(book, defaultChapterTitle = '') {
    if (!book) throw new Error('Invalid book');
    const candidates = [];
    if (book.textUrl) candidates.push({ url: book.textUrl, kind: 'text' });
    // Direct Gutenberg UTF-8 mirror fallback
    const directTxt = `${WEB_BASE}/cache/epub/${book.id}/pg${book.id}.txt`;
    if (!candidates.some(c => c.url === directTxt)) {
      candidates.push({ url: directTxt, kind: 'text' });
    }
    if (book.htmlUrl) candidates.push({ url: book.htmlUrl, kind: 'html' });

    let lastErr = null;
    for (const cand of candidates) {
      try {
        const res = await tide.fetch(cand.url, {
          method: 'GET',
          headers: { accept: cand.kind === 'html' ? 'text/html' : 'text/plain; charset=utf-8' },
          timeout: 45000,
        });
        if (res.status !== 200) {
          const err = new Error(`HTTP ${res.status}`);
          err.status = res.status;
          lastErr = err;
          continue;
        }
        const raw = cand.kind === 'html' ? htmlToPlainText(res.text) : res.text;
        if (!raw || raw.trim().length < 20) {
          lastErr = new Error('Empty book content');
          continue;
        }
        return parseBookIntoPages(raw, book.primaryLang, defaultChapterTitle);
      } catch (err) {
        lastErr = err;
        if (err && (err.code === 'verification' || err.code === 'too_large' || err.code === 'cancelled')) {
          throw err;
        }
      }
    }
    throw lastErr || new Error('Book text unavailable');
  }

  window.Site = {
    API_BASE,
    WEB_BASE,
    normalizeBook,
    buildCatalogUrl,
    fetchCatalog,
    fetchBookDetail,
    fetchBookText,
    stripGutenbergBoilerplate,
    htmlToPlainText,
    parseBookIntoPages,
    isCjkLang,
  };
})();
