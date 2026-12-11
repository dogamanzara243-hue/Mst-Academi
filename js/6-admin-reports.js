/* =========================================================
   MSB-ACADEMI | 6. KATILIM RAPORLARI VE ÇİZELGE YAZDIRMA
   ========================================================= */

async function loadProgressReport() {
  if (!(await checkAdmin())) return toast("Yönetici yetkisi gerekli.", true);

  const id = document.getElementById("report-course")?.value;
  const summaryEl = document.getElementById("report-summary");
  const tableEl = document.getElementById("report-table");
  if (!id || !summaryEl || !tableEl) return;

  const course = courses.find(c => String(c.id) === String(id));
  const [
    { data: lessons, error: le },
    { data: rows, error: ce },
    { data: attempts, error: ae },
    { data: certs, error: xe }
  ] = await Promise.all([
    sb.from("lessons").select("id").eq("course_id", id).eq("is_required", true),
    sb.from("lesson_completions").select("user_id,lesson_id").eq("course_id", id),
    sb.from("quiz_attempts").select("user_id,score,passed,attempt_no").eq("course_id", id),
    sb.from("certificates").select("user_id,certificate_no,status").eq("course_id", id)
  ]);

  if (le || ce || ae || xe) {
    return toast("Rapor yüklenemedi: " + (le || ce || ae || xe).message, true);
  }

  const ids = [
    ...new Set([
      ...(rows || []).map(x => x.user_id),
      ...(attempts || []).map(x => x.user_id),
      ...(certs || []).map(x => x.user_id)
    ])
  ];

  const { data: profiles, error: pe } = ids.length
    ? await sb
        .from("profiles")
        .select("id,full_name,rank,identity_type,identity_last4,user_type")
        .in("id", ids)
    : { data: [], error: null };

  if (pe) return toast("Katılımcı bilgileri alınamadı: " + pe.message, true);

  const total = (lessons || []).length;
  summaryEl.textContent = `${course?.title || "Eğitim"} · ${ids.length} katılımcı · ${total} zorunlu ders`;

  if (!ids.length) {
    tableEl.innerHTML = '<p class="muted">Bu eğitime henüz katılım kaydı bulunmuyor.</p>';
    return;
  }

  tableEl.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Sıra</th>
            <th>Rütbe / Unvan</th>
            <th>Ad Soyad</th>
            <th>Kimlik</th>
            <th>İlerleme</th>
            <th>Sınav</th>
            <th>Belge</th>
            <th>İmza</th>
          </tr>
        </thead>
        <tbody>
          ${ids
            .map((uid, i) => {
              const p = (profiles || []).find(x => x.id === uid) || {};
              const doneCount = (rows || []).filter(
                x => x.user_id === uid && (lessons || []).some(l => l.id === x.lesson_id)
              ).length;
              const lastAttempt = (attempts || [])
                .filter(x => x.user_id === uid)
                .sort((x, y) => y.attempt_no - x.attempt_no)[0];
              const cert = (certs || []).find(x => x.user_id === uid && x.status === "valid");

              return `
                <tr>
                  <td>${i + 1}</td>
                  <td>${esc(p.rank || "-")}</td>
                  <td>${esc(p.full_name || "")}</td>
                  <td>${esc((p.identity_type || "").toUpperCase())} ••••${esc(p.identity_last4 || "")}</td>
                  <td>${doneCount}/${total}</td>
                  <td>${lastAttempt ? (lastAttempt.passed ? "Başarılı" : "%" + Number(lastAttempt.score || 0)) : "Girmedi"}</td>
                  <td>${esc(cert?.certificate_no || "-")}</td>
                  <td></td>
                </tr>`;
            })
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

async function printReport() {
  if (!(await checkAdmin())) return toast("Yönetici yetkisi gerekli.", true);

  const tableHtml = document.getElementById("report-table")?.innerHTML || "";
  const summaryText = document.getElementById("report-summary")?.textContent || "";

  if (!tableHtml || tableHtml.includes("tbody></tbody>")) {
    return toast("Yazdırılacak rapor yok.", true);
  }

  const w = window.open("", "_blank");
  if (!w) return toast("Açılır pencereye izin ver.", true);

  w.document.write(`
    <!doctype html>
    <html lang="tr">
      <head>
        <meta charset="utf-8">
        <title>Katılım Çizelgesi - Msb-Academi</title>
        <style>
          body { font-family: Arial, sans-serif; font-size: 12px; padding: 24px; color: #111; }
          h2 { font-size: 18px; margin: 0 0 6px; }
          p { margin: 0 0 14px; color: #444; }
          table { width: 100%; border-collapse: collapse; }
          td, th { border: 1px solid #999; padding: 8px; text-align: left; }
          th { background: #f1f5f9; }
          td:last-child { min-width: 110px; }
        </style>
      </head>
      <body>
        <h2>Msb-Academi · Eğitim Katılım Çizelgesi</h2>
        <p>${esc(summaryText)} · Tarih: ${todayISO()}</p>
        ${tableHtml}
      </body>
    </html>
  `);
  w.document.close();
  w.focus();
  w.print();
                }
