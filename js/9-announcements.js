/* MSB-AKADEMI | Duyuru ve bilgilendirme modülü */
function announcementDate(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("tr-TR", { day:"2-digit", month:"long", year:"numeric" });
}
function announcementLabel(priority) {
  return priority === "urgent" ? "ACİL" : priority === "important" ? "ÖNEMLİ" : "DUYURU";
}
async function loadPublicAnnouncements() {
  const root = document.getElementById("public-announcements");
  if (!root || !sb) return;
  const { data, error } = await sb.from("announcements").select("id,title,body,priority,published_at,created_at").eq("is_published", true).order("published_at", { ascending:false }).limit(8);
  if (error) {
    console.error("Duyurular yüklenemedi:", error);
    root.innerHTML = '<div class="announcement-empty">Duyurular şu anda görüntülenemiyor.</div>';
    return;
  }
  root.innerHTML = (data || []).length ? data.map(x => `
    <article class="announcement-card ${esc(x.priority || "normal")}">
      <div class="announcement-accent"></div><div class="announcement-content"><h3>${esc(x.title)}</h3><p>${esc(x.body)}</p><div class="announcement-meta">${esc(announcementDate(x.published_at || x.created_at))}</div></div><span class="announcement-tag">${announcementLabel(x.priority)}</span>
    </article>`).join("") : '<div class="announcement-empty">Şu anda yayımlanmış bir duyuru bulunmuyor.</div>';
}
async function loadAdminAnnouncements() {
  const root = document.getElementById("admin-announcements-list");
  if (!root || !sb) return;
  if (typeof checkAdmin !== "function" || !(await checkAdmin())) {
    root.innerHTML = '<p class="muted">Bu alanı görüntülemek için yönetici yetkisi gerekir.</p>';
    return;
  }
  const { data, error } = await sb.from("announcements").select("*").order("created_at", { ascending:false });
  if (error) {
    root.innerHTML = '<p class="muted">Duyurular alınamadı: ' + esc(explainUserError(error.message)) + '</p>';
    return;
  }
  root.innerHTML = (data || []).length ? data.map(x => `
    <div class="announcement-admin-row"><div><b>${esc(x.title)}</b><small>${announcementLabel(x.priority)} · ${x.is_published ? "Yayında" : "Taslak"} · ${esc(announcementDate(x.published_at || x.created_at))}</small></div><div class="announcement-admin-actions"><button type="button" class="small-btn" data-announcement-edit="${esc(x.id)}">Düzenle</button><button type="button" class="small-btn danger" data-announcement-delete="${esc(x.id)}">Sil</button></div></div>`).join("") : '<p class="muted">Henüz duyuru eklenmemiş.</p>';
  root.querySelectorAll("[data-announcement-edit]").forEach(btn => btn.onclick = () => editAnnouncement(btn.dataset.announcementEdit, data));
  root.querySelectorAll("[data-announcement-delete]").forEach(btn => btn.onclick = () => deleteAnnouncement(btn.dataset.announcementDelete));
}
async function saveAnnouncement(event) {
  event.preventDefault();
  if (!(await checkAdmin())) return toast("Yönetici yetkisi gerekli.", true);
  const id = document.getElementById("announcement-id").value.trim();
  const published = document.getElementById("announcement-published").checked;
  const payload = {
    title: document.getElementById("announcement-title").value.trim(),
    body: document.getElementById("announcement-body").value.trim(),
    // Eski veritabanı şemasındaki NOT NULL content alanını da doldur.
    content: document.getElementById("announcement-body").value.trim(),
    priority: document.getElementById("announcement-priority").value,
    is_published: published,
    published_at: published ? new Date().toISOString() : null,
    updated_at: new Date().toISOString()
  };
  if (!payload.title || !payload.body) return toast("Başlık ve duyuru içeriği zorunludur.", true);
  const query = id ? sb.from("announcements").update(payload).eq("id", id) : sb.from("announcements").insert(payload);
  const { error } = await query;
  if (error) return toast("Duyuru kaydedilemedi: " + error.message, true);
  toast("Duyuru kaydedildi.");
  resetAnnouncementForm();
  await loadAdminAnnouncements();
  await loadPublicAnnouncements();
}
function editAnnouncement(id, rows) {
  const item = rows.find(x => String(x.id) === String(id));
  if (!item) return;
  document.getElementById("announcement-id").value = item.id;
  document.getElementById("announcement-title").value = item.title || "";
  document.getElementById("announcement-body").value = item.body || item.content || "";
  document.getElementById("announcement-priority").value = item.priority || "normal";
  document.getElementById("announcement-published").checked = Boolean(item.is_published);
  document.getElementById("announcement-form").scrollIntoView({ behavior:"smooth", block:"center" });
}
function resetAnnouncementForm() {
  document.getElementById("announcement-form")?.reset();
  const id = document.getElementById("announcement-id");
  if (id) id.value = "";
  const published = document.getElementById("announcement-published");
  if (published) published.checked = true;
}
async function deleteAnnouncement(id) {
  if (!(await checkAdmin())) return toast("Yönetici yetkisi gerekli.", true);
  if (!window.confirm("Bu duyuruyu silmek istediğine emin misin?")) return;
  const { error } = await sb.from("announcements").delete().eq("id", id);
  if (error) return toast("Duyuru silinemedi: " + error.message, true);
  toast("Duyuru silindi.");
  await loadAdminAnnouncements();
  await loadPublicAnnouncements();
}
