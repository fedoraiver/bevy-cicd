import { validateReviewCatalog } from './architecture-review-catalog.mjs';

// 一个标记只对应一个站点、一段源码。旧标签页的写入无法覆盖新源码的状态。
export function createArchitectureReviewStore({ catalog, registry, location, getStorage }) {
  if (!validateReviewCatalog(catalog, registry)) return null;

  const prefix = 'bevy-cicd:architecture-review:v1:' + encodeURIComponent(location.pathname) + ':';
  const keys = new Map(Object.entries(catalog.objects).map(([id, { key, fingerprint }]) => [id, prefix + key + ':' + fingerprint]));
  const currentKeys = new Set(keys.values());
  let storage = null, reviewed = new Set();

  function readStoredReviews(target, prune = false) {
    const next = new Set(), obsolete = [];
    for (let index = 0; index < target.length; index++) {
      const key = target.key(index);
      if (currentKeys.has(key)) {
        if (target.getItem(key) === '1') next.add(key);
      } else if (prune && key?.startsWith(prefix) && /^[a-f0-9]{64}:[a-f0-9]{64}$/.test(key.slice(prefix.length))) {
        obsolete.push(key);
      }
    }
    for (const key of obsolete) target.removeItem(key);
    reviewed = next;
  }

  if (['http:', 'https:'].includes(location.protocol)) {
    try {
      const target = getStorage();
      if (target) {
        readStoredReviews(target, true);
        storage = target;
      }
    } catch { /* 浏览器可能禁止访问本地存储。 */ }
  }

  function refresh() {
    if (!storage) return false;
    try {
      readStoredReviews(storage);
      return true;
    } catch { return false; }
  }

  return {
    available: Boolean(storage),
    has: id => keys.has(id),
    isReviewed: id => reviewed.has(keys.get(id)),
    setReviewed(id, checked) {
      const key = keys.get(id);
      if (!storage || !key) throw new Error('Review storage is unavailable for this card');
      if (checked) {
        storage.setItem(key, '1');
        reviewed.add(key);
      } else {
        storage.removeItem(key);
        reviewed.delete(key);
      }
    },
    refresh,
    onStorage(event) {
      if (!storage || event.storageArea !== storage || (event.key !== null && !currentKeys.has(event.key))) return false;
      return refresh();
    },
  };
}
