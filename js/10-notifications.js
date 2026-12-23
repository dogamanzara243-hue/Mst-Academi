/* MSB-AKADEMI | Katılımcı bildirim sistemi */
function notificationDate(value) {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("tr-TR");
}
function notificationTag(priority) {
  return priority === "urgent" ? "ACİL" : priority === "important" ? "ÖNEMLİ" : "BİLGİ";
}
async function loadStudentNotifications() {
  const root = document.getElementById("student-notifications");
  if (!root || !sb) return;
  if (!student) {
    root.innerHTML = '<p class="muted">Bildirimlerini görmek için giriş yapmalısın.</p>';
    return;
  }
  const { data: rows, error } = await sb.from("notifications")
    .select("id,title,body,priority,created_at")
    .eq("is_published", true)
    .or("target_user_id.is.null,target_user_id.eq." + student.id)
    .order("created_at", { ascending:false }).limit(50);
  if (error) {
    root.innerHTML = '<p class="muted">Bildirimler alınamadı: ' + esc(explainUserError(error.message)) + '</p>';
    return;
  }
  const ids = (rows || []).map(x => x.id);
  let readIds = [];
  if (ids.length) {
    const { data: reads, error: readError } = await sb.from("notification_reads")
      .select("notification_id").eq("user_id", student.id).in("notification_id", ids);
    if (readError) console.warn("Bildirim okunma durumu alınamadı:", readError);
    readIds = (reads || []).map(x => x.notification_id);
  }
  root.innerHTML = rows?.length ? rows.map(n => {
    const read = readIds.includes(n.id);
    return '<article class="notification-card ' + esc(n.priority || "normal") + (read ? ' is-read' : ' is-unread') + '"><div class="notification-copy"><div class="notification-heading"><b>' + esc(n.title) + '</b><span class="announcement-tag">' + notificationTag(n.priority) + '</span></div><p>' + esc(n.body) + '</p><small>' + esc(notificationDate(n.created_at)) + (read ? ' · Okundu' : ' · Yeni') + '</small></div>' + (read ? '' : '<button type="button" class="small-btn" data-notification-read="' + esc(n.id) + '">Okundu işaretle</button>') + '</article>';
  }).join("") : '<div class="announcement-empty">Henüz bildirimin bulunmuyor.</div>';
  root.querySelectorAll("[data-notification-read]").forEach(btn => {
    btn.onclick = async () => {
      const { error: saveError } = await sb.from("notification_reads").upsert(
        { notification_id: btn.dataset.notificationRead, user_id: student.id },
        { onConflict: "notification_id,user_id" }
      );
      if (saveError) return toast("Okunma durumu kaydedilemedi: " + saveError.message, true);
      await loadStudentNotifications();
    };
  });
}
async function sendAdminNotification(event) {
  event.preventDefault();
  if (!(await checkAdmin())) return toast("Yönetici yetkisi gerekli.", true);
  const target = document.getElementById("notification-target")?.value || "all";
  const payload = {
    title: document.getElementById("notification-title").value.trim(),
    body: document.getElementById("notification-body").value.trim(),
    priority: document.getElementById("notification-priority").value,
    target_user_id: target === "all" ? null : target,
    is_published: true,
    created_by: adminUser?.id || null
  };
  if (!payload.title || !payload.body) return toast("Başlık ve bildirim metni zorunludur.", true);
  const { error } = await sb.from("notifications").insert(payload);
  if (error) return toast("Bildirim gönderilemedi: " + error.message, true);
  event.target.reset();
  toast("Bildirim yayımlandı.");
  await loadAdminNotifications();
}
async function loadAdminNotifications() {
  const root = document.getElementById("admin-notifications-list");
  if (!root || !sb || !(await checkAdmin())) return;
  const { data, error } = await sb.from("notifications")
    .select("id,title,body,priority,target_user_id,created_at,is_published")
    .order("created_at", { ascending:false }).limit(100);
  if (error) {
    root.innerHTML = '<p class="muted">Bildirimler alınamadı: ' + esc(explainUserError(error.message)) + '</p>';
    return;
  }
  const { data: profiles } = await sb.from("profiles").select("id,full_name");
  const target = document.getElementById("notification-target");
  if (target) {
    const old = target.value;
    target.innerHTML = '<option value="all">Tüm katılımcılar</option>' + (profiles || []).map(p => '<option value="' + esc(p.id) + '">' + esc(p.full_name || "Katılımcı") + '</option>').join("");
    if ([...target.options].some(o => o.value === old)) target.value = old;
  }
  root.innerHTML = data?.length ? data.map(n => {
    const person = n.target_user_id ? (profiles || []).find(p => p.id === n.target_user_id)?.full_name || "Belirli katılımcı" : "Tüm katılımcılar";
    return '<div class="announcement-admin-row"><div><b>' + esc(n.title) + '</b><small>' + esc(person) + ' · ' + notificationTag(n.priority) + ' · ' + esc(notificationDate(n.created_at)) + '</small><small>' + esc(n.body) + '</small></div><button type="button" class="small-btn danger" data-notification-delete="' + esc(n.id) + '">Sil</button></div>';
  }).join("") : '<p class="muted">Henüz bildirim gönderilmemiş.</p>';
  root.querySelectorAll("[data-notification-delete]").forEach(btn => btn.onclick = async () => {
    if (!confirm("Bu bildirim silinsin mi?")) return;
    const { error: deleteError } = await sb.from("notifications").delete().eq("id", btn.dataset.notificationDelete);
    if (deleteError) return toast("Bildirim silinemedi: " + deleteError.message, true);
    await loadAdminNotifications();
  });
}
