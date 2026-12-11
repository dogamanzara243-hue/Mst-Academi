/* Öğrenci oturumu Supabase Auth + izin listesi eşleştirmesiyle kurulur. */
function openLogin(){document.getElementById("login-dialog").showModal();}
async function attachStudentIdentity(){const type=document.getElementById("login-identity-type").value,number=normalizeId(document.getElementById("login-id").value),name=document.getElementById("login-name").value.trim();if(!number)return toast("Sicil/T.C. numaranı gir.",true);const {data,error}=await sb.rpc("link_student_profile",{p_identity_type:type,p_identity_number:number,p_full_name:name||null});if(error)return toast("Katılımcı eşleştirmesi yapılamadı: "+error.message,true);student=data;renderSession();document.getElementById("login-dialog").close();toast("Katılımcı oturumu açıldı.");await loadCourses();showView("courses");}
async function loginStudent(e){
 e.preventDefault();
 if(!sb)return toast("Veritabanı bağlantısı kurulamadı. Sayfayı yenileyip tekrar dene.",true);
 const email=document.getElementById("login-email").value.trim().toLowerCase();
 const password=document.getElementById("login-password").value;
 if(!email||!password)return toast("E-posta ve şifre alanlarını doldur.",true);
 if(!document.getElementById("login-id").value.trim())return toast("Sicil / T.C. numaranı da gir.",true);
 const {error}=await sb.auth.signInWithPassword({email,password});
 if(error){
  const msg=error.message||"";
  if(/email not confirmed/i.test(msg))return toast("E-posta henüz doğrulanmamış. Gelen kutundaki Supabase doğrulama bağlantısını aç.",true);
  if(/invalid login credentials/i.test(msg))return toast("E-posta veya şifre hatalı. İlk kez kayıt olduysan önce e-postanı doğrula.",true);
  return toast("Giriş başarısız: "+msg,true);
 }
 await attachStudentIdentity();
}
async function registerStudent(){
 if(!sb)return toast("Veritabanı bağlantısı kurulamadı. Sayfayı yenileyip tekrar dene.",true);
 const email=document.getElementById("login-email").value.trim().toLowerCase();
 const password=document.getElementById("login-password").value;
 const identity=document.getElementById("login-id").value.trim();
 if(!email)return toast("Önce e-posta adresini yaz.",true);
 if(password.length<8)return toast("Şifre belirle: En az 8 karakter olmalı.",true);
 if(!identity)return toast("Kayıt öncesinde Sicil / T.C. numaranı da yaz.",true);
 const button=document.getElementById("student-register");
 if(button){button.disabled=true;button.textContent="Hesap oluşturuluyor…";}
 try{
  const {data,error}=await sb.auth.signUp({
   email,
   password,
   options:{emailRedirectTo:window.location.origin+window.location.pathname}
  });
  if(error){
   const msg=error.message||"";
   if(/already registered|already exists/i.test(msg))return toast("Bu e-posta ile hesap zaten var. E-posta ve şifrenle normal Giriş yap bölümünü kullan.",true);
   return toast("Hesap oluşturulamadı: "+msg,true);
  }
  if(!data.session){
   toast("Hesap oluşturuldu. E-posta kutunu (gerekiyorsa Gereksiz/Spam klasörünü) kontrol et ve doğrulama bağlantısına bas. Sonra aynı e-posta ve şifreyle Giriş yap.");
   return;
  }
  await attachStudentIdentity();
 }catch(err){
  toast("Kayıt sırasında beklenmeyen hata: "+(err?.message||String(err)),true);
 }finally{
  if(button){button.disabled=false;button.textContent="İlk kez kayıt ol";}
 }
}
async function restoreStudentSession(){const {data,error}=await sb.auth.getSession();if(error||!data?.session)return;const {data:p}=await sb.from("profiles").select("id,full_name,rank,user_type,email,phone,identity_type,identity_last4").eq("id",data.session.user.id).maybeSingle();if(p){student=p;renderSession();}}
function renderSession(){const side=document.getElementById("side-user"),login=document.getElementById("login-open"),logout=document.getElementById("logout"),top=document.getElementById("top-login");if(student){side.textContent=student.full_name+" · "+(student.identity_type||"Katılımcı")+" ••••"+(student.identity_last4||"");login.classList.add("hidden");logout.classList.remove("hidden");top.classList.add("hidden");}else{side.textContent="Misafir kullanıcı";login.classList.remove("hidden");logout.classList.add("hidden");top.classList.remove("hidden");}fillProfile();}
async function logoutStudent(){await sb.auth.signOut();student=null;renderSession();toast("Oturum kapatıldı.");showView("home");}
function fillProfile(){if(!student)return;const map={"profile-name":student.full_name,"profile-id":student.identity_type+" ••••"+student.identity_last4,"profile-rank":student.rank,"profile-email":student.email,"profile-phone":student.phone,"profile-bio":student.bio};Object.entries(map).forEach(([id,v])=>{const el=document.getElementById(id);if(el)el.value=v||"";});}
async function saveProfile(e){e.preventDefault();if(!student)return toast("Önce giriş yapmalısın.",true);const payload={full_name:document.getElementById("profile-name").value.trim(),rank:document.getElementById("profile-rank").value.trim(),email:document.getElementById("profile-email").value.trim(),phone:document.getElementById("profile-phone").value.trim(),bio:document.getElementById("profile-bio").value.trim()};const {error}=await sb.from("profiles").update(payload).eq("id",student.id);if(error)return toast("Profil güncellenemedi: "+error.message,true);student={...student,...payload};renderSession();toast("Profil güncellendi.");}
async function submitContact(e){e.preventDefault();if(!sb)return toast("Veritabanı bağlantısı yok.",true);const payload={user_id:student?.id||null,full_name:document.getElementById("contact-name").value.trim(),email:document.getElementById("contact-email").value.trim()||null,topic:document.getElementById("contact-topic").value,message:document.getElementById("contact-message").value.trim(),status:"Beklemede"};if(!payload.full_name||!payload.message)return toast("Ad Soyad ve mesaj zorunludur.",true);const {error}=await sb.from("support_messages").insert(payload);if(error)return toast("Başvuru gönderilemedi: "+error.message,true);e.target.reset();toast("Başvurun alındı.");}
