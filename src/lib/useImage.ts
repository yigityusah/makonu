import { useEffect, useState } from 'react';
import { db } from '../db/local';
import { fetchMissingImage } from '../db/sync';

/** Fotoğrafı cihazdan (yoksa buluttan) getirir. */
export async function getImageBlob(id: string | undefined): Promise<Blob | null> {
  if (!id) return null;
  const local = await db.images.get(id);
  if (local) return local.blob;
  return fetchMissingImage(id);
}

/** Fotoğraf için geçici bir URL döndürür; bileşen kapanınca serbest bırakılır. */
export function useImageUrl(id: string | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let alive = true;
    let made: string | null = null;
    setUrl(null);
    setMissing(false);
    getImageBlob(id).then((b) => {
      if (!alive) return;
      if (!b) return setMissing(!!id);
      made = URL.createObjectURL(b);
      setUrl(made);
    });
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [id]);
  return { url, missing };
}
