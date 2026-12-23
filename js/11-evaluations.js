/* MSB-AKADEMI | Değerlendirme analiz ve raporları */
let allEvaluationRows = [];
let filteredEvaluationRows = [];
let evaluationReportBound = false;

function evaluationDateValue(value) {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

function bindEvaluationReportControls() {
  if (evaluationReportBound) return;
  evaluationReportBound = true;
  ["evaluation-course-filter","evaluation-date-from","evaluation-date-to","evaluation-rating-filter","evaluation-search"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener(id === "evaluation-search" ? "input" : "change", renderAdminEvaluations);
  });
  document.getElementById("evaluation-filter-clear")?.addEventListener("click", () => {
    ["evaluation-course-filter","evaluation-date-from","evaluation-date-to","evaluation-rating-filter","evaluation-search"].forEach(id => {
      const el = document.getElementById(id); if (el) el.value = "";
    });
    renderAdminEvaluations();
  });
  document.getElementById("evaluation-export-csv")?.addEventListener("click", exportEvaluationCsv);
  document.getElementById("evaluation-print")?.addEventListener("click", printEvaluationReport);
}

async function loadAdminEvaluations() {
  const root = document.getElementById("admin-evaluations-list");
  if (!root || !sb || !(await checkAdmin())) return;
  bindEvaluationReportControls();
  root.innerHTML = '<p class="muted">Değerlendirmeler yükleniyor…</p>';

  // Supabase sayfalama: yüzlerce/binlerce kayıt tek seferde kesilmeden alınır.
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await sb.from("course_evaluations")
      .select("id,user_id,course_id,content_rating,delivery_rating,overall_rating,comment,created_at")
      .order("created_at", { ascending: false }).range(offset, offset + 999);
    if (error) {
      root.innerHTML = '<p class="muted">Değerlendirmeler alınamadı: ' + esc(explainUserError(error.message)) + '</p>';
      return;
    }
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  allEvaluationRows = rows;
  const [{ data: profiles, error: profileError }, { data: courseRows, error: courseError }] = await Promise.all([
    sb.from("profiles").select("id,full_name,rank"),
    sb.from("courses").select("id,title")
  ]);
  if (profileError || courseError) {
    root.innerHTML = '<p class="muted">Rapor bilgileri alınamadı: ' + esc((profileError || courseError).message) + '</p>';
    return;
  }
  const people = profiles || [], coursesList = courseRows || [];
  allEvaluationRows = allEvaluationRows.map(x => ({
    ...x,
    personName: people.find(p => p.id === x.user_id)?.full_name || "Katılımcı",
    rank: people.find(p => p.id === x.user_id)?.rank || "",
    courseTitle: coursesList.find(c => c.id === x.course_id)?.title || "Eğitim"
  }));
  const courseFilter = document.getElementById("evaluation-course-filter");
  if (courseFilter) {
    const selected = courseFilter.value;
    courseFilter.innerHTML = '<option value="">Tüm eğitimler</option>' + coursesList
      .map(c => '<option value="' + esc(String(c.id)) + '">' + esc(c.title) + '</option>').join("");
    courseFilter.value = selected;
  }
  renderAdminEvaluations();
}

function renderAdminEvaluations() {
  const root = document.getElementById("admin-evaluations-list");
  if (!root) return;
  const course = document.getElementById("evaluation-course-filter")?.value || "";
  const from = document.getElementById("evaluation-date-from")?.value || "";
  const to = document.getElementById("evaluation-date-to")?.value || "";
  const minRating = Number(document.getElementById("evaluation-rating-filter")?.value || 0);
  const search = (document.getElementById("evaluation-search")?.value || "").trim().toLocaleLowerCase("tr-TR");
  filteredEvaluationRows = allEvaluationRows.filter(x => {
    const day = evaluationDateValue(x.created_at);
    const haystack = (x.personName + " " + x.courseTitle + " " + (x.comment || "")).toLocaleLowerCase("tr-TR");
    return (!course || String(x.course_id) === course) &&
      (!from || day >= from) && (!to || day <= to) &&
      Number(x.overall_rating) >= minRating &&
      (!search || haystack.includes(search));
  });
  const rows = filteredEvaluationRows;
  if (!rows.length) {
    root.innerHTML = '<div class="evaluation-summary"><b>' + allEvaluationRows.length + ' toplam değerlendirme</b><span>Filtreye uygun kayıt bulunamadı.</span></div>';
    return;
  }
  const avg = key => rows.reduce((sum, x) => sum + Number(x[key] || 0), 0) / rows.length;
  const distribution = [5,4,3,2,1].map(score => {
    const count = rows.filter(x => Number(x.overall_rating) === score).length;
    return '<div class="evaluation-distribution-row"><span>' + score + ' puan</span><div class="evaluation-bar"><i style="width:' + (count / rows.length * 100) + '%"></i></div><b>' + count + '</b></div>';
  }).join("");
  root.innerHTML =
    '<div class="evaluation-summary"><b>' + rows.length + ' / ' + allEvaluationRows.length + ' değerlendirme</b><span>Genel memnuniyet: <strong>' + avg("overall_rating").toFixed(2).replace(".", ",") + ' / 5</strong></span><span>İçerik: <strong>' + avg("content_rating").toFixed(2).replace(".", ",") + '</strong></span><span>Anlatım: <strong>' + avg("delivery_rating").toFixed(2).replace(".", ",") + '</strong></span></div>' +
    '<div class="evaluation-analysis"><h4>Genel puan dağılımı</h4>' + distribution + '</div>' +
    '<div class="evaluation-results-head"><h4>Değerlendirme kayıtları</h4><small>En yeni kayıtlar üstte · ' + rows.length + ' kayıt</small></div>' +
    '<div class="evaluation-results-list">' + rows.map(x =>
      '<article class="evaluation-admin-card"><div class="evaluation-admin-head"><b>' + esc(x.personName) + (x.rank ? ' · ' + esc(x.rank) : '') + '</b><small>' + esc(x.courseTitle) + ' · ' + esc(new Date(x.created_at).toLocaleDateString("tr-TR")) + '</small></div>' +
      '<div class="evaluation-scores"><span>İçerik: <b>' + x.content_rating + '/5</b></span><span>Anlatım: <b>' + x.delivery_rating + '/5</b></span><span>Genel: <b>' + x.overall_rating + '/5</b></span></div>' +
      (x.comment ? '<p>' + esc(x.comment) + '</p>' : '<p class="muted">Yazılı görüş yok.</p>') + '</article>'
    ).join("") + '</div>';
}

function exportEvaluationCsv() {
  if (!filteredEvaluationRows.length) return toast("Dışa aktarılacak değerlendirme bulunmuyor.", true);
  const data = [["Tarih","Eğitim","Katılımcı","Rütbe / Unvan","İçerik Puanı","Anlatım Puanı","Genel Puan","Yorum"],
    ...filteredEvaluationRows.map(x => [new Date(x.created_at).toLocaleString("tr-TR"),x.courseTitle,x.personName,x.rank,x.content_rating,x.delivery_rating,x.overall_rating,x.comment || ""])];
  const csv = data.map(row => row.map(v => '"' + String(v ?? "").replace(/"/g,'""') + '"').join(";")).join("\r\n");
  const blob = new Blob(["\uFEFF" + csv], {type:"text/csv;charset=utf-8"});
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = "msb-akademi-degerlendirme-raporu-" + todayISO() + ".csv"; a.click(); URL.revokeObjectURL(url);
  toast("Filtrelenmiş değerlendirme raporu CSV olarak indirildi.");
}

function printEvaluationReport() {
  if (!filteredEvaluationRows.length) return toast("Yazdırılacak değerlendirme bulunmuyor.", true);
  const w = window.open("", "_blank");
  if (!w) return toast("Açılır pencereye izin ver.", true);
  const rows = filteredEvaluationRows.map(x => '<tr><td>' + esc(new Date(x.created_at).toLocaleDateString("tr-TR")) + '</td><td>' + esc(x.courseTitle) + '</td><td>' + esc(x.personName) + '</td><td>' + x.content_rating + '</td><td>' + x.delivery_rating + '</td><td>' + x.overall_rating + '</td><td>' + esc(x.comment || "") + '</td></tr>').join("");
  const avg = (filteredEvaluationRows.reduce((s,x)=>s+Number(x.overall_rating),0)/filteredEvaluationRows.length).toFixed(2);
  w.document.write('<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Değerlendirme Raporu</title><style>body{font:12px Arial;padding:22px;color:#172b3d}h2{font-size:19px}p{color:#526477}table{width:100%;border-collapse:collapse}td,th{border:1px solid #aab4be;padding:7px;text-align:left;vertical-align:top}th{background:#edf1f4}td:last-child{max-width:260px;white-space:pre-wrap}</style></head><body><h2>Msb-Academi · Eğitim Değerlendirme Raporu</h2><p>Rapor tarihi: ' + todayISO() + ' · Kayıt: ' + filteredEvaluationRows.length + ' · Genel ortalama: ' + avg + ' / 5</p><table><thead><tr><th>Tarih</th><th>Eğitim</th><th>Katılımcı</th><th>İçerik</th><th>Anlatım</th><th>Genel</th><th>Yorum</th></tr></thead><tbody>' + rows + '</tbody></table></body></html>');
  w.document.close(); w.focus(); w.print();
}
