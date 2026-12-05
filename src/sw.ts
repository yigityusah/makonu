/// <reference lib="webworker" />
import { precacheAndRoute, cleanupOutdatedCaches } from 'workbox-precaching';
import { clientsClaim } from 'workbox-core';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: any };

self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();
// Uygulama dosyaları önbelleğe alınır → internetsiz de açılır ("./" → index.html)
precacheAndRoute(self.__WB_MANIFEST);

const SHARE_CACHE = 'makonu-shared';

/**
 * Android "Paylaş" → Makonu: paylaşılan fotoğraflar POST ile buraya gelir.
 * Dosyaları geçici önbelleğe koyup "Yeni soru" ekranına yönlendiriyoruz.
 */
self.addEventListener('fetch', (event: FetchEvent) => {
  const url = new URL(event.request.url);
  if (event.request.method === 'POST' && url.pathname.endsWith('/share-target')) {
    event.respondWith(handleShare(event.request));
  }
});

async function handleShare(request: Request): Promise<Response> {
  const base = self.registration.scope;
  try {
    const form = await request.formData();
    const files = form.getAll('images').filter((f): f is File => f instanceof File && f.size > 0);
    const cache = await caches.open(SHARE_CACHE);
    for (const k of await cache.keys()) await cache.delete(k); // eski paylaşımları temizle
    await Promise.all(
      // Sıra numarası sıfırla doldurulur: 10+ fotoğrafta sıralama bozulmasın ("10" < "2")
      files.map((f, i) =>
        cache.put(
          new Request(`${base}__shared/${Date.now()}-${String(i).padStart(4, '0')}`),
          new Response(f, { headers: { 'Content-Type': f.type || 'image/jpeg' } }),
        ),
      ),
    );
    return Response.redirect(`${base}#/ekle?paylasim=${files.length}`, 303);
  } catch {
    return Response.redirect(`${base}#/ekle`, 303);
  }
}
