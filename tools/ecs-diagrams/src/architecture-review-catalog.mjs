export function validateReviewCatalog(catalog, registry) {
  if (catalog === undefined) return;
  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  if (!record(catalog) || catalog.schemaVersion !== 1 || Object.keys(catalog).length !== 2
    || !record(catalog.objects) || !record(registry)) throw new Error('Invalid architecture review catalog');
  const fingerprints = new Map(), digest = /^[a-f0-9]{64}$/;
  for (const [id, entry] of Object.entries(catalog.objects)) {
    if (!id || !Object.hasOwn(registry, id) || !record(registry[id])) throw new Error('Unknown architecture review object: ' + id);
    if (!record(entry) || Object.keys(entry).length !== 2 || typeof entry.key !== 'string' || !digest.test(entry.key)
      || typeof entry.fingerprint !== 'string' || !digest.test(entry.fingerprint)) throw new Error('Invalid architecture review entry: ' + id);
    if (fingerprints.has(entry.key) && fingerprints.get(entry.key) !== entry.fingerprint) throw new Error('Conflicting architecture review fingerprint: ' + id);
    fingerprints.set(entry.key, entry.fingerprint);
  }
  return catalog;
}
