(function (global) {
  'use strict';

  const BASE = 'https://t.me';

  const PRESET_CHANNELS = [
    { username: 'telegram', name: 'Telegram News' },
    { username: 'durov', name: 'Pavel Durov' },
    { username: 'TelegramTips', name: 'Telegram Tips' },
    { username: 'tgbeta', name: 'Telegram Beta' },
    { username: 'openai_news', name: 'OpenAI News' },
    { username: 'github', name: 'GitHub Community' },
    { username: 'contest', name: 'Telegram Contests' },
  ];

  const USERNAME_RE = /^[a-zA-Z][a-zA-Z0-9_]{3,31}$/;

  function normalizeUsername(raw) {
    if (typeof raw !== 'string') return null;
    let s = raw.trim();
    if (!s) return null;

    if (/^(https?:\/\/)?(www\.)?(t\.me|telegram\.me)\//i.test(s)) {
      s = s.replace(/^(https?:\/\/)?(www\.)?(t\.me|telegram\.me)\//i, '');
      s = s.split(/[?#]/)[0];
      const parts = s.split('/').filter(Boolean);
      if (parts[0] && parts[0].toLowerCase() === 's') parts.shift();
      if (!parts[0]) return null;
      s = parts[0];
    }

    s = s.replace(/^@+/, '').split(/[/?#]/)[0].trim();
    if (!USERNAME_RE.test(s)) return null;
    return s;
  }

  function safeUrl(raw) {
    if (typeof raw !== 'string') return '';
    let u = raw.trim();
    if (!u) return '';
    if (u.startsWith('//')) u = 'https:' + u;
    try {
      const parsed = new URL(u);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
      return parsed.href;
    } catch {
      return '';
    }
  }

  function safeImageUrl(raw) {
    if (typeof raw !== 'string') return '';
    let u = raw.trim();
    if (!u) return '';
    if (u.startsWith('//')) u = 'https:' + u;
    try {
      const parsed = new URL(u);
      if (parsed.protocol !== 'https:') return '';
      return parsed.href;
    } catch {
      return '';
    }
  }

  function extractBgUrl(el) {
    if (!el) return '';
    const style = el.getAttribute('style') || '';
    const m = style.match(/url\(\s*['"]?([^'")]+)['"]?\s*\)/i);
    return m ? safeImageUrl(m[1]) : '';
  }

  function extractAspect(el) {
    if (!el) return 0;
    const style = el.getAttribute('style') || '';
    const pt = style.match(/padding-top\s*:\s*([\d.]+)%/i);
    if (pt) {
      const pct = parseFloat(pt[1]);
      if (pct > 10 && pct < 300) return +(100 / pct).toFixed(3);
    }
    return 0;
  }

  function textOf(el) {
    return el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : '';
  }

  function walkRich(node, blocks, plainParts, inQuote) {
    if (!node) return;
    if (node.nodeType === 3) {
      const txt = node.nodeValue || '';
      if (txt) {
        blocks.push({ t: 'text', v: txt });
        plainParts.push(txt);
      }
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = node.tagName.toLowerCase();

    if (tag === 'br') {
      blocks.push({ t: 'br' });
      plainParts.push('\n');
      return;
    }

    if (tag === 'tg-emoji') {
      const fallback = textOf(node);
      if (fallback) {
        blocks.push({ t: 'text', v: fallback });
        plainParts.push(fallback);
      }
      return;
    }

    if (tag === 'i' && node.classList.contains('emoji')) {
      const fallback = textOf(node);
      if (fallback) {
        blocks.push({ t: 'text', v: fallback });
        plainParts.push(fallback);
      }
      return;
    }

    if (tag === 'a') {
      const href = safeUrl(node.getAttribute('href') || '');
      const label = node.textContent || '';
      if (label) {
        if (href) {
          blocks.push({ t: 'a', v: label, href });
        } else {
          blocks.push({ t: 'text', v: label });
        }
        plainParts.push(label);
      }
      return;
    }

    if (tag === 'pre') {
      const code = node.textContent || '';
      if (code) {
        blocks.push({ t: 'pre', v: code });
        plainParts.push(code);
      }
      return;
    }

    if (tag === 'code') {
      const code = node.textContent || '';
      if (code) {
        blocks.push({ t: 'code', v: code });
        plainParts.push(code);
      }
      return;
    }

    if (tag === 'blockquote' && !inQuote) {
      const innerBlocks = [];
      const innerPlain = [];
      for (const child of node.childNodes) {
        walkRich(child, innerBlocks, innerPlain, true);
      }
      if (innerPlain.join('').trim()) {
        blocks.push({ t: 'quote', children: innerBlocks });
        plainParts.push(innerPlain.join(''));
      }
      return;
    }

    if (tag === 'b' || tag === 'strong') {
      const inner = textOf(node);
      // Preserve nested links inside bold tags
      if (node.querySelector && node.querySelector('a, br, code, tg-emoji')) {
        for (const child of node.childNodes) walkRich(child, blocks, plainParts, inQuote);
      } else if (inner) {
        blocks.push({ t: 'b', v: node.textContent || '' });
        plainParts.push(node.textContent || '');
      }
      return;
    }

    if (tag === 'i' || tag === 'em') {
      if (node.querySelector && node.querySelector('a, br, code, tg-emoji')) {
        for (const child of node.childNodes) walkRich(child, blocks, plainParts, inQuote);
      } else {
        const val = node.textContent || '';
        if (val) {
          blocks.push({ t: 'i', v: val });
          plainParts.push(val);
        }
      }
      return;
    }

    for (const child of node.childNodes) {
      walkRich(child, blocks, plainParts, inQuote);
    }
  }

  function parseChannelInfo(doc, fallbackUsername) {
    const titleEl = doc.querySelector('.tgme_channel_info_header_title');
    const userEl = doc.querySelector('.tgme_channel_info_header_username a, .tgme_channel_info_header_username');
    const avatarEl = doc.querySelector('.tgme_channel_info_header .tgme_page_photo_image img');
    const descEl = doc.querySelector('.tgme_channel_info_description');
    const verified = Boolean(doc.querySelector('.tgme_channel_info_header_labels .verified-icon'));

    let subscribers = '';
    const counters = doc.querySelectorAll('.tgme_channel_info_counter');
    for (const c of counters) {
      const type = textOf(c.querySelector('.counter_type')).toLowerCase();
      if (type.includes('sub') || type.includes('member')) {
        subscribers = textOf(c.querySelector('.counter_value'));
        break;
      }
    }

    const rawHandle = textOf(userEl).replace(/^@/, '');
    const username = normalizeUsername(rawHandle) || fallbackUsername;

    // Extract description safely with line breaks
    let description = '';
    if (descEl) {
      const parts = [];
      for (const node of descEl.childNodes) {
        if (node.nodeType === 3) parts.push(node.nodeValue || '');
        else if (node.nodeType === 1 && node.tagName.toLowerCase() === 'br') parts.push('\n');
        else parts.push(node.textContent || '');
      }
      description = parts.join('').replace(/\n{3,}/g, '\n\n').trim();
    }

    return {
      username,
      title: textOf(titleEl) || username,
      verified,
      avatar: avatarEl ? safeImageUrl(avatarEl.getAttribute('src') || '') : '',
      subscribers,
      description,
      url: `${BASE}/${encodeURIComponent(username)}`,
    };
  }

  function parseMessage(msgEl, channelInfo) {
    const post = msgEl.getAttribute('data-post') || '';
    const parts = post.split('/');
    if (parts.length !== 2) return null;
    const msgChannel = normalizeUsername(parts[0]) || channelInfo.username;
    const msgId = parseInt(parts[1], 10);
    if (!Number.isFinite(msgId) || msgId <= 0) return null;

    const authorName = textOf(msgEl.querySelector('.tgme_widget_message_author_name')) || channelInfo.title;
    const authorAvatarEl = msgEl.querySelector('.tgme_widget_message_user_photo img');
    const authorAvatar = authorAvatarEl
      ? safeImageUrl(authorAvatarEl.getAttribute('src') || '')
      : channelInfo.avatar;
    const authorVerified = Boolean(
      msgEl.querySelector('.tgme_widget_message_author .verified-icon')
    ) || channelInfo.verified;

    const timeEl = msgEl.querySelector('.tgme_widget_message_date time[datetime]');
    const datetime = timeEl ? (timeEl.getAttribute('datetime') || '') : '';
    const ts = datetime ? Date.parse(datetime) : 0;
    const timestamp = Number.isFinite(ts) && ts > 0 ? ts : 0;

    const views = textOf(msgEl.querySelector('.tgme_widget_message_views'));

    const forwardedEl = msgEl.querySelector('.tgme_widget_message_forwarded_from_name');
    const forwardedFrom = textOf(forwardedEl);

    const replyEl = msgEl.querySelector('.tgme_widget_message_reply');
    let reply = null;
    if (replyEl) {
      const rAuthor = textOf(replyEl.querySelector('.tgme_widget_message_author_name'));
      const rText = textOf(replyEl.querySelector('.js-message_reply_text, .tgme_widget_message_text'));
      if (rAuthor || rText) {
        reply = {
          author: rAuthor,
          text: rText,
          url: safeUrl(replyEl.getAttribute('href') || ''),
        };
      }
    }

    // Message body (exclude reply text node!)
    const textEls = msgEl.querySelectorAll('.tgme_widget_message_text.js-message_text');
    let bodyEl = null;
    for (const el of textEls) {
      if (!el.closest('.tgme_widget_message_reply')) {
        bodyEl = el;
        break;
      }
    }
    const blocks = [];
    const plainParts = [];
    if (bodyEl) {
      for (const child of bodyEl.childNodes) {
        walkRich(child, blocks, plainParts, false);
      }
    }
    const plainText = plainParts.join('').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

    // Photos (supports single photo and grouped multi-photo albums)
    const photos = [];
    const seenPhotos = new Set();
    const photoEls = msgEl.querySelectorAll('.tgme_widget_message_photo_wrap');
    for (const p of photoEls) {
      const url = extractBgUrl(p);
      if (!url || seenPhotos.has(url)) continue;
      seenPhotos.add(url);
      photos.push({ url, aspect: extractAspect(p) });
    }

    // Videos & round video notes
    const videos = [];
    const videoPlayers = msgEl.querySelectorAll('.tgme_widget_message_video_player, .tgme_widget_message_roundvideo_player');
    for (const vp of videoPlayers) {
      const isRound = vp.classList.contains('tgme_widget_message_roundvideo_player');
      const thumbEl = vp.querySelector('.tgme_widget_message_video_thumb, .tgme_widget_message_roundvideo_thumb');
      const thumb = extractBgUrl(thumbEl);
      const duration = textOf(vp.querySelector('time.message_video_duration, .message_video_duration'));
      const href = safeUrl(vp.getAttribute('href') || `${BASE}/${msgChannel}/${msgId}`);
      videos.push({ thumb, duration, isRound, url: href });
    }

    // Link preview card
    let linkPreview = null;
    const lpEl = msgEl.querySelector('.tgme_widget_message_link_preview');
    if (lpEl) {
      const lpUrl = safeUrl(lpEl.getAttribute('href') || '');
      const lpSite = textOf(lpEl.querySelector('.link_preview_site_name'));
      const lpTitle = textOf(lpEl.querySelector('.link_preview_title'));
      const lpDesc = textOf(lpEl.querySelector('.link_preview_description'));
      const lpImgEl = lpEl.querySelector('.link_preview_image, .link_preview_right_image');
      const lpImg = extractBgUrl(lpImgEl);
      if (lpSite || lpTitle || lpDesc || lpImg) {
        linkPreview = {
          url: lpUrl,
          siteName: lpSite,
          title: lpTitle,
          description: lpDesc,
          image: lpImg,
        };
      }
    }

    // Other media badges
    let media = null;
    if (msgEl.querySelector('.tgme_widget_message_voice_player')) {
      media = { kind: 'voice', label: textOf(msgEl.querySelector('.message_media_view_in_telegram, .tgme_widget_message_voice_duration')) };
    } else if (msgEl.querySelector('.tgme_widget_message_document_wrap')) {
      const docTitle = textOf(msgEl.querySelector('.tgme_widget_message_document_title'));
      const docExtra = textOf(msgEl.querySelector('.tgme_widget_message_document_extra'));
      media = { kind: 'document', label: [docTitle, docExtra].filter(Boolean).join(' · ') };
    } else if (msgEl.querySelector('.tgme_widget_message_sticker_wrap')) {
      media = { kind: 'sticker', label: '' };
    } else if (msgEl.querySelector('.tgme_widget_message_poll')) {
      const q = textOf(msgEl.querySelector('.tgme_widget_message_poll_question'));
      media = { kind: 'poll', label: q };
    }

    // Skip empty service wrappers that have no content/media
    if (!plainText && !photos.length && !videos.length && !linkPreview && !media) {
      return null;
    }

    return {
      id: `${msgChannel}/${msgId}`,
      channel: msgChannel,
      msgId,
      url: `${BASE}/${encodeURIComponent(msgChannel)}/${msgId}`,
      authorName,
      authorAvatar,
      authorVerified,
      datetime,
      timestamp,
      views,
      forwardedFrom,
      reply,
      blocks,
      plainText,
      photos,
      videos,
      linkPreview,
      media,
    };
  }

  function buildChannelUrl(username, opts) {
    const u = `${BASE}/s/${encodeURIComponent(username)}`;
    const params = [];
    if (opts && opts.before) params.push(`before=${encodeURIComponent(String(opts.before))}`);
    if (opts && opts.query) params.push(`q=${encodeURIComponent(String(opts.query).trim())}`);
    return params.length ? `${u}?${params.join('&')}` : u;
  }

  async function fetchChannel(username, opts) {
    const clean = normalizeUsername(username);
    if (!clean) {
      const err = new Error('Invalid channel username');
      err.code = 'invalid_username';
      throw err;
    }

    const url = buildChannelUrl(clean, opts);
    const res = await tide.fetch(url, {
      method: 'GET',
      headers: {
        accept: 'text/html,application/xhtml+xml',
      },
      timeout: 20000,
    });

    if (res.status !== 200) {
      const err = new Error(`HTTP ${res.status}`);
      err.code = 'http';
      err.status = res.status;
      throw err;
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(res.text || '', 'text/html');

    const hasChannelInfo = Boolean(doc.querySelector('.tgme_channel_info'));
    const msgEls = doc.querySelectorAll('.tgme_widget_message[data-post]');

    if (!hasChannelInfo && msgEls.length === 0) {
      const err = new Error('Channel not found or preview unavailable');
      err.code = 'not_found';
      throw err;
    }

    const channel = parseChannelInfo(doc, clean);
    const messages = [];
    for (const el of msgEls) {
      const parsed = parseMessage(el, channel);
      if (parsed) messages.push(parsed);
    }

    // Sort newest first
    messages.sort((a, b) => {
      if (b.timestamp !== a.timestamp) return b.timestamp - a.timestamp;
      return b.msgId - a.msgId;
    });

    // Extract nextBefore cursor for Load Earlier
    let nextBefore = 0;
    const moreEl = doc.querySelector('.tme_messages_more[data-before]');
    if (moreEl) {
      const val = parseInt(moreEl.getAttribute('data-before') || '0', 10);
      if (Number.isFinite(val) && val > 0) nextBefore = val;
    } else if (messages.length > 0 && !(opts && opts.query)) {
      const minId = Math.min(...messages.map((m) => m.msgId));
      if (Number.isFinite(minId) && minId > 1 && messages.length >= 18) {
        nextBefore = minId;
      }
    }

    return { channel, messages, nextBefore };
  }

  async function fetchTimeline(channels) {
    const list = Array.isArray(channels) ? channels : [];
    const results = new Array(list.length);
    let cursor = 0;
    const concurrency = Math.min(4, list.length || 1);

    async function worker() {
      while (cursor < list.length) {
        const idx = cursor++;
        const ch = list[idx];
        try {
          const data = await fetchChannel(ch.username);
          results[idx] = { ok: true, data };
        } catch (err) {
          results[idx] = { ok: false, error: err, username: ch.username };
        }
      }
    }

    await Promise.all(Array.from({ length: concurrency }, worker));

    const messages = [];
    const channelMap = {};
    let failedCount = 0;
    let firstError = null;
    const seen = new Set();

    for (const r of results) {
      if (!r || !r.ok) {
        failedCount++;
        if (!firstError && r && r.error) firstError = r.error;
        continue;
      }
      const { channel, messages: msgs } = r.data;
      channelMap[channel.username.toLowerCase()] = channel;
      for (const m of msgs) {
        if (seen.has(m.id)) continue;
        seen.add(m.id);
        messages.push(m);
      }
    }

    if (messages.length === 0 && failedCount === list.length && firstError) {
      throw firstError;
    }

    messages.sort((a, b) => {
      if (b.timestamp !== a.timestamp) return b.timestamp - a.timestamp;
      return b.msgId - a.msgId;
    });

    return {
      messages,
      channelMap,
      failedCount,
    };
  }

  global.Site = {
    BASE,
    PRESET_CHANNELS,
    normalizeUsername,
    safeUrl,
    safeImageUrl,
    fetchChannel,
    fetchTimeline,
  };
})(window);
