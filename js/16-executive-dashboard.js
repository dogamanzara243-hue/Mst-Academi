/* MSB-AKADEMI | ÜST YÖNETİM GÖSTERGE PANELİ
   Mevcut tabloları salt okunur kullanır; veritabanı şemasını değiştirmez. */
async function loadExecutiveDashboard() {
  const host = document.getElementById("executive-dashboard");
  if (!host) return;
  if (!(await checkAdmin())) {
    host.innerHTML = '<p class="muted">Bu alanı görüntülemek için yönetici yetkisi gerekir.</p>';
    return;
  }
  host.innerHTML = '<p class="muted">Gösterge verileri yükleniyor…</p>';
  const requests = await Promise.all([
    sb.from("profiles").select("id"),
    sb.from("lesson_completions").select("user_id,course_id"),
    sb.from("quiz_attempts").select("user_id,course_id,passed,score"),
    sb.from("certificates").select("user_id,course_id,status"),
    sb.from("training_attendance").select("user_id,status"),
    sb.from("course_evaluations").select("overall_rating"),
    sb.from("training_resources").select("id").eq("is_published", true),
    sb.from("training_events").select("id").eq("is_published", true)
  ]);
  const labels = ["Personel profilleri","Ders tamamlamaları","Sınav kayıtları","Belgeler","Devam kayıtları","Eğitim değerlendirmeleri","Yayınlanmış kaynaklar","Yayınlanmış takvim etkinlikleri"];
  const failed = requests.map((r,i)=>r.error ? labels[i]+": "+r.error.message : null).filter(Boolean);
  const data = requests.map(r=>r.data || []);
  const [profiles, completions, attempts, certificates, attendance, evaluations, resources, events] = data;
  const unique = rows => new Set(rows.map(x=>x.user_id).filter(Boolean)).size;
  const passed = attempts.filter(x=>x.passed).length;
  const validCertificates = certificates.filter(x=>x.status==="valid").length;
  const present = attendance.filter(x=>x.status==="present").length;
  const marked = attendance.filter(x=>["present","absent","excused"].includes(x.status)).length;
  const ratings = evaluations.map(x=>Number(x.overall_rating)).filter(x=>Number.isFinite(x)&&x>0);
  const averageRating = ratings.length ? (ratings.reduce((a,b)=>a+b,0)/ratings.length).toFixed(1) : "—";
  const activePeople = unique([...completions,...attempts,...certificates,...attendance]);
  const activeCourses = new Set([...completions,...attempts,...certificates].map(x=>x.course_id).filter(Boolean)).size;
  const metrics = [
    ["Toplam personel profili",profiles.length,"Sistemdeki profil kayıtları"],
    ["Eğitim faaliyeti olan personel",activePeople,"Ders, sınav, belge veya devam kaydı bulunan"],
    ["Eğitim faaliyeti",activeCourses,"Kayıt bulunan farklı eğitim"],
    ["Ders tamamlaması",completions.length,"Tamamlanmış ders kaydı"],
    ["Sınav başarı oranı",attempts.length ? "%"+Math.round(passed/attempts.length*100) : "—",passed+" başarılı / "+attempts.length+" deneme"],
    ["Geçerli belge",validCertificates,"Durumu geçerli olan belge"],
    ["Devam durumu",marked ? "%"+Math.round(present/marked*100) : "—",present+" katıldı / "+marked+" işaretlenmiş"],
    ["Ortalama eğitim puanı",averageRating,ratings.length+" değerlendirme"]
  ];
  host.innerHTML = '<div class="executive-metrics">'+metrics.map(m=>'<article class="executive-metric"><small>'+m[0]+'</small><b>'+m[1]+'</b><span>'+m[2]+'</span></article>').join("")+'</div>'+
    '<div class="executive-secondary"><div><b>'+resources.length+'</b><span>Yayındaki doküman ve kaynak</span></div><div><b>'+events.length+'</b><span>Yayındaki eğitim takvimi etkinliği</span></div><div><b>'+attendance.length+'</b><span>Toplam devam kaydı</span></div></div>'+
    '<p class="report-caption">Gösterge paneli tüm mevcut kayıtları kapsar; tarih aralığı filtresi uygulanmaz. Personel profili toplamı, profil tablosundaki kayıt sayısıdır. Eğitim faaliyeti olan personel, ilgili kayıtlardaki benzersiz kullanıcı sayısıdır.</p>'+
    (failed.length ? '<div class="executive-warning"><b>Bazı göstergeler alınamadı.</b><ul>'+failed.map(x=>'<li>'+esc(x)+'</li>').join("")+'</ul>Diğer göstergeler erişilebilen tablolardan hesaplandı.</div>' : '');
}

document.getElementById("executive-refresh")?.addEventListener("click", () => {
  loadExecutiveDashboard().catch(err => {
    console.error("Üst yönetim paneli yüklenemedi:",err);
    toast("Gösterge paneli yüklenemedi: "+(err?.message||String(err)),true);
  });
});
