# 🦉 Baykuş – Soru Defteri

Yapamadığın soruların fotoğrafını çek, ders/konuya göre düzenle, aralıklı tekrarla çalış, PDF yap ve yapay zekâya çözdür.
Telefona ve tablete **uygulama gibi yüklenen** bir PWA'dır. Mağaza yok, ücret yok.

## Özellikler
- 📷 Kamera / galeri / **Paylaş menüsü** ile soru ekleme (ekran görüntüsü → Paylaş → Baykuş), kırpma ve döndürme
- 📚 Ders, konu, kaynak, etiket, zorluk, not; arama ve filtreler
- 🔁 Aralıklı tekrar (1 → 3 → 7 → 14 → 30 gün)
- 🖨️ PDF çıktısı (sayfada 1–3 soru, çözümler sonda ya da altında)
- 🤖 **Yapay zekâya sor:** soruyu hazır istemle Claude / ChatGPT / Gemini uygulamasına paylaşır, sen sadece “Gönder”e basarsın
- ✨ **Uygulamada çöz:** Gemini ücretsiz API ile çözüm, soruya kaydedilir
- ☁️ Telefon ↔ tablet senkronu (Supabase ücretsiz)
- 💾 ZIP yedek / geri yükleme, internetsiz çalışma

## Maliyet: 0 TL
| Hizmet | Neden ücretsiz |
|---|---|
| Cloudflare Pages (barındırma) | Ücretsiz plan, kart istemez |
| Supabase (senkron) | Ücretsiz plan: 1 GB fotoğraf alanı (~8.000 soru), kart istemez |
| Gemini API | Ücretsiz katman; **faturalandırmayı açmazsan** ücret çıkmaz, kota dolunca sadece uyarı verir |
| Claude / ChatGPT / Gemini uygulamaları | “Yapay zekâya sor” telefonundaki normal uygulamaları kullanır, API gerekmez |

---

## 1) Uygulamayı internete koy (bir kez, ~5 dk)
Paylaş menüsü ve “ana ekrana yükle” için uygulamanın **https** adresinde olması gerekir.

1. Bilgisayarda bu klasörde `npm install` ve ardından `npm run build` çalıştır → `dist` klasörü oluşur.
2. <https://dash.cloudflare.com> → ücretsiz hesap aç (kart girme).
3. **Workers & Pages → Create → Pages → Upload assets** (doğrudan yükleme).
4. Proje adı ver (ör. `baykus-ders`), **`dist` klasörünü sürükle-bırak** → Deploy.
5. Sana `https://baykus-ders.pages.dev` gibi bir adres verir.

> Alternatif: <https://app.netlify.com/drop> sayfasına `dist` klasörünü sürükle (ücretsiz hesapla kalıcı olur).

**Güncelleme:** kodu değiştirince `npm run build` → Cloudflare'de projeye girip **Create new deployment** → yeni `dist`'i yükle. Telefondaki uygulama kendini otomatik günceller.

## 2) Telefona ve tablete yükle
1. Android'de **Chrome** ile adresi aç.
2. ⋮ menü → **Uygulamayı yükle** (veya “Ana ekrana ekle”).
3. Artık ekran görüntüsü aldıktan sonra **Paylaş → Baykuş** görünür.

## 3) Telefon ↔ tablet senkronu (Supabase)
1. <https://supabase.com/dashboard> → ücretsiz hesap → **New project** (bölge: Frankfurt).
2. **SQL Editor** → `supabase/schema.sql` dosyasının tamamını yapıştır → **Run**.
3. **Authentication → Sign In / Providers → Email** → “Confirm email”i kapat.
4. **Project Settings → API Keys**: *Project URL* ve *publishable* (eski: *anon public*) anahtarı kopyala.
   ⚠️ `secret` / `service_role` anahtarını **asla** uygulamaya girme.
5. Uygulamada **Ayarlar → Senkron**: adres + anahtarı yapıştır → e-posta/şifre ile **Kayıt ol**.
6. Tablette aynı adres + anahtarı gir → aynı e-posta/şifreyle **Giriş yap**.

> Supabase ücretsiz projesi **1 hafta hiç kullanılmazsa** duraklar. Panelden “Restore” ile ücretsiz geri açılır; telefondaki veriler etkilenmez.

## 4) Gemini ücretsiz API (isteğe bağlı)
1. <https://aistudio.google.com/apikey> → **Create API key**.
2. Uygulamada **Ayarlar → Uygulamada çözüm** → anahtarı yapıştır → **Anahtarı test et**.
3. Google Cloud'da **Billing/faturalandırma açma.**

Kota dolarsa ya da anahtar yoksa: soru ekranındaki **📤 Yapay zekâya sor** her zaman çalışır.

## Geliştirme
```
npm install
npm run dev        # geliştirme sunucusu
npm run build      # dist/ klasörünü üretir
npm run preview    # üretim sürümünü yerelde dene (http://localhost:4173)
```

### Dosya yapısı
- `src/pages/` – ekranlar (Ana sayfa, Ekle, Sorular, Soru detay, Tekrar, PDF, Ayarlar)
- `src/db/local.ts` – cihazdaki veritabanı (IndexedDB / Dexie)
- `src/db/sync.ts` – Supabase senkronu
- `src/lib/leitner.ts` – aralıklı tekrar
- `src/lib/pdf.ts` – PDF oluşturma
- `src/lib/shareToAi.ts` – yapay zekâ uygulamalarına paylaşım + istem
- `src/lib/ai.ts` – Gemini API
- `src/sw.ts` – service worker (internetsiz çalışma + Paylaş menüsü)
- `supabase/schema.sql` – veritabanı kurulumu
