# Makonu – Soru Defteri

Yapamadığın soruların fotoğrafını çek, ders/konuya göre düzenle, aralıklı tekrarla çalış, PDF yap ve yapay zekâya çözdür.
Telefona ve tablete **uygulama gibi yüklenen** bir PWA'dır. Mağaza yok, ücret yok.

## Özellikler
- Kamera / galeri / **Paylaş menüsü** ile soru ekleme (ekran görüntüsü → Paylaş → Makonu), kırpma ve döndürme
- Ders, konu, kaynak, etiket, zorluk, not; arama ve filtreler
- Aralıklı tekrar (1 → 3 → 7 → 14 → 30 gün), serbest çalışma, cevabı geri alma
- Ana sayfada 7 günlük tekrar şeridi, ders ilerlemesi, en çok takıldığın konular ve hata nedenlerin
- PDF çıktısı (sayfada 1–3 soru, çözümler sonda ya da altında)
- **Yapay zekâya sor:** soruyu hazır istemle Claude / ChatGPT / Gemini uygulamasına paylaşır, sen sadece “Gönder”e basarsın
- **Uygulamada çöz:** Gemini ücretsiz API ile çözüm, soruya kaydedilir
- Telefon ↔ tablet senkronu (Supabase ücretsiz)
- ZIP yedek / geri yükleme, internetsiz çalışma

## Makoç üzerinden video çözüm bulma

1. Makoç'taki görevden fotoğrafla veya kitaplıktan aktardığın soruyu **Tekrar** ekranında aç.
2. **Kaynak ve video çözüm** paneline dokun. Mevcutsa ünite, konu, test, sayfa, soru numarası ve testteki toplam soru sayısı burada görünür. Eksik bilgileri soru ayrıntılarından tamamlayabilirsin.
3. Bu cihazdaki Makoç kitaplığında eşleşen kitap yüklüyse **Karekod bul** ile testin ilk, son ve ilgili soru sayfalarını tara. Tarama [jsQR](https://github.com/cozmo/jsQR) ile cihazda yapılır.
4. Bağlantıyı kontrol et ve **Bu soruya kaydet** seçeneğini kullan. Yayınevinin karekodu tüm testin çözümünü açabilir. Dilersen **YouTube’da ara** seçeneğini kullan veya kendi video adresini ekle.

### Orijinal AYT Fizik 2027

Makoç, bu kitaptan kırptığı sorularda tanıdığı pembe cevap dairesini normal şık harfiyle değiştirir. Tek işaret bulduğunda mevcut bir cevap yoksa **Doğru** alanını doldurur. Aktarımı onaylamadan önce kırpmayı ve şıkkı kontrol edebilirsin.

Eski aktarımlarda Makonu aynı düzeltmeyi fotoğrafı gösterirken ve PDF oluştururken uygular. Orijinal dosya korunur. Farklı baskı, kısmen kesilmiş daire veya elle eklenen fotoğraflarda otomatik tanıma çalışmayabilir.

## Maliyet: 0 TL
| Hizmet | Neden ücretsiz |
|---|---|
| GitHub Pages (barındırma) | Herkese açık depolarda ücretsiz |
| Supabase (senkron) | Ücretsiz plan: 1 GB fotoğraf alanı (~8.000 soru), kart istemez |
| Gemini API | Ücretsiz katman; **faturalandırmayı açmazsan** ücret çıkmaz, kota dolunca sadece uyarı verir |
| Claude / ChatGPT / Gemini uygulamaları | “Yapay zekâya sor” telefonundaki normal uygulamaları kullanır, API gerekmez |

---

## 1) Uygulamanın adresi
**<https://yigityusah.github.io/makonu/>**

GitHub Pages ile ücretsiz yayınlanır. `main` dalına her gönderimde `.github/workflows/deploy.yml`
uygulamayı derleyip yayına alır (1–2 dk). Telefondaki uygulama yeni sürümü kendisi yükler.

## 2) Telefona ve tablete yükle
1. Android'de **Chrome** ile adresi aç.
2. ⋮ menü → **Uygulamayı yükle** (veya “Ana ekrana ekle”).
3. Artık ekran görüntüsü aldıktan sonra **Paylaş → Makonu** görünür.

## 3) Telefon ↔ tablet senkronu (Supabase)
1. <https://supabase.com/dashboard> → ücretsiz hesap → **New project** (bölge: Frankfurt).
2. **SQL Editor** → `supabase/schema.sql` dosyasının tamamını yapıştır → **Run**.
3. **Authentication → Sign In / Providers → Email** → “Confirm email”i kapat.
4. **Project Settings → API Keys**: *Project URL* ve *publishable* (eski: *anon public*) anahtarı kopyala.
   Dikkat: `secret` / `service_role` anahtarını **asla** uygulamaya girme.
5. Uygulamada **Ayarlar → Senkron**: adres + anahtarı yapıştır → e-posta/şifre ile **Kayıt ol**.
6. Tablette aynı adres + anahtarı gir → aynı e-posta/şifreyle **Giriş yap**.

> Supabase ücretsiz projesi **1 hafta hiç kullanılmazsa** duraklar. Panelden “Restore” ile ücretsiz geri açılır; telefondaki veriler etkilenmez.

## 4) Gemini ücretsiz API (isteğe bağlı)
1. <https://aistudio.google.com/apikey> → **Create API key**.
2. Uygulamada **Ayarlar → Uygulamada çözüm** → anahtarı yapıştır → **Anahtarı test et**.
3. Google Cloud'da **Billing/faturalandırma açma.**

Kota dolarsa ya da anahtar yoksa: soru ekranındaki **Yapay zekâya sor** her zaman çalışır.

## Geliştirme
Makonu düz HTML'dir: derleme, Node.js ya da TypeScript gerekmez. Uygulamanın tamamı (görünüm + kod) `index.html` dosyasındadır.

Yerelde denemek için klasörde bir web sunucusu aç (service worker `file://` ile çalışmaz):
```
python3 -m http.server 4173     # http://localhost:4173
```
`main` dalına gönderilen her değişiklik 1–2 dakikada yayına çıkar. Telefondaki uygulama açılışta yeni sürümü kendisi alır.

### Dosya yapısı
- `index.html` – uygulamanın tamamı: ekranlar, görünüm, veritabanı, senkron, PDF, yapay zekâ
- `sw.js` – service worker (internetsiz çalışma + Paylaş menüsü). `vendor/` ya da `fonts/` değişirse içindeki `VERSION`'ı artır.
- `manifest.webmanifest` – ana ekrana yükleme bilgileri
- `vendor/` – hazır kütüphaneler: Dexie (veritabanı), Cropper.js (kırpma), jsPDF, JSZip, Supabase
- `fonts/` – Space Mono ve IBM Plex Sans (Türkçe karakterli)
- `supabase/schema.sql` – senkron için veritabanı kurulumu
