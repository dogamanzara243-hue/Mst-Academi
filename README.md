# Mst-Academi

MS Akademi eğitim portalı başlangıç projesi.

## Kaynak paketi

GitHub deposuna yüklenmesi gereken başlangıç paketi, bu sohbet içinde paylaşılan **Msb-Academi-baslangic-paketi.zip** dosyasıdır. ZIP dosyasını bilgisayarda/telefonda açın ve içindeki `Msb-Academi` klasörünün içeriğini (index.html, css/, js/, supabase-schema.sql) deponun kök dizinine yükleyin. ZIP'i tek başına köke koymak GitHub Pages için yeterli değildir.

## GitHub Pages

1. Repository → Settings → Pages.
2. Build and deployment bölümünde Deploy from a branch seçin.
3. Branch: main, folder: /(root) seçip Save'e basın.
4. Yayın adresi: https://dogamanzara243-hue.github.io/Mst-Academi/

## Supabase

Tarayıcı tarafında yalnızca publishable/anon anahtar kullanılmalıdır. service_role anahtarını asla GitHub'a veya istemci koduna koymayın.

Başlangıç paketindeki Supabase ayarı `js/1-config.js` dosyasındadır. Canlı kullanım öncesi RLS, gerçek kullanıcı kimlik doğrulaması, sınav cevap kontrolü ve günlük ders limiti sunucu tarafında güvenli hale getirilmelidir. Paket, güvenlik sertleştirmesi yapılmadan hassas katılımcı verileriyle canlı kullanıma hazır değildir.
