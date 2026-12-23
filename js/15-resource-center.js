/* MSB-AKADEMİ | Doküman ve kaynak merkezi */
let publicResourceRows = [];
let adminResourceRows = [];

function resourceCourseTitle(courseId) {
  return (courses || []).find(c => c.id === courseId)?.title || "Genel kaynak";
}

function populateResourceCourseSelects() {
  const opts = (courses || []).map(c => `<option value="${esc(c.id)}">${esc(c.title)}</option>`).join("");
  const admin = document.getElementById("resource-course");
  const filter = document.getElementById("resource-course-filter");
  if (admin) {
    const selected = admin.value;
    admin.innerHTML = '<option value="">Genel kaynak</option>' + opts;
    admin.value = selected;
  }
  if (filter) {
    const selected = filter.value;
    filter.innerHTML = '<option value="">Tüm eğitimler</option>' + opts;
    filter.value = selected;
  }
  const categoriesEl = document.getElementById("resource-category-filter");
  if (categoriesEl) {
    const selected = categoriesEl.value;
    const cats = [...new Set(publicResourceRows.map(r => r.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"tr"));
    categoriesEl.innerHTML = '<option value="">Tüm kategoriler</option>' + cats.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join("");
    categoriesEl.value = selected;
  }
}

async function loadPublicResources() {
  const root = document.getElementById("public-resources");
  if (!root || !sb) return;
  root.innerHTML = '<div class="panel"><p class="muted">Kaynaklar yükleniyor…</p></div>';
  const { data, error } = await sb.from("training_resources").select("*").eq("is_published", true).order("created_at", {ascending:false});
  if (error) {
    console.error(error);
    root.innerHTML = '<div class="panel"><p class="muted">Kaynaklar şu anda alınamadı.</p></div>';
    return;
  }
  publicResourceRows = data || [];
  populateResourceCourseSelects();
  renderPublicResources();
}

function renderPublicResources() {
  const root = document.getElementById("public-resources");
  if (!root) return;
  const q = (document.getElementById("resource-search")?.value || "").trim().toLocaleLowerCase("tr");
  const category = document.getElementById("resource-category-filter")?.value || "";
  const course = document.getElementById("resource-course-filter")?.value || "";
  const rows = publicResourceRows.filter(r => {
    const text = [r.title,r.description,r.category].join(" ").toLocaleLowerCase("tr");
    return (!q || text.includes(q)) && (!category || r.category === category) && (!course || r.course_id === course);
  });
  if (!rows.length) {
    root.innerHTML = '<div class="panel"><p class="muted">Aramanıza uygun yayımlanmış kaynak bulunamadı.</p></div>';
    return;
  }
  root.innerHTML = rows.map(r => `<article class="resource-card"><div class="resource-meta"><span>${esc(r.category)}</span><span>•</span><span>${esc(resourceCourseTitle(r.course_id))}</span></div><h3>${esc(r.title)}</h3><p>${esc(r.description || "Bu kaynak için açıklama eklenmemiş.")}</p><a class="btn btn-primary" href="${esc(r.resource_url)}" target="_blank" rel="noopener noreferrer">Dokümanı aç ↗</a></article>`).join("");
}

async function loadAdminResources() {
  if (!sb || !document.getElementById("admin-resources-list")) return;
  populateResourceCourseSelects();
  const root = document.getElementById("admin-resources-list");
  root.innerHTML = '<p class="muted">Kaynaklar yükleniyor…</p>';
  const { data, error } = await sb.from("training_resources").select("*").order("created_at", {ascending:false});
  if (error) {
    console.error(error);
    root.innerHTML = '<p class="muted">Kaynak listesi alınamadı: ' + esc(explainUserError(error.message)) + '</p>';
    return;
  }
  adminResourceRows = data || [];
  if (!adminResourceRows.length) {
    root.innerHTML = '<p class="muted">Henüz kaynak eklenmemiş.</p>';
    return;
  }
  root.innerHTML = adminResourceRows.map(r => `<div class="resource-admin-item"><div><strong>${esc(r.title)}</strong><div class="resource-meta"><span>${esc(r.category)}</span><span>•</span><span>${esc(resourceCourseTitle(r.course_id))}</span><span>•</span><span>${r.is_published ? "Yayında" : "Taslak"}</span></div></div><div class="actions"><button type="button" class="btn btn-soft" data-resource-edit="${esc(r.id)}">Düzenle</button><button type="button" class="btn btn-outline" data-resource-delete="${esc(r.id)}">Sil</button></div></div>`).join("");
  root.querySelectorAll("[data-resource-edit]").forEach(b => b.onclick = () => editResource(b.dataset.resourceEdit));
  root.querySelectorAll("[data-resource-delete]").forEach(b => b.onclick = () => deleteResource(b.dataset.resourceDelete));
}

function resetResourceForm() {
  const form = document.getElementById("resource-form");
  if (!form) return;
  form.reset();
  document.getElementById("resource-id").value = "";
  document.getElementById("resource-published").checked = true;
}

function editResource(id) {
  const r = adminResourceRows.find(x => x.id === id);
  if (!r) return;
  document.getElementById("resource-id").value = r.id;
  document.getElementById("resource-title").value = r.title || "";
  document.getElementById("resource-category").value = r.category || "";
  document.getElementById("resource-course").value = r.course_id || "";
  document.getElementById("resource-url").value = r.resource_url || "";
  document.getElementById("resource-description").value = r.description || "";
  document.getElementById("resource-published").checked = !!r.is_published;
  document.getElementById("resource-form").scrollIntoView({behavior:"smooth",block:"start"});
}

async function saveResource(e) {
  e.preventDefault();
  if (!sb || !adminUser) { toast("Bu işlem için yönetici girişi gerekli.", true); return; }
  const url = document.getElementById("resource-url").value.trim();
  try {
    const parsed = new URL(url);
    if (!["http:","https:"].includes(parsed.protocol)) throw new Error("Yalnızca http veya https bağlantıları kullanılabilir.");
  } catch (err) { toast(err.message || "Geçerli bir bağlantı girin.", true); return; }
  const id = document.getElementById("resource-id").value;
  const payload = {
    title: document.getElementById("resource-title").value.trim(),
    category: document.getElementById("resource-category").value.trim(),
    course_id: document.getElementById("resource-course").value || null,
    resource_url: url,
    description: document.getElementById("resource-description").value.trim() || null,
    is_published: document.getElementById("resource-published").checked
  };
  const query = id ? sb.from("training_resources").update(payload).eq("id", id) : sb.from("training_resources").insert({...payload, created_by: adminUser.id});
  const { error } = await query;
  if (error) { toast("Kaynak kaydedilemedi: " + error.message, true); return; }
  toast("Kaynak kaydedildi.");
  resetResourceForm();
  await loadAdminResources();
}

async function deleteResource(id) {
  const r = adminResourceRows.find(x => x.id === id);
  if (!r || !confirm("\"" + r.title + "\" kaynağı silinsin mi?")) return;
  const { error } = await sb.from("training_resources").delete().eq("id", id);
  if (error) { toast("Kaynak silinemedi: " + error.message, true); return; }
  toast("Kaynak silindi.");
  await loadAdminResources();
}
