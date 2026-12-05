/** Cihaza özel ayarlar (localStorage). API anahtarları sadece bu cihazda kalır, buluta gönderilmez. */
import { useSyncExternalStore } from 'react';

export interface PromptTemplate {
  id: string;
  name: string;
  text: string;
}

export interface Settings {
  geminiKey: string;
  geminiModel: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  prompts: PromptTemplate[];
  defaultPromptId: string;
  /** Paylaşmadan önce istemi panoya da kopyala */
  copyPromptOnShare: boolean;
}

export const DEFAULT_PROMPTS: PromptTemplate[] = [
  {
    id: 'coz',
    name: 'Adım adım çöz',
    text:
      'Ekteki görseldeki {ders}{konu_tire} sorusunu çözmeni istiyorum.\n' +
      '- Soruyu adım adım, bir lise öğrencisine anlatır gibi Türkçe çöz.\n' +
      '- Kullandığın formülü/kuralı açıkça yaz.\n' +
      '- Bu soruda öğrencilerin sık yaptığı hatayı belirt.\n' +
      '- En sonda doğru cevabı (şıkkı) net şekilde yaz.' +
      '{not_satiri}',
  },
  {
    id: 'ipucu',
    name: 'Sadece ipucu ver',
    text:
      'Ekteki {ders}{konu_tire} sorusunu kendim çözmek istiyorum. Çözümü SÖYLEME.\n' +
      'Bana sadece ilk adımı bulmamı sağlayacak 1-2 ipucu ver; ben denedikten sonra devam edelim.' +
      '{not_satiri}',
  },
  {
    id: 'benzer',
    name: 'Çöz + benzer soru üret',
    text:
      'Ekteki {ders}{konu_tire} sorusunu adım adım Türkçe çöz ve doğru cevabı yaz.\n' +
      'Ardından aynı konuyu ölçen, zorluk seviyesi benzer 2 yeni soru yaz (cevaplarını en sona, ayrı olarak ekle).' +
      '{not_satiri}',
  },
];

const DEFAULTS: Settings = {
  geminiKey: '',
  geminiModel: 'gemini-flash-latest',
  supabaseUrl: '',
  supabaseAnonKey: '',
  prompts: DEFAULT_PROMPTS,
  defaultPromptId: 'coz',
  copyPromptOnShare: true,
};

const KEY = 'baykus-settings';
let cache: Settings = load();
const listeners = new Set<() => void>();

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : { ...DEFAULTS };
  } catch {
    return { ...DEFAULTS };
  }
}

export function getSettings() {
  return cache;
}

export function updateSettings(patch: Partial<Settings>) {
  cache = { ...cache, ...patch };
  localStorage.setItem(KEY, JSON.stringify(cache));
  listeners.forEach((l) => l());
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => cache,
  );
}
