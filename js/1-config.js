/* Ortak ayarlar ve yardımcılar. Tarayıcıda yalnızca Supabase publishable anahtarı bulunur. */
const DEFAULT_SUPABASE_URL = "https://mhvpckmdskdxohswvwfj.supabase.co";
const DEFAULT_SUPABASE_ANON_KEY = "sb_publishable_VnwmtUfV0w1DEQWJTBqkyg_9v154oNC";
const SITE_VERSION = "1.2.0";

let sb = null;
let courses = [];
let categories = [];
let currentCourse = null;
let currentLessons = [];
let currentProgress = null;
let student = null;
let adminUser = null;

function initSupabase() {
  if (!window.supabase) {
    setConnection(false, "Supabase kitaplığı yüklenemedi");
    return false;
  }
  try {
    window.__msaAuthRedirectUrl = window.location.href;
    sb = window.supabase.createClient(DEFAULT_SUPABASE_URL, DEFAULT_SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    });
    setConnection(true, "Supabase hazır");
    return true;
  } catch (e) {
    console.error(e);
    setConnection(false, "Bağlantı kurulamadı");
    return false;
  }
}

function setConnection(ok, label) {
  const d = document.getElementById("connection-dot");
  const l = document.getElementById("connection-label");
  if (d && l) {
    d.parentElement.classList.toggle("ok", ok);
    l.textContent = label;
  }
}

/* Teknik hata ayrıntılarını kullanıcıya göstermeden anlaşılır yönlendirmeye çevirir. */
function explainUserError(message) {
  const raw = String(message ?? "").trim();
  if (!raw) return "İşlem tamamlanamadı. Lütfen tekrar deneyin.";

  const prefixMatch = raw.match(/^([^:]{3,80}):\\s*/);
  const context = prefixMatch ? prefixMatch[1].trim() : "";
  const source = prefixMatch ? raw.slice(prefixMatch[0].length) : raw;
  const value = source.toLowerCase();

  let explanation = "";
  if (/23505|duplicate key|already exists|unique constraint/.test(value)) {
    explanation = "Bu kayıt zaten mevcut. Listeyi yenileyip mevcut kaydı kontrol edin.";
  } else if (/23503|foreign key|violates.*constraint/.test(value)) {
    explanation = "İşlem ilişkili bir kayıt bulunamadığı için tamamlanamadı. Sayfayı yenileyin; sorun sürerse yöneticiye bildirin.";
  } else if (/42501|permission denied|row-level security|rls/.test(value)) {
    explanation = "Bu işlem için gerekli erişim izni bulunamadı. Hesabınızın yetkisini kontrol etmesi için yöneticiye başvurun.";
  } else if (/23514|check constraint|invalid input syntax|22p02/.test(value)) {
    explanation = "Girilen bilgiler sistemin kabul ettiği biçime uygun değil. Alanları kontrol edip tekrar deneyin.";
  } else if (/pgrst|schema cache|42p01|42703|does not exist|could not find the/.test(value)) {
    explanation = "Sistem verileri işlerken bir yapılandırma sorunu yaşadı. Lütfen daha sonra tekrar deneyin; devam ederse yöneticiye bildirin.";
  } else if (/invalid login credentials|user not found|invalid password/.test(value)) {
    explanation = "Giriş bilgileri doğrulanamadı. Sicil/T.C. numaranızı ve şifrenizi kontrol edin.";
  } else if (/jwt|refresh token|session.*(missing|expired)|token.*expired/.test(value)) {
    explanation = "Oturumunuzun süresi dolmuş olabilir. Yeniden giriş yapıp tekrar deneyin.";
  } else if (/failed to fetch|networkerror|network request|fetch failed| bağlantı|network/.test(value)) {
    explanation = "Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.";
  } else if (/rate limit|too many requests|429/.test(value)) {
    explanation = "Kısa sürede çok fazla işlem yapıldı. Birkaç dakika bekleyip tekrar deneyin.";
  } else if (/timeout|timed out|aborted/.test(value)) {
    explanation = "İşlem zamanında tamamlanamadı. Biraz bekleyip tekrar deneyin.";
  } else if (/supabase|postgrest|authapierror|sqlstate|\b(error|exception)\b/.test(value)) {
    explanation = "Sistem isteği tamamlayamadı. Birkaç dakika sonra tekrar deneyin; sorun sürerse yöneticiye bildirin.";
  } else {
    return raw;
  }

  return (context ? context + ". " : "") + explanation;
}

function toast(msg, error = false) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = error ? explainUserError(msg) : msg;
  el.className = "toast show" + (error ? " error" : "");
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => {
    el.className = "toast";
  }, 3500);
}

function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function normalizeId(v) {
  return String(v || "").trim().replace(/\s+/g, "").toUpperCase();
}

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function showView(name, title) {
  document.querySelectorAll(".view").forEach(x => x.classList.remove("active"));
  document.getElementById("view-" + name)?.classList.add("active");
  document.querySelectorAll(".nav-link").forEach(x => x.classList.toggle("active", x.dataset.view === name));
  const titleEl = document.getElementById("page-title");
  if (titleEl) {
    titleEl.textContent = title || ({
      home: "Ana Sayfa",
      about: "Hakkında / İlk Kullanım",
      dashboard: "Katılımcı Paneli",
      courses: "Eğitim Kataloğu",
      calendar: "Eğitim Takvimi",
      "my-certs": "Belgelerim",
      verify: "Belge Doğrulama",
      contact: "Başvuru / İletişim",
      profile: "Profilim",
      admin: "Yönetim Paneli",
      course: "Eğitim Detayı",
      classroom: "Derslik"
    }[name] || "Msb-Academi");
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function canAccessCourse(c) {
  if (!c || c.is_published !== true) return false;
  const audience = c.audience_type || "all";
  if (audience === "all") return true;
  if (!student) return false;
  const userType = (student.user_type || "").toLowerCase();
  return audience === userType;
}

async function loadCourses() {
  if (!sb) return;
  const { data, error } = await sb
    .from("courses")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) {
    console.error(error);
    toast("Eğitimler alınamadı: " + error.message, true);
    return;
  }
  courses = typeof applyPublicCoursePricing === "function"
    ? await applyPublicCoursePricing(data || [])
    : (data || []);
  if (typeof renderCourseGrids === "function") renderCourseGrids();
  if (typeof populateCourseSelects === "function") populateCourseSelects();
}
