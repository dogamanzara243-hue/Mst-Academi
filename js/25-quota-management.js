/* MSB-AKADEMI | Ek ders kotası talep ve yönetici onay modülü */
function quotaStatusLabel(status) {
  return ({pending:"Değerlendirme bekliyor",approved:"Onaylandı",rejected:"Reddedildi"})[status] || status;
}

async function loadStudentQuotaPanel() {
  const root = document.getElementById("student-quota-panel");
  if (!root) return;
  if (!student) {
    root.classList.add("hidden");
    return;
  }
  root.classList.remove("hidden");

  const select = document.getElementById("quota-course");
  const eligible = (courses || []).filter(course => course.is_published && canAccessCourse(course));
  const previous = select.value;
  select.innerHTML = '<option value="">Eğitim seç</option>' + eligible.map(course =>
    `<option value="${esc(course.id)}">${esc(course.title)}</option>`
  ).join("");
  if (eligible.some(course => String(course.id) === previous)) select.value = previous;

  const list = document.getElementById("student-quota-requests");
  list.innerHTML = '<p class="muted">Talepler yükleniyor…</p>';
  const { data, error } = await sb.from("course_quota_requests")
    .select("id,course_id,request_date,requested_extra,reason,status,admin_note,created_at")
    .eq("user_id", student.id)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) {
    list.innerHTML = '<p class="muted">Talep geçmişi alınamadı: ' + esc(explainUserError(error.message)) + '</p>';
    return;
  }
  list.innerHTML = (data || []).map(row => {
    const course = eligible.find(item => item.id === row.course_id) || (courses || []).find(item => item.id === row.course_id);
    return `<div class="quota-request-row"><div><b>${esc(course?.title || "Eğitim")}</b><small>${esc(row.request_date)} · +${Number(row.requested_extra)} ders · ${esc(row.reason)}</small>${row.admin_note ? '<small>Yönetici notu: ' + esc(row.admin_note) + '</small>' : ''}</div><span class="quota-status ${esc(row.status)}">${esc(quotaStatusLabel(row.status))}</span></div>`;
  }).join("") || '<p class="muted">Henüz ek ders hakkı talebin bulunmuyor.</p>';
}

async function submitQuotaRequest(event) {
  event.preventDefault();
  if (!student) return toast("Talep oluşturmak için giriş yapmalısın.", true);
  const courseId = document.getElementById("quota-course").value;
  const extra = Number(document.getElementById("quota-extra").value || 5);
  const reason = document.getElementById("quota-reason").value.trim();
  if (!courseId || !reason || reason.length < 5) return toast("Eğitim seçmeli ve talep gerekçesini en az 5 karakter yazmalısın.", true);
  const course = (courses || []).find(item => item.id === courseId);
  if (!course || !canAccessCourse(course)) return toast("Bu eğitim için talep oluşturma yetkin yok.", true);

  const { error } = await sb.from("course_quota_requests").insert({
    user_id: student.id,
    course_id: courseId,
    requested_extra: extra,
    reason
  });
  if (error) {
    const message = error.code === "23505"
      ? "Bu eğitim için bugün bekleyen bir talebin zaten var."
      : error.message;
    return toast("Talep kaydedilemedi: " + message, true);
  }
  document.getElementById("quota-reason").value = "";
  toast("Ek ders hakkı talebin yöneticiye iletildi.");
  await loadStudentQuotaPanel();
}

async function loadAdminQuotaRequests() {
  const root = document.getElementById("admin-quota-requests");
  if (!root || !(await checkAdmin())) return;
  root.innerHTML = '<p class="muted">Talepler yükleniyor…</p>';
  const { data, error } = await sb.from("course_quota_requests")
    .select("id,user_id,course_id,request_date,requested_extra,reason,status,created_at,courses(title)")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) {
    root.innerHTML = '<p class="muted">Talepler alınamadı: ' + esc(explainUserError(error.message)) + '</p>';
    return;
  }
  root.innerHTML = (data || []).map(row => {
    const title = row.courses?.title || (courses || []).find(c => c.id === row.course_id)?.title || "Eğitim";
    return `<article class="quota-admin-row quota-request-row"><div class="quota-admin-main"><b>${esc(title)}</b><small>Katılımcı kullanıcı ID: ${esc(row.user_id)}</small><small>${esc(row.request_date)} · +${Number(row.requested_extra)} ders</small><p>${esc(row.reason)}</p><span class="quota-status ${esc(row.status)}">${esc(quotaStatusLabel(row.status))}</span>${row.status === "pending" ? `<div class="quota-admin-actions"><input class="field" id="quota-note-${esc(row.id)}" maxlength="1000" placeholder="Yönetici notu (isteğe bağlı)"><button type="button" class="small-btn" data-quota-review="approved" data-id="${esc(row.id)}">Onayla</button><button type="button" class="small-btn danger" data-quota-review="rejected" data-id="${esc(row.id)}">Reddet</button></div>` : ""}</div></article>`;
  }).join("") || '<p class="muted">Henüz ek ders talebi yok.</p>';

  root.querySelectorAll("[data-quota-review]").forEach(button => {
    button.addEventListener("click", () => reviewQuotaRequest(button.dataset.id, button.dataset.quotaReview));
  });
}

async function reviewQuotaRequest(id, decision) {
  if (!(await checkAdmin())) return toast("Yönetici yetkisi gerekli.", true);
  const note = document.getElementById("quota-note-" + id)?.value.trim() || "";
  const label = decision === "approved" ? "onaylamak" : "reddetmek";
  if (!window.confirm("Bu ek ders talebini " + label + " istediğinize emin misiniz?")) return;
  const { error } = await sb.rpc("admin_review_course_quota_request", {
    p_request_id: id,
    p_decision: decision,
    p_admin_note: note || null
  });
  if (error) return toast("Talep değerlendirilemedi: " + error.message, true);
  toast(decision === "approved" ? "Talep onaylandı; ek ders hakkı tanımlandı." : "Talep reddedildi.");
  await loadAdminQuotaRequests();
}

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("quota-request-form")?.addEventListener("submit", event => {
    submitQuotaRequest(event).catch(error => {
      console.error("Ek ders talebi hatası:", error);
      toast("Talep gönderilemedi: " + (error?.message || String(error)), true);
    });
  });
  document.getElementById("quota-refresh")?.addEventListener("click", () => loadStudentQuotaPanel());
  document.addEventListener("click", event => {
    const tab = event.target instanceof Element ? event.target.closest('[data-admin-tab="quota"]') : null;
    if (tab) loadAdminQuotaRequests();
    const dashboard = event.target instanceof Element ? event.target.closest('[data-view="dashboard"],[data-go="dashboard"]') : null;
    if (dashboard) window.setTimeout(() => loadStudentQuotaPanel(), 0);
  });
});
