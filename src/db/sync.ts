/**
 * Telefon ↔ tablet senkronu (Supabase ücretsiz plan).
 * Yerel veritabanı (Dexie) asıl kaynaktır; uygulama internetsiz de tam çalışır.
 * İnternet varken: değişen kayıtlar buluta itilir, diğer cihazın değişiklikleri çekilir.
 */
import { createClient, type SupabaseClient, type Session } from '@supabase/supabase-js';
import { useSyncExternalStore } from 'react';
import { db, discardImages, getMeta, IMAGE_TRASH_KEY, onLocalChange, setMeta, type Question, type Subject } from './local';
import { getSettings } from '../lib/settings';

const BUCKET = 'images';
const CURSOR_KEY = 'sync-cursor';
const OVERLAP_MS = 60_000; // saat farkı/eşzamanlı yazma için 1 dk geriden çek

// ---------- İstemci ----------
let client: SupabaseClient | null = null;
let clientKey = '';

export function getClient(): SupabaseClient | null {
  const { supabaseUrl, supabaseAnonKey } = getSettings();
  if (!supabaseUrl || !supabaseAnonKey) return null;
  const k = supabaseUrl + '|' + supabaseAnonKey;
  if (!client || k !== clientKey) {
    client = createClient(supabaseUrl.trim(), supabaseAnonKey.trim(), {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'makonu-auth' },
    });
    clientKey = k;
  }
  return client;
}

async function session(): Promise<Session | null> {
  const c = getClient();
  if (!c) return null;
  const { data } = await c.auth.getSession();
  return data.session;
}

// ---------- Durum ----------
export interface SyncStatus {
  state: 'off' | 'signed-out' | 'idle' | 'syncing' | 'error' | 'offline';
  lastSyncAt?: number;
  error?: string;
  email?: string;
}
let status: SyncStatus = { state: 'off', lastSyncAt: Number(localStorage.getItem('makonu-last-sync')) || undefined };
const listeners = new Set<() => void>();
function setStatus(s: Partial<SyncStatus>) {
  status = { ...status, ...s };
  if (s.lastSyncAt) localStorage.setItem('makonu-last-sync', String(s.lastSyncAt));
  listeners.forEach((l) => l());
}
export function useSyncStatus() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => status,
  );
}

// ---------- Giriş ----------
export async function signIn(email: string, password: string) {
  const c = getClient();
  if (!c) throw new Error('Önce Supabase adresini ve anahtarını gir.');
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw new Error(trAuthError(error.message));
  await setMeta(CURSOR_KEY, null); // yeni hesap → her şeyi baştan çek
  void syncNow();
}

export async function signUp(email: string, password: string) {
  const c = getClient();
  if (!c) throw new Error('Önce Supabase adresini ve anahtarını gir.');
  const { data, error } = await c.auth.signUp({ email, password });
  if (error) throw new Error(trAuthError(error.message));
  if (!data.session) return 'confirm-email' as const;
  void syncNow();
  return 'ok' as const;
}

export async function signOut() {
  await getClient()?.auth.signOut();
  setStatus({ state: 'signed-out', email: undefined });
}

function trAuthError(m: string) {
  if (/invalid login/i.test(m)) return 'E-posta veya şifre hatalı.';
  if (/email not confirmed/i.test(m)) return 'E-posta henüz onaylanmamış. Gelen kutundaki onay bağlantısına tıkla.';
  if (/already registered/i.test(m)) return 'Bu e-posta zaten kayıtlı, "Giriş yap"ı kullan.';
  if (/password should be/i.test(m)) return 'Şifre en az 6 karakter olmalı.';
  return m;
}

// ---------- Senkron ----------
let running: Promise<void> | null = null;
let again = false;

export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await syncOnce();
      } while (again);
    } finally {
      running = null;
    }
  })();
  return running;
}

type Row = { id: string; user_id: string; kind: 'question' | 'subject'; data: any; updated_at: number; deleted: boolean; synced_at: string };

function strip<T extends { dirty: 0 | 1 }>(x: T) {
  const { dirty, ...rest } = x;
  void dirty;
  return rest;
}

async function syncOnce() {
  const c = getClient();
  if (!c) return setStatus({ state: 'off' });
  const s = await session();
  if (!s) return setStatus({ state: 'signed-out', email: undefined });
  setStatus({ email: s.user.email });
  if (!navigator.onLine) return setStatus({ state: 'offline' });
  const userId = s.user.id;
  setStatus({ state: 'syncing', error: undefined });

  try {
    // 1) Fotoğrafları yükle (kayıt, fotoğrafı olmadan diğer cihaza ulaşmasın diye önce)
    const pendingImgs = await db.images.where('uploaded').equals(0).toArray();
    for (const img of pendingImgs) {
      const { error } = await c.storage
        .from(BUCKET)
        .upload(`${userId}/${img.id}`, img.blob, { upsert: true, contentType: img.blob.type || 'image/jpeg' });
      if (error) throw error;
      const marked = await db.images.update(img.id, { uploaded: 1 });
      // Yüklenirken cihazdan silindiyse (soru silindi / fotoğraf değişti) buluttan da kaldır
      if (!marked) await c.storage.from(BUCKET).remove([`${userId}/${img.id}`]);
    }

    // 2) Değişen kayıtları it
    const dirtyQ = await db.questions.where('dirty').equals(1).toArray();
    const dirtyS = await db.subjects.where('dirty').equals(1).toArray();
    const rows = [
      ...dirtyS.map((x) => ({ id: x.id, user_id: userId, kind: 'subject' as const, data: strip(x), updated_at: x.updatedAt, deleted: !!x.deleted })),
      ...dirtyQ.map((x) => ({ id: x.id, user_id: userId, kind: 'question' as const, data: strip(x), updated_at: x.updatedAt, deleted: !!x.deleted })),
    ];
    for (let i = 0; i < rows.length; i += 200) {
      const { error } = await c.from('items').upsert(rows.slice(i, i + 200), { onConflict: 'user_id,id' });
      if (error) throw error;
    }
    // Gönderildikten sonra değişmediyse "temiz" işaretle
    await db.transaction('rw', db.questions, db.subjects, async () => {
      for (const x of dirtyQ) {
        const cur = await db.questions.get(x.id);
        if (cur && cur.updatedAt === x.updatedAt) await db.questions.update(x.id, { dirty: 0 });
      }
      for (const x of dirtyS) {
        const cur = await db.subjects.get(x.id);
        if (cur && cur.updatedAt === x.updatedAt) await db.subjects.update(x.id, { dirty: 0 });
      }
    });
    // Silinen sorulara ve değiştirilen çözüm fotoğraflarına ait eski fotoğrafları buluttan kaldır
    const trash = await getMeta<string[]>(IMAGE_TRASH_KEY, []);
    for (let i = 0; i < trash.length; i += 100) {
      const part = trash.slice(i, i + 100);
      const { error } = await c.storage.from(BUCKET).remove(part.map((id) => `${userId}/${id}`));
      if (error) throw error;
    }
    if (trash.length) {
      // Bu sırada kuyruğa eklenenler kalsın
      await db.transaction('rw', db.meta, async () => {
        const done = new Set(trash);
        const cur = await getMeta<string[]>(IMAGE_TRASH_KEY, []);
        await setMeta(IMAGE_TRASH_KEY, cur.filter((id) => !done.has(id)));
      });
    }

    // 3) Diğer cihazın değişikliklerini çek
    const cursor = await getMeta<string | null>(CURSOR_KEY, null);
    let since = cursor ? new Date(new Date(cursor).getTime() - OVERLAP_MS).toISOString() : '1970-01-01T00:00:00Z';
    let newest = cursor;
    for (;;) {
      const { data, error } = await c
        .from('items')
        .select('*')
        .gt('synced_at', since)
        .order('synced_at', { ascending: true })
        .limit(500);
      if (error) throw error;
      const list = (data ?? []) as Row[];
      await merge(list);
      if (list.length) {
        newest = list[list.length - 1].synced_at;
        since = newest;
      }
      if (list.length < 500) break;
    }
    if (newest) await setMeta(CURSOR_KEY, newest);

    setStatus({ state: 'idle', lastSyncAt: Date.now() });
    void prefetchImages(c, userId);
  } catch (e: any) {
    const msg = String(e?.message ?? e);
    setStatus({
      state: 'error',
      error: /fetch|network|Failed/i.test(msg)
        ? 'Sunucuya ulaşılamadı. Supabase projen duraklatılmış olabilir (1 hafta kullanılmayınca olur): supabase.com panelinden "Restore" de.'
        : /relation .*items|does not exist/i.test(msg)
          ? 'Veritabanı tablosu yok. schema.sql dosyasını Supabase SQL Editor\'de çalıştır.'
          : msg,
    });
  }
}

async function merge(rows: Row[]) {
  if (!rows.length) return;
  await db.transaction('rw', db.questions, db.subjects, db.images, db.meta, async () => {
    for (const r of rows) {
      const table = r.kind === 'question' ? db.questions : db.subjects;
      const local = (await (table as any).get(r.id)) as Question | Subject | undefined;
      const remoteNewer = !local || r.updated_at > local.updatedAt || (!local.dirty && r.updated_at >= local.updatedAt);
      if (!remoteNewer) continue;
      await (table as any).put({ ...r.data, deleted: r.deleted ? 1 : 0, dirty: 0 });
      if (r.kind !== 'question') continue;
      // Diğer cihazda silinen sorunun ya da değiştirilen çözüm fotoğrafının eskisini bu cihazdan da kaldır
      const q = r.data as Question;
      const keep = r.deleted ? [] : [q.imageId, q.solutionImageId];
      const old = local as Question | undefined;
      const stale = old ? [old.imageId, old.solutionImageId].filter((id) => id && !keep.includes(id)) : [];
      if (r.deleted) stale.push(q.imageId, q.solutionImageId);
      // Cihazda olmayanları diğer cihaz zaten buluttan siliyor
      await discardImages(stale, false);
    }
  });
}

/** Diğer cihazdan gelen soruların fotoğraflarını arka planda indirir (internetsiz de görünsün diye). */
async function prefetchImages(c: SupabaseClient, userId: string) {
  const qs = await db.questions.where('deleted').equals(0).toArray();
  const ids = qs.flatMap((q) => [q.imageId, q.solutionImageId].filter(Boolean) as string[]);
  const have = new Set(await db.images.where('id').anyOf(ids).primaryKeys());
  const missing = ids.filter((id) => !have.has(id));
  const worker = async () => {
    while (missing.length) {
      const id = missing.shift()!;
      await downloadImage(c, userId, id).catch(() => {});
    }
  };
  await Promise.all([worker(), worker(), worker()]);
}

async function downloadImage(c: SupabaseClient, userId: string, id: string) {
  const { data, error } = await c.storage.from(BUCKET).download(`${userId}/${id}`);
  if (error || !data) throw error ?? new Error('indirilemedi');
  await db.images.put({ id, blob: data, uploaded: 1 });
  return data;
}

/** Cihazda olmayan bir fotoğrafı buluttan getirir. */
export async function fetchMissingImage(id: string): Promise<Blob | null> {
  const c = getClient();
  const s = await session();
  if (!c || !s || !navigator.onLine) return null;
  return downloadImage(c, s.user.id, id).catch(() => null);
}

/** Bulutta kullanılan fotoğraf alanı (bayt). Ücretsiz plan sınırı 1 GB. */
export async function storageUsage(): Promise<{ bytes: number; files: number } | null> {
  const c = getClient();
  const s = await session();
  if (!c || !s) return null;
  let bytes = 0;
  let files = 0;
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await c.storage.from(BUCKET).list(s.user.id, { limit: 1000, offset });
    if (error) throw error;
    for (const f of data ?? []) {
      bytes += (f.metadata as any)?.size ?? 0;
      files++;
    }
    if (!data || data.length < 1000) break;
  }
  return { bytes, files };
}

// ---------- Otomatik tetikleme ----------
let started = false;
export function startAutoSync() {
  if (started) return;
  started = true;
  let t: number | undefined;
  const soon = (ms = 4000) => {
    clearTimeout(t);
    t = window.setTimeout(() => void syncNow(), ms);
  };
  onLocalChange(() => soon());
  window.addEventListener('online', () => soon(500));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') soon(500);
  });
  setInterval(() => document.visibilityState === 'visible' && void syncNow(), 5 * 60 * 1000);
  soon(800);
}
