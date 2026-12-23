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

function validAdsenseClient(value) {
  return /^ca-pub-[0-9]{16}$/.test(String(value || "").trim());
}

function validAdsenseSlot(value) {
  return /^[0-9]{6,20}$/.test(String(value || "").trim());
}

function ensureAdsenseScript(client) {
  const src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + encodeURIComponent(client);
  if ([...document.scripts].some(script => script.src === src)) return;
  const script = document.createElement("script");
  script.async = true;
  script.crossOrigin = "anonymous";
  script.src = src;
  document.head.appendChild(script);
}

function renderAdsense(ad) {
  const client = String(ad.adsense_client || "").trim();
  const slot = String(ad.adsense_slot || "").trim();
  if (!validAdsenseClient(client) || !validAdsenseSlot(slot)) return "";
  ensureAdsenseScript(client);
  return `<ins class="adsbygoogle" style="display:block;min-height:90px"
    data-ad-client="${esc(client)}" data-ad-slot="${esc(slot)}"
    data-ad-format="auto" data-full-width-responsive="true"></ins>`;
}

function renderAdSlotMarkup(position) {
  const id = ({
    catalog_middle: "ad-slot-catalog-middle"
  })[position];
  return id ? `<div id="${id}" class="ad-slot ad-slot-inline hidden"></div>` : "";
}

function refreshPublicAdSlots() {
  const slots = {
    top: "ad-slot-top",
    middle: "ad-slot-middle",
    bottom: "ad-slot-bottom",
    catalog_top: "ad-slot-catalog-top",
    catalog_middle: "ad-slot-catalog-middle",
    course_detail: "ad-slot-course-detail",
    lesson_content: "ad-slot-lesson-content",
    resources_bottom: "ad-slot-resources-bottom"
  };
  Object.entries(slots).forEach(([position, id]) => {
    const root = document.getElementById(id);
    if (!root) return;
    const rows = (window.__msaPublicAds || []).filter(ad => (ad.position || "top") === position);
    root.innerHTML = rows.map(ad => ad.ad_type === "adsense" ? renderAdsense(ad) : renderAdCard(ad)).filter(Boolean).join("");
    root.classList.toggle("hidden", !root.innerHTML.trim());
    root.querySelectorAll(".adsbygoogle").forEach(node => {
      if (node.dataset.msaInitialized === "1") return;
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
        node.dataset.msaInitialized = "1";
      } catch (error) { console.warn("AdSense reklamı başlatılamadı:", error); }
    });
  });
}
async function loadPublicAds() {
  if (!sb) return;
  const slots = {
    top: document.getElementById("ad-slot-top"),
    middle: document.getElementById("ad-slot-middle"),
    bottom: document.getElementById("ad-slot-bottom"),
    catalog_top: document.getElementById("ad-slot-catalog-top"),
    catalog_middle: document.getElementById("ad-slot-catalog-middle"),
    course_detail: document.getElementById("ad-slot-course-detail"),
    lesson_content: document.getElementById("ad-slot-lesson-content"),
    resources_bottom: document.getElementById("ad-slot-resources-bottom")
  };
  let { data, error } = await sb.from("ads")
    .select("id,title,image_url,target_url,position,is_active,display_order,ad_type,adsense_client,adsense_slot")
    .eq("is_active", true)
    .order("display_order", { ascending: true });
  // Migration henüz uygulanmadıysa mevcut özel reklamları eski şemayla göstermeye devam et.
  if (error) {
    const fallback = await sb.from("ads")
      .select("id,title,image_url,target_url,position,is_active,display_order")
      .eq("is_active", true)
      .order("display_order", { ascending: true });
    if (fallback.error) {
      console.warn("Reklam alanları yüklenemedi:", error.message, fallback.error.message);
      return;
    }
    data = (fallback.data || []).map(ad => ({ ...ad, ad_type: "custom" }));
    error = null;
  }
  window.__msaPublicAds = data || [];
  refreshPublicAdSlots();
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
    root.textContent = "Reklamlar yüklenemedi: " + explainUserError(error.message);
    return;
  }
  root.innerHTML = (data || []).map(ad => `
    <div class="ad-admin-row">
      <div><b>${esc(ad.title)}</b><small>${ad.ad_type === "adsense" ? "Google AdSense" : "Özel reklam"} · ${esc(({top:"Ana sayfa üst",middle:"Ana sayfa orta",bottom:"Ana sayfa alt",catalog_top:"Eğitim kataloğu üstü",catalog_middle:"Eğitim kataloğu ortası",course_detail:"Eğitim detay sayfası",lesson_content:"Ders içeriği altı",resources_bottom:"Doküman merkezi altı"})[ad.position] || ad.position || "Üst")} · ${ad.is_active ? "Yayında" : "Pasif"} · Sıra: ${Number(ad.display_order || 0)}</small></div>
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
  const adType = document.getElementById("ad-type")?.value || "custom";
  const image = document.getElementById("ad-image-url").value.trim();
  const target = document.getElementById("ad-target-url").value.trim();
  const adsenseClient = document.getElementById("ad-adsense-client")?.value.trim() || "";
  const adsenseSlot = document.getElementById("ad-adsense-slot")?.value.trim() || "";
  if (adType === "custom" && ((image && !adHttpUrl(image)) || (target && !adHttpUrl(target)))) {
    return toast("Görsel ve yönlendirme adresleri http:// veya https:// ile başlamalı.", true);
  }
  if (adType === "adsense" && ((adsenseClient && !validAdsenseClient(adsenseClient)) || (adsenseSlot && !validAdsenseSlot(adsenseSlot)))) {
    return toast("AdSense yayıncı kimliği ca-pub- ve 16 rakamdan, reklam birimi kimliği ise rakamlardan oluşmalıdır.", true);
  }
  if (adType === "adsense" && Boolean(adsenseClient) !== Boolean(adsenseSlot)) {
    return toast("AdSense için yayıncı kimliği ve reklam birimi kimliğini birlikte girin.", true);
  }
  const payload = {
    title: document.getElementById("ad-title").value.trim(),
    ad_type: adType,
    adsense_client: adsenseClient || null,
    adsense_slot: adsenseSlot || null,
    image_url: adType === "custom" ? (image || null) : null,
    target_url: adType === "custom" ? (target || null) : null,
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
  document.getElementById("ad-type").value = ad.ad_type || "custom";
  toggleAdTypeFields();
  document.getElementById("ad-adsense-client").value = ad.adsense_client || "";
  document.getElementById("ad-adsense-slot").value = ad.adsense_slot || "";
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
  document.getElementById("ad-type").value = "custom";
  document.getElementById("ad-adsense-client").value = "";
  document.getElementById("ad-adsense-slot").value = "";
  toggleAdTypeFields();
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

function toggleAdTypeFields() {
  const type = document.getElementById("ad-type")?.value || "custom";
  const custom = document.getElementById("ad-custom-fields");
  const adsense = document.getElementById("ad-adsense-fields");
  if (custom) custom.style.display = type === "custom" ? "grid" : "none";
  if (adsense) adsense.style.display = type === "adsense" ? "grid" : "none";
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
  document.getElementById("ad-type")?.addEventListener("change", toggleAdTypeFields);
  toggleAdTypeFields();
  document.addEventListener("click", event => {
    const tab = event.target instanceof Element ? event.target.closest('[data-admin-tab="ads"]') : null;
    if (tab) loadAdminAds();
  });
  if (sb) loadPublicAds();
});
