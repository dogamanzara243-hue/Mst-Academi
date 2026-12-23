/* MSB-AKADEMI | Personel eğitim geçmişi - salt okunur rapor */
let personnelHistoryProfile=null;
async function preparePersonnelHistory(){
 const sel=document.getElementById("history-person");if(!sel)return;
 if(!(await checkAdmin()))return;
 const {data,error}=await sb.from("profiles").select("id,full_name,rank,identity_type,identity_last4").order("full_name");
 if(error){toast("Personel listesi alınamadı: "+error.message,true);return;}
 const old=sel.value;
 sel.innerHTML='<option value="">Personel seçin</option>'+(data||[]).map(p=>'<option value="'+esc(p.id)+'">'+esc(p.full_name||"İsimsiz personel")+(p.rank?" — "+esc(p.rank):"")+'</option>').join("");
 if((data||[]).some(p=>p.id===old))sel.value=old;
}
function historyDate(value,dateOnly=false){
 if(!value)return "—";
 const d=new Date(dateOnly?value+"T12:00:00":value);
 return Number.isNaN(d.getTime())?esc(value):d.toLocaleDateString("tr-TR");
}
async function loadPersonnelHistory(){
 const id=document.getElementById("history-person")?.value;
 const host=document.getElementById("person-training-history");
 const print=document.getElementById("history-print");
 if(!host)return;
 if(!id){host.innerHTML='<p class="muted">Lütfen personel seçin.</p>';if(print)print.disabled=true;return;}
 if(!(await checkAdmin()))return;
 host.innerHTML='<div class="panel"><p class="muted">Personel kayıtları yükleniyor…</p></div>';
 const [pr,co,le,lc,qa,ce,ta,ev,as]=await Promise.all([
  sb.from("profiles").select("id,full_name,rank,identity_type,identity_last4").eq("id",id).single(),
  sb.from("courses").select("id,title"),
  sb.from("lessons").select("id,course_id,title,is_required"),
  sb.from("lesson_completions").select("course_id,lesson_id,completed_at").eq("user_id",id).order("completed_at",{ascending:false}).limit(1000),
  sb.from("quiz_attempts").select("course_id,score,passed,attempt_no,completed_at").eq("user_id",id).order("completed_at",{ascending:false}).limit(500),
  sb.from("certificates").select("course_id,certificate_no,status,issue_date,start_date,end_date").eq("user_id",id).order("issue_date",{ascending:false}).limit(300),
  sb.from("training_attendance").select("event_id,status,registered_at,marked_at").eq("user_id",id).order("registered_at",{ascending:false}).limit(500),
  sb.from("training_events").select("id,title,start_at"),
  sb.from("training_assignments").select("course_id,due_date,assigned_at,is_active,note").eq("user_id",id).order("assigned_at",{ascending:false}).limit(300)
 ]);
 const failed=[pr,co,le,lc,qa,ce,ta,ev,as].find(x=>x.error);
 if(failed){host.innerHTML='<div class="panel"><p class="muted">Personel geçmişi alınamadı: '+esc(explainUserError(failed.error.message))+'</p></div>';if(print)print.disabled=true;return;}
 personnelHistoryProfile=pr.data;
 const coursesMap=new Map((co.data||[]).map(x=>[String(x.id),x.title]));
 const lessonsMap=new Map((le.data||[]).map(x=>[String(x.id),x]));
 const eventsMap=new Map((ev.data||[]).map(x=>[String(x.id),x]));
 const completions=lc.data||[],attempts=qa.data||[],certs=ce.data||[],attendance=ta.data||[],assignments=as.data||[];
 const courseIds=[...new Set([...completions,...attempts,...certs,...assignments].map(x=>String(x.course_id)).filter(Boolean))];
 const courseRows=courseIds.map(cid=>{
  const required=(le.data||[]).filter(x=>String(x.course_id)===cid&&x.is_required!==false);
  const done=new Set(completions.filter(x=>String(x.course_id)===cid).map(x=>String(x.lesson_id)));
  const ca=attempts.filter(x=>String(x.course_id)===cid);
  const cert=certs.find(x=>String(x.course_id)===cid);
  return {id:cid,title:coursesMap.get(cid)||"Eğitim",required:required.length,done:required.filter(x=>done.has(String(x.id))).length,attempts:ca.length,best:ca.length?Math.max(...ca.map(x=>Number(x.score)||0)):null,passed:ca.some(x=>x.passed),certificate:cert};
 });
 const passed=attempts.filter(x=>x.passed).length;
 const valid=certs.filter(x=>x.status==="valid").length;
 const present=attendance.filter(x=>x.status==="present").length;
 const name=personnelHistoryProfile?.full_name||"Personel";
 const ident=personnelHistoryProfile?.identity_type&&personnelHistoryProfile?.identity_last4?personnelHistoryProfile.identity_type+" · ****"+personnelHistoryProfile.identity_last4:"";
 const section=(title,body)=>'<section class="panel personnel-history-section"><h3>'+title+'</h3>'+body+'</section>';
 const courseTable=courseRows.length?'<div class="table-wrap"><table><thead><tr><th>Eğitim</th><th>Ders ilerleme</th><th>Sınav</th><th>En iyi puan</th><th>Belge</th></tr></thead><tbody>'+courseRows.map(x=>'<tr><td>'+esc(x.title)+'</td><td>'+x.done+'/'+x.required+'</td><td>'+x.attempts+' deneme · '+(x.passed?"Başarılı":"Başarısız / yok")+'</td><td>'+(x.best===null?"—":"%"+x.best)+'</td><td>'+esc(x.certificate?.certificate_no||"—")+'</td></tr>').join("")+'</tbody></table></div>':'<p class="muted">Eğitim kaydı bulunmuyor.</p>';
 const lessonRows=completions.map(x=>{const l=lessonsMap.get(String(x.lesson_id));return '<tr><td>'+esc(coursesMap.get(String(x.course_id))||"Eğitim")+'</td><td>'+esc(l?.title||"Ders")+'</td><td>'+historyDate(x.completed_at)+'</td></tr>';}).join("");
 const examRows=attempts.map(x=>'<tr><td>'+esc(coursesMap.get(String(x.course_id))||"Eğitim")+'</td><td>%'+esc(x.score)+'</td><td>'+(x.passed?"Başarılı":"Başarısız")+'</td><td>'+esc(x.attempt_no??"—")+'</td><td>'+historyDate(x.completed_at)+'</td></tr>').join("");
 const certRows=certs.map(x=>'<tr><td>'+esc(coursesMap.get(String(x.course_id))||"Eğitim")+'</td><td>'+esc(x.certificate_no)+'</td><td>'+esc(x.status)+'</td><td>'+historyDate(x.issue_date,true)+'</td><td>'+historyDate(x.end_date,true)+'</td></tr>').join("");
 const attRows=attendance.map(x=>{const e=eventsMap.get(String(x.event_id));const labels={registered:"Kayıtlı",present:"Katıldı",absent:"Katılmadı",excused:"İzinli"};return '<tr><td>'+esc(e?.title||"Planlı eğitim")+'</td><td>'+historyDate(e?.start_at)+'</td><td>'+esc(labels[x.status]||x.status)+'</td></tr>';}).join("");
 const assignRows=assignments.map(x=>'<tr><td>'+esc(coursesMap.get(String(x.course_id))||"Eğitim")+'</td><td>'+historyDate(x.assigned_at)+'</td><td>'+historyDate(x.due_date,true)+'</td><td>'+(x.is_active?"Aktif":"Pasif")+'</td></tr>').join("");
 host.innerHTML='<div class="panel"><div class="section-head"><div><span class="eyebrow">PERSONEL DOSYASI</span><h3>'+esc(name)+'</h3><p class="muted">'+esc(personnelHistoryProfile?.rank||"")+(ident?" · "+esc(ident):"")+'</p></div></div><div class="development-metrics"><article><small>Tamamlanan ders</small><b>'+completions.length+'</b></article><article><small>Sınav denemesi</small><b>'+attempts.length+'</b></article><article><small>Başarılı sınav</small><b>'+passed+'</b></article><article><small>Geçerli belge</small><b>'+valid+'</b></article><article><small>Katıldığı planlı eğitim</small><b>'+present+'</b></article><article><small>Atanmış eğitim</small><b>'+assignments.filter(x=>x.is_active).length+'</b></article></div></div>'+
 section("Eğitim bazında genel durum",courseTable)+
 section("Ders tamamlama geçmişi",lessonRows?'<div class="table-wrap"><table><thead><tr><th>Eğitim</th><th>Ders</th><th>Tamamlanma tarihi</th></tr></thead><tbody>'+lessonRows+'</tbody></table></div>':'<p class="muted">Tamamlanan ders kaydı bulunmuyor.</p>')+
 section("Sınav geçmişi",examRows?'<div class="table-wrap"><table><thead><tr><th>Eğitim</th><th>Puan</th><th>Sonuç</th><th>Deneme</th><th>Tarih</th></tr></thead><tbody>'+examRows+'</tbody></table></div>':'<p class="muted">Sınav kaydı bulunmuyor.</p>')+
 section("Belge geçmişi",certRows?'<div class="table-wrap"><table><thead><tr><th>Eğitim</th><th>Belge no</th><th>Durum</th><th>Veriliş</th><th>Geçerlilik sonu</th></tr></thead><tbody>'+certRows+'</tbody></table></div>':'<p class="muted">Belge kaydı bulunmuyor.</p>')+
 section("Planlı eğitim katılımı",attRows?'<div class="table-wrap"><table><thead><tr><th>Eğitim</th><th>Tarih</th><th>Durum</th></tr></thead><tbody>'+attRows+'</tbody></table></div>':'<p class="muted">Planlı eğitim katılımı bulunmuyor.</p>')+
 section("Zorunlu eğitim atamaları",assignRows?'<div class="table-wrap"><table><thead><tr><th>Eğitim</th><th>Atama</th><th>Son tarih</th><th>Durum</th></tr></thead><tbody>'+assignRows+'</tbody></table></div>':'<p class="muted">Doğrudan personel ataması bulunmuyor. Birim üzerinden yapılan atamalar ayrıca görünür olmayabilir.</p>');
 if(print)print.disabled=false;
}
document.getElementById("history-load")?.addEventListener("click",loadPersonnelHistory);
document.getElementById("history-person")?.addEventListener("change",()=>{const h=document.getElementById("person-training-history");if(h)h.innerHTML='<p class="muted">Geçmişi görüntülemek için butona basın.</p>';});
document.getElementById("history-print")?.addEventListener("click",()=>{
 const host=document.getElementById("person-training-history");if(!host?.innerHTML||!personnelHistoryProfile)return;
 const w=window.open("","_blank");if(!w)return toast("Yazdırma penceresine izin verin.",true);
 w.document.write('<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Personel Eğitim Geçmişi</title><style>body{font:11px Arial;color:#172b40;padding:24px}h2,h3{margin:8px 0}.panel{border:1px solid #ccc;padding:12px;margin:12px 0;break-inside:avoid}.development-metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.development-metrics article{border:1px solid #bbb;padding:8px}.development-metrics b,.development-metrics small{display:block}table{width:100%;border-collapse:collapse;margin-top:8px}th,td{border:1px solid #bbb;padding:6px;text-align:left} .muted{color:#555}</style></head><body><h2>MSB-Akademi · Personel Eğitim Geçmişi</h2><p>Rapor tarihi: '+new Date().toLocaleDateString("tr-TR")+'</p>'+host.innerHTML+'</body></html>');
 w.document.close();w.focus();w.print();
});
