/* =========================================================
   MSB-ACADEMI | TOPLU SINAV SORUSU VE SINAV KÂĞIDI ARAÇLARI
   Mevcut quiz_questions / quiz_answer_keys yapısını kullanır.
   ========================================================= */
(() => {
  const $ = id => document.getElementById(id);
  const escHtml = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[ch]));
  const selectedCourse = () => $("question-course")?.value || "";
  const notify = (message, isError=false) => {
    if (typeof toast === "function") toast(message, isError);
    else alert(message);
  };

  function buildBulkFields() {
    const count = Number($("bulk-question-count")?.value || 10);
    const host = $("bulk-question-fields");
    if (!host) return;
    host.innerHTML = Array.from({length:count}, (_, index) => {
      const n = index + 1;
      return `
        <section class="bulk-question-card">
          <h4>${n}. Soru</h4>
          <label>Soru metni<textarea class="field" name="question_${n}" rows="2" required></textarea></label>
          <div class="form-grid">
            <label>A şıkkı<input class="field" name="a_${n}" required></label>
            <label>B şıkkı<input class="field" name="b_${n}" required></label>
            <label>C şıkkı<input class="field" name="c_${n}" required></label>
            <label>D şıkkı<input class="field" name="d_${n}" required></label>
            <label>Doğru cevap<select class="field" name="correct_${n}"><option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option></select></label>
          </div>
        </section>`;
    }).join("");
    $("bulk-question-save").disabled = false;
  }

  let bulkSaveInProgress = false;

  async function saveBulkQuestions(event) {
    event.preventDefault();
    if (bulkSaveInProgress) return;
    if (typeof checkAdmin !== "function" || !(await checkAdmin())) return notify("Yönetici yetkisi gerekli.", true);
    const courseId = selectedCourse();
    if (!courseId) return notify("Önce eğitim seçmelisiniz.", true);
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    bulkSaveInProgress = true;
    const count = Number($("bulk-question-count").value);
    const questions = Array.from({length:count}, (_, index) => {
      const n=index+1, value=name => String(new FormData(form).get(name) || "").trim();
      return {
        course_id: courseId,
        question_text: value("question_"+n),
        option_a: value("a_"+n), option_b: value("b_"+n),
        option_c: value("c_"+n), option_d: value("d_"+n),
        correct_option: value("correct_"+n) || "A"
      };
    });
    if (questions.some(q => !q.question_text || !q.option_a || !q.option_b || !q.option_c || !q.option_d)) {
      return notify("Tüm soru metinleri ve dört şık doldurulmalıdır.", true);
    }
    const saveButton=$("bulk-question-save");
    if (saveButton) {
      saveButton.disabled=true;
      saveButton.textContent="Sorular kaydediliyor…";
    }
    let saved=0;
    try {
      const {data:lastRows,error:lastError}=await sb.from("quiz_questions")
        .select("order_no").eq("course_id",courseId)
        .order("order_no",{ascending:false}).limit(1);
      if(lastError) throw lastError;
      let nextOrder=(Number(lastRows?.[0]?.order_no)||0)+1;
      for(const q of questions){
        const {data:row,error}=await sb.from("quiz_questions").insert({
          course_id:q.course_id,question_text:q.question_text,
          option_a:q.option_a,option_b:q.option_b,option_c:q.option_c,
          option_d:q.option_d,order_no:nextOrder++
        }).select("id").single();
        if(error) throw error;
        const {error:keyError}=await sb.from("quiz_answer_keys").insert({
          question_id:row.id,correct_option:q.correct_option
        });
        if(keyError){
          await sb.from("quiz_questions").delete().eq("id",row.id);
          throw keyError;
        }
        saved++;
      }
      form.reset();
      $("bulk-question-fields").innerHTML="";
      saveButton.disabled=true;
      if(typeof loadAdminData==="function") await loadAdminData();
      notify(saved+" soru başarıyla kaydedildi.");
    } catch(error) {
      notify("Toplu kayıt "+saved+" soruda tamamlandı; kalan sorular kaydedilemedi. Hata: "+(error.message||error),true);
    } finally {
      bulkSaveInProgress = false;
      if (saveButton) {
        saveButton.textContent="Toplu soruları kaydet";
        if($("bulk-question-fields").children.length) saveButton.disabled=false;
      }
    }
  }

  function openExamPrint(courseTitle, questions, answerKey) {
    const win=window.open("","_blank");
    if(!win) return notify("Yazdırma penceresi açılamadı. Açılır pencere izni verin.",true);

    const questionHtml=questions.map((q,i)=>`
      <article class="question">
        <p class="question-title"><b>Soru ${i+1}:</b> ${escHtml(q.question_text)}</p>
        <div class="choices">
          <div><b>A)</b> ${escHtml(q.option_a)}</div>
          <div><b>B)</b> ${escHtml(q.option_b)}</div>
          <div><b>C)</b> ${escHtml(q.option_c)}</div>
          <div><b>D)</b> ${escHtml(q.option_d)}</div>
        </div>
      </article>`).join("");

    const keyHtml=answerKey ? `
      <section class="answer-key">
        <h2>CEVAP ANAHTARI</h2>
        <div class="key-grid">${questions.map((q,i)=>`<span>${i+1}. <b>${escHtml(q.correct_option||"-")}</b></span>`).join("")}</div>
      </section>` : "";

    win.document.open();
    win.document.write(`<!doctype html><html lang="tr"><head><meta charset="utf-8">
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <title>${escHtml(courseTitle)} - Sınav Soruları</title>
      <style>
        @page{size:A4 portrait;margin:13mm 13mm 17mm}
        *{box-sizing:border-box}
        html{width:100%;margin:0;padding:0}
        body{font-family:Arial,Helvetica,sans-serif;color:#18212b;margin:0;padding:0;width:100%;max-width:none;font-size:9.2pt;line-height:1.25}
        @media screen{
          html,body{width:100%!important;min-width:0!important;max-width:none!important;margin:0!important;padding:0!important}
          body{display:block!important;background:#fff;padding:12px!important;box-shadow:none!important;overflow-x:hidden}
          .exam-header,.instructions,.questions,.answer-key{width:100%;max-width:100%;margin-left:0;margin-right:0}
        }
        @media print{
          html,body{width:auto!important;min-width:0!important;max-width:none!important;margin:0!important;padding:0!important}
          body{font-size:9.2pt}
        }
        .exam-header{border:1px solid #374151;border-bottom:2px solid #374151;padding:9px 12px 7px;margin:0 0 12px;background:#f8fafc;break-inside:avoid}
        .exam-header h1{text-align:center;font-size:15pt;line-height:1.15;margin:0 0 3px;font-weight:800;text-transform:uppercase}
        .exam-header h2{text-align:center;font-size:11pt;letter-spacing:.5px;margin:0 0 8px;font-weight:700}
        .meta{display:grid;grid-template-columns:1fr 1fr;column-gap:28px;row-gap:4px;border-top:1px solid #cbd5e1;padding-top:7px}
        .meta-row{display:flex;align-items:flex-end;min-height:17px;gap:6px;font-size:8.5pt}
        .meta-row strong{min-width:66px;font-weight:700}
        .meta-row .fill{flex:1;border-bottom:1px dotted #64748b;min-height:14px}
        .meta-row .fixed{min-width:100px}
        .instructions{font-size:8pt;color:#374151;margin:0 0 9px}
        .questions{column-count:2;column-gap:22px;column-rule:1px solid #d1d5db;column-fill:auto}
        .question{display:inline-block;width:100%;break-inside:avoid;page-break-inside:avoid;vertical-align:top;margin:0 0 8px;padding:0 0 6px;border-bottom:1px solid #e5e7eb}
        .question-title{font-weight:700;margin:0 0 4px;line-height:1.3}
        .choices{display:grid;grid-template-columns:1fr 1fr;column-gap:9px;row-gap:3px;padding-left:2px;font-size:8.6pt;line-height:1.25}
        .answer-key{break-before:page;page-break-before:always;padding-top:8px}
        .answer-key h2{text-align:center;font-size:15pt;border-bottom:1px solid #64748b;padding-bottom:8px}
        .key-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:9px;margin-top:18px}
        .key-grid span{padding:7px;border:1px solid #cbd5e1;text-align:center}
        .page-footer{position:fixed;bottom:-11mm;left:0;right:0;border-top:1px solid #cbd5e1;padding-top:4px;display:flex;justify-content:space-between;color:#64748b;font-size:7.5pt}
        .page-no:after{content:"Sayfa " counter(page) " / " counter(pages)}
        @media screen{.page-footer{display:none}.questions{column-count:2;column-gap:16px;column-rule:1px solid #d1d5db}}
        @media print{
          .questions{column-count:2;column-gap:22px;column-rule:1px solid #d1d5db;column-fill:balance}
          .question{break-inside:avoid;page-break-inside:avoid}
          .page-footer{display:flex;-webkit-print-color-adjust:exact;print-color-adjust:exact}
        }
      </style></head><body>
      <header class="exam-header">
        <h1>${escHtml(courseTitle)}</h1>
        <h2>SINAV SORULARI</h2>
        <div class="meta">
          <div class="meta-row"><strong>Adı Soyadı:</strong><span class="fill"></span></div>
          <div class="meta-row"><strong>Tarih:</strong><span class="fixed">..... / ..... / 20.....</span></div>
          <div class="meta-row"><strong>Rütbesi:</strong><span class="fill"></span></div>
          <div class="meta-row"><strong>Sınav Süresi:</strong><span class="fixed">60 Dakika</span></div>
          <div class="meta-row"><strong>Birliği:</strong><span class="fill"></span></div>
          <div class="meta-row"><strong>İmza:</strong><span class="fixed"></span></div>
        </div>
      </header>
      <p class="instructions">Açıklama: Her soru için doğru olduğunu düşündüğünüz yalnızca bir seçeneği işaretleyiniz.</p>
      <main class="questions">${questionHtml}</main>
      ${keyHtml}
      <footer class="page-footer"><span>${escHtml(courseTitle)} Sınavı</span><span class="page-no"></span></footer>
      <script>window.onload=()=>setTimeout(()=>window.print(),350);<\\/script>
      </body></html>`);
    win.document.close();
  }

  async function printQuestionPaper(includeKey) {
    if(typeof checkAdmin!=="function" || !(await checkAdmin())) return notify("Yönetici yetkisi gerekli.",true);
    const courseId=selectedCourse();
    if(!courseId) return notify("Önce eğitim seçmelisiniz.",true);
    const course=(typeof courses!=="undefined"?courses:[]).find(c=>String(c.id)===String(courseId));
    const {data:questions,error}=await sb.from("quiz_questions")
      .select("id,question_text,option_a,option_b,option_c,option_d,order_no")
      .eq("course_id",courseId).order("order_no",{ascending:true});
    if(error) return notify("Sorular alınamadı: "+error.message,true);
    if(!questions?.length) return notify("Bu eğitim için kayıtlı soru bulunamadı.",true);
    let answerMap={};
    if(includeKey){
      const ids=questions.map(q=>q.id);
      const {data:keys,error:keyError}=await sb.from("quiz_answer_keys")
        .select("question_id,correct_option").in("question_id",ids);
      if(keyError) return notify("Cevap anahtarı alınamadı: "+keyError.message,true);
      answerMap=Object.fromEntries((keys||[]).map(k=>[k.question_id,k.correct_option]));
    }
    const prepared=questions.map(q=>({...q,correct_option:answerMap[q.id]||"-"}));
    openExamPrint(course?.title||"Eğitim",prepared,includeKey);
  }

  function initQuestionPaperTools() {
    const buildButton = $("bulk-question-build");
    const bulkForm = $("bulk-question-form");
    const saveButton = $("bulk-question-save");

    buildButton?.addEventListener("click", () => {
      buildBulkFields();
      notify("Soru alanları hazır. Soruları doldurduktan sonra toplu kaydı kullanabilirsiniz.");
    });

    // Mobil tarayıcılarda ve form doğrulamasında tıklamanın sessiz kalmaması için
    // kaydetme düğmesini doğrudan yakala; Enter ile gönderim de form üzerinden çalışır.
    saveButton?.addEventListener("click", event => {
      event.preventDefault();
      if (!bulkForm || bulkSaveInProgress) return;
      if (!bulkForm.reportValidity()) return;
      saveBulkQuestions({
        preventDefault() {},
        currentTarget: bulkForm
      }).catch(error => {
        console.error("Toplu soru kaydı beklenmeyen hata:", error);
        notify("Toplu soru kaydı başlatılamadı: " + (error?.message || String(error)), true);
      });
    });

    bulkForm?.addEventListener("submit", event => {
      if (bulkSaveInProgress) {
        event.preventDefault();
        return;
      }
      saveBulkQuestions(event).catch(error => {
        console.error("Toplu soru kaydı beklenmeyen hata:", error);
        notify("Toplu soru kaydı başlatılamadı: " + (error?.message || String(error)), true);
      });
    });

    $("question-paper-print")?.addEventListener("click",()=>printQuestionPaper(false));
    $("question-paper-key")?.addEventListener("click",()=>printQuestionPaper(true));
    $("question-course")?.addEventListener("change",()=>updateQuestionCount());
    buildBulkFields();
    updateQuestionCount();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initQuestionPaperTools, { once: true });
  } else {
    initQuestionPaperTools();
  }

  async function updateQuestionCount(){
    const courseId=selectedCourse(),label=$("question-paper-count");
    if(!label)return;
    if(!courseId){label.textContent="Eğitim seçildiğinde kayıtlı soru sayısı burada gösterilir.";return;}
    if(typeof sb==="undefined" || !sb){label.textContent="Soru sayısını görmek için veritabanı bağlantısı bekleniyor.";return;}
    const {count,error}=await sb.from("quiz_questions").select("id",{count:"exact",head:true}).eq("course_id",courseId);
    label.textContent=error?"Soru sayısı alınamadı.":"Bu eğitimde "+count+" kayıtlı soru bulunuyor.";
  }
})();