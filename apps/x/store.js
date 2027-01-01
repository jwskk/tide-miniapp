const Store = (() => {
  const KEYS = {
    shortcuts: 'x.shortcuts.v1',
    favorites: 'x.favorites.v1',
    history: 'x.history.v1',
    searches: 'x.searches.v1',
  };

  const LIMITS = {
    favorites: 200,
    history: 100,
    searches: 20,
  };

  function readRaw(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function readArray(key) {
    const raw = readRaw(key);
    if (raw === null) return null;
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  function writeArray(key, list) {
    try {
      localStorage.setItem(key, JSON.stringify(list));
    } catch {
      // Ignore storage quota or access errors
    }
  }

  function defaultShortcuts() {
    if (typeof Site !== 'undefined' && Array.isArray(Site.DEFAULT_SHORTCUTS)) {
      return Site.DEFAULT_SHORTCUTS.map((item) => ({ ...item }));
    }
    return [];
  }

  function sameId(a, b) {
    return String(a || '').toLowerCase() === String(b || '').toLowerCase();
  }

  function getShortcuts() {
    const stored = readArray(KEYS.shortcuts);
    if (stored === null) return defaultShortcuts();
    return stored.map((item) => ({ ...item }));
  }

  function hasShortcut(id) {
    if (!id) return false;
    return getShortcuts().some((item) => sameId(item.id, id));
  }

  function addShortcut(item) {
    if (!item || !item.id) {
      return { added: false, item: null };
    }
    const list = getShortcuts();
    const existing = list.find((s) => sameId(s.id, item.id));
    if (existing) {
      return { added: false, item: existing };
    }
    const clean = { ...item };
    list.push(clean);
    writeArray(KEYS.shortcuts, list);
    return { added: true, item: clean };
  }

  function removeShortcut(id) {
    if (!id) return getShortcuts();
    const next = getShortcuts().filter((item) => !sameId(item.id, id));
    writeArray(KEYS.shortcuts, next);
    return next;
  }

  function resetShortcuts() {
    const defaults = defaultShortcuts();
    writeArray(KEYS.shortcuts, defaults);
    return defaults;
  }

  function getFavorites() {
    const stored = readArray(KEYS.favorites);
    return stored ? stored.map((item) => ({ ...item })) : [];
  }

  function hasFavorite(key) {
    if (!key) return false;
    return getFavorites().some((item) => item.key === key);
  }

  function toggleFavorite(entry) {
    if (!entry || !entry.key) {
      return { saved: false };
    }
    const list = getFavorites();
    const idx = list.findIndex((item) => item.key === entry.key);
    if (idx !== -1) {
      list.splice(idx, 1);
      writeArray(KEYS.favorites, list);
      return { saved: false };
    }
    const nextEntry = { ...entry, savedAt: Date.now() };
    list.unshift(nextEntry);
    if (list.length > LIMITS.favorites) {
      list.length = LIMITS.favorites;
    }
    writeArray(KEYS.favorites, list);
    return { saved: true };
  }

  function removeFavorite(key) {
    if (!key) return getFavorites();
    const next = getFavorites().filter((item) => item.key !== key);
    writeArray(KEYS.favorites, next);
    return next;
  }

  function clearFavorites() {
    writeArray(KEYS.favorites, []);
    return [];
  }

  function getHistory() {
    const stored = readArray(KEYS.history);
    return stored ? stored.map((item) => ({ ...item })) : [];
  }

  function recordHistory(entry) {
    if (!entry || !entry.key) return getHistory();
    const list = getHistory();
    const idx = list.findIndex((item) => item.key === entry.key);
    const merged = { ...entry };
    if (idx !== -1) {
      const prev = list[idx];
      if (!merged.authorName && prev.authorName) merged.authorName = prev.authorName;
      if (!merged.snippet && prev.snippet) merged.snippet = prev.snippet;
      if (!merged.dateText && prev.dateText) merged.dateText = prev.dateText;
      if (!merged.handle && prev.handle) merged.handle = prev.handle;
      list.splice(idx, 1);
    }
    merged.visitedAt = Date.now();
    list.unshift(merged);
    if (list.length > LIMITS.history) {
      list.length = LIMITS.history;
    }
    writeArray(KEYS.history, list);
    return list;
  }

  function removeHistory(key) {
    if (!key) return getHistory();
    const next = getHistory().filter((item) => item.key !== key);
    writeArray(KEYS.history, next);
    return next;
  }

  function clearHistory() {
    writeArray(KEYS.history, []);
    return [];
  }

  function applyMeta(list, key, meta) {
    let changed = false;
    const fields = ['authorName', 'snippet', 'dateText', 'handle'];
    for (let i = 0; i < list.length; i += 1) {
      if (list[i].key !== key) continue;
      for (let j = 0; j < fields.length; j += 1) {
        const field = fields[j];
        if (typeof meta[field] === 'string' && meta[field]) {
          list[i][field] = meta[field];
          changed = true;
        }
      }
    }
    return changed;
  }

  function updateMeta(key, meta) {
    if (!key || !meta || typeof meta !== 'object') return;
    const favorites = getFavorites();
    if (applyMeta(favorites, key, meta)) {
      writeArray(KEYS.favorites, favorites);
    }
    const history = getHistory();
    if (applyMeta(history, key, meta)) {
      writeArray(KEYS.history, history);
    }
  }

  function getSearches() {
    const stored = readArray(KEYS.searches);
    return stored ? stored.filter((item) => typeof item === 'string') : [];
  }

  function addSearch(q) {
    const trimmed = String(q == null ? '' : q).trim();
    if (!trimmed) return getSearches();
    const lower = trimmed.toLowerCase();
    const next = getSearches().filter((item) => item.toLowerCase() !== lower);
    next.unshift(trimmed);
    if (next.length > LIMITS.searches) {
      next.length = LIMITS.searches;
    }
    writeArray(KEYS.searches, next);
    return next;
  }

  function removeSearch(q) {
    const trimmed = String(q == null ? '' : q).trim();
    if (!trimmed) return getSearches();
    const lower = trimmed.toLowerCase();
    const next = getSearches().filter((item) => item.toLowerCase() !== lower);
    writeArray(KEYS.searches, next);
    return next;
  }

  function clearSearches() {
    writeArray(KEYS.searches, []);
    return [];
  }

  return {
    getShortcuts,
    addShortcut,
    removeShortcut,
    hasShortcut,
    resetShortcuts,
    getFavorites,
    hasFavorite,
    toggleFavorite,
    removeFavorite,
    clearFavorites,
    getHistory,
    recordHistory,
    removeHistory,
    clearHistory,
    updateMeta,
    getSearches,
    addSearch,
    removeSearch,
    clearSearches,
  };
})();
