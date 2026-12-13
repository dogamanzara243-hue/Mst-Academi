/* MSB-AKADEMI | Katılımcı gelişim paneli */
async function showStudentDashboard() {
  const root = document.getElementById("student-dashboard");
  if (!root) return;
  if (!student) {
    if (typeof loadStudentQuotaPanel === "function") loadStudentQuotaPanel();
    root.innerHTML = '<div class="dashboard-empty"><div class="dashboard-empty-mark">MSB</div><h3>Gelişim paneline hoş geldin</h3><p>İlerleme bilgilerini görmek için katılımcı hesabınla giriş yapmalısın.</p><button class="btn btn-primary" id="dashboard-login">Giriş yap</button></div>';
    document.getElementById("dashboard-login")?.addEventListener("click", openLogin);
    return;
  }

  root.innerHTML = '<div class="panel"><p class="muted">Eğitim ve başarı bilgilerin hazırlanıyor…</p></div>';
  const accessible = (courses || []).filter(canAccessCourse);
  const [lessonResult, completionResult, attemptResult, certResult] = await Promise.all([
    sb.from("lessons").select("id,course_id,is_required").eq("is_published", true),
    sb.from("lesson_completions").select("course_id,lesson_id").eq("user_id", student.id),
    sb.from("quiz_attempts").select("course_id,score,passed,attempt_no").eq("user_id", student.id),
    sb.from("certificates").select("certificate_no,course_title,issue_date,status").eq("user_id", student.id).order("created_at", { ascending: false })
  ]);
  const failure = lessonResult.error || completionResult.error || attemptResult.error || certResult.error;
  if (failure) {
    console.error("Katılımcı paneli yüklenemedi:", failure);
    root.innerHTML = '<div class="panel"><p class="muted">Panel bilgileri şu anda alınamadı. Lütfen daha sonra tekrar dene.</p></div>';
    return;
  }

  const lessons = lessonResult.data || [];
  const completions = completionResult.data || [];
  const attempts = attemptResult.data || [];
  const certificates = certResult.data || [];
  const byCourse = new Map();
  accessible.forEach(course => {
    const required = lessons.filter(x => x.course_id === course.id && x.is_required !== false);
    const done = completions.filter(x => x.course_id === course.id);
    const completedIds = new Set(done.map(x => x.lesson_id));
    const count = required.length;
    const completed = required.filter(x => completedIds.has(x.id)).length;
    const pct = count ? Math.round(completed / count * 100) : 0;
    const courseAttempts = attempts.filter(x => x.course_id === course.id);
    byCourse.set(course.id, { course, count, completed, pct, courseAttempts, started: done.length > 0 || courseAttempts.length > 0 });
  });

  const rows = [...byCourse.values()].filter(x => x.started || x.pct === 100);
  const completedCourses = rows.filter(x => x.count > 0 && x.completed >= x.count).length;
  const totalLessons = [...byCourse.values()].reduce((n, x) => n + x.count, 0);
  const doneLessons = [...byCourse.values()].reduce((n, x) => n + x.completed, 0);
  const bestScores = attempts.map(x => Number(x.score) || 0);
  const bestScore = bestScores.length ? Math.max(...bestScores) : null;
  const recent = rows.sort((x, y) => {
    const xd = x.course.title || "", yd = y.course.title || "";
    return xd.localeCompare(yd, "tr");
  }).slice(0, 6);

  root.innerHTML = `
    <div class="dashboard-greeting"><div><span class="eyebrow">KATILIMCI ÖZETİ</span><h3>Merhaba, ${esc(student.full_name || "Katılımcı")}</h3><p>Gelişimini düzenli takip et; tamamladığın her ders seni hedeflerine yaklaştırır.</p></div><span class="dashboard-avatar">${esc((student.full_name || "M").trim().charAt(0).toLocaleUpperCase("tr"))}</span></div>
    <div class="dashboard-metrics">
      <article class="dashboard-metric"><span>ERİŞİLEBİLİR EĞİTİM</span><b>${accessible.length}</b><small>Katılımına açık eğitim</small></article>
      <article class="dashboard-metric"><span>TAMAMLANAN DERS</span><b>${doneLessons}</b><small>${totalLessons} zorunlu ders içinde</small></article>
      <article class="dashboard-metric"><span>TAMAMLANAN EĞİTİM</span><b>${completedCourses}</b><small>Gerekli dersleri biten eğitim</small></article>
      <article class="dashboard-metric"><span>OLUŞTURULAN BELGE</span><b>${certificates.length}</b><small>Belge arşivindeki kayıt</small></article>
    </div>
    <div class="dashboard-columns">
      <section class="panel dashboard-progress-panel"><div class="dashboard-section-title"><div><span class="eyebrow">ÖĞRENME DURUMU</span><h3>Eğitim ilerlemem</h3></div><button class="text-btn" data-go="courses">Kataloğa git →</button></div>
        <div class="dashboard-overall"><div><b>${totalLessons ? Math.round(doneLessons / totalLessons * 100) : 0}%</b><small>Genel ders tamamlama</small></div><div class="progress-track"><span style="width:${totalLessons ? Math.round(doneLessons / totalLessons * 100) : 0}%"></span></div></div>
        ${recent.length ? recent.map(x => `<div class="dashboard-course-row"><div class="dashboard-course-info"><b>${esc(x.course.title)}</b><small>${x.completed}/${x.count} zorunlu ders tamamlandı</small></div><div class="dashboard-course-progress"><b>%${x.pct}</b><div class="progress-track"><span style="width:${x.pct}%"></span></div></div><button class="small-btn" data-dashboard-course="${esc(x.course.id)}">Devam et</button></div>`).join("") : '<p class="muted dashboard-note">Henüz bir eğitime başlamadın. Eğitim kataloğundan sana uygun bir eğitim seçebilirsin.</p>'}
      </section>
      <aside class="dashboard-side">
        <div class="panel dashboard-quick"><span class="eyebrow">DEĞERLENDİRME</span><h3>Sınav performansı</h3><b class="dashboard-score">${bestScore === null ? "—" : "%" + bestScore}</b><p>${attempts.length ? attempts.length + " sınav denemesi kaydı" : "Henüz sınav denemen bulunmuyor."}</p></div>
        <div class="panel dashboard-quick"><span class="eyebrow">BELGELER</span><h3>Başarılarını görüntüle</h3><b class="dashboard-score">${certificates.length}</b><p>Oluşturulan belge kaydı</p><button class="btn btn-soft full" data-go="my-certs">Belgelerime git →</button></div>
      </aside>
    </div>
  `;

  root.querySelectorAll("[data-dashboard-course]").forEach(button => {
    button.addEventListener("click", () => openCourse(button.dataset.dashboardCourse));
  });
  root.querySelectorAll("[data-go]").forEach(button => {
    button.addEventListener("click", () => {
      showView(button.dataset.go);
      if (button.dataset.go === "courses") loadCourses();
      if (button.dataset.go === "my-certs") showMyCertificates();
    });
  });
  if (typeof loadStudentQuotaPanel === "function") loadStudentQuotaPanel();
}
