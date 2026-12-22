/* =========================================================
   MSB-ACADEMI | 5. YÖNETİM PANELİ ÇEKİRDEK İŞLEMLERİ
   Yönetici oturumu public.is_admin() veritabanı kontrolüne bağlıdır.
   ========================================================= */

function openAdminDialog() {
  document.getElementById("admin-dialog")?.showModal();
}

async function sendAdminPasswordReset() {
  const email = (document.getElementById("admin-email")?.value || "").trim().toLowerCase();
  if (!email) {
    toast("Önce yönetici e-posta adresini yaz.", true);
    return;
  }
  const redirectTo = window.location.origin + window.location.pathname;
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) return toast("Şifre sıfırlama bağlantısı gönderilemedi: " + error.message, true);
  toast("Şifre yenileme bağlantısı e-posta adresine gönderildi.");
}

async function saveRecoveredPassword(e) {
  e.preventDefault();
  const p = document.getElementById("recovery-password")?.value || "";
  const confirmP = document.getElementById("recovery-password-confirm")?.value || "";
  if (p.length < 8) return toast("Şifre en az 8 karakter olmalı.", true);
  if (p !== confirmP) return toast("Şifreler eşleşmiyor.", true);

  const { error } = await sb.auth.updateUser({ password: p });
  if (error) return toast("Şifre güncellenemedi: " + error.message, true);

  document.getElementById("password-recovery-dialog")?.close();
  document.getElementById("password-recovery-form")?.reset();
  history.replaceState(null, "", window.location.pathname);
  toast("Şifren başarıyla güncellendi. Şimdi yönetici girişi yapabilirsin.");
}

function initPasswordRecovery() {
  const dialog = document.getElementById("password-recovery-dialog");
  if (!dialog || !sb) return;

  const originalUrl = new URL(window.__msaAuthRedirectUrl || window.location.href);
  const hashParams = new URLSearchParams(
    originalUrl.hash.startsWith("#") ? originalUrl.hash.slice(1) : originalUrl.hash
  );
  const queryParams = originalUrl.searchParams;
  const isRecovery = hashParams.get("type") === "recovery" || queryParams.get("type") === "recovery";

  const open = () => {
    if (!dialog.open) {
      try {
        dialog.showModal();
      } catch (err) {
        console.error("Şifre yenileme penceresi açılamadı:", err);
      }
    }
  };

  sb.auth.onAuthStateChange(event => {
    if (event === "PASSWORD_RECOVERY") open();
  });

  if (isRecovery) {
    setTimeout(async () => {
      const { data, error } = await sb.auth.getSession();
      if (error || !data?.session) {
        toast("Şifre yenileme oturumu doğrulanamadı. Yeni bir sıfırlama bağlantısı iste.", true);
        return;
      }
      open();
    }, 0);
  }
}

async function adminLogin(e) {
  e.preventDefault();
  if (!sb) return toast("Veritabanı bağlantısı kurulamadı.", true);
  const email = (document.getElementById("admin-email")?.value || "").trim().toLowerCase();
  const password = document.getElementById("admin-password")?.value || "";
  if (!email || !password) return toast("E-posta ve şifre gerekli.", true);

  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) return toast("Yönetici girişi başarısız: " + error.message, true);

  adminUser = data.user;
  if (!(await checkAdmin())) {
    await sb.auth.signOut();
    adminUser = null;
    return toast("Bu hesapta yönetici yetkisi bulunmuyor.", true);
  }

  document.getElementById("admin-dialog")?.close();
  await showAdmin();
  toast("Yönetici oturumu açıldı.");
}

async function checkAdmin() {
  if (!sb) return false;
  const { data: userData, error: userError } = await sb.auth.getUser();
  adminUser = userData?.user || null;
  if (userError || !adminUser) return false;
  const { data, error } = await sb.rpc("is_admin");
  return !error && data === true;
}

async function showAdmin() {
  const ok = await checkAdmin();
  document.getElementById("admin-gate")?.classList.toggle("hidden", ok);
  document.getElementById("admin-content")?.classList.toggle("hidden", !ok);
  if (ok) {
    await loadAdminData();
    if (typeof loadAdminAnnouncements === "function") await loadAdminAnnouncements();
  }
}

function switchAdminTab(tab) {
  document.querySelectorAll(".admin-tabs button").forEach(b => {
    b.classList.toggle("active", b.dataset.adminTab === tab);
  });
  document.querySelectorAll(".admin-pane").forEach(p => {
    p.classList.toggle("active", p.id === "admin-tab-" + tab);
  });
}

function populateCourseSelects() {
  ["lesson-course", "question-course", "report-course"].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const old = el.value;
    el.innerHTML = courses
      .map(c => `<option value="${esc(c.id)}">${esc(c.title)}</option>`)
      .join("");
    if (old && courses.some(c => String(c.id) === String(old))) {
      el.value = old;
    }
    if (id === "question-course") {
      el.dispatchEvent(new Event("change"));
    }
  });

  ["lesson-list-course-filter", "question-list-course-filter"].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const old = el.value;
    el.innerHTML = '<option value="">Tüm eğitimler</option>' + courses
      .map(c => `<option value="${esc(c.id)}">${esc(c.title)}</option>`)
      .join("");
    if (old && courses.some(c => String(c.id) === String(old))) el.value = old;
  });
}

function renderAdminLessonList(rows = window.__msaAdminLessonRows || []) {
  const filter = document.getElementById("lesson-list-course-filter")?.value || "";
  const filtered = filter ? rows.filter(x => String(x.course_id) === String(filter)) : rows;
  const target = document.getElementById("admin-lessons-list");
  if (!target) return;
  target.innerHTML = filtered.map(x => `
    <div class="admin-row">
      <div>${esc(x.title)}<small>${esc(courses.find(c => String(c.id) === String(x.course_id))?.title || "Eğitim bilgisi yok")}</small></div>
      <button type="button" class="small-btn danger" data-delete="lessons" data-id="${esc(x.id)}">Sil</button>
    </div>`).join("") || '<p class="muted">Bu eğitimde henüz ders yok.</p>';
}

function renderAdminQuestionList(rows = window.__msaAdminQuestionRows || []) {
  const filter = document.getElementById("question-list-course-filter")?.value || "";
  const filtered = filter ? rows.filter(x => String(x.course_id) === String(filter)) : rows;
  const target = document.getElementById("admin-questions-list");
  if (!target) return;
  target.innerHTML = filtered.map(x => `
    <div class="admin-row">
      <div>${esc(x.question_text)}<small>${esc(courses.find(c => String(c.id) === String(x.course_id))?.title || "Eğitim bilgisi yok")}</small></div>
      <button type="button" class="small-btn danger" data-delete="quiz_questions" data-id="${esc(x.id)}">Sil</button>
    </div>`).join("") || '<p class="muted">Bu eğitimde henüz sınav sorusu yok.</p>';
}

async function saveCourse(e) {
  e.preventDefault();
  if (!(await checkAdmin())) return toast("Yönetici yetkisi gerekli.", true);

  const id = (document.getElementById("admin-course-id")?.value || "").trim();
  const payload = {
    title: (document.getElementById("admin-course-title")?.value || "").trim(),
    category: (document.getElementById("admin-course-category")?.value || "").trim() || "Genel",
    audience_type: document.getElementById("admin-course-audience")?.value || "all",
    daily_limit: Math.max(1, Number(document.getElementById("admin-course-limit")?.value || 2)),
    passing_score: Math.min(100, Math.max(0, Number(document.getElementById("admin-course-score")?.value || 70))),
    validity_days: Math.max(1, Number(document.getElementById("admin-course-validity")?.value || 1095)),
    max_attempts: Math.max(1, Number(document.getElementById("admin-course-attempts")?.value || 3)),
    certificate_type: document.getElementById("admin-course-cert")?.value || "Başarı Sertifikası",
    certificate_template: document.getElementById("admin-course-template")?.value || "classic",
    cover_image_url: (document.getElementById("admin-course-cover")?.value || "").trim() || null,
    description: (document.getElementById("admin-course-description")?.value || "").trim(),
    is_published: Boolean(document.getElementById("admin-course-published")?.checked)
  };

  if (!payload.title) return toast("Eğitim adı zorunludur.", true);

  const saveCoursePayload = body => id
    ? sb.from("courses").update(body).eq("id", id)
    : sb.from("courses").insert(body);

  let saveResult = await saveCoursePayload(payload);
  let templateColumnMissing = false;
  if (saveResult.error && /certificate_template|schema cache/i.test(saveResult.error.message || "")) {
    const compatiblePayload = { ...payload };
    delete compatiblePayload.certificate_template;
    saveResult = await saveCoursePayload(compatiblePayload);
    templateColumnMissing = !saveResult.error;
  }
  if (saveResult.error) return toast("Eğitim kaydedilemedi: " + saveResult.error.message, true);

  e.target.reset();
  document.getElementById("admin-course-id").value = "";
  await loadCourses();
  await loadAdminData();
  toast(templateColumnMissing
    ? "Eğitim kaydedildi. Belge şablonunu kalıcı kaydetmek için Supabase migration dosyasını çalıştırmalısın."
    : "Eğitim kaydedildi.");
}

async function saveLesson(e) {
  e.preventDefault();
  if (!(await checkAdmin())) return toast("Yönetici yetkisi gerekli.", true);

  const courseId = document.getElementById("lesson-course")?.value;
  const requestedOrder = Math.max(1, Number(document.getElementById("lesson-order")?.value || 1));
  const payload = {
    course_id: courseId,
    title: (document.getElementById("lesson-title")?.value || "").trim(),
    video_url: (document.getElementById("lesson-video")?.value || "").trim() || null,
    content_text: (document.getElementById("lesson-content")?.value || "").trim(),
    order_no: requestedOrder,
    duration_min: Math.max(1, Number(document.getElementById("lesson-duration")?.value || 10)),
    is_required: true,
    is_published: true
  };

  if (!payload.course_id || !payload.title || !payload.content_text) {
    return toast("Eğitim, ders başlığı ve ders metni zorunludur.", true);
  }

  const { data: sameOrder, error: orderError } = await sb
    .from("lessons")
    .select("id")
    .eq("course_id", courseId)
    .eq("order_no", requestedOrder)
    .limit(1);

  if (orderError) return toast("Ders sırası kontrol edilemedi: " + orderError.message, true);

  if (sameOrder?.length) {
    const { data: lastRows, error: lastError } = await sb
      .from("lessons")
      .select("order_no")
      .eq("course_id", courseId)
      .order("order_no", { ascending: false })
      .limit(1);
    if (lastError) return toast("Son ders sırası alınamadı: " + lastError.message, true);
    payload.order_no = Math.max(0, Number(lastRows?.[0]?.order_no) || 0) + 1;
  }

  const { error } = await sb.from("lessons").insert(payload);
  if (error) return toast("Ders kaydedilemedi: " + error.message, true);

  e.target.reset();
  document.getElementById("lesson-order").value = "1";
  document.getElementById("lesson-duration").value = "10";
  await loadAdminData();
  toast(payload.order_no === requestedOrder
    ? "Ders kaydedildi."
    : "Seçilen sıra dolu olduğu için ders listenin sonuna eklendi (" + payload.order_no + ").");
}
async function saveQuestion(e) {
  e.preventDefault();
  if (!(await checkAdmin())) return toast("Yönetici yetkisi gerekli.", true);

  const courseId = document.getElementById("question-course")?.value;
  if (!courseId) return toast("Eğitim seçmelisin.", true);

  const { data: lastRows, error: lastError } = await sb
    .from("quiz_questions")
    .select("order_no")
    .eq("course_id", courseId)
    .order("order_no", { ascending: false })
    .limit(1);

  if (lastError) return toast("Soru sırası alınamadı: " + lastError.message, true);

  const payload = {
    course_id: courseId,
    question_text: (document.getElementById("question-text")?.value || "").trim(),
    option_a: (document.getElementById("opt-a")?.value || "").trim(),
    option_b: (document.getElementById("opt-b")?.value || "").trim(),
    option_c: (document.getElementById("opt-c")?.value || "").trim(),
    option_d: (document.getElementById("opt-d")?.value || "").trim(),
    order_no: (Number(lastRows?.[0]?.order_no) || 0) + 1
  };

  if (!payload.question_text || !payload.option_a || !payload.option_b || !payload.option_c || !payload.option_d) {
    return toast("Soru metni ve tüm şıklar (A, B, C, D) zorunludur.", true);
  }

  const { data: question, error } = await sb
    .from("quiz_questions")
    .insert(payload)
    .select("id")
    .single();
  if (error) return toast("Soru kaydedilemedi: " + error.message, true);

  const correctOption = document.getElementById("correct-option")?.value || "A";
  const { error: keyError } = await sb
    .from("quiz_answer_keys")
    .insert({ question_id: question.id, correct_option: correctOption });

  if (keyError) {
    await sb.from("quiz_questions").delete().eq("id", question.id);
    return toast("Doğru cevap kaydedilemedi; soru kaydı geri alındı: " + keyError.message, true);
  }

  e.target.reset();
  await loadAdminData();
  toast("Soru ve doğru cevabı kaydedildi.");
}

async function saveAllowedStudent(e) {
  e.preventDefault();
  if (!(await checkAdmin())) return toast("Yönetici yetkisi gerekli.", true);

  const identityType = document.getElementById("allow-identity-type")?.value || "sicil";
  const identityNumber = normalizeId(document.getElementById("allow-id")?.value || "");
  if (!identityNumber) return toast("Sicil / T.C. numarası zorunludur.", true);

  let internalEmail;
  try {
    internalEmail = await identityLoginEmail(identityType, identityNumber);
  } catch (err) {
    return toast(err.message || "Hesap kodu oluşturulamadı.", true);
  }

  const payload = {
    p_identity_type: identityType,
    p_identity_number: identityNumber,
    p_full_name: (document.getElementById("allow-name")?.value || "").trim(),
    p_rank: (document.getElementById("allow-rank")?.value || "").trim() || null,
    p_user_type: document.getElementById("allow-type")?.value || "corporate",
    p_email: internalEmail,
    p_phone: (document.getElementById("allow-phone")?.value || "").trim() || null
  };

  if (!payload.p_full_name) return toast("Ad Soyad zorunludur.", true);

  const { error } = await sb.rpc("admin_add_allowed_student", payload);
  if (error) return toast("Kullanıcı eklenemedi: " + error.message, true);

  e.target.reset();
  await loadAdminData();
  toast("İzin listesi güncellendi.");
}

function parseApplicantMessage(raw) {
  const text = String(raw || "");
  if (!text.startsWith("[KATILIM_BASVURU_V1]\n")) return null;
  const type = text.match(/Kimlik Türü: (sicil|tc)/i)?.[1]?.toLowerCase();
  const number = text.match(/Kimlik No: ([^\n]+)/)?.[1]?.trim();
  const phone = text.match(/Telefon: ([^\n]*)/)?.[1]?.trim() || "";
  const body = text.split("[BAŞVURU MESAJI]\n")[1] || "";
  if (!type || !number) return null;
  return { identityType: type, identityNumber: number, phone, message: body };
}

async function addApplicantToAllowList(id) {
  if (!(await checkAdmin())) return toast("Yönetici yetkisi gerekli.", true);
  const { data: applicant, error: fetchError } = await sb
    .from("support_messages")
    .select("*")
    .eq("id", id)
    .single();
  if (fetchError || !applicant) return toast("Başvuru bilgileri alınamadı: " + (fetchError?.message || ""), true);

  const details = parseApplicantMessage(applicant.message);
  if (!details) return toast("Başvuruda geçerli kimlik bilgisi bulunamadı.", true);
  if (applicant.status === "Onaylandi") return toast("Bu başvuru zaten işleme alınmış.", true);

  const selectedType = document.getElementById("applicant-identity-type-" + id)?.value || details.identityType;
  const selectedNumber = normalizeId(document.getElementById("applicant-identity-number-" + id)?.value || "");
  if (!["tc", "sicil"].includes(selectedType)) return toast("Geçerli bir kimlik türü seçmelisin.", true);
  if (!selectedNumber) return toast("Kimlik numarası boş olamaz.", true);
  if (!confirm("Bu başvuru " + (selectedType === "tc" ? "T.C. Kimlik" : "Sicil") + " türü ve girilen numarayla izin listesine eklenecek. Bilgileri kontrol ettin mi?")) return;

  let internalEmail;
  try {
    internalEmail = await identityLoginEmail(selectedType, selectedNumber);
  } catch (err) {
    return toast(err.message || "Hesap kodu oluşturulamadı.", true);
  }

  const { error } = await sb.rpc("admin_add_allowed_student", {
    p_identity_type: selectedType,
    p_identity_number: selectedNumber,
    p_full_name: applicant.full_name,
    p_rank: null,
    p_user_type: "corporate",
    p_email: internalEmail,
    p_phone: details.phone || null
  });
  if (error) return toast("İzin listesine eklenemedi: " + error.message, true);

  const { error: statusError } = await sb
    .from("support_messages")
    .update({ status: "Onaylandi" })
    .eq("id", id);
  if (statusError) {
    toast("Kişi izin listesine eklendi ancak başvuru durumu güncellenemedi: " + statusError.message, true);
  } else {
    toast("Başvuru sahibi izin listesine eklendi.");
  }
  await loadAdminData();
}

async function deleteRow(table, id) {
  if (!(await checkAdmin())) return toast("Yönetici yetkisi gerekli.", true);
  if (!confirm("Bu kayıt kalıcı olarak silinsin mi?")) return;

  const { error } = await sb.from(table).delete().eq("id", id);
  if (error) return toast("Silinemedi: " + error.message, true);

  await loadAdminData();
  await loadCourses();
  toast("Kayıt silindi.");
}

async function loadAdminData() {
  if (!(await checkAdmin())) return;

  const queries = [
    ["Eğitimler", sb.from("courses").select("*").order("created_at", { ascending: false })],
    ["Dersler", sb.from("lessons").select("id,title,course_id,order_no").order("order_no", { ascending: true })],
    ["Sınav soruları", sb.from("quiz_questions").select("id,question_text,course_id").order("order_no", { ascending: true })],
    ["İzin listesi", sb.from("allowed_students").select("id,identity_type,identity_last4,full_name,rank,user_type,email,phone,is_active,created_at").order("created_at", { ascending: false })],
    ["Başvurular", sb.from("support_messages").select("*").order("created_at", { ascending: false })]
  ];

  const results = await Promise.all(queries.map(x => x[1]));
  const [cr, le, qu, st, ap] = results;

  results.forEach((r, i) => {
    if (r.error) console.error(queries[i][0] + " yüklenemedi:", r.error);
  });

  if (cr.error) {
    toast("Eğitimler yüklenemedi: " + cr.error.message, true);
    return;
  }

  document.getElementById("admin-courses-list").innerHTML =
    (cr.data || [])
      .map(
        c => `
      <div class="admin-row">
        <div>
          <b>${esc(c.title)}</b>
          <small>${esc(c.category)} · ${esc(c.audience_type || "all")} · ${c.is_published ? "Yayında" : "Taslak"}</small>
        </div>
        <div>
          <button type="button" class="small-btn" data-edit-course="${esc(c.id)}">Düzenle</button>
          <button type="button" class="small-btn danger" data-delete="courses" data-id="${esc(c.id)}">Sil</button>
        </div>
      </div>`
      )
      .join("") || '<p class="muted">Eğitim yok.</p>';

  populateCourseSelects();

  if (le.error) {
    document.getElementById("admin-lessons-list").textContent = "Dersler yüklenemedi: " + le.error.message;
  } else {
    window.__msaAdminLessonRows = le.data || [];
    renderAdminLessonList();
  }

  if (qu.error) {
    document.getElementById("admin-questions-list").textContent = "Sorular yüklenemedi: " + qu.error.message;
  } else {
    window.__msaAdminQuestionRows = qu.data || [];
    renderAdminQuestionList();
  }

  document.getElementById("admin-students-list").innerHTML = st.error
    ? "İzin listesi yüklenemedi: " + esc(st.error.message)
    : (st.data || [])
        .map(
          x => `
      <div class="admin-row">
        <div>
          <b>${esc(x.full_name)}</b>
          <small>${esc(x.identity_type)} · ••••${esc(x.identity_last4)} · ${esc(x.user_type || "")}${x.rank ? " · " + esc(x.rank) : ""}</small>
        </div>
        <button type="button" class="small-btn danger" data-delete="allowed_students" data-id="${esc(x.id)}">Sil</button>
      </div>`
        )
        .join("") || '<p class="muted">Kayıt yok.</p>';

  document.getElementById("admin-applications-list").innerHTML = ap.error
    ? "Başvurular yüklenemedi: " + esc(ap.error.message)
    : (ap.data || [])
        .map(x => {
          const details = parseApplicantMessage(x.message);
          const status = x.status || "Bekliyor";
          return `
            <div class="admin-row">
              <div>
                <b>${esc(x.full_name)}</b>
                <small>${esc(x.topic)} · Başvurudaki kimlik: ${esc(details?.identityType === "tc" ? "T.C. Kimlik" : details?.identityType === "sicil" ? "Sicil" : "Kimlik bilgisi yok")}${details?.identityNumber ? " · " + esc(details.identityNumber) : ""}${details?.phone ? " · Tel: " + esc(details.phone) : ""}</small>
                <small>${esc(details?.message || x.message || "")}</small>
                ${details && status !== "Onaylandi" ? `<div class="form-grid" style="margin-top:10px">
                  <label>İzin listesine eklenecek kimlik türü
                    <select id="applicant-identity-type-${esc(x.id)}" class="field">
                      <option value="sicil" ${details.identityType === "sicil" ? "selected" : ""}>Sicil</option>
                      <option value="tc" ${details.identityType === "tc" ? "selected" : ""}>T.C. Kimlik</option>
                    </select>
                  </label>
                  <label>Kimlik numarası
                    <input id="applicant-identity-number-${esc(x.id)}" class="field" value="${esc(details.identityNumber)}" autocomplete="off" autocapitalize="characters" spellcheck="false">
                  </label>
                </div>` : ""}
              </div>
              <div>
                <span>${esc(status)}</span>
                ${details && status !== "Onaylandi" ? `<button type="button" class="small-btn" data-add-applicant="${esc(x.id)}">Kontrol Et ve İzin Listesine Ekle</button>` : ""}
              </div>
            </div>`;
        })
        .join("") || '<p class="muted">Başvuru yok.</p>';

  document.querySelectorAll("[data-delete]").forEach(b => {
    b.onclick = () => deleteRow(b.dataset.delete, b.dataset.id);
  });
  document.querySelectorAll("[data-edit-course]").forEach(b => {
    b.onclick = () => editCourse(b.dataset.editCourse);
  });
  document.querySelectorAll("[data-add-applicant]").forEach(b => {
    b.onclick = () => addApplicantToAllowList(b.dataset.addApplicant);
  });

  if (le.error || qu.error || st.error || ap.error) {
    toast("Bazı yönetim listeleri yüklenemedi. Ayrıntılar ilgili sekmede gösteriliyor.", true);
  }
}

function editCourse(id) {
  const c = courses.find(x => String(x.id) === String(id));
  if (!c) return;

  document.getElementById("admin-course-id").value = c.id;
  document.getElementById("admin-course-title").value = c.title || "";
  document.getElementById("admin-course-category").value = c.category || "Genel";
  document.getElementById("admin-course-audience").value = c.audience_type || "all";
  document.getElementById("admin-course-limit").value = c.daily_limit || 2;
  document.getElementById("admin-course-score").value = c.passing_score || 70;
  document.getElementById("admin-course-attempts").value = c.max_attempts || 3;
  document.getElementById("admin-course-validity").value = c.validity_days || 1095;
  document.getElementById("admin-course-cert").value = c.certificate_type || "Katılım Belgesi";
  document.getElementById("admin-course-template").value = c.certificate_template || "classic";
  document.getElementById("admin-course-cover").value = c.cover_image_url || "";
  document.getElementById("admin-course-description").value = c.description || "";
  document.getElementById("admin-course-published").checked = Boolean(c.is_published);

  switchAdminTab("courses");
  window.scrollTo({ top: 400, behavior: "smooth" });
}


/* Yönetici panelinden güvenli çıkış */
async function logoutAdmin() {
  if (!sb) return toast("Oturum bağlantısı bulunamadı.", true);
  const button = document.getElementById("admin-logout");
  if (button) button.disabled = true;
  const { error } = await sb.auth.signOut();
  if (error) {
    if (button) button.disabled = false;
    return toast("Yönetici oturumu kapatılamadı: " + error.message, true);
  }
  adminUser = null;
  document.getElementById("admin-content")?.classList.add("hidden");
  document.getElementById("admin-gate")?.classList.remove("hidden");
  document.getElementById("admin-login-form")?.reset();
  if (button) button.disabled = false;
  toast("Yönetici oturumu kapatıldı.");
  showView("home");
}

document.getElementById("admin-logout")?.addEventListener("click", logoutAdmin);
