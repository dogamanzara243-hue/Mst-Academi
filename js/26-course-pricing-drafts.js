/* Katılımcı ekranları için yalnızca güvenli, herkese açık fiyat alanlarını okur. */
async function applyPublicCoursePricing(courseRows) {
  const defaults = (courseRows || []).map(course => ({
    ...course,
    pricing_mode: "free",
    price_amount: 0,
    currency: "TRY"
  }));
  if (!sb) {
    return defaults.map(course => ({ ...course, pricing_mode: "unavailable" }));
  }

  const { data, error } = await sb.rpc("get_public_course_pricing");
  if (error) {
    // Fiyat servisi hazır değilse yanlışlıkla "Ücretsiz" göstermeyiz; katalog yine çalışır.
    console.warn("Herkese açık fiyat bilgileri alınamadı:", error.message);
    return defaults.map(course => ({ ...course, pricing_mode: "unavailable" }));
  }

  const pricingByCourse = new Map((data || []).map(row => [String(row.course_id), row]));
  return defaults.map(course => {
    const row = pricingByCourse.get(String(course.id));
    return row ? {
      ...course,
      pricing_mode: row.pricing_mode,
      price_amount: row.price_amount,
      currency: row.currency || "TRY"
    } : course;
  });
}

function coursePricingLabel(course) {
  if (course?.pricing_mode === "unavailable") {
    return '<span class="course-price course-price-unavailable">Fiyat bilgisi alınamadı</span>';
  }
  if (course?.pricing_mode === "paid_draft") {
    const amount = Number(course.price_amount || 0).toLocaleString("tr-TR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return `<span class="course-price course-price-draft">Ücretli (taslak): ${esc(amount)} ${esc(course.currency || "TRY")}</span>`;
  }
  return '<span class="course-price course-price-free">Ücretsiz</span>';
}

/* MSB-AKADEMI | Taslak eğitim fiyatlandırma yönetimi
   Bu modül ödeme almaz, dekont işlemez ve eğitim erişimini değiştirmez. */
function pricingCourseOptions(selectedId = "") {
  const select = document.getElementById("pricing-course");
  if (!select) return;
  const current = selectedId || select.value;
  select.innerHTML = '<option value="">Eğitim seçin</option>' +
    (courses || []).map(course =>
      `<option value="${esc(course.id)}">${esc(course.title)}</option>`
    ).join("");
  if (current && (courses || []).some(course => String(course.id) === String(current))) {
    select.value = current;
  }
}

function resetPricingDraftForm() {
  document.getElementById("pricing-draft-form")?.reset();
  document.getElementById("pricing-mode").value = "free";
  document.getElementById("pricing-amount").value = "";
  document.getElementById("pricing-note").value = "";
  document.getElementById("pricing-course").value = "";
  document.getElementById("pricing-amount-wrap")?.classList.add("hidden");
}

async function loadAdminPricingDrafts() {
  const root = document.getElementById("admin-pricing-list");
  if (!root || !(await checkAdmin())) return;
  pricingCourseOptions();
  root.innerHTML = '<p class="muted">Taslak fiyatlandırmalar yükleniyor…</p>';
  const { data, error } = await sb.from("course_pricing_drafts")
    .select("id,course_id,pricing_mode,price_amount,currency,payment_enabled,admin_note,updated_at")
    .order("updated_at", { ascending: false });
  if (error) {
    root.innerHTML = '<p class="muted">Fiyatlandırma kayıtları alınamadı: ' + esc(explainUserError(error.message)) +
      '. Önce supabase/migrations/20261213_course_pricing_drafts.sql dosyasını veritabanına uygulayın.</p>';
    return;
  }
  root.innerHTML = (data || []).map(row => {
    const course = (courses || []).find(item => String(item.id) === String(row.course_id));
    const label = row.pricing_mode === "paid_draft"
      ? Number(row.price_amount).toLocaleString("tr-TR", {minimumFractionDigits:2, maximumFractionDigits:2}) + " " + row.currency + " · Taslak ücretli"
      : "Ücretsiz";
    return `<article class="admin-row">
      <div><b>${esc(course?.title || "Silinmiş / bulunamayan eğitim")}</b>
      <small>${esc(label)} · Ödeme: Kapalı</small>
      ${row.admin_note ? `<small>Not: ${esc(row.admin_note)}</small>` : ""}</div>
      <button type="button" class="small-btn" data-pricing-edit="${esc(row.course_id)}">Düzenle</button>
    </article>`;
  }).join("") || '<p class="muted">Henüz taslak fiyatlandırma kaydı yok.</p>';

  root.querySelectorAll("[data-pricing-edit]").forEach(button => {
    button.addEventListener("click", () => {
      const row = (data || []).find(item => String(item.course_id) === String(button.dataset.pricingEdit));
      if (!row) return;
      pricingCourseOptions(row.course_id);
      document.getElementById("pricing-mode").value = row.pricing_mode;
      document.getElementById("pricing-amount").value = row.price_amount ?? "";
      document.getElementById("pricing-note").value = row.admin_note || "";
      document.getElementById("pricing-amount-wrap").classList.toggle("hidden", row.pricing_mode !== "paid_draft");
      document.getElementById("pricing-draft-form").scrollIntoView({behavior:"smooth",block:"center"});
    });
  });
}

async function savePricingDraft(event) {
  event.preventDefault();
  if (!(await checkAdmin())) return toast("Yönetici yetkisi gerekli.", true);
  const courseId = document.getElementById("pricing-course").value;
  const mode = document.getElementById("pricing-mode").value;
  const amount = Number(document.getElementById("pricing-amount").value);
  const note = document.getElementById("pricing-note").value.trim();
  if (!courseId) return toast("Önce eğitim seçmelisin.", true);
  if (mode === "paid_draft" && (!Number.isFinite(amount) || amount <= 0)) {
    return toast("Taslak ücretli eğitim için sıfırdan büyük bir tutar gir.", true);
  }
  const payload = {
    course_id: courseId,
    pricing_mode: mode,
    price_amount: mode === "paid_draft" ? amount : 0,
    currency: "TRY",
    payment_enabled: false,
    admin_note: note || null,
    updated_by: adminUser?.id || null
  };
  const { error } = await sb.from("course_pricing_drafts").upsert(payload, {onConflict:"course_id"});
  if (error) return toast("Taslak fiyatlandırma kaydedilemedi: " + error.message, true);
  toast("Taslak fiyatlandırma kaydedildi. Ödeme ve erişim kontrolü kapalı kalmaya devam ediyor.");
  resetPricingDraftForm();
  await loadAdminPricingDrafts();
}

document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("pricing-draft-form");
  form?.addEventListener("submit", event => {
    savePricingDraft(event).catch(error => {
      console.error("Taslak fiyatlandırma hatası:", error);
      toast("Kayıt yapılamadı: " + (error?.message || String(error)), true);
    });
  });
  document.getElementById("pricing-mode")?.addEventListener("change", event => {
    document.getElementById("pricing-amount-wrap")?.classList.toggle("hidden", event.target.value !== "paid_draft");
  });
  document.getElementById("pricing-reset")?.addEventListener("click", resetPricingDraftForm);
  document.addEventListener("click", event => {
    const tab = event.target instanceof Element ? event.target.closest('[data-admin-tab="pricing"]') : null;
    if (tab) loadAdminPricingDrafts();
  });
});
