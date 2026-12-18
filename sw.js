/* Makonu service worker: internetsiz çalışma + Android "Paylaş → Makonu".
   Sayfa (index.html) her açılışta önce internetten alınır, böylece güncellemeler hemen gelir;
   internet yoksa önbellekteki sürüm açılır. Kütüphaneler ve yazı tipleri önbellekten gelir.
   vendor/ veya fonts/ içindeki bir dosya değişirse VERSION'ı artır. */
const VERSION = 'makonu-v2.5';
const SHARE_CACHE = 'makonu-shared';
const INDEX = './index.html';
const SHELL = [
  './',
  INDEX,
  './manifest.webmanifest',
  './logo.svg',
  './favicon.ico',
  './pwa-64x64.png',
  './pwa-192x192.png',
  './pwa-512x512.png',
  './maskable-icon-512x512.png',
  './apple-touch-icon-180x180.png',
  './vendor/dexie.min.js',
  './vendor/kamera.js',
  './vendor/jsQR.js',
  './vendor/cropper.min.js',
  './vendor/cropper.min.css',
  './vendor/jspdf.umd.min.js',
  './vendor/jszip.min.js',
  './vendor/supabase.min.js',
  './fonts/plex-latin-400.woff2',
  './fonts/plex-latin-600.woff2',
  './fonts/plex-latin-700.woff2',
  './fonts/plex-latin-ext-400.woff2',
  './fonts/plex-latin-ext-600.woff2',
  './fonts/plex-latin-ext-700.woff2',
  './fonts/spacemono-latin-700.woff2',
  './fonts/spacemono-latin-ext-700.woff2',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(VERSION)
      .then(async (c) => {
        await c.addAll(SHELL);
        await c.add('../makoc/kaynak/physics.js').catch(() => {});
      })
      .then(() => self.skipWaiting()),
  );
});

// Eski sürümlerin (ve önceki derlemeli sürümün) önbelleklerini temizle
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('makonu-v') && k !== VERSION && k !== SHARE_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method === 'POST' && url.pathname.endsWith('/share-target')) {
    e.respondWith(handleShare(req));
    return;
  }
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  const scopePath = new URL(self.registration.scope).pathname;
  if (req.mode === 'navigate' || url.pathname === scopePath || url.pathname.endsWith('/index.html')) {
    e.respondWith(networkFirst(e));
    return;
  }
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});

/** Önce internet (4 sn bekle), olmazsa önbellekteki sayfa. İnternetten gelen sayfa önbelleğe yazılır. */
async function networkFirst(e) {
  const cache = await caches.open(VERSION);
  const net = fetch(e.request).then((res) => {
    if (res.ok) cache.put(INDEX, res.clone());
    return res;
  });
  e.waitUntil(net.catch(() => {}));
  try {
    return await Promise.race([net, new Promise((_, rej) => setTimeout(() => rej(new Error('yavaş')), 4000))]);
  } catch {
    return (await cache.match(INDEX)) || (await cache.match('./')) || net;
  }
}

/**
 * Android "Paylaş" → Makonu: paylaşılan fotoğraflar POST ile buraya gelir.
 * Dosyaları geçici önbelleğe koyup "Soru ekle" ekranına yönlendiriyoruz.
 */
async function handleShare(request) {
  const base = self.registration.scope;
  try {
    const form = await request.formData();
    const files = form.getAll('images').filter((f) => f instanceof File && f.size > 0);
    const cache = await caches.open(SHARE_CACHE);
    for (const k of await cache.keys()) await cache.delete(k); // eski paylaşımları temizle
    await Promise.all(
      files.map((f, i) =>
        cache.put(new Request(`${base}__shared/${Date.now()}-${i}`), new Response(f, { headers: { 'Content-Type': f.type || 'image/jpeg' } })),
      ),
    );
    return Response.redirect(`${base}#/ekle?paylasim=${files.length}`, 303);
  } catch {
    return Response.redirect(`${base}#/ekle`, 303);
  }
}
