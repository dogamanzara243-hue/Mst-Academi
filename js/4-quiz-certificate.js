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

  area.innerHTML = `
    <div class="panel">
      <span class="eyebrow">DEĞERLENDİRME · HAK: ${used + 1} / ${maxAttempts}</span>
      <h2>${esc(currentCourse.title)} · Sınav</h2>
      <p class="muted">Geçme notu: <b>%${Number(currentCourse.passing_score || 70)}</b> · Tüm soruları işaretleyip sınavı tamamla.</p>
      <form id="quiz-form" class="stack">
        ${data
          .map(
            (q, i) => `
          <fieldset class="quiz-question">
            <legend><b>${i + 1}. ${esc(q.question_text)}</b></legend>
            ${["a", "b", "c", "d"]
              .map(
                k => `
              <label class="choice">
                <input type="radio" name="${esc(q.id)}" value="${k.toUpperCase()}" required>
                ${k.toUpperCase()}) ${esc(q["option_" + k])}
              </label>`
              )
              .join("")}
          </fieldset>`
          )
          .join("")}
        <div class="actions" style="display:flex; gap:8px;">
          <button type="submit" class="btn btn-primary">Sınavı tamamla</button>
          <button type="button" class="btn btn-soft" id="quiz-cancel">Dersliğe dön</button>
        </div>
      </form>
    </div>
  `;

  document.getElementById("quiz-cancel").onclick = () => renderClassroom(0);

  document.getElementById("quiz-form").onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const answers = {};
    data.forEach(q => {
      answers[q.id] = fd.get(q.id);
    });

    const { data: result, error: submitError } = await sb.rpc("submit_course_quiz", {
      p_course_id: currentCourse.id,
      p_answers: answers
    });
    if (submitError) return toast("Sınav kaydedilemedi: " + submitError.message, true);

    currentProgress = await getProgress();
    area.innerHTML = `
      <div class="panel">
        <span class="eyebrow">SINAV SONUCU</span>
        <h2>Puanın: %${Number(result.score || 0)}</h2>
        <p>${
          result.passed
            ? "Tebrikler, sınavı başarıyla geçtin. Belgeni şimdi oluşturabilirsin."
            : "Bu kez geçme notuna ulaşamadın. Kalan sınav hakkın: " + Number(result.remaining ?? 0)
        }</p>
        <div class="actions" style="display:flex; gap:8px; flex-wrap:wrap; margin-top:12px;">
          <button type="button" class="btn btn-primary" id="quiz-return">Dersliğe dön</button>
          ${result.passed ? '<button type="button" class="btn btn-gold" id="issue-cert">Belge oluştur</button>' : ""}
        </div>
      </div>
    `;

    document.getElementById("quiz-return").onclick = () => renderClassroom(0);
    document.getElementById("issue-cert")?.addEventListener("click", issueCertificate);
  };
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

async function showMyCertificates() {
  const box = document.getElementById("certificates-list");
  if (!box) return;

  if (!student) {
    box.innerHTML = '<p class="muted">Belgelerini görüntülemek için giriş yapmalısın.</p>';
    return;
  }

  const { data, error } = await sb
    .from("certificates")
    .select("certificate_no,course_title,issue_date,end_date,status")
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
                <button type="button" class="small-btn" data-quick-verify="${esc(c.certificate_no)}">Doğrula</button>
              </div>
            </div>
          `;
        })
        .join("")
    : '<p class="muted">Henüz belgen bulunmuyor.</p>';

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
