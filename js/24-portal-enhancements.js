/* MSB-AKADEMI | Hakkında, reklam gösterimi ve reklam yönetimi */
function adHttpUrl(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    const url = new URL(raw, window.location.origin);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

function renderAdCard(ad) {
  const image = adHttpUrl(ad.image_url);
  const target = adHttpUrl(ad.target_url);
  const content = `${image ? `<img src="${esc(image)}" alt="${esc(ad.title)}" loading="lazy" referrerpolicy="no-referrer">` : ""}<span class="ad-card-copy">${esc(ad.title)}</span>`;
  return target
    ? `<a class="ad-card" href="${esc(target)}" target="_blank" rel="noopener noreferrer sponsored">${content}</a>`
    : `<div class="ad-card">${content}</div>`;
}

async function loadPublicAds() {
  if (!sb) return;
  const slots = {
    top: document.getElementById("ad-slot-top"),
    middle: document.getElementById("ad-slot-middle"),
    bottom: document.getElementById("ad-slot-bottom")
  };
  const { data, error } = await sb.from("ads")
    .select("id,title,image_url,target_url,position,is_active,display_order")
    .eq("is_active", true)
    .order("display_order", { ascending: true });
  if (error) {
    console.warn("Reklam alanları yüklenemedi:", error.message);
    return;
  }
  Object.entries(slots).forEach(([position, root]) => {
    if (!root) return;
    const rows = (data || []).filter(ad => (ad.position || "top") === position);
    root.innerHTML = rows.map(renderAdCard).join("");
    root.classList.toggle("hidden", rows.length === 0);
  });
}

async function loadAdminAds() {
  const root = document.getElementById("admin-ads-list");
  if (!root || !sb) return;
  if (!(await checkAdmin())) {
    root.textContent = "Bu alanı görüntülemek için yönetici yetkisi gerekir.";
    return;
  }
  const { data, error } = await sb.from("ads").select("*").order("display_order", { ascending: true });
  if (error) {
    root.textContent = "Reklamlar yüklenemedi: " + error.message;
    return;
  }
  root.innerHTML = (data || []).map(ad => `
    <div class="ad-admin-row">
      <div><b>${esc(ad.title)}</b><small>${esc(({top:"Ana sayfa üst",middle:"Ana sayfa orta",bottom:"Ana sayfa alt"})[ad.position] || ad.position || "Üst")} · ${ad.is_active ? "Yayında" : "Pasif"} · Sıra: ${Number(ad.display_order || 0)}</small></div>
      <div class="announcement-admin-actions"><button type="button" class="small-btn" data-ad-edit="${esc(ad.id)}">Düzenle</button><button type="button" class="small-btn danger" data-ad-delete="${esc(ad.id)}">Sil</button></div>
    </div>`).join("") || '<p class="muted">Henüz reklam eklenmemiş.</p>';
  root.querySelectorAll("[data-ad-edit]").forEach(button => {
    button.onclick = () => editAd(button.dataset.adEdit, data || []);
  });
  root.querySelectorAll("[data-ad-delete]").forEach(button => {
    button.onclick = () => deleteAd(button.dataset.adDelete);
  });
}

async function saveAd(event) {
  event.preventDefault();
  if (!(await checkAdmin())) return toast("Yönetici yetkisi gerekli.", true);
  const id = document.getElementById("ad-id").value.trim();
  const image = document.getElementById("ad-image-url").value.trim();
  const target = document.getElementById("ad-target-url").value.trim();
  if ((image && !adHttpUrl(image)) || (target && !adHttpUrl(target))) {
    return toast("Görsel ve yönlendirme adresleri http:// veya https:// ile başlamalı.", true);
  }
  const payload = {
    title: document.getElementById("ad-title").value.trim(),
    image_url: image || null,
    target_url: target || null,
    position: document.getElementById("ad-position").value,
    display_order: Math.max(0, Number(document.getElementById("ad-order").value || 0)),
    is_active: document.getElementById("ad-active").checked
  };
  if (!payload.title) return toast("Reklam başlığı zorunludur.", true);
  const query = id ? sb.from("ads").update(payload).eq("id", id) : sb.from("ads").insert(payload);
  const { error } = await query;
  if (error) return toast("Reklam kaydedilemedi: " + error.message, true);
  resetAdForm();
  await Promise.all([loadAdminAds(), loadPublicAds()]);
  toast("Reklam alanı kaydedildi.");
}

function editAd(id, rows) {
  const ad = rows.find(item => String(item.id) === String(id));
  if (!ad) return;
  document.getElementById("ad-id").value = ad.id;
  document.getElementById("ad-title").value = ad.title || "";
  document.getElementById("ad-image-url").value = ad.image_url || "";
  document.getElementById("ad-target-url").value = ad.target_url || "";
  document.getElementById("ad-position").value = ad.position || "top";
  document.getElementById("ad-order").value = Number(ad.display_order || 0);
  document.getElementById("ad-active").checked = Boolean(ad.is_active);
  document.getElementById("ad-form").scrollIntoView({ behavior: "smooth", block: "center" });
}

function resetAdForm() {
  document.getElementById("ad-form")?.reset();
  document.getElementById("ad-id").value = "";
  document.getElementById("ad-active").checked = true;
  document.getElementById("ad-order").value = "0";
}

async function deleteAd(id) {
  if (!(await checkAdmin())) return toast("Yönetici yetkisi gerekli.", true);
  if (!window.confirm("Bu reklam alanını silmek istiyor musunuz?")) return;
  const { error } = await sb.from("ads").delete().eq("id", id);
  if (error) return toast("Reklam silinemedi: " + error.message, true);
  await Promise.all([loadAdminAds(), loadPublicAds()]);
  toast("Reklam silindi.");
}

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("about-login-open")?.addEventListener("click", openLogin);
  document.getElementById("about-register-open")?.addEventListener("click", openLogin);
  const form = document.getElementById("ad-form");
  if (form) form.addEventListener("submit", event => {
    saveAd(event).catch(error => {
      console.error("Reklam kaydı hatası:", error);
      toast("Reklam kaydedilemedi: " + (error?.message || String(error)), true);
    });
  });
  document.getElementById("ad-reset")?.addEventListener("click", resetAdForm);
  document.addEventListener("click", event => {
    const tab = event.target instanceof Element ? event.target.closest('[data-admin-tab="ads"]') : null;
    if (tab) loadAdminAds();
  });
  if (sb) loadPublicAds();
});
