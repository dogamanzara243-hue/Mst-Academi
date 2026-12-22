/* =========================================================
   MSB-ACADEMI | 4. SINAV, BELGE ÜRETİMİ VE DOĞRULAMA MODÜLÜ
   ========================================================= */

async function startQuiz() {
  if (!currentCourse || !student) return;

  const done = currentProgress?.completed_lessons || [];
  const unfinished = currentLessons.filter(l => l.is_required !== false && !done.includes(l.id));
  if (unfinished.length > 0) {
    return toast(`Sınava geçmeden önce kalan ${unfinished.length} zorunlu dersi tamamlamalısın.`, true);
  }

  const { data, error } = await sb
    .from("quiz_questions")
    .select("id,course_id,question_text,option_a,option_b,option_c,option_d")
    .eq("course_id", currentCourse.id)
    .order("order_no", { ascending: true });

  if (error) return toast("Sınav soruları alınamadı: " + error.message, true);
  if (!data?.length) return toast("Bu eğitim için henüz sınav sorusu eklenmemiş.", true);

  const { data: attempts, error: ae } = await sb
    .from("quiz_attempts")
    .select("attempt_no")
    .eq("course_id", currentCourse.id)
    .eq("user_id", student.id)
    .order("attempt_no", { ascending: false })
    .limit(1);

  if (ae) return toast("Sınav hakkı kontrol edilemedi: " + ae.message, true);

  const used = attempts?.[0]?.attempt_no || 0;
  const maxAttempts = Number(currentCourse.max_attempts || 3);
  if (used >= maxAttempts) {
    return toast(`Sınav hakkın (${maxAttempts}) doldu.`, true);
  }

  const area = document.getElementById("classroom");
  if (!area) return;

  // Soru ve şık sırası her denemede karıştırılır; cevap anahtarı harfleri korunur.
  const shuffledQuestions = [...data].sort(() => Math.random() - 0.5);
  const shuffleChoices = q => ["a","b","c","d"]
    .map(k => ({ key:k.toUpperCase(), text:q["option_"+k] }))
    .sort(() => Math.random() - 0.5);

  area.innerHTML = `
    <div class="panel quiz-shell">
      <span class="eyebrow">DEĞERLENDİRME · HAK: ${used + 1} / ${maxAttempts}</span>
      <h2>${esc(currentCourse.title)} · Sınav</h2>
      <p class="muted">Geçme notu: <b>%${Number(currentCourse.passing_score || 70)}</b> · ${shuffledQuestions.length} soru. Soru ve şık sırası karıştırılmıştır.</p>
      <div class="quiz-progress"><span id="quiz-progress-fill"></span></div>
      <p class="quiz-progress-label" id="quiz-progress-label">0 / ${shuffledQuestions.length} soru yanıtlandı</p>
      <form id="quiz-form" class="stack">
        ${shuffledQuestions.map((q, i) => {
          const choices = shuffleChoices(q);
          return `
          <fieldset class="quiz-question">
            <legend><b>${i + 1}. ${esc(q.question_text)}</b></legend>
            ${choices.map(choice => `
              <label class="choice">
                <input type="radio" name="${esc(q.id)}" value="${choice.key}" required>
                ${choice.key}) ${esc(choice.text)}
              </label>`).join("")}
          </fieldset>`;
        }).join("")}
        <div class="quiz-submit-row">
          <button type="submit" class="btn btn-primary">Sınavı tamamla</button>
          <button type="button" class="btn btn-soft" id="quiz-cancel">Dersliğe dön</button>
        </div>
      </form>
    </div>
  `;

  const quizForm = document.getElementById("quiz-form");
  const updateQuizProgress = () => {
    const answered = shuffledQuestions.filter(q => quizForm.querySelector(`input[name="${CSS.escape(q.id)}"]:checked`)).length;
    const fill = document.getElementById("quiz-progress-fill");
    const label = document.getElementById("quiz-progress-label");
    if (fill) fill.style.width = (answered / shuffledQuestions.length * 100) + "%";
    if (label) label.textContent = `${answered} / ${shuffledQuestions.length} soru yanıtlandı`;
  };
  quizForm.addEventListener("change", updateQuizProgress);
  document.getElementById("quiz-cancel").onclick = () => renderClassroom(0);

  quizForm.onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const answers = {};
    shuffledQuestions.forEach(q => { answers[q.id] = fd.get(q.id); });
    const unanswered = shuffledQuestions.filter(q => !answers[q.id]).length;
    if (unanswered) return toast(`${unanswered} soru henüz yanıtlanmadı.`, true);
    if (!confirm("Sınavı tamamlayıp cevaplarını göndermek istiyor musun? Gönderimden sonra cevaplar değiştirilemez.")) return;

    const submitButton = quizForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    submitButton.textContent = "Sonuç kaydediliyor…";
    const { data: result, error: submitError } = await sb.rpc("submit_course_quiz", {
      p_course_id: currentCourse.id,
      p_answers: answers
    });
    if (submitError) {
      submitButton.disabled = false;
      submitButton.textContent = "Sınavı tamamla";
      return toast("Sınav kaydedilemedi: " + submitError.message, true);
    }

    currentProgress = await getProgress();
    area.innerHTML = `
      <div class="panel">
        <span class="eyebrow">SINAV SONUCU</span>
        <h2>Puanın: %${Number(result.score || 0)}</h2>
        <p>${result.passed
          ? "Tebrikler, sınavı başarıyla geçtin. Belgeni şimdi oluşturabilirsin."
          : "Bu kez geçme notuna ulaşamadın. Kalan sınav hakkın: " + Number(result.remaining ?? 0)}</p>
        ${result.passed ? `<form id="course-evaluation-form" class="stack evaluation-form"><h3>Eğitim değerlendirmesi</h3><p class="muted">Görüşlerin eğitimlerin geliştirilmesine katkı sağlar.</p><label>Eğitim içeriği <select name="content_rating" class="field" required><option value="">Puan seç</option><option value="5">5 - Çok iyi</option><option value="4">4 - İyi</option><option value="3">3 - Orta</option><option value="2">2 - Geliştirilmeli</option><option value="1">1 - Yetersiz</option></select></label><label>Anlatım ve sunum <select name="delivery_rating" class="field" required><option value="">Puan seç</option><option value="5">5 - Çok iyi</option><option value="4">4 - İyi</option><option value="3">3 - Orta</option><option value="2">2 - Geliştirilmeli</option><option value="1">1 - Yetersiz</option></select></label><label>Genel memnuniyet <select name="overall_rating" class="field" required><option value="">Puan seç</option><option value="5">5 - Çok iyi</option><option value="4">4 - İyi</option><option value="3">3 - Orta</option><option value="2">2 - Geliştirilmeli</option><option value="1">1 - Yetersiz</option></select></label><label>Görüş ve öneriler (isteğe bağlı)<textarea name="comment" class="field" rows="3" maxlength="2000"></textarea></label><button class="btn btn-soft" type="submit">Değerlendirmeyi gönder</button></form>` : ""}
        <div class="actions" style="display:flex; gap:8px; flex-wrap:wrap; margin-top:12px;">
          <button type="button" class="btn btn-primary" id="quiz-return">Dersliğe dön</button>
          ${result.passed ? '<button type="button" class="btn btn-gold" id="issue-cert">Belge oluştur</button>' : ""}
        </div>
      </div>
    `;

    document.getElementById("quiz-return").onclick = () => renderClassroom(0);
    document.getElementById("issue-cert")?.addEventListener("click", issueCertificate);
    const evaluationForm = document.getElementById("course-evaluation-form");
    if (evaluationForm) evaluationForm.onsubmit = e => submitCourseEvaluation(e, currentCourse.id);
  };
}

async function submitCourseEvaluation(event, courseId) {
  event.preventDefault();
  if (!student || !courseId) return toast("Değerlendirme için katılımcı girişi gerekli.", true);
  const form = event.currentTarget;
  const values = new FormData(form);
  const payload = { user_id: student.id, course_id: courseId, content_rating: Number(values.get("content_rating")), delivery_rating: Number(values.get("delivery_rating")), overall_rating: Number(values.get("overall_rating")), comment: String(values.get("comment") || "").trim() || null };
  const { error } = await sb.from("course_evaluations").upsert(payload, { onConflict: "user_id,course_id" });
  if (error) return toast("Değerlendirme kaydedilemedi: " + error.message, true);
  form.innerHTML = '<p class="status-good">Değerlendirmen kaydedildi. Katkın için teşekkür ederiz.</p>';
  toast("Eğitim değerlendirmen kaydedildi.");
}

async function issueCertificate() {
  if (!currentCourse || !student) return;
  const { data, error } = await sb.rpc("issue_course_certificate", {
    p_course_id: currentCourse.id
  });
  if (error) return toast("Belge oluşturulamadı: " + error.message, true);

  toast("Belgen oluşturuldu: " + data.certificate_no);
  await showMyCertificates();
  showView("my-certs", "Belgelerim");
}

async function printCertificate(certificate) {
  if (!student) return toast("Belge oluşturmak için giriş yapmalısın.", true);
  let templateKey = certificate.certificate_template || "classic";
  if (!certificate.certificate_template && certificate.course_id) {
    const courseRow = courses.find(c => String(c.id) === String(certificate.course_id));
    templateKey = courseRow?.certificate_template || "classic";
    if (!courseRow) {
      const { data: courseTemplate } = await sb.from("courses").select("certificate_template").eq("id", certificate.course_id).maybeSingle();
      templateKey = courseTemplate?.certificate_template || "classic";
    }
  }
  const certificateThemes = {
    classic: { accent: "#9a7842", border: "#b89555", title: "#17334b", frame: "10px double #b89555", font: "Georgia, Times New Roman, serif", sealRadius: "50%" },
    modern: { accent: "#1b5d83", border: "#173b5c", title: "#12324a", frame: "5px solid #173b5c", font: "Arial, Helvetica, sans-serif", sealRadius: "14px" },
    corporate: { accent: "#b89555", border: "#17334b", title: "#17334b", frame: "8px double #17334b", font: "Georgia, Times New Roman, serif", sealRadius: "50%" }
  };
  const theme = certificateThemes[templateKey] || certificateThemes.classic;
  const printWindow = window.open("", "_blank", "width=1100,height=800");
  if (!printWindow) return toast("PDF penceresi açılamadı. Tarayıcıda açılır pencerelere izin ver.", true);
  const fullName = esc(student.full_name || "Katılımcı");
  const courseTitle = esc(certificate.course_title || "Eğitim");
  const certNo = esc(certificate.certificate_no || "");
  const issueDate = esc(certificate.issue_date || "-");
  const endDate = esc(certificate.end_date || "Süresiz");
  const statusText = certificate.status === "valid" && (!certificate.end_date || certificate.end_date >= todayISO()) ? "GEÇERLİ" : "SÜRESİ DOLMUŞ / İPTAL";
  const verifyUrl = window.location.origin + window.location.pathname + "?cert=" + encodeURIComponent(certificate.certificate_no || "");
  printWindow.document.open();
  printWindow.document.write(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${courseTitle} - ${certNo}</title>
  <style>
  @page{size:A4 landscape;margin:12mm}*{box-sizing:border-box}body{margin:0;background:#eef1f4;color:#172d42;font-family:Georgia,"Times New Roman",serif}
  .sheet{height:186mm;border:var(--cert-frame);background:#fff;padding:17mm 22mm;position:relative;text-align:center;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:var(--cert-font)}
  .seal{width:78px;height:78px;border:2px solid var(--cert-border);border-radius:var(--cert-seal-radius);display:grid;place-items:center;color:var(--cert-title);font:bold 20px Arial;margin-bottom:9px}
  .org{font:bold 12px Arial;letter-spacing:4px;color:var(--cert-accent)}.rule{width:75%;border-top:1px solid var(--cert-border);margin:14px auto}
  h1{font:bold 34px var(--cert-font);margin:7px 0;color:var(--cert-title);letter-spacing:2px}.lead{font:16px Arial;color:#526273;margin:12px 0}
  .name{font:bold 31px var(--cert-font);color:var(--cert-title);margin:14px 0 8px;border-bottom:1px solid var(--cert-border);padding:0 35px 9px}
  .course{font:bold 21px Georgia;margin:12px 0 18px;color:#8d6c37}.detail{font:12px Arial;line-height:2;color:#526273}
  .footer{position:absolute;bottom:13mm;left:20mm;right:20mm;display:flex;justify-content:space-between;font:11px Arial;color:#526273}
  .no{font:bold 12px Arial;letter-spacing:1px}.status{position:absolute;top:14mm;right:17mm;font:bold 10px Arial;color:#53745d}.qr{position:absolute;right:19mm;bottom:27mm;text-align:center;font:9px Arial;color:#526273}.qr img{display:block;margin:0 auto 4px;width:78px;height:78px}
  @media print{body{background:#fff}.sheet{height:186mm;break-inside:avoid}}
  </style></head><body><main class="sheet" style="--cert-accent:${theme.accent};--cert-border:${theme.border};--cert-title:${theme.title};--cert-frame:${theme.frame};--cert-font:${theme.font};--cert-seal-radius:${theme.sealRadius}"><div class="status">${statusText}</div><div class="seal">MSB</div><div class="org">MSB · AKADEMİ</div><div class="rule"></div>
  <h1>${esc(certificate.certificate_type || "BAŞARI SERTİFİKASI")}</h1><p class="lead">Aşağıda adı belirtilen katılımcının</p>
  <div class="name">${fullName}</div><p class="lead">“${courseTitle}” eğitimini başarıyla tamamladığını belgelemektedir.</p>
  <div class="rule"></div><div class="detail">Düzenlenme tarihi: ${issueDate}<br>Geçerlilik sonu: ${endDate}</div>
  <div class="qr"><div id="certificate-qr"></div>QR ile doğrula</div><div class="footer"><span class="no">BELGE NO: ${certNo}</span><span>Belge doğrulama: Portal / Belge Doğrulama</span></div></main>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"><\/script><script>window.onload=()=>{new QRCode(document.getElementById("certificate-qr"),{text:"${verifyUrl}",width:78,height:78});setTimeout(()=>window.print(),900)};<\/script></body></html>`);
  printWindow.document.close();
}

async function showMyCertificates() {
  const box = document.getElementById("certificates-list");
  if (!box) return;

  if (!student) {
    box.innerHTML = '<p class="muted">Belgelerini görüntülemek için giriş yapmalısın.</p>';
    return;
  }

  const { data, error } = await sb
    .from("certificates")
    .select("certificate_no,course_id,course_title,issue_date,end_date,status,certificate_template")
    .eq("user_id", student.id)
    .order("created_at", { ascending: false });

  if (error) return toast("Belgeler alınamadı: " + error.message, true);

  box.innerHTML = data?.length
    ? data
        .map(c => {
          const isValid = c.status === "valid" && (!c.end_date || c.end_date >= todayISO());
          return `
            <div class="admin-row">
              <div>
                <b>${esc(c.course_title)}</b>
                <small>Belge No: ${esc(c.certificate_no)} · Veriliş: ${esc(c.issue_date)}${
                  c.end_date ? ` · Geçerlilik: ${esc(c.end_date)}` : ""
                }</small>
              </div>
              <div style="display:flex; gap:8px; align-items:center;">
                <span class="${isValid ? "status-good" : "status-bad"}">${isValid ? "Geçerli" : "Süresi Dolmuş / İptal"}</span>
                <button type="button" class="small-btn" data-print-certificate="${esc(c.certificate_no)}">PDF / Yazdır</button>
                <button type="button" class="small-btn" data-quick-verify="${esc(c.certificate_no)}">Doğrula</button>
              </div>
            </div>
          `;
        })
        .join("")
    : '<p class="muted">Henüz belgen bulunmuyor.</p>';

  box.querySelectorAll("[data-print-certificate]").forEach(btn => {
    btn.onclick = () => {
      const certificate = data.find(item => item.certificate_no === btn.dataset.printCertificate);
      if (certificate) printCertificate(certificate);
    };
  });

  box.querySelectorAll("[data-quick-verify]").forEach(btn => {
    btn.onclick = () => {
      const input = document.getElementById("verify-code");
      if (input) input.value = btn.dataset.quickVerify;
      showView("verify", "Belge Doğrulama");
      document.getElementById("verify-form")?.requestSubmit();
    };
  });
}

async function verifyCertificate(e) {
  e.preventDefault();
  const code = (document.getElementById("verify-code")?.value || "").trim().toUpperCase();
  const box = document.getElementById("verify-result");
  if (!code || !box) return;

  const { data, error } = await sb.rpc("verify_course_certificate", {
    p_certificate_no: code
  });

  box.classList.remove("hidden");
  if (error) {
    box.className = "result-box error";
    box.textContent = "Doğrulama yapılamadı: " + error.message;
    return;
  }
  if (!data) {
    box.className = "result-box error";
    box.textContent = "Bu numarayla eşleşen belge bulunamadı.";
    return;
  }

  const valid = data.status === "valid" && (!data.end_date || data.end_date >= todayISO());
  box.className = "result-box" + (valid ? "" : " error");
  box.innerHTML = `
    <b>${valid ? "✓ Belge geçerlidir" : "✕ Belge geçerli değildir"}</b><br>
    Belge sahibi: <b>${esc(data.full_name || "-")}</b><br>
    Eğitim: <b>${esc(data.course_title || "-")}</b><br>
    Veriliş tarihi: ${esc(data.issue_date || "-")}<br>
    ${data.end_date ? `Son geçerlilik: ${esc(data.end_date)}<br>` : ""}
    Belge no: <code>${esc(data.certificate_no)}</code>
  `;
}
