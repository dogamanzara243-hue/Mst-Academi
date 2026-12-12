function openLogin() {
  document.getElementById("login-dialog")?.showModal();
}

/* Katılımcı hesabı: personel/kimlik numarasından türetilen dahili Supabase hesabı + parola. */
async function identityLoginEmail(type, number) {
  const cleanType = String(type || "").trim().toLowerCase();
  const cleanNumber = normalizeId(number);
  if (!cleanNumber) throw new Error("Sicil / T.C. numarası gerekli.");
  if (!crypto?.subtle) throw new Error("Güvenli hesap kodu üretilemedi. Güncel bir tarayıcı kullan.");
  const normalized = `${cleanType.toUpperCase()}:${cleanNumber}`;
  const bytes = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hex = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
  return "u-" + hex + "@login.msb-academi.invalid";
}

function loginIdentityValues() {
  return {
    type: document.getElementById("login-identity-type")?.value || "sicil",
    number: normalizeId(document.getElementById("login-id")?.value || "")
  };
}

async function attachStudentIdentity() {
  const { type, number } = loginIdentityValues();
  const name = (document.getElementById("login-name")?.value || "").trim();
  if (!number) return toast("Sicil/T.C. numaranı gir.", true);

  const { data, error } = await sb.rpc("link_student_profile", {
    p_identity_type: type,
    p_identity_number: number,
    p_full_name: name || null
  });
  if (error) return toast("Katılımcı eşleştirmesi yapılamadı: " + error.message, true);

  student = data;
  renderSession();
  document.getElementById("login-dialog")?.close();
  toast("Katılımcı oturumu açıldı.");
  await loadCourses();
  showView("courses");
}

async function loginStudent(e) {
  e.preventDefault();
  if (!sb) return toast("Veritabanı bağlantısı kurulamadı. Sayfayı yenileyip tekrar dene.", true);
  const { type, number } = loginIdentityValues();
  const password = document.getElementById("login-password")?.value || "";
  if (!number) return toast("Sicil / T.C. numaranı gir.", true);
  if (!password) return toast("Şifreni gir.", true);

  try {
    const email = await identityLoginEmail(type, number);
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) {
      const msg = error.message || "";
      if (/email not confirmed/i.test(msg)) {
        return toast("Sistemde e-posta doğrulaması hâlâ açık. Yönetici Supabase'den Confirm email ayarını kapatmalı.", true);
      }
      if (/invalid login credentials/i.test(msg)) {
        return toast("Sicil/T.C. numarası veya şifre hatalı. İlk kez giriş yapıyorsan önce İlk kez kayıt ol düğmesini kullan.", true);
      }
      return toast("Giriş başarısız: " + msg, true);
    }
    await attachStudentIdentity();
  } catch (err) {
    toast("Giriş yapılamadı: " + (err?.message || String(err)), true);
  }
}

async function registerStudent() {
  if (!sb) return toast("Veritabanı bağlantısı kurulamadı. Sayfayı yenileyip tekrar dene.", true);
  const { type, number } = loginIdentityValues();
  const password = document.getElementById("login-password")?.value || "";
  if (!number) return toast("Kayıt öncesinde Sicil / T.C. numaranı gir.", true);
  if (password.length < 8) return toast("Kendine en az 8 karakterli bir şifre belirle.", true);

  const button = document.getElementById("student-register");
  if (button) {
    button.disabled = true;
    button.textContent = "Hesap oluşturuluyor…";
  }

  try {
    const email = await identityLoginEmail(type, number);
    const { data, error } = await sb.auth.signUp({ email, password });
    if (error) {
      const msg = error.message || "";
      if (/already registered|already exists/i.test(msg)) {
        return toast("Bu sicil/T.C. için hesap zaten var. Sicil/T.C. ve şifrenle Giriş yap bölümünü kullan.", true);
      }
      if (/rate limit/i.test(msg)) {
        return toast("Supabase e-posta sınırına takıldı. Confirm email ayarı kapatılmadan kayıt tamamlanamaz.", true);
      }
      return toast("Hesap oluşturulamadı: " + msg, true);
    }
    if (!data.session) {
      toast("Hesap açıldı ancak Supabase e-posta doğrulaması istiyor. Yönetici Confirm email ayarını kapatmalı.", true);
      return;
    }
    await attachStudentIdentity();
  } catch (err) {
    toast("Kayıt sırasında hata: " + (err?.message || String(err)), true);
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "İlk kez kayıt ol";
    }
  }
}

async function restoreStudentSession() {
  if (!sb) return;
  const { data, error } = await sb.auth.getSession();
  if (error || !data?.session) return;
  const { data: p } = await sb
    .from("profiles")
    .select("id,full_name,rank,user_type,email,phone,bio,identity_type,identity_last4")
    .eq("id", data.session.user.id)
    .maybeSingle();
  if (p) {
    student = p;
    renderSession();
  }
}

function renderSession() {
  const side = document.getElementById("side-user");
  const login = document.getElementById("login-open");
  const logout = document.getElementById("logout");
  const top = document.getElementById("top-login");

  if (student) {
    if (side) {
      side.textContent = `${student.full_name || "Katılımcı"} · ${(student.identity_type || "Katılımcı").toUpperCase()} ••••${student.identity_last4 || ""}`;
    }
    login?.classList.add("hidden");
    logout?.classList.remove("hidden");
    top?.classList.add("hidden");
  } else {
    if (side) side.textContent = "Misafir kullanıcı";
    login?.classList.remove("hidden");
    logout?.classList.add("hidden");
    top?.classList.remove("hidden");
  }
  fillProfile();
}

async function logoutStudent() {
  if (sb) await sb.auth.signOut();
  student = null;
  renderSession();
  toast("Oturum kapatıldı.");
  showView("home");
}

function fillProfile() {
  if (!student) return;
  const map = {
    "profile-name": student.full_name,
    "profile-id": `${student.identity_type || ""} ••••${student.identity_last4 || ""}`.trim(),
    "profile-rank": student.rank,
    "profile-phone": student.phone,
    "profile-bio": student.bio
  };
  Object.entries(map).forEach(([id, v]) => {
    const el = document.getElementById(id);
    if (el) el.value = v || "";
  });
}

async function saveProfile(e) {
  e.preventDefault();
  if (!student) return toast("Önce giriş yapmalısın.", true);
  const payload = {
    full_name: (document.getElementById("profile-name")?.value || "").trim(),
    rank: (document.getElementById("profile-rank")?.value || "").trim(),
    phone: (document.getElementById("profile-phone")?.value || "").trim(),
    bio: (document.getElementById("profile-bio")?.value || "").trim()
  };
  if (!payload.full_name) return toast("Ad Soyad boş bırakılamaz.", true);

  const { error } = await sb.from("profiles").update(payload).eq("id", student.id);
  if (error) return toast("Profil güncellenemedi: " + error.message, true);

  student = { ...student, ...payload };
  renderSession();
  toast("Profil güncellendi.");
}

async function submitContact(e) {
  e.preventDefault();
  if (!sb) return toast("Veritabanı bağlantısı yok.", true);

  const identityType = document.getElementById("contact-identity-type")?.value || "sicil";
  const identityNumber = normalizeId(document.getElementById("contact-identity-number")?.value || "");
  const phone = (document.getElementById("contact-phone")?.value || "").trim();
  const message = (document.getElementById("contact-message")?.value || "").trim();
  const payload = {
    user_id: student?.id || null,
    full_name: (document.getElementById("contact-name")?.value || "").trim(),
    email: (document.getElementById("contact-email")?.value || "").trim() || null,
    topic: document.getElementById("contact-topic")?.value || "Diğer",
    message: [
      "[KATILIM_BASVURU_V1]",
      "Kimlik Türü: " + identityType,
      "Kimlik No: " + identityNumber,
      "Telefon: " + (phone || ""),
      "[BAŞVURU MESAJI]",
      message
    ].join("\n"),
    status: "Bekliyor"
  };

  if (!payload.full_name || !message || !identityNumber) {
    return toast("Ad Soyad, kimlik numarası ve mesaj zorunludur.", true);
  }
  if (!["sicil", "tc"].includes(identityType)) return toast("Kimlik türü geçersiz.", true);
  if (identityNumber.length > 20 || message.length > 3500) return toast("Kimlik numarası veya mesaj izin verilen uzunluğu aşıyor.", true);

  const { error } = await sb.from("support_messages").insert(payload);
  if (error) return toast("Başvuru gönderilemedi: " + error.message, true);

  const telegramText = [
    "📩 Yeni katılım başvurusu",
    "Ad Soyad: " + payload.full_name,
    "Kimlik Türü: " + identityType.toUpperCase(),
    "Kimlik No: ••••" + identityNumber.slice(-4),
    "Telefon: " + (phone || "Belirtilmedi"),
    "E-posta: " + (payload.email || "Belirtilmedi"),
    "Kullanıcı: " + (payload.user_id ? "Giriş yapmış" : "Misafir"),
    "",
    message
  ].join("\n");

  const { error: telegramError } = await sb.functions.invoke("telegram-notify", {
    body: { message: telegramText }
  });

  e.target.reset();
  if (telegramError) {
    console.error("Telegram bildirimi gönderilemedi:", telegramError);
    toast("Başvurun kaydedildi ancak Telegram bildirimi gönderilemedi. Yöneticiye iletildi.", true);
    return;
  }
  toast("Başvurun alındı ve yetkili birime iletildi.");
}
