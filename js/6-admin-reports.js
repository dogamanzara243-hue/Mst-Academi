/* MSB-AKADEMI | GELİŞMİŞ YÖNETİCİ RAPORLARI
   Mevcut Supabase tablolarını salt okunur kullanır; şema değişikliği yapmaz. */
let currentProgressReportRows = [];
let currentProgressReportTitle = "Msb-Academi";

function getReportDateRange() {
  const from = document.getElementById("report-date-from")?.value || "";
  const to = document.getElementById("report-date-to")?.value || "";
  return { from, to };
}

function applyReportDateRange(query, column, isDate = false) {
  const { from, to } = getReportDateRange();
  if (from) query = query.gte(column, isDate ? from : new Date(from + "T00:00:00").toISOString());
  if (to) {
    if (isDate) query = query.lte(column, to);
    else {
      const next = new Date(to + "T00:00:00");
      next.setDate(next.getDate() + 1);
      query = query.lt(column, next.toISOString());
    }
  }
  return query;
}

function filterReportRows(rows, column, isDate = false) {
  const { from, to } = getReportDateRange();
  return (rows || []).filter(row => {
    const raw = row[column];
    if (!raw) return false;
    const day = String(raw).slice(0, 10);
    return (!from || day >= from) && (!to || day <= to);
  });
}


async function loadOverallReportSummary() {
  const host = document.getElementById("report-overview");
  if (!host) return;
  const [cr, ar, xr] = await Promise.all([
    applyReportDateRange(sb.from("lesson_completions").select("user_id,course_id,completed_at"), "completed_at"),
    applyReportDateRange(sb.from("quiz_attempts").select("user_id,course_id,passed,completed_at"), "completed_at"),
    applyReportDateRange(sb.from("certificates").select("user_id,course_id,status,issue_date"), "issue_date", true)
  ]);
  const error = [cr, ar, xr].find(x => x.error);
  if (error) {
    host.innerHTML = '<p class="muted">Genel özet alınamadı: ' + esc(explainUserError(error.error.message)) + '</p>';
    return;
  }
  const completions = cr.data || [], attempts = ar.data || [], certs = xr.data || [];
  const participantIds = new Set([...completions, ...attempts, ...certs].map(x => x.user_id).filter(Boolean));
  const courseIds = new Set([...completions, ...attempts, ...certs].map(x => String(x.course_id)));
  const passed = attempts.filter(x => x.passed).length;
  const validCerts = certs.filter(x => x.status === "valid").length;
  const courseNames = (typeof courses !== "undefined" ? courses : []).filter(c => courseIds.has(String(c.id))).map(c => esc(c.title));
  host.innerHTML = '<div class="report-metrics">' +
    '<div class="report-metric"><small>Katılımcı</small><b>' + participantIds.size + '</b></div>' +
    '<div class="report-metric"><small>Eğitim katılımı</small><b>' + courseIds.size + '</b></div>' +
    '<div class="report-metric"><small>Sınav denemesi</small><b>' + attempts.length + '</b><small>' + passed + ' başarılı</small></div>' +
    '<div class="report-metric"><small>Geçerli belge</small><b>' + validCerts + '</b></div></div>' +
    '<p class="report-caption">Veriler mevcut katılım, sınav ve belge kayıtlarından hesaplanır. Kayıt bulunan eğitimler: ' +
    (courseNames.length ? courseNames.join(", ") : "Henüz kayıt yok") + '.</p>';
}

async function loadProgressReport() {
  await loadOverallReportSummary();
  if (!(await checkAdmin())) return toast("Yönetici yetkisi gerekli.", true);
  const id = document.getElementById("report-course")?.value;
  const summaryEl = document.getElementById("report-summary");
  const tableEl = document.getElementById("report-table");
  if (!id || !summaryEl || !tableEl) return;
  const course = courses.find(c => String(c.id) === String(id));
  const [lr, cr, ar, xr] = await Promise.all([
    sb.from("lessons").select("id").eq("course_id", id).eq("is_required", true),
    applyReportDateRange(sb.from("lesson_completions").select("user_id,lesson_id,completed_at").eq("course_id", id), "completed_at"),
    applyReportDateRange(sb.from("quiz_attempts").select("user_id,score,passed,attempt_no,completed_at").eq("course_id", id), "completed_at"),
    applyReportDateRange(sb.from("certificates").select("user_id,certificate_no,status,issue_date").eq("course_id", id), "issue_date", true)
  ]);
  const err = [lr,cr,ar,xr].find(x => x.error);
  if (err) return toast("Rapor yüklenemedi: " + err.error.message, true);
  const lessons=lr.data||[], completions=cr.data||[], attempts=ar.data||[], certs=xr.data||[];
  const ids=[...new Set([...completions.map(x=>x.user_id),...attempts.map(x=>x.user_id),...certs.map(x=>x.user_id)])];
  const pr=ids.length ? await sb.from("profiles").select("id,full_name,rank,identity_type,identity_last4,user_type").in("id",ids) : {data:[],error:null};
  if(pr.error) return toast("Katılımcı bilgileri alınamadı: "+pr.error.message,true);
  const profiles=pr.data||[], total=lessons.length;
  currentProgressReportTitle=course?.title||"Eğitim";
  currentProgressReportRows=ids.map((uid,i)=>{
    const p=profiles.find(x=>x.id===uid)||{};
    const done=completions.filter(x=>x.user_id===uid&&lessons.some(l=>l.id===x.lesson_id)).length;
    const latest=attempts.filter(x=>x.user_id===uid).sort((a,b)=>(b.attempt_no||0)-(a.attempt_no||0))[0];
    const cert=certs.find(x=>x.user_id===uid&&x.status==="valid");
    return {n:i+1,rank:p.rank||"-",name:p.full_name||"",identity:(p.identity_type||"").toUpperCase()+" ••••"+(p.identity_last4||""),done,total,progress:total?Math.round(done/total*100):0,exam:latest?(latest.passed?"Başarılı":"%"+Number(latest.score||0)):"Girmedi",passed:Boolean(latest?.passed),certificate:cert?.certificate_no||"-",hasCertificate:Boolean(cert)};
  });
  const completed=currentProgressReportRows.filter(x=>total>0&&x.done>=total).length;
  const tested=currentProgressReportRows.filter(x=>x.exam!=="Girmedi").length;
  const passed=currentProgressReportRows.filter(x=>x.passed).length;
  const certified=currentProgressReportRows.filter(x=>x.hasCertificate).length;
  summaryEl.innerHTML='<div class="report-metrics">'+
    '<div class="report-metric"><small>Katılımcı</small><b>'+ids.length+'</b></div>'+
    '<div class="report-metric"><small>Eğitimi tamamlayan</small><b>'+completed+'</b></div>'+
    '<div class="report-metric"><small>Sınav başarı oranı</small><b>%'+(tested?Math.round(passed/tested*100):0)+'</b><small>'+passed+'/'+tested+' başarılı</small></div>'+
    '<div class="report-metric"><small>Geçerli belge</small><b>'+certified+'</b></div></div>'+
    '<p class="report-caption">'+esc(currentProgressReportTitle)+' · '+total+' zorunlu ders · '+tested+' sınav katılımı</p>';
  if(!ids.length){tableEl.innerHTML='<p class="muted">Bu eğitime henüz katılım kaydı bulunmuyor.</p>';return;}
  tableEl.innerHTML='<div class="table-wrap"><table><thead><tr><th>Sıra</th><th>Rütbe / Unvan</th><th>Ad Soyad</th><th>Kimlik</th><th>İlerleme</th><th>Sınav</th><th>Belge</th><th>İmza</th></tr></thead><tbody>'+
    currentProgressReportRows.map(x=>'<tr><td>'+x.n+'</td><td>'+esc(x.rank)+'</td><td>'+esc(x.name)+'</td><td>'+esc(x.identity)+'</td><td>'+x.done+'/'+x.total+' (%'+x.progress+')</td><td>'+esc(x.exam)+'</td><td>'+esc(x.certificate)+'</td><td></td></tr>').join("")+
    '</tbody></table></div>';
}

function exportProgressReportCsv(){
  if(!currentProgressReportRows.length)return toast("Dışa aktarılacak rapor bulunmuyor.",true);
  const data=[["Sıra","Rütbe / Unvan","Ad Soyad","Kimlik","Tamamlanan Ders","Toplam Ders","İlerleme (%)","Sınav Sonucu","Belge No"],
    ...currentProgressReportRows.map(x=>[x.n,x.rank,x.name,x.identity,x.done,x.total,x.progress,x.exam,x.certificate])];
  const csv=data.map(row=>row.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(";")).join("\r\n");
  const blob=new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download="msb-akademi-rapor-"+todayISO()+".csv";a.click();URL.revokeObjectURL(url);
  toast("Rapor CSV olarak indirildi. Excel ile açabilirsin.");
}

async function printReport(){
  if(!(await checkAdmin()))return toast("Yönetici yetkisi gerekli.",true);
  const tableHtml=document.getElementById("report-table")?.innerHTML||"";
  const summaryHtml=document.getElementById("report-summary")?.innerHTML||"";
  if(!currentProgressReportRows.length)return toast("Yazdırılacak rapor yok.",true);
  const w=window.open("","_blank");if(!w)return toast("Açılır pencereye izin ver.",true);
  w.document.write('<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Katılım Raporu</title><style>body{font:12px Arial;padding:24px;color:#111}h2{font-size:18px}.report-metrics{display:flex;gap:12px;margin:16px 0}.report-metric{border:1px solid #aaa;padding:10px;flex:1}.report-metric small,.report-metric b{display:block}table{width:100%;border-collapse:collapse}td,th{border:1px solid #999;padding:8px;text-align:left}th{background:#eee}</style></head><body><h2>Msb-Academi · Eğitim Katılım Raporu</h2><p>'+esc(currentProgressReportTitle)+' · Tarih: '+todayISO()+'</p>'+summaryHtml+tableHtml+'</body></html>');
  w.document.close();w.focus();w.print();
}