document.getElementById("student-form")?.addEventListener("submit",e=>{e.preventDefault();saveAllowedStudent(e).catch(err=>{console.error("İzin listesi kaydı başarısız:",err);toast("Kullanıcı kaydedilemedi: "+(err?.message||String(err)),true);});});
// Katılımcı girişini ana uygulama başlatma akışından bağımsız bağla; DOMContentLoaded içindeki başka bir hata girişi devre dışı bırakmasın.
document.getElementById("login-form")?.addEventListener("submit",e=>{e.preventDefault();loginStudent(e).catch(err=>{console.error("Katılımcı girişi başarısız:",err);toast("Giriş yapılamadı: "+(err?.message||String(err)),true);});});
document.getElementById("student-register")?.addEventListener("click",e=>{e.preventDefault();registerStudent().catch(err=>{console.error("Katılımcı kaydı başarısız:",err);toast("Kayıt yapılamadı: "+(err?.message||String(err)),true);});});
document.addEventListener("click",e=>{const target=e.target instanceof Element?e.target:null;const tab=target?.closest("[data-admin-tab]");if(tab){e.preventDefault();switchAdminTab(tab.dataset.adminTab);}});
document.addEventListener("DOMContentLoaded",async()=>{document.getElementById("year").textContent=new Date().getFullYear();initSupabase();renderSession();
 document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",async()=>{const v=b.dataset.view;if(v==="admin"){showView(v);await showAdmin();}else{showView(v);if(v==="courses")await loadCourses();if(v==="my-certs")await showMyCertificates();}}));
 document.querySelectorAll("[data-go]").forEach(b=>b.onclick=()=>{showView(b.dataset.go);if(b.dataset.go==="courses")loadCourses();});
 const sidebar=document.getElementById("sidebar"),menuToggle=document.getElementById("menu-toggle"),sidebarBackdrop=document.getElementById("sidebar-backdrop");
 const closeSidebar=()=>{sidebar.classList.remove("open");sidebarBackdrop.classList.remove("active");menuToggle.setAttribute("aria-expanded","false");};
 const toggleSidebar=()=>{const isOpen=sidebar.classList.toggle("open");sidebarBackdrop.classList.toggle("active",isOpen);menuToggle.setAttribute("aria-expanded",String(isOpen));};
 menuToggle.onclick=toggleSidebar;sidebarBackdrop.onclick=closeSidebar;
 document.addEventListener("click",e=>{if(e.target.closest("[data-view],[data-go]"))closeSidebar();});
 document.addEventListener("keydown",e=>{if(e.key==="Escape")closeSidebar();});
 window.addEventListener("resize",()=>{if(window.innerWidth>760)closeSidebar();});
 document.getElementById("login-open").onclick=openLogin;document.getElementById("top-login").onclick=openLogin;document.getElementById("logout").onclick=logoutStudent;
 document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>document.getElementById(b.dataset.close).close());
 document.getElementById("profile-form").onsubmit=saveProfile;document.getElementById("contact-form").onsubmit=submitContact;document.getElementById("verify-form").onsubmit=verifyCertificate;
 document.getElementById("course-search").oninput=filterCourses;document.getElementById("category-filter").onchange=filterCourses;
 document.getElementById("admin-login-open").onclick=openAdminDialog;document.getElementById("admin-login-form").onsubmit=adminLogin;document.getElementById("admin-forgot-password").onclick=sendAdminPasswordReset;document.getElementById("password-recovery-form").onsubmit=saveRecoveredPassword;initPasswordRecovery();
 document.getElementById("course-form").onsubmit=saveCourse;document.getElementById("lesson-form").onsubmit=saveLesson;document.getElementById("question-form").onsubmit=saveQuestion;
 document.getElementById("course-form-reset").onclick=()=>{document.getElementById("course-form").reset();document.getElementById("admin-course-id").value="";};
 document.getElementById("report-course").onchange=loadProgressReport;document.getElementById("print-report").onclick=printReport;
 document.addEventListener("click",e=>{const card=e.target.closest("[data-course]");if(card)openCourse(card.dataset.course);});
 try{await restoreStudentSession();}catch(err){console.error("Öğrenci oturumu geri yüklenemedi:",err);}
 await loadCourses();const params=new URLSearchParams(location.search);if(params.get("cert")){document.getElementById("verify-code").value=params.get("cert");showView("verify");document.getElementById("verify-form").requestSubmit();}
});
