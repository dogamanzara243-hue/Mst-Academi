# Msb-Academi — başlangıç projesi

Bu paket, konuşma dosyalarında belirlenen Supabase proje URL/Publishable Key ve mevcut tablo adlarıyla uyumlu bir GitHub Pages başlangıç sürümüdür.

## Dosya yapısı

- `index.html`
- `css/styles.css`
- `js/1-config.js` — Supabase bağlantısı ve ortak yardımcılar
- `js/2-auth-profile.js` — izin listesi girişi, profil, başvuru
- `js/3-catalog-classroom.js` — katalog, kurs detayları, derslik, günlük ders limiti
- `js/4-quiz-certificate.js` — sınav, belge üretimi, belge doğrulama
- `js/5-admin-core.js` — yönetici, eğitim/ders/soru/izin listesi yönetimi
- `js/6-admin-reports.js` — katılım raporu ve yazdır/PDF
- `js/7-app.js` — olaylar ve başlangıç

## Yayınlama

1. GitHub'da `Msb-Academi` veya var olan depon `Ms-school` içine bu klasörün içeriğini yükle.
2. GitHub → Settings → Pages → Deploy from a branch → `main` → `/ (root)` seç.
3. Site adresin repo adına göre `https://KULLANICI.github.io/REPO/` biçimindedir.
4. İlk yüklemeden sonra tarayıcıda sayfayı yenile. Kod sürümü değiştiğinde `index.html` içindeki `?v=1.0.0` değerlerini artır.

## Supabase uyumluluğu

`js/1-config.js` içinde mevcut projeden alınan:
- URL: `https://ihcsdndxmxafafdqkpap.supabase.co`
- Publishable key: `sb_publishable_...`

Publishable/anon anahtar tarayıcıda kullanılmak üzere tasarlanmıştır. `service_role` veya başka gizli anahtarları asla istemci koduna koyma.

Bu sürüm, kaynak sohbetlerdeki `categories`, `courses`, `lessons`, `quiz_questions`, `allowed_students`, `user_progress`, `certificates`, `support_messages` tablolarını hedefler. `certificates` tablosu ve ek sütunlar mevcut veritabanında yoksa ilgili SQL migration'ı çalıştırmadan belge ve bazı rapor özellikleri çalışmaz.

## ÖNEMLİ GÜVENLİK SINIRI — canlı kullanımdan önce zorunlu

Kaynak sohbetlerde daha önce önerilen `USING (true) WITH CHECK (true)` şeklindeki genel RLS politikaları tüm anonim ziyaretçilere tablo yazma/silme yetkisi verebilir. Bu ayar güvenli değildir. Mevcut veritabanında böyle politikalar varsa, bu paketi canlı kişisel/kurumsal veriyle kullanmadan önce kaldırıp Supabase Auth tabanlı, rol ve satır bazlı RLS politikaları kurmalısın.

Yönetici ekranı Supabase Auth ile giriş yapar ve kullanıcı JWT `app_metadata.role = "admin"` ise erişim açar. Yönetici rolü istemciden düzenlenmemeli; yalnızca güvenilir sunucu/SQL yönetici işlemiyle atanmalıdır. Örnek olarak SQL Editor'da `auth.users` kaydının `raw_app_meta_data` alanına admin rolü tanımlanabilir; bu işlemden sonra tekrar giriş yapılmalıdır.

Katılımcı girişi bu ilk uyumluluk sürümünde eski `allowed_students` sicil/ad-soyad kontrolünü korur. Bu, gerçek kimlik doğrulama değildir: sicil ve ad-soyad tek başına güvenli oturum sağlamaz. Gerçek kullanımda Supabase Auth (OTP/e-posta veya kurumun doğruladığı kimlik akışı) ile kullanıcı kimliğini doğrulayıp `user_progress` ve `certificates` kayıtlarını `auth.uid()` ile ilişkilendirmek gerekir.

## Bilinen sınırlamalar / sonraki tamamlanacak işler

- Sınav doğru cevaplarının istemciye gönderilmesi güvenli değildir. Canlı sınavda cevap anahtarı Edge Function veya güvenli Postgres RPC içinde kontrol edilmelidir.
- Günlük ders limiti bu ön yüz sürümünde uygulanır; kullanıcı tarayıcı verisini değiştirebilir. Canlıda limit kontrolü atomik bir Postgres RPC/Edge Function içinde yapılmalıdır.
- PDF çizelgesi tarayıcının yazdırma penceresini kullanır; Yazdır → PDF olarak kaydet seçilebilir.
- Telegram bot token'ı frontend'e konulmamalıdır. Bildirim için Supabase Edge Function Secrets kullanılmalıdır.
- Video URL alanı YouTube bağlantılarını gömer; diğer URL'ler yeni sekmede açılabilir.
- Bu paket kaynak şemayla uyumluluk amaçlı bir MVP'dir; güvenlik migrasyonu ve gerçek kullanıcı kimlik doğrulaması yapılmadan hassas katılımcı verileriyle yayına alınmamalıdır.

## Test sırası

1. Supabase bağlantı durumunu kontrol et.
2. `courses` tablosunda en az bir eğitim olduğundan emin ol.
3. `allowed_students` tablosuna test katılımcısı ekle.
4. Katılımcı girişi, eğitim listeleme ve ders ilerlemesini test et.
5. Yönetici Auth hesabı ve `app_metadata.role=admin` atamasını yap.
6. Yönetim panelinden eğitim/ders/soru ekle.
7. Sınav ve belge doğrulama akışını, ardından yazdır/PDF raporunu dene.
