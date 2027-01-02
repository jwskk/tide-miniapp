(function (global) {
  'use strict';

  function safeUrl(raw, baseCtx, isImage) {
    if (!raw) return '';
    let s = String(raw).trim();
    if (!s || s.startsWith('#')) return '';
    if (/^(javascript|data|vbscript|file):/i.test(s)) return '';

    if (s.startsWith('//')) {
      s = 'https:' + s;
    } else if (!/^https?:\/\//i.test(s)) {
      if (!baseCtx || !baseCtx.fullName) return '';
      const branch = baseCtx.branch || 'main';
      const baseDir = baseCtx.dir ? baseCtx.dir.replace(/^\/+|\/+$/g, '') + '/' : '';
      const cleanRel = s.replace(/^\.\//, '');
      const joined = s.startsWith('/') ? s.slice(1) : baseDir + cleanRel;
      if (isImage) {
        s = 'https://raw.githubusercontent.com/' + baseCtx.fullName + '/' + encodeURIComponent(branch) + '/' + joined;
      } else {
        s = 'https://github.com/' + baseCtx.fullName + '/blob/' + encodeURIComponent(branch) + '/' + joined;
      }
    } else if (isImage) {
      const blobMatch = s.match(/^https?:\/\/github\.com\/([^/]+\/[^/]+)\/blob\/([^/]+)\/(.+)$/i);
      if (blobMatch) {
        s = 'https://raw.githubusercontent.com/' + blobMatch[1] + '/' + blobMatch[2] + '/' + blobMatch[3];
      }
    }

    try {
      const u = new URL(s);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
      return u.href;
    } catch {
      return '';
    }
  }

  function isBadgeUrl(src) {
    return /shields\.io|badgen\.net|badge\.fury\.io|codecov\.io|coveralls\.io|travis-ci|circleci\.com|img\.shields|actions\/workflows|badge\.svg|github\.com\/.*\/badge/i.test(src);
  }

  function createLink(href, onOpenLink) {
    const a = document.createElement('a');
    a.href = href;
    a.rel = 'noopener noreferrer';
    a.dataset.external = href;
    if (typeof onOpenLink === 'function') {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        onOpenLink(href);
      });
    }
    return a;
  }

  function createImg(rawSrc, alt, baseCtx) {
    const src = safeUrl(rawSrc, baseCtx, true);
    if (!src) return null;
    const img = document.createElement('img');
    img.src = src;
    img.alt = alt || '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    if (isBadgeUrl(src) || isBadgeUrl(alt || '')) {
      img.className = 'md-badge';
    }
    img.addEventListener('error', () => {
      img.classList.add('md-img-failed');
    });
    return img;
  }

  // Safely render simple inline HTML nodes (e.g. centered README headers or badges)
  // without ever injecting untrusted markup into innerHTML.
  function appendSafeHtmlNode(node, parent, opts) {
    if (!node) return;
    if (node.nodeType === 3) {
      const txt = node.nodeValue;
      if (txt) parent.appendChild(document.createTextNode(txt));
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = node.tagName.toLowerCase();
    if (tag === 'script' || tag === 'style' || tag === 'iframe' || tag === 'object' || tag === 'embed' || tag === 'svg' || tag === 'form') {
      return;
    }
    if (tag === 'img') {
      const img = createImg(node.getAttribute('src'), node.getAttribute('alt') || '', opts.ctx);
      if (img) parent.appendChild(img);
      return;
    }
    if (tag === 'br') {
      parent.appendChild(document.createElement('br'));
      return;
    }
    if (tag === 'a') {
      const href = safeUrl(node.getAttribute('href'), opts.ctx, false);
      if (!href) {
        for (const child of node.childNodes) appendSafeHtmlNode(child, parent, opts);
        return;
      }
      const a = createLink(href, opts.onOpenLink);
      for (const child of node.childNodes) appendSafeHtmlNode(child, a, opts);
      parent.appendChild(a);
      return;
    }
    const allowedMap = {
      b: 'strong', strong: 'strong', i: 'em', em: 'em', code: 'code',
      del: 'del', s: 'del', sub: 'sub', sup: 'sup', kbd: 'code',
      p: 'p', div: 'p', span: 'span', h1: 'h1', h2: 'h2', h3: 'h3', h4: 'h4',
      ul: 'ul', ol: 'ol', li: 'li', blockquote: 'blockquote', hr: 'hr',
      details: 'details', summary: 'summary', pre: 'pre', picture: 'span'
    };
    const outTag = allowedMap[tag];
    if (!outTag) {
      for (const child of node.childNodes) appendSafeHtmlNode(child, parent, opts);
      return;
    }
    if (tag === 'hr') {
      parent.appendChild(document.createElement('hr'));
      return;
    }
    const el = document.createElement(outTag);
    for (const child of node.childNodes) appendSafeHtmlNode(child, el, opts);
    parent.appendChild(el);
  }

  function renderInline(text, parent, opts) {
    let i = 0;
    const len = text.length;

    while (i < len) {
      // Inline code
      if (text[i] === '`') {
        let ticks = 0;
        while (i + ticks < len && text[i + ticks] === '`') ticks++;
        const close = text.indexOf('`'.repeat(ticks), i + ticks);
        if (close !== -1) {
          const code = document.createElement('code');
          code.textContent = text.slice(i + ticks, close);
          parent.appendChild(code);
          i = close + ticks;
          continue;
        }
      }

      // Image badge link: [![alt](imgUrl)](linkUrl)
      if (text.startsWith('[![', i)) {
        const altEnd = text.indexOf('](', i + 3);
        if (altEnd !== -1) {
          const imgEnd = text.indexOf(')](', altEnd + 2);
          if (imgEnd !== -1) {
            const hrefEnd = findClosingParen(text, imgEnd + 3);
            if (hrefEnd !== -1) {
              const alt = text.slice(i + 3, altEnd);
              const imgSrc = text.slice(altEnd + 2, imgEnd);
              const href = safeUrl(text.slice(imgEnd + 3, hrefEnd), opts.ctx, false);
              const img = createImg(imgSrc, alt, opts.ctx);
              if (href && img) {
                const a = createLink(href, opts.onOpenLink);
                a.appendChild(img);
                parent.appendChild(a);
                i = hrefEnd + 1;
                continue;
              } else if (img) {
                parent.appendChild(img);
                i = hrefEnd + 1;
                continue;
              }
            }
          }
        }
      }

      // Image: ![alt](url)
      if (text.startsWith('![', i)) {
        const altEnd = text.indexOf('](', i + 2);
        if (altEnd !== -1) {
          const urlEnd = findClosingParen(text, altEnd + 2);
          if (urlEnd !== -1) {
            const alt = text.slice(i + 2, altEnd);
            const rawSrc = text.slice(altEnd + 2, urlEnd).split(/\s+"/)[0];
            const img = createImg(rawSrc, alt, opts.ctx);
            if (img) parent.appendChild(img);
            i = urlEnd + 1;
            continue;
          }
        }
      }

      // Link: [label](url)
      if (text[i] === '[') {
        const closeBracket = text.indexOf('](', i + 1);
        if (closeBracket !== -1) {
          const urlEnd = findClosingParen(text, closeBracket + 2);
          if (urlEnd !== -1) {
            const label = text.slice(i + 1, closeBracket);
            const rawHref = text.slice(closeBracket + 2, urlEnd).split(/\s+"/)[0];
            const href = safeUrl(rawHref, opts.ctx, false);
            if (href) {
              const a = createLink(href, opts.onOpenLink);
              renderInline(label, a, opts);
              parent.appendChild(a);
            } else {
              renderInline(label, parent, opts);
            }
            i = urlEnd + 1;
            continue;
          }
        }
      }

      // Autolink: <https://...>
      if (text[i] === '<') {
        const gt = text.indexOf('>', i + 1);
        if (gt !== -1) {
          const inner = text.slice(i + 1, gt);
          if (/^https?:\/\/\S+$/i.test(inner)) {
            const href = safeUrl(inner, opts.ctx, false);
            if (href) {
              const a = createLink(href, opts.onOpenLink);
              a.textContent = inner;
              parent.appendChild(a);
              i = gt + 1;
              continue;
            }
          }
          // Inline <br> or <img> or simple tags
          if (/^br\s*\/?$/i.test(inner)) {
            parent.appendChild(document.createElement('br'));
            i = gt + 1;
            continue;
          }
          if (/^img\s+/i.test(inner)) {
            const doc = new DOMParser().parseFromString(text.slice(i, gt + 1), 'text/html');
            appendSafeHtmlNode(doc.body.firstChild, parent, opts);
            i = gt + 1;
            continue;
          }
        }
      }

      // Bold **...** or __...__
      if (text.startsWith('**', i) || text.startsWith('__', i)) {
        const mark = text.slice(i, i + 2);
        const close = text.indexOf(mark, i + 2);
        if (close !== -1 && close > i + 2) {
          const strong = document.createElement('strong');
          renderInline(text.slice(i + 2, close), strong, opts);
          parent.appendChild(strong);
          i = close + 2;
          continue;
        }
      }

      // Strikethrough ~~...~~
      if (text.startsWith('~~', i)) {
        const close = text.indexOf('~~', i + 2);
        if (close !== -1 && close > i + 2) {
          const del = document.createElement('del');
          renderInline(text.slice(i + 2, close), del, opts);
          parent.appendChild(del);
          i = close + 2;
          continue;
        }
      }

      // Italic *...* or _..._
      if ((text[i] === '*' || text[i] === '_') && text[i + 1] !== ' ') {
        const ch = text[i];
        const prev = i > 0 ? text[i - 1] : ' ';
        if (ch === '_' && /[a-z0-9]/i.test(prev)) {
          parent.appendChild(document.createTextNode(ch));
          i++;
          continue;
        }
        const close = text.indexOf(ch, i + 1);
        if (close !== -1 && close > i + 1 && text[close - 1] !== ' ') {
          const em = document.createElement('em');
          renderInline(text.slice(i + 1, close), em, opts);
          parent.appendChild(em);
          i = close + 1;
          continue;
        }
      }

      // Plain text chunk up to next special char
      let next = i + 1;
      while (next < len && !'`![]<*_~'.includes(text[next])) {
        next++;
      }
      parent.appendChild(document.createTextNode(text.slice(i, next)));
      i = next;
    }
  }

  function findClosingParen(str, start) {
    let depth = 0;
    for (let i = start; i < str.length; i++) {
      if (str[i] === '(') depth++;
      else if (str[i] === ')') {
        if (depth === 0) return i;
        depth--;
      } else if (str[i] === '\n') {
        return -1;
      }
    }
    return -1;
  }

  function splitTableRow(line) {
    let s = line.trim();
    if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|')) s = s.slice(0, -1);
    const cells = [];
    let cur = '';
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '\\' && s[i + 1] === '|') {
        cur += '|';
        i++;
      } else if (s[i] === '|') {
        cells.push(cur.trim());
        cur = '';
      } else {
        cur += s[i];
      }
    }
    cells.push(cur.trim());
    return cells;
  }

  function isTableDivider(line) {
    const s = line.trim();
    if (!s.includes('|') && !s.includes('-')) return false;
    const cells = splitTableRow(s);
    return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
  }

  function isHtmlBlockStart(line) {
    return /^<\/?(div|p|table|details|summary|h[1-6]|img|picture|source|a|ul|ol|li|blockquote|hr|center|br)\b/i.test(line.trim());
  }

  function render(source, opts) {
    const options = opts || {};
    const frag = document.createDocumentFragment();
    const text = String(source || '').replace(/\r\n?/g, '\n');
    const lines = text.split('\n');
    const n = lines.length;
    let i = 0;

    while (i < n) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        i++;
        continue;
      }

      // Fenced code block ``` or ~~~
      const fenceMatch = trimmed.match(/^(`{3,}|~{3,})\s*([^\s`]*)/);
      if (fenceMatch) {
        const fenceChar = fenceMatch[1][0];
        const fenceLen = fenceMatch[1].length;
        const lang = fenceMatch[2] || '';
        const buf = [];
        i++;
        while (i < n) {
          const closeLine = lines[i].trim();
          const re = new RegExp('^' + fenceChar + '{' + fenceLen + ',}\\s*$');
          if (re.test(closeLine)) {
            i++;
            break;
          }
          buf.push(lines[i]);
          i++;
        }
        const wrap = document.createElement('div');
        wrap.className = 'md-code-wrap';
        if (lang) {
          const lbl = document.createElement('div');
          lbl.className = 'md-code-lang';
          lbl.textContent = lang;
          wrap.appendChild(lbl);
        }
        const pre = document.createElement('pre');
        const code = document.createElement('code');
        code.textContent = buf.join('\n');
        pre.appendChild(code);
        wrap.appendChild(pre);
        frag.appendChild(wrap);
        continue;
      }

      // Horizontal rule
      if (/^(\*{3,}|-{3,}|_{3,})$/.test(trimmed.replace(/\s+/g, ''))) {
        frag.appendChild(document.createElement('hr'));
        i++;
        continue;
      }

      // ATX Heading
      const hMatch = trimmed.match(/^(#{1,6})\s+(.*?)(?:\s+#+)?$/);
      if (hMatch) {
        const level = hMatch[1].length;
        const h = document.createElement('h' + level);
        h.dataset.trBlock = '1';
        renderInline(hMatch[2], h, options);
        frag.appendChild(h);
        i++;
        continue;
      }

      // Blockquote
      if (/^>\s?/.test(trimmed)) {
        const buf = [];
        while (i < n && /^>\s?/.test(lines[i].trim())) {
          buf.push(lines[i].trim().replace(/^>\s?/, ''));
          i++;
        }
        const bq = document.createElement('blockquote');
        bq.dataset.trBlock = '1';
        bq.appendChild(render(buf.join('\n'), options));
        frag.appendChild(bq);
        continue;
      }

      // GFM Table
      if (line.includes('|') && i + 1 < n && isTableDivider(lines[i + 1])) {
        const headers = splitTableRow(line);
        i += 2;
        const rows = [];
        while (i < n && lines[i].trim() && lines[i].includes('|')) {
          rows.push(splitTableRow(lines[i]));
          i++;
        }
        const wrap = document.createElement('div');
        wrap.className = 'md-table-wrap';
        const table = document.createElement('table');
        const thead = document.createElement('thead');
        const hr = document.createElement('tr');
        for (const cell of headers) {
          const th = document.createElement('th');
          renderInline(cell, th, options);
          hr.appendChild(th);
        }
        thead.appendChild(hr);
        table.appendChild(thead);
        if (rows.length) {
          const tbody = document.createElement('tbody');
          for (const row of rows) {
            const tr = document.createElement('tr');
            for (let c = 0; c < headers.length; c++) {
              const td = document.createElement('td');
              renderInline(row[c] || '', td, options);
              tr.appendChild(td);
            }
            tbody.appendChild(tr);
          }
          table.appendChild(tbody);
        }
        wrap.appendChild(table);
        frag.appendChild(wrap);
        continue;
      }

      // Unordered / Ordered / Task list
      const ulMatch = trimmed.match(/^[-*+]\s+(.*)$/);
      const olMatch = trimmed.match(/^\d+\.\s+(.*)$/);
      if (ulMatch || olMatch) {
        const isOrdered = Boolean(olMatch);
        const listEl = document.createElement(isOrdered ? 'ol' : 'ul');
        while (i < n) {
          const cur = lines[i].trim();
          const m = isOrdered ? cur.match(/^\d+\.\s+(.*)$/) : cur.match(/^[-*+]\s+(.*)$/);
          if (!m) break;
          const li = document.createElement('li');
          let content = m[1];
          const task = content.match(/^\[([ xX])\]\s+(.*)$/);
          if (task) {
            li.className = 'task-item';
            const box = document.createElement('span');
            box.className = task[1].toLowerCase() === 'x' ? 'task-box done' : 'task-box';
            box.textContent = task[1].toLowerCase() === 'x' ? '✓' : '';
            li.appendChild(box);
            content = task[2];
          }
          li.dataset.trBlock = '1';
          renderInline(content, li, options);
          listEl.appendChild(li);
          i++;
        }
        frag.appendChild(listEl);
        continue;
      }

      // Simple HTML block (safe whitelisted DOMParser conversion)
      if (isHtmlBlockStart(line)) {
        const buf = [];
        while (i < n && lines[i].trim()) {
          buf.push(lines[i]);
          i++;
        }
        const doc = new DOMParser().parseFromString(buf.join('\n'), 'text/html');
        const holder = document.createDocumentFragment();
        for (const child of doc.body.childNodes) {
          appendSafeHtmlNode(child, holder, options);
        }
        if (holder.childNodes.length) {
          frag.appendChild(holder);
        }
        continue;
      }

      // Paragraph
      const pBuf = [];
      while (i < n) {
        const cur = lines[i];
        const ct = cur.trim();
        if (!ct) break;
        if (
          /^(`{3,}|~{3,})/.test(ct) ||
          /^#{1,6}\s+/.test(ct) ||
          /^>\s?/.test(ct) ||
          /^[-*+]\s+/.test(ct) ||
          /^\d+\.\s+/.test(ct) ||
          /^(\*{3,}|-{3,}|_{3,})$/.test(ct.replace(/\s+/g, '')) ||
          (cur.includes('|') && i + 1 < n && isTableDivider(lines[i + 1])) ||
          isHtmlBlockStart(cur)
        ) {
          break;
        }
        pBuf.push(ct);
        i++;
      }
      const p = document.createElement('p');
      p.dataset.trBlock = '1';
      renderInline(pBuf.join(' '), p, options);
      frag.appendChild(p);
    }

    return frag;
  }

  global.Markdown = {
    render,
    safeUrl,
  };
})(window);
