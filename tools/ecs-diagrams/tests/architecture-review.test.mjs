import assert from 'node:assert/strict';
import test from 'node:test';
import { createArchitectureReviewStore } from '../src/architecture-review.mjs';

const entry = (key, fingerprint) => ({ key: key.repeat(64), fingerprint: fingerprint.repeat(64) });
const page = 'https://example.github.io/project/pages/ecs-architecture.html';
function memoryStorage() {
  const entries = new Map();
  return {
    get length() { return entries.size; },
    key: index => [...entries.keys()][index] ?? null,
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => { entries.set(key, value); },
    removeItem: key => { entries.delete(key); },
  };
}
function open(storage, objects, href = page) {
  const registry = Object.fromEntries(Object.keys(objects).map(id => [id, { id }]));
  return createArchitectureReviewStore({ catalog: { schemaVersion: 1, objects }, registry, location: new URL(href), getStorage: () => storage });
}

test('reviews persist across page visits and exact objects can share a review', () => {
  const storage = memoryStorage(), shared = entry('a', 'b');
  const objects = { first: shared, anotherRegistration: shared, unrelated: entry('d', 'e') };
  const first = open(storage, objects);
  assert.equal(first.isReviewed('first'), false);
  first.setReviewed('first', true);
  assert.equal(first.isReviewed('anotherRegistration'), true);
  assert.equal(first.isReviewed('unrelated'), false);
  assert.equal(storage.length, 1);

  const again = open(storage, objects, page + '?schedule=Update#diagram');
  assert.equal(again.isReviewed('anotherRegistration'), true);
  again.setReviewed('anotherRegistration', false);
  assert.equal(first.refresh(), true);
  assert.equal(first.isReviewed('first'), false);
  assert.equal(storage.length, 0);
});

test('new source removes obsolete reviews on the current Pages path and isolates old-tab writes', () => {
  const storage = memoryStorage(), unchanged = entry('d', 'e'), otherSite = page.replace('/project/', '/other/');
  const oldObjects = { edited: entry('a', 'b'), removed: entry('c', 'd'), unchanged };
  const previous = open(storage, oldObjects), sibling = open(storage, oldObjects, otherSite);
  previous.setReviewed('edited', true);
  const obsolete = storage.key(0);
  previous.setReviewed('removed', true);
  previous.setReviewed('unchanged', true);
  sibling.setReviewed('edited', true);
  storage.setItem('workspace-configuration', '/project');

  const current = open(storage, { edited: entry('a', 'f'), unchanged });
  assert.equal(current.isReviewed('edited'), false);
  assert.equal(current.isReviewed('unchanged'), true);
  assert.equal(current.has('removed'), false);
  assert.equal(storage.getItem(obsolete), null);
  assert.equal(storage.length, 3);
  assert.equal(open(storage, oldObjects, otherSite).isReviewed('edited'), true);
  assert.equal(storage.getItem('workspace-configuration'), '/project');

  previous.setReviewed('edited', true);
  assert.equal(current.onStorage({ storageArea: storage, key: obsolete }), false);
  assert.equal(current.isReviewed('edited'), false);
  current.setReviewed('edited', true);
  previous.setReviewed('edited', false);
  assert.equal(current.refresh(), true);
  assert.equal(current.isReviewed('edited'), true);
  assert.equal(current.isReviewed('unchanged'), true);
});

test('invalid and legacy catalogs never open storage or remove existing reviews', () => {
  const storage = memoryStorage(), object = entry('a', 'b');
  open(storage, { object }).setReviewed('object', true);
  let reads = 0;
  const config = { registry: { object: {} }, location: new URL(page), getStorage: () => { reads++; return storage; } };
  assert.equal(createArchitectureReviewStore(config), null);
  assert.throws(() => createArchitectureReviewStore({ ...config, catalog: { schemaVersion: 1, objects: { object: { ...object, fingerprint: 'invalid' } } } }), /Invalid architecture review entry/);
  assert.equal(reads, 0);
  assert.equal(storage.length, 1);
  assert.equal(open(storage, { object }).isReviewed('object'), true);
});

test('blocked storage and failed writes leave the last persisted state visible', () => {
  const obj = entry('a', 'b'), location = new URL(page), registry = { object: {} };
  const disabled = createArchitectureReviewStore({ catalog: { schemaVersion: 1, objects: { object: obj } }, registry, location, getStorage: () => { throw new Error('blocked'); } });
  assert.equal(disabled.available, false);
  assert.throws(() => disabled.setReviewed('object', true), /unavailable/);

  const storage = memoryStorage(), one = open(storage, { object: obj }), two = open(storage, { object: obj });
  one.setReviewed('object', true);
  assert.equal(two.onStorage({ storageArea: storage, key: storage.key(0) }), true);
  assert.equal(two.isReviewed('object'), true);
  storage.removeItem = () => { throw new Error('blocked'); };
  assert.throws(() => two.setReviewed('object', false), /blocked/);
  assert.equal(two.isReviewed('object'), true);
});
