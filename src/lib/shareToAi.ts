import type { Question } from '../db/local';
import { extFor } from './image';
import type { PromptTemplate } from './settings';

/** Şablondaki {ders}, {konu}, {kaynak}, {not} vb. alanları doldurur. */
export function buildPrompt(tpl: PromptTemplate, q: Question, subjectName: string) {
  const konu = q.topic.trim();
  const not = q.note.trim();
  return tpl.text
    .replaceAll('{ders}', subjectName || 'aşağıdaki')
    .replaceAll('{konu_tire}', konu ? ` – ${konu}` : '')
    .replaceAll('{konu}', konu)
    .replaceAll('{kaynak}', q.source.trim())
    .replaceAll('{not_satiri}', not ? `\n\nNotum: ${not}` : '')
    .replaceAll('{not}', not);
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export type ShareResult = 'shared' | 'cancelled' | 'downloaded';

/**
 * Soruyu görsel + istem olarak Android paylaş menüsüne gönderir
 * (Claude / ChatGPT / Gemini uygulamaları listede çıkar).
 * Bazı uygulamalar görselle gelen metni almıyor; o yüzden istem önce panoya kopyalanır.
 */
export async function shareQuestionToAi(
  image: Blob,
  prompt: string,
  copyFirst: boolean,
): Promise<ShareResult> {
  if (copyFirst) await copyText(prompt);
  const file = new File([image], `soru.${extFor(image)}`, { type: image.type || 'image/jpeg' });
  const data: ShareData = { files: [file], text: prompt };
  if (navigator.canShare?.(data)) {
    try {
      await navigator.share(data);
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
      throw e;
    }
  }
  // Bilgisayar gibi paylaşım desteklemeyen yerlerde: görseli indir, istem panoda.
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return 'downloaded';
}
