/** Service worker'ın Paylaş menüsünden aldığı fotoğrafları okur ve önbellekten siler. */
const SHARE_CACHE = 'baykus-shared';

export async function takeSharedFiles(): Promise<Blob[]> {
  if (!('caches' in window)) return [];
  const cache = await caches.open(SHARE_CACHE);
  const keys = [...(await cache.keys())];
  keys.sort((a, b) => a.url.localeCompare(b.url));
  const out: Blob[] = [];
  for (const k of keys) {
    const res = await cache.match(k);
    if (res) out.push(await res.blob());
    await cache.delete(k);
  }
  return out;
}
