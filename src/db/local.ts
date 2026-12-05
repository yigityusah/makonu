import Dexie, { type Table } from 'dexie';
import { firstReviewAt } from '../lib/leitner';

export type Status = 'open' | 'solved';

export interface Question {
  id: string;
  subjectId: string;
  topic: string;
  source: string;
  tags: string[];
  note: string;
  difficulty: 1 | 2 | 3;
  status: Status;
  /** Leitner kutusu: 0 = yeni */
  box: number;
  /** Bir sonraki tekrar zamanı (ms) */
  nextReviewAt: number;
  lastReviewedAt?: number;
  reviewCount: number;
  wrongCount: number;
  imageId: string;
  solutionImageId?: string;
  solutionNote: string;
  aiSolution?: string;
  aiModel?: string;
  createdAt: number;
  updatedAt: number;
  deleted: 0 | 1;
  /** Buluta gönderilmemiş değişiklik var mı */
  dirty: 0 | 1;
}

export interface Subject {
  id: string;
  name: string;
  color: string;
  sort: number;
  updatedAt: number;
  deleted: 0 | 1;
  dirty: 0 | 1;
}

export interface StoredImage {
  id: string;
  blob: Blob;
  /** Buluta yüklendi mi */
  uploaded: 0 | 1;
}

export interface Meta {
  key: string;
  value: unknown;
}

class AppDB extends Dexie {
  questions!: Table<Question, string>;
  subjects!: Table<Subject, string>;
  images!: Table<StoredImage, string>;
  meta!: Table<Meta, string>;

  constructor() {
    super('baykus');
    this.version(1).stores({
      questions: 'id, subjectId, status, nextReviewAt, createdAt, updatedAt, deleted, dirty',
      subjects: 'id, sort, deleted, dirty',
      images: 'id, uploaded',
      meta: 'key',
    });
  }
}

export const db = new AppDB();

export const uid = () => crypto.randomUUID();

const DEFAULT_SUBJECTS: [string, string][] = [
  ['Matematik', '#4f46e5'],
  ['Geometri', '#0891b2'],
  ['Fizik', '#dc2626'],
  ['Kimya', '#16a34a'],
  ['Biyoloji', '#65a30d'],
  ['Türkçe', '#d97706'],
  ['Tarih', '#9333ea'],
  ['Coğrafya', '#0d9488'],
  ['Felsefe', '#db2777'],
  ['İngilizce', '#2563eb'],
];

/** İlk açılışta varsayılan dersleri ekler. */
export async function ensureDefaults() {
  const count = await db.subjects.count();
  if (count > 0) return;
  await db.subjects.bulkAdd(
    DEFAULT_SUBJECTS.map(([name, color], i) => ({
      // Sabit id: iki cihazda da aynı varsayılan ders oluşsun, senkronda kopya olmasın
      id: 'default-' + name.toLocaleLowerCase('tr').replace(/[^a-zçğıöşü]/g, ''),
      name,
      color,
      sort: i,
      updatedAt: 0,
      deleted: 0,
      dirty: 0,
    })),
  );
}

// ---- Değişiklik bildirimi (senkron tetiklemek için) ----
type Listener = () => void;
const listeners = new Set<Listener>();
export function onLocalChange(fn: Listener) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function notify() {
  listeners.forEach((l) => l());
}

export async function addQuestion(
  data: Pick<Question, 'subjectId' | 'topic' | 'source' | 'tags' | 'note' | 'difficulty'>,
  image: Blob,
): Promise<string> {
  const id = uid();
  const imageId = uid();
  const now = Date.now();
  await db.transaction('rw', db.questions, db.images, async () => {
    await db.images.add({ id: imageId, blob: image, uploaded: 0 });
    await db.questions.add({
      ...data,
      id,
      status: 'open',
      box: 0,
      nextReviewAt: firstReviewAt(now),
      reviewCount: 0,
      wrongCount: 0,
      imageId,
      solutionNote: '',
      createdAt: now,
      updatedAt: now,
      deleted: 0,
      dirty: 1,
    });
  });
  notify();
  return id;
}

export async function updateQuestion(id: string, changes: Partial<Question>) {
  await db.questions.update(id, { ...changes, updatedAt: Date.now(), dirty: 1 });
  notify();
}

export async function setSolutionImage(id: string, image: Blob | null) {
  const q = await db.questions.get(id);
  if (!q) return;
  let solutionImageId: string | undefined;
  if (image) {
    solutionImageId = uid();
    await db.images.add({ id: solutionImageId, blob: image, uploaded: 0 });
  }
  await updateQuestion(id, { solutionImageId });
}

export async function deleteQuestion(id: string) {
  await updateQuestion(id, { deleted: 1 });
}

export async function saveSubject(s: Partial<Subject> & { name: string }) {
  const now = Date.now();
  if (s.id) {
    await db.subjects.update(s.id, { ...s, updatedAt: now, dirty: 1 });
  } else {
    const max = await db.subjects.orderBy('sort').last();
    await db.subjects.add({
      id: uid(),
      name: s.name,
      color: s.color ?? '#64748b',
      sort: (max?.sort ?? 0) + 1,
      updatedAt: now,
      deleted: 0,
      dirty: 1,
    });
  }
  notify();
}

export async function deleteSubject(id: string) {
  await db.subjects.update(id, { deleted: 1, updatedAt: Date.now(), dirty: 1 });
  notify();
}

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const m = await db.meta.get(key);
  return (m?.value as T) ?? fallback;
}
export async function setMeta(key: string, value: unknown) {
  await db.meta.put({ key, value });
}

export { notify as notifyLocalChange };
