/** Tüm veriyi tek bir ZIP dosyasına yedekler / geri yükler (buluttan bağımsız güvence). */
import JSZip from 'jszip';
import { db, discardImages, notifyLocalChange, type Question, type Subject } from '../db/local';

export async function exportBackup(onProgress?: (p: string) => void): Promise<Blob> {
  const zip = new JSZip();
  const questions = await db.questions.where('deleted').equals(0).toArray();
  const subjects = await db.subjects.where('deleted').equals(0).toArray();
  zip.file('data.json', JSON.stringify({ app: 'makonu', version: 1, exportedAt: new Date().toISOString(), questions, subjects }, null, 1));
  const ids = questions.flatMap((q) => [q.imageId, q.solutionImageId].filter(Boolean) as string[]);
  const folder = zip.folder('images')!;
  let i = 0;
  for (const id of ids) {
    const img = await db.images.get(id);
    if (img) folder.file(id, img.blob);
    if (++i % 20 === 0) onProgress?.(`Fotoğraflar: ${i}/${ids.length}`);
  }
  onProgress?.('Sıkıştırılıyor…');
  return zip.generateAsync({ type: 'blob', compression: 'STORE' });
}

export async function importBackup(file: Blob): Promise<{ questions: number; subjects: number }> {
  const zip = await JSZip.loadAsync(file);
  const json = await zip.file('data.json')?.async('string');
  if (!json) throw new Error('Bu dosya bir Makonu yedeği değil.');
  const data = JSON.parse(json) as { app: string; questions: Question[]; subjects: Subject[] };
  if (data.app !== 'makonu' && data.app !== 'baykus') throw new Error('Bu dosya bir Makonu yedeği değil.');

  let qn = 0;
  let sn = 0;
  for (const s of data.subjects) {
    const cur = await db.subjects.get(s.id);
    if (!cur || cur.updatedAt <= s.updatedAt) {
      await db.subjects.put({ ...s, dirty: 1 });
      sn++;
    }
  }
  for (const q of data.questions) {
    const cur = await db.questions.get(q.id);
    if (cur && cur.updatedAt > q.updatedAt) continue;
    // Zip okuma Dexie işleminin dışında yapılmalı
    const imgs: { id: string; blob: Blob }[] = [];
    for (const id of [q.imageId, q.solutionImageId]) {
      if (!id || (await db.images.get(id))) continue;
      const buf = await zip.file('images/' + id)?.async('uint8array');
      if (buf) imgs.push({ id, blob: new Blob([buf as BlobPart], { type: sniffType(buf) }) });
    }
    await db.transaction('rw', db.questions, db.images, db.meta, async () => {
      for (const img of imgs) await db.images.put({ ...img, uploaded: 0 });
      await db.questions.put({ ...q, dirty: 1 });
      // Yedekteki sürüm farklı bir çözüm fotoğrafı kullanıyorsa eskisini temizle
      if (cur) await discardImages([cur.imageId, cur.solutionImageId].filter((id) => id !== q.imageId && id !== q.solutionImageId));
    });
    qn++;
  }
  notifyLocalChange();
  return { questions: qn, subjects: sn };
}

function sniffType(b: Uint8Array) {
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50) return 'image/png';
  if (b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  return 'application/octet-stream';
}

export function downloadBlob(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

/** Dosyayı Android paylaş menüsüyle gönderir (Drive'a, WhatsApp'a vb.), olmazsa indirir. */
export async function shareOrDownload(blob: Blob, name: string, type: string) {
  const file = new File([blob], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  downloadBlob(blob, name);
}
