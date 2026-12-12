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
    const win=window.open("","_blank","width=950,height=900");
    if(!win) return notify("Yazdırma penceresi açılamadı. Açılır pencere izni verin.",true);
    const questionHtml=questions.map((q,i)=>`
      <article class="question">
        <p><b>${i+1}.</b> ${escHtml(q.question_text)}</p>
        <div class="choices">
          <span>A) ${escHtml(q.option_a)}</span><span>B) ${escHtml(q.option_b)}</span>
          <span>C) ${escHtml(q.option_c)}</span><span>D) ${escHtml(q.option_d)}</span>
        </div>
      </article>`).join("");
    const keyHtml=answerKey ? `
      <section class="answer-key"><h2>CEVAP ANAHTARI</h2>
        <div class="key-grid">${questions.map((q,i)=>`<span>${i+1}. <b>${escHtml(q.correct_option||"-")}</b></span>`).join("")}</div>
      </section>` : "";
    win.document.open();
    win.document.write(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${escHtml(courseTitle)} - Sınav Kâğıdı</title>
      <style>
        @page{size:A4;margin:16mm}*{box-sizing:border-box}body{font:11pt Arial,sans-serif;color:#172d42;margin:0}
        header{text-align:center;border-bottom:2px solid #263f55;padding-bottom:12px;margin-bottom:15px}
        header .org{font-size:10pt;font-weight:bold;letter-spacing:2px}h1{font-size:17pt;margin:8px 0}
        .meta{display:grid;grid-template-columns:1fr 1fr;gap:15px;margin:17px 0 20px}
        .line{border-bottom:1px solid #333;min-height:27px;padding-top:8px}
        .instructions{font-size:9pt;margin:10px 0 18px}
        .question{break-inside:avoid;margin:0 0 16px}
        .question p{line-height:1.5;margin:0 0 7px}
        .choices{display:grid;grid-template-columns:1fr 1fr;gap:6px 18px;padding-left:18px}
        .answer-key{break-before:page;border-top:2px solid #263f55;padding-top:15px}
        .answer-key h2{text-align:center;font-size:16pt}
        .key-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:12px;margin-top:25px}
        .key-grid span{padding:8px;border:1px solid #ddd}
        footer{margin-top:25px;text-align:center;font-size:8pt;color:#666}
        @media print{button{display:none}}
      </style></head><body>
      <header><div class="org">MSB · AKADEMİ</div><h1>${escHtml(courseTitle)}<br>SINAV KÂĞIDI</h1><div>Başarı değerlendirme sınavı</div></header>
      <div class="meta"><div class="line">Adı Soyadı:</div><div class="line">Sicil No:</div><div class="line">Birimi:</div><div class="line">Tarih:</div></div>
      <p class="instructions">Açıklama: Her soru için doğru olduğunu düşündüğünüz yalnızca bir seçeneği işaretleyiniz. Sınav süresince cevaplarınızı kontrol ediniz.</p>
      ${questionHtml}${keyHtml}<footer>MSB-AKADEMİ · Eğitim ve Değerlendirme</footer>
      <script>window.onload=()=>setTimeout(()=>window.print(),300);<\/script>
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