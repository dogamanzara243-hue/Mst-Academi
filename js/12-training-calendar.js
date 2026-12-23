/* MSB-AKADEMI | Eğitim takvimi */
let trainingEventsCache = [];

function trainingDateTimeLocal(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function trainingDateLabel(value, withTime = true) {
  if (!value) return "Belirtilmedi";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "Belirtilmedi";
  return d.toLocaleString("tr-TR", withTime
    ? { dateStyle: "long", timeStyle: "short" }
    : { dateStyle: "long" });
}

function fillTrainingCourseSelect() {
  const select = document.getElementById("training-event-course");
  if (!select) return;
  const current = select.value;
  select.innerHTML = '<option value="">Eğitimle ilişkilendirme (isteğe bağlı)</option>' +
    (courses || []).map(c => '<option value="' + esc(c.id) + '">' + esc(c.title) + '</option>').join("");
  select.value = current;
}

function resetTrainingEventForm() {
  document.getElementById("training-event-form")?.reset();
  const id = document.getElementById("training-event-id");
  if (id) id.value = "";
  const published = document.getElementById("training-event-published");
  if (published) published.checked = true;
}

async function loadPublicTrainingCalendar() {
  const root = document.getElementById("public-training-calendar");
  if (!root || !sb) return;
  const { data, error } = await sb.from("training_events")
    .select("id,title,description,course_id,location,start_at,end_at,registration_deadline")
    .eq("is_published", true).order("start_at", { ascending: true }).limit(300);
  if (error) {
    root.innerHTML = '<div class="panel"><p class="muted">Eğitim takvimi yüklenemedi: ' + esc(explainUserError(error.message)) + '</p></div>';
    return;
  }
  const rows = data || [];
  if (!rows.length) {
    root.innerHTML = '<div class="panel"><p class="muted">Henüz yayımlanmış eğitim planı bulunmuyor.</p></div>';
    return;
  }
  const courseMap = new Map((courses || []).map(c => [String(c.id), c.title]));
  root.innerHTML = '<div class="training-calendar-list">' + rows.map(x => {
    const deadline = x.registration_deadline
      ? '<span><b>Son başvuru:</b> ' + trainingDateLabel(x.registration_deadline, false) + '</span>' : "";
    const course = x.course_id && courseMap.has(String(x.course_id))
      ? '<span><b>Eğitim:</b> ' + esc(courseMap.get(String(x.course_id))) + '</span>' : "";
    return '<article class="training-event-card"><div class="training-event-date"><b>' +
      esc(new Date(x.start_at).toLocaleDateString("tr-TR", { day:"2-digit" })) + '</b><span>' +
      esc(new Date(x.start_at).toLocaleDateString("tr-TR", { month:"short" })) + '</span></div>' +
      '<div class="training-event-body"><h3>' + esc(x.title) + '</h3><p>' + esc(x.description || "Açıklama eklenmemiş.") + '</p>' +
      '<div class="training-event-meta"><span><b>Başlangıç:</b> ' + trainingDateLabel(x.start_at) + '</span>' +
      (x.end_at ? '<span><b>Bitiş:</b> ' + trainingDateLabel(x.end_at) + '</span>' : '') +
      (x.location ? '<span><b>Yer / Platform:</b> ' + esc(x.location) + '</span>' : '') + course + deadline + '</div></div></article>';
  }).join("") + '</div>';
}

async function loadAdminTrainingEvents() {
  const root = document.getElementById("admin-training-events");
  if (!root || !(await checkAdmin())) return;
  fillTrainingCourseSelect();
  const { data, error } = await sb.from("training_events")
    .select("id,title,description,course_id,location,start_at,end_at,registration_deadline,is_published,created_at")
    .order("start_at", { ascending: true }).limit(500);
  if (error) {
    root.innerHTML = '<p class="muted">Takvim kayıtları alınamadı: ' + esc(explainUserError(error.message)) + '</p>';
    return;
  }
  trainingEventsCache = data || [];
  if (!trainingEventsCache.length) {
    root.innerHTML = '<p class="muted">Henüz eğitim planı eklenmemiş.</p>';
    return;
  }
  const courseMap = new Map((courses || []).map(c => [String(c.id), c.title]));
  root.innerHTML = trainingEventsCache.map(x =>
    '<article class="training-admin-row"><div><b>' + esc(x.title) + '</b><small>' +
    trainingDateLabel(x.start_at) + (x.location ? ' · ' + esc(x.location) : '') + ' · ' +
    (x.is_published ? 'Yayında' : 'Taslak') + (x.course_id && courseMap.has(String(x.course_id)) ? ' · ' + esc(courseMap.get(String(x.course_id))) : '') +
    '</small></div><div class="training-admin-actions"><button type="button" class="small-btn" data-training-edit="' + esc(x.id) + '">Düzenle</button><button type="button" class="small-btn danger" data-training-delete="' + esc(x.id) + '">Sil</button></div></article>'
  ).join("");
}

async function saveTrainingEvent(event) {
  event.preventDefault();
  if (!(await checkAdmin())) return toast("Yönetici yetkisi gerekli.", true);
  const startValue = document.getElementById("training-event-start")?.value;
  const endValue = document.getElementById("training-event-end")?.value;
  if (endValue && new Date(endValue) < new Date(startValue)) return toast("Bitiş tarihi başlangıçtan önce olamaz.", true);
  const payload = {
    title: document.getElementById("training-event-title").value.trim(),
    description: document.getElementById("training-event-description").value.trim() || null,
    course_id: document.getElementById("training-event-course").value || null,
    location: document.getElementById("training-event-location").value.trim() || null,
    start_at: new Date(startValue).toISOString(),
    end_at: endValue ? new Date(endValue).toISOString() : null,
    registration_deadline: document.getElementById("training-event-deadline").value || null,
    is_published: document.getElementById("training-event-published").checked,
    updated_at: new Date().toISOString()
  };
  const id = document.getElementById("training-event-id").value;
  const query = id
    ? sb.from("training_events").update(payload).eq("id", id)
    : sb.from("training_events").insert({ ...payload, created_by: (await sb.auth.getUser()).data.user?.id || null });
  const { error } = await query;
  if (error) return toast("Eğitim planı kaydedilemedi: " + error.message, true);
  toast("Eğitim planı kaydedildi.");
  resetTrainingEventForm();
  await loadAdminTrainingEvents();
  await loadPublicTrainingCalendar();
}

function editTrainingEvent(id) {
  const x = trainingEventsCache.find(row => String(row.id) === String(id));
  if (!x) return;
  document.getElementById("training-event-id").value = x.id;
  document.getElementById("training-event-title").value = x.title || "";
  document.getElementById("training-event-description").value = x.description || "";
  document.getElementById("training-event-course").value = x.course_id || "";
  document.getElementById("training-event-location").value = x.location || "";
  document.getElementById("training-event-start").value = trainingDateTimeLocal(x.start_at);
  document.getElementById("training-event-end").value = trainingDateTimeLocal(x.end_at);
  document.getElementById("training-event-deadline").value = x.registration_deadline || "";
  document.getElementById("training-event-published").checked = Boolean(x.is_published);
  document.getElementById("training-event-title").focus();
}

async function deleteTrainingEvent(id) {
  if (!(await checkAdmin())) return;
  if (!window.confirm("Bu eğitim planını silmek istediğine emin misin?")) return;
  const { error } = await sb.from("training_events").delete().eq("id", id);
  if (error) return toast("Plan silinemedi: " + error.message, true);
  toast("Eğitim planı silindi.");
  await loadAdminTrainingEvents();
  await loadPublicTrainingCalendar();
}

document.getElementById("training-event-form")?.addEventListener("submit", saveTrainingEvent);
document.getElementById("training-event-reset")?.addEventListener("click", resetTrainingEventForm);
document.getElementById("admin-training-events")?.addEventListener("click", event => {
  const edit = event.target.closest("[data-training-edit]");
  const del = event.target.closest("[data-training-delete]");
  if (edit) editTrainingEvent(edit.dataset.trainingEdit);
  if (del) deleteTrainingEvent(del.dataset.trainingDelete);
});
