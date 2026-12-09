// The service worker: a repeat visit loads the site from the phone itself. Built into dist/sw.js by
// scripts/sw-plugin.ts, which fills in FILES: every build file under assets/ (hashed code, surface sets,
// models, skies; whatever names they have) and index.html, each with a hash of its content.
// - assets/: cache first. A copy is stored under its url plus its content hash, so a deploy that changes a file
//   can never be answered with the old copy, and files a deploy leaves alone stay on the device.
// - the page: network first (revalidated every time), the stored copy only when offline.
// Never cached: anything outside FILES, query strings, Range requests (video), errors and partial responses.
const FILES = /* FILES */ {};
const scope = self.registration.scope;
// other sites can share this origin (github.io): only caches named after this scope are ours
const CACHE = `${scope} files v1`;
const cache = caches.open(CACHE);
const hashOf = new Map(Object.entries(FILES).map(([path, hash]) => [new URL(path, scope).href, hash]));
const page = new URL('index.html', scope).href;
const keyOf = (url) => `${url}?v=${hashOf.get(url)}`;
// set while the open page comes from another deploy than this worker, until the worker that matches takes over
let stale = false;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith(scope) && name !== CACHE) await caches.delete(name);
  const files = await cache, keep = new Set([...hashOf.keys()].map(keyOf));
  await Promise.all((await files.keys()).filter((r) => !keep.has(r.url)).map((r) => files.delete(r)));
  // take the page that registered this worker, so a first visit already fills the cache
  await self.clients.claim();
})()));

// storage full or refused: the file simply is not kept
const store = (key, res) => cache.then((c) => c.put(key, res)).catch(() => {});
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function navigate(url, e) {
  let res;
  try { res = await fetch(url, { cache: 'no-cache', credentials: 'same-origin' }); } catch (err) {
    stale = false; // offline: the stored page belongs to this worker's deploy
    const hit = await (await cache).match(keyOf(page));
    if (hit) return hit;
    throw err;
  }
  if (res.status === 200) {
    const copy = res.clone();
    stale = hex(await crypto.subtle.digest('SHA-256', await res.clone().arrayBuffer())).slice(0, 16) !== FILES['index.html'];
    if (stale) self.registration.update().catch(() => {}); else e.waitUntil(store(keyOf(page), copy));
  }
  return res;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url), bare = url.origin + url.pathname;
  if (req.mode === 'navigate') {
    if (bare === scope || bare === page) e.respondWith(navigate(req.url, e));
    return;
  }
  if (stale || url.search || !hashOf.has(bare) || bare === page) return;
  const key = keyOf(bare);
  e.respondWith(cache.then((c) => c.match(key)).then((hit) => hit ?? fetch(req).then((res) => {
    if (res.status === 200) e.waitUntil(store(key, res.clone()));
    return res;
  })));
});
