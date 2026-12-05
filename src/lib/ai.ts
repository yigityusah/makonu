/**
 * Gemini API ücretsiz katmanı ile soru çözümü.
 * Anahtar Google AI Studio'dan alınır; faturalandırma açılmadığı sürece ücret çıkmaz,
 * kota dolunca sadece hata döner.
 */
import { blobToBase64 } from './image';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';

export type AiErrorKind = 'no-key' | 'quota' | 'bad-key' | 'offline' | 'model' | 'other';

export class AiError extends Error {
  constructor(public kind: AiErrorKind, message: string) {
    super(message);
  }
}

const FORMAT_RULES =
  '\n\nBiçim kuralları: LaTeX KULLANMA. Matematiği düz metinle yaz (ör. x^2, √3, π, 3/4, ≤). ' +
  'Başlıklar için satır başına "## " koyabilirsin, önemli yerleri **kalın** yazabilirsin. ' +
  'En son satır "Cevap: ..." şeklinde olsun.';

function classify(status: number, body: any): AiError {
  const msg: string = body?.error?.message ?? `HTTP ${status}`;
  const st: string = body?.error?.status ?? '';
  if (status === 429 || st === 'RESOURCE_EXHAUSTED')
    return new AiError('quota', 'Gemini ücretsiz kotası şu an dolu. Biraz sonra tekrar dene ya da soruyu yapay zekâ uygulamasına paylaş.');
  if (status === 400 && /api key/i.test(msg)) return new AiError('bad-key', 'Gemini API anahtarı geçersiz. Ayarlar\'dan kontrol et.');
  if (status === 401 || status === 403) return new AiError('bad-key', 'Gemini API anahtarı reddedildi: ' + msg);
  if (status === 404) return new AiError('model', 'Model bulunamadı. Ayarlar\'dan başka bir model seç.');
  return new AiError('other', msg);
}

async function call(path: string, key: string, init?: RequestInit) {
  if (!key) throw new AiError('no-key', 'Önce Ayarlar\'dan ücretsiz Gemini API anahtarını gir.');
  if (!navigator.onLine) throw new AiError('offline', 'İnternet bağlantısı yok.');
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      ...init,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key, ...(init?.headers ?? {}) },
    });
  } catch {
    throw new AiError('offline', 'Gemini\'ye bağlanılamadı. İnterneti kontrol et.');
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw classify(res.status, body);
  return body;
}

export async function solveWithGemini(opts: { key: string; model: string; image: Blob; prompt: string }) {
  const data = await blobToBase64(opts.image);
  const body = await call(`/models/${encodeURIComponent(opts.model)}:generateContent`, opts.key, {
    method: 'POST',
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [{ inline_data: { mime_type: opts.image.type || 'image/jpeg', data } }, { text: opts.prompt + FORMAT_RULES }],
        },
      ],
      generationConfig: { temperature: 0.2 },
    }),
  });
  const parts: { text?: string }[] = body?.candidates?.[0]?.content?.parts ?? [];
  const text = parts.map((p) => p.text ?? '').join('').trim();
  if (!text) {
    const reason = body?.candidates?.[0]?.finishReason ?? body?.promptFeedback?.blockReason;
    throw new AiError('other', 'Yapay zekâ boş yanıt döndü' + (reason ? ` (${reason})` : '') + '.');
  }
  return text;
}

/** Anahtarla kullanılabilen, görsel+metin üretebilen modelleri listeler (anahtar testi için de kullanılır). */
export async function listGeminiModels(key: string): Promise<string[]> {
  const body = await call('/models?pageSize=200', key);
  return (body?.models ?? [])
    .filter((m: any) => m.supportedGenerationMethods?.includes('generateContent'))
    .map((m: any) => String(m.name).replace(/^models\//, ''))
    .filter((n: string) => /gemini/i.test(n) && !/embedding|tts|image-generation|live|audio/i.test(n));
}
