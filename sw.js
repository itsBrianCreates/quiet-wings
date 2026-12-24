// Lets the game open without a connection. With one, the newest copy always comes first, so nothing here needs changing when the game does.
// The kept copy is only ever replaced as a whole, and only by one that has just been seen to work: the page says so once the lands are painted.
const KEEP = 'quiet-wings', HOME = self.registration.scope, CDN = 'https://cdn.jsdelivr.net/', cut = new Set(); // pages opened without a connection
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

const kept = url => caches.open(KEEP).then(c => c.match(url, { ignoreSearch: true }));
const asked = r => { const h = new Headers(r.headers); h.set('cache-control', 'no-cache'); h.delete('content-encoding'); h.delete('content-length'); return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h }); }; // or the browser goes on using what it has in memory, and a new version waits
const fresh = async (req, wait) => { const r = await fetch(req, { cache: 'no-cache', signal: AbortSignal.timeout(wait) }); if (!r.ok) throw new Error(r.status); return asked(r); };

self.addEventListener('fetch', e => {
  const { request: q } = e, page = q.mode === 'navigate'; if (q.method !== 'GET' || !q.url.startsWith(HOME) && !q.url.startsWith(CDN)) return;
  e.respondWith((async () => {
    if (page) try { return await fresh(q.url, 5000); } catch { const k = await kept(HOME); if (!k) return fetch(q.url); cut.add(e.resultingClientId); return k; }
    if (cut.has(e.clientId) || q.url.startsWith(CDN)) return await kept(q.url) || fetch(q); // a library at a fixed version never changes
    try { return await fresh(q, 12000); } catch (x) { return await kept(q.url) || Promise.reject(x); }
  })());
});

self.addEventListener('message', e => { const list = e.data?.keep; if (list && !cut.has(e.source?.id)) e.waitUntil(keep(list)); });
async function keep(list) {
  const got = await Promise.all(list.map(async u => { const r = await fetch(u); if (!r.ok) throw new Error(u); return [u, r]; })), c = await caches.open(KEEP);
  await Promise.all(got.map(([u, r]) => c.put(u, u.startsWith(CDN) ? r : asked(r)))); for (const k of await c.keys()) if (!list.includes(k.url)) await c.delete(k);
}
