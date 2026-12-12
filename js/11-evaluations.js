/* MSB-AKADEMI | Yönetici değerlendirme sonuçları */
async function loadAdminEvaluations() {
  const root = document.getElementById("admin-evaluations-list");
  if (!root || !sb || !(await checkAdmin())) return;
  const { data, error } = await sb.from("course_evaluations")
    .select("id,user_id,course_id,content_rating,delivery_rating,overall_rating,comment,created_at")
    .order("created_at", { ascending:false }).limit(500);
  if (error) {
    root.innerHTML = '<p class="muted">Değerlendirmeler alınamadı: ' + esc(error.message) + '</p>';
    return;
  }
  const [{ data: profiles }, { data: courseRows }] = await Promise.all([
    sb.from("profiles").select("id,full_name,rank"),
    sb.from("courses").select("id,title")
  ]);
  if (!data?.length) {
    root.innerHTML = '<p class="muted">Henüz değerlendirme yapılmamış.</p>';
    return;
  }
  const avg = data.reduce((sum, x) => sum + Number(x.overall_rating), 0) / data.length;
  root.innerHTML = '<div class="evaluation-summary"><b>' + data.length + ' değerlendirme</b><span>Genel memnuniyet ortalaması: <strong>' + avg.toFixed(2).replace(".", ",") + ' / 5</strong></span></div>' +
    data.map(x => {
      const person = (profiles || []).find(p => p.id === x.user_id);
      const course = (courseRows || []).find(c => c.id === x.course_id);
      return '<article class="evaluation-admin-card"><div class="evaluation-admin-head"><b>' + esc(person?.full_name || "Katılımcı") + '</b><small>' + esc(course?.title || "Eğitim") + ' · ' + esc(new Date(x.created_at).toLocaleDateString("tr-TR")) + '</small></div><div class="evaluation-scores"><span>İçerik: <b>' + x.content_rating + '/5</b></span><span>Anlatım: <b>' + x.delivery_rating + '/5</b></span><span>Genel: <b>' + x.overall_rating + '/5</b></span></div>' + (x.comment ? '<p>' + esc(x.comment) + '</p>' : '<p class="muted">Yazılı görüş yok.</p>') + '</article>';
    }).join("");
}
