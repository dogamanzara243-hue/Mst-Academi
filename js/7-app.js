/* =========================================================
   MSB-ACADEMI | 7. UYGULAMA BAŞLANGICI VE OLAY YÖNETİMİ
   ========================================================= */

document.getElementById("student-form")?.addEventListener("submit", e => {
  e.preventDefault();
  saveAllowedStudent(e).catch(err => {
    console.error("İzin listesi kaydı başarısız:", err);
    toast("Kullanıcı kaydedilemedi: " + (err?.message || String(err)), true);
  });
});

document.getElementById("login-form")?.addEventListener("submit", e => {
  e.preventDefault();
  loginStudent(e).catch(err => {
    console.error("Katılımcı girişi başarısız:", err);
    toast("Giriş yapılamadı: " + (err?.message || String(err)), true);
  });
});

document.getElementById("student-register")?.addEventListener("click", e => {
  e.preventDefault();
  registerStudent().catch(err => {
    console.error("Katılımcı kaydı başarısız:", err);
    toast("Kayıt yapılamadı: " + (err?.message || String(err)), true);
  });
});

document.addEventListener("click", e => {
  const target = e.target instanceof Element ? e.target : null;
  const tab = target?.closest("[data-admin-tab]");
  if (tab) {
    e.preventDefault();
    switchAdminTab(tab.dataset.adminTab);
    if (tab.dataset.adminTab === "announcements" && typeof loadAdminAnnouncements === "function") loadAdminAnnouncements();
    if (tab.dataset.adminTab === "notifications" && typeof loadAdminNotifications === "function") loadAdminNotifications();
    if (tab.dataset.adminTab === "evaluations" && typeof loadAdminEvaluations === "function") loadAdminEvaluations();
    if (tab.dataset.adminTab === "calendar" && typeof loadAdminTrainingEvents === "function") { loadCourses().then(loadAdminTrainingEvents); }
    if (tab.dataset.adminTab === "resources" && typeof loadAdminResources === "function") { loadCourses().then(loadAdminResources); }
    if (tab.dataset.adminTab === "reports" && typeof loadProgressReport === "function") loadProgressReport();
    if (tab.dataset.adminTab === "executive" && typeof loadExecutiveDashboard === "function") loadExecutiveDashboard();
    if (tab.dataset.adminTab === "org-units" && typeof loadOrgUnits === "function") loadOrgUnits();
    if (tab.dataset.adminTab === "assignments" && typeof loadTrainingAssignments === "function") { prepareAssignmentForm(); loadTrainingAssignments(); }
    if (tab.dataset.adminTab === "history" && typeof preparePersonnelHistory === "function") preparePersonnelHistory();
    if (tab.dataset.adminTab === "certificate-renewals" && typeof loadCertificateRenewals === "function") loadCertificateRenewals();
    if (tab.dataset.adminTab === "reports" && typeof prepareUnitTrainingReport === "function") prepareUnitTrainingReport();
  }
});

document.addEventListener("DOMContentLoaded", async () => {
  const yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  initSupabase();
  renderSession();

  document.querySelectorAll("[data-view]").forEach(b => {
    b.addEventListener("click", async () => {
      const v = b.dataset.view;
      if (v === "admin") {
        showView(v);
        await showAdmin();
      } else {
        showView(v);
        if (v === "courses") await loadCourses();
        if (v === "calendar") { await loadCourses(); await loadPublicTrainingCalendar(); }
        if (v === "resources" && typeof loadPublicResources === "function") { await loadCourses(); await loadPublicResources(); }
        if (v === "my-certs") await showMyCertificates();
        if (v === "dashboard") { await showStudentDashboard(); if (typeof loadStudentNotifications === "function") await loadStudentNotifications(); }
      }
    });
  });

  document.querySelectorAll("[data-go]").forEach(b => {
    b.onclick = () => {
      showView(b.dataset.go);
      if (b.dataset.go === "courses") loadCourses();
      if (b.dataset.go === "calendar") { loadCourses().then(loadPublicTrainingCalendar); }
      if (b.dataset.go === "resources" && typeof loadPublicResources === "function") { loadCourses().then(loadPublicResources); }
      if (b.dataset.go === "dashboard") { showStudentDashboard(); if (typeof loadStudentNotifications === "function") loadStudentNotifications(); }
      if (b.dataset.go === "my-certs") showMyCertificates();
    };
  });

  const sidebar = document.getElementById("sidebar");
  const menuToggle = document.getElementById("menu-toggle");
  const sidebarBackdrop = document.getElementById("sidebar-backdrop");

  const closeSidebar = () => {
    sidebar?.classList.remove("open");
    sidebarBackdrop?.classList.remove("active");
    menuToggle?.setAttribute("aria-expanded", "false");
  };

  const toggleSidebar = () => {
    if (!sidebar) return;
    const isOpen = sidebar.classList.toggle("open");
    sidebarBackdrop?.classList.toggle("active", isOpen);
    menuToggle?.setAttribute("aria-expanded", String(isOpen));
  };

  if (menuToggle) menuToggle.onclick = toggleSidebar;
  if (sidebarBackdrop) sidebarBackdrop.onclick = closeSidebar;

  document.addEventListener("click", e => {
    if (e.target instanceof Element && e.target.closest("[data-view],[data-go]")) {
      closeSidebar();
    }
  });

  document.addEventListener("keydown", e => {
    if (e.key === "Escape") closeSidebar();
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 760) closeSidebar();
  });

  const loginOpen = document.getElementById("login-open");
  const topLogin = document.getElementById("top-login");
  const logoutBtn = document.getElementById("logout");

  if (loginOpen) loginOpen.onclick = openLogin;
  if (topLogin) topLogin.onclick = openLogin;
  if (logoutBtn) logoutBtn.onclick = logoutStudent;

  document.querySelectorAll("[data-close]").forEach(b => {
    b.onclick = () => document.getElementById(b.dataset.close)?.close();
  });

  const profileForm = document.getElementById("profile-form");
  const contactForm = document.getElementById("contact-form");
  const verifyForm = document.getElementById("verify-form");
  if (profileForm) profileForm.onsubmit = saveProfile;
  if (contactForm) contactForm.onsubmit = submitContact;
  if (verifyForm) verifyForm.onsubmit = verifyCertificate;

  // QR koduyla gelen belge numarasını otomatik doğrula.
  const certificateCode = new URLSearchParams(window.location.search).get("cert");
  if (certificateCode && verifyForm) {
    const verifyInput = document.getElementById("verify-code");
    if (verifyInput) {
      verifyInput.value = certificateCode.trim().toUpperCase();
      showView("verify", "Belge Doğrulama");
      verifyForm.requestSubmit();
    }
  }

  const courseSearch = document.getElementById("course-search");
  const categoryFilter = document.getElementById("category-filter");
  if (courseSearch) courseSearch.oninput = filterCourses;
  if (categoryFilter) categoryFilter.onchange = filterCourses;

  const adminLoginOpen = document.getElementById("admin-login-open");
  const adminLoginForm = document.getElementById("admin-login-form");
  const adminForgotPassword = document.getElementById("admin-forgot-password");
  const passwordRecoveryForm = document.getElementById("password-recovery-form");

  if (adminLoginOpen) adminLoginOpen.onclick = openAdminDialog;
  if (adminLoginForm) adminLoginForm.onsubmit = adminLogin;
  if (adminForgotPassword) adminForgotPassword.onclick = sendAdminPasswordReset;
  if (passwordRecoveryForm) passwordRecoveryForm.onsubmit = saveRecoveredPassword;
  initPasswordRecovery();

  const courseForm = document.getElementById("course-form");
  const lessonForm = document.getElementById("lesson-form");
  const questionForm = document.getElementById("question-form");
  const courseFormReset = document.getElementById("course-form-reset");

  if (courseForm) courseForm.onsubmit = saveCourse;
  if (lessonForm) lessonForm.onsubmit = saveLesson;
  if (questionForm) questionForm.onsubmit = saveQuestion;

  const lessonListFilter = document.getElementById("lesson-list-course-filter");
  const questionListFilter = document.getElementById("question-list-course-filter");
  const lessonCourseSelect = document.getElementById("lesson-course");
  const questionCourseSelect = document.getElementById("question-course");
  if (lessonListFilter) lessonListFilter.onchange = () => renderAdminLessonList();
  if (questionListFilter) questionListFilter.onchange = () => renderAdminQuestionList();
  if (lessonCourseSelect) lessonCourseSelect.addEventListener("change", () => {
    if (lessonListFilter) lessonListFilter.value = lessonCourseSelect.value;
    renderAdminLessonList();
  });
  if (questionCourseSelect) questionCourseSelect.addEventListener("change", () => {
    if (questionListFilter) questionListFilter.value = questionCourseSelect.value;
    renderAdminQuestionList();
  });
  if (courseFormReset) {
    courseFormReset.onclick = () => {
      courseForm.reset();
      document.getElementById("admin-course-id").value = "";
    };
  }

  const resourceForm = document.getElementById("resource-form");
  const resourceReset = document.getElementById("resource-reset");
  if (resourceForm) resourceForm.onsubmit = saveResource;
  if (resourceReset) resourceReset.onclick = resetResourceForm;
  ["resource-search","resource-category-filter","resource-course-filter"].forEach(id => { const el=document.getElementById(id); if(el) el.addEventListener(id==="resource-search"?"input":"change", renderPublicResources); });

  const notificationForm = document.getElementById("notification-form");
  if (notificationForm) notificationForm.onsubmit = sendAdminNotification;
  const notificationRefresh = document.getElementById("notifications-refresh");
  if (notificationRefresh) notificationRefresh.onclick = loadStudentNotifications;

  const announcementForm = document.getElementById("announcement-form");
  const announcementReset = document.getElementById("announcement-reset");
  if (announcementForm) announcementForm.onsubmit = saveAnnouncement;
  if (announcementReset) announcementReset.onclick = resetAnnouncementForm;

  const reportDateFrom = document.getElementById("report-date-from");
  const reportDateTo = document.getElementById("report-date-to");
  const reportDateClear = document.getElementById("report-date-clear");
  if (reportDateFrom) reportDateFrom.onchange = loadProgressReport;
  if (reportDateTo) reportDateTo.onchange = loadProgressReport;
  if (reportDateClear) reportDateClear.onclick = () => {
    if (reportDateFrom) reportDateFrom.value = "";
    if (reportDateTo) reportDateTo.value = "";
    loadProgressReport();
  };

  const reportCourse = document.getElementById("report-course");
  const printReportBtn = document.getElementById("print-report");
  const exportReportBtn = document.getElementById("export-report-csv");
  if (reportCourse) reportCourse.onchange = loadProgressReport;
  if (printReportBtn) printReportBtn.onclick = printReport;
  if (exportReportBtn) exportReportBtn.onclick = exportProgressReportCsv;

  document.addEventListener("click", e => {
    const card = e.target instanceof Element ? e.target.closest("[data-course]") : null;
    if (card) openCourse(card.dataset.course);
  });

  try {
    await restoreStudentSession();
  } catch (err) {
    console.error("Öğrenci oturumu geri yüklenemedi:", err);
  }

  await loadCourses();
  if (typeof loadPublicAnnouncements === "function") await loadPublicAnnouncements();

  const params = new URLSearchParams(location.search);
  if (params.get("cert")) {
    const verifyCodeEl = document.getElementById("verify-code");
    const verifyFormEl = document.getElementById("verify-form");
    if (verifyCodeEl && verifyFormEl) {
      verifyCodeEl.value = params.get("cert");
      showView("verify");
      verifyFormEl.requestSubmit();
    }
  }
});
