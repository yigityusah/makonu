/**
 * Aralıklı tekrar (Leitner kutuları).
 * Kutu 0 = yeni soru. "Bildim" → bir üst kutu, "Bilemedim" → kutu 0.
 * Son kutuyu da bilince soru "çözdüm" sayılır ve tekrardan çıkar.
 */
export const INTERVAL_DAYS = [1, 3, 7, 14, 30];
export const MAX_BOX = INTERVAL_DAYS.length;

const DAY = 24 * 60 * 60 * 1000;

export function startOfDay(t: number) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function endOfToday() {
  return startOfDay(Date.now()) + DAY - 1;
}

/** Yeni eklenen soru ertesi gün tekrar listesine girer. */
export function firstReviewAt(now = Date.now()) {
  return startOfDay(now) + DAY;
}

export function onKnown(box: number, now = Date.now()) {
  const nextBox = box + 1;
  if (nextBox >= MAX_BOX) {
    return { box: MAX_BOX, nextReviewAt: startOfDay(now) + 60 * DAY, solved: true };
  }
  return { box: nextBox, nextReviewAt: startOfDay(now) + INTERVAL_DAYS[nextBox] * DAY, solved: false };
}

export function onUnknown(now = Date.now()) {
  return { box: 0, nextReviewAt: startOfDay(now) + DAY };
}

export function isDue(q: { nextReviewAt: number; status: string; deleted: number }) {
  return q.deleted === 0 && q.status === 'open' && q.nextReviewAt <= endOfToday();
}

export function describeNext(t: number) {
  const days = Math.round((startOfDay(t) - startOfDay(Date.now())) / DAY);
  if (days <= 0) return 'bugün';
  if (days === 1) return 'yarın';
  return `${days} gün sonra`;
}
