/* Ortak ayarlar ve yardımcılar. Yalnızca publishable/anon anahtar kullanılır. */
const DEFAULT_SUPABASE_URL = "https://mhvpckmdskdxohswvwfj.supabase.co";
const DEFAULT_SUPABASE_ANON_KEY = "sb_publishable_VnwmtUfV0w1DEQWJTBqkyg_9v154oNC";
const SITE_VERSION = "1.0.2";
let sb = null, courses = [], categories = [], currentCourse = null, currentLessons = [], currentProgress = null;
let student = JSON.parse(localStorage.getItem("msa_student") || "null");
let adminUser = null;

function initSupabase(){
  if(!window.supabase){setConnection(false,"Supabase kitaplığı yüklenemedi");return false;}
  try{window.__msaAuthRedirectUrl=window.location.href;sb=window.supabase.createClient(DEFAULT_SUPABASE_URL,DEFAULT_SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:true,detectSessionInUrl:true}});setConnection(true,"Supabase hazır");return true;}
  catch(e){console.error(e);setConnection(false,"Bağlantı kurulamadı");return false;}
}
function setConnection(ok,label){const d=document.getElementById("connection-dot"),l=document.getElementById("connection-label");if(d&&l){d.parentElement.classList.toggle("ok",ok);l.textContent=label;}}
function toast(msg,error=false){const el=document.getElementById("toast");if(!el)return;el.textContent=msg;el.className="toast show"+(error?" error":"");clearTimeout(window.__toastTimer);window.__toastTimer=setTimeout(()=>el.className="toast",3500);}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function normalizeId(v){return String(v||"").trim().toUpperCase();}
function todayISO(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;}
function showView(name,title){document.querySelectorAll(".view").forEach(x=>x.classList.remove("active"));document.getElementById("view-"+name)?.classList.add("active");document.querySelectorAll(".nav-link").forEach(x=>x.classList.toggle("active",x.dataset.view===name));document.getElementById("page-title").textContent=title||({home:"Ana Sayfa",courses:"Eğitim Kataloğu","my-certs":"Belgelerim",verify:"Belge Doğrulama",contact:"Başvuru / İletişim",profile:"Profilim",admin:"Yönetim Paneli",course:"Eğitim Detayı",classroom:"Derslik"}[name]||"Msb-Academi");window.scrollTo({top:0,behavior:"smooth"});}
function canAccessCourse(c){if(!student)return false;const t=student.user_type||"civil";return c.audience_type==="all"||!c.audience_type||c.audience_type===t;}
async function loadCourses(){if(!sb)return;const {data,error}=await sb.from("courses").select("*").order("created_at",{ascending:false});if(error){console.error(error);toast("Eğitimler alınamadı: "+error.message,true);return;}courses=data||[];renderCourseGrids();populateCourseSelects();}
