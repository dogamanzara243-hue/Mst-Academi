/* MSB-AKADEMI | Birlik / birim bazlı eğitim raporu */
let unitTrainingReportRows=[];
async function prepareUnitTrainingReport(){
 const sel=document.getElementById("unit-report-select");if(!sel)return;
 if(!(await checkAdmin()))return;
 const [u,m]=await Promise.all([
  sb.from("org_units").select("id,name,is_active").eq("is_active",true).order("name"),
  sb.from("org_unit_memberships").select("unit_id,user_id")
 ]);
 const err=u.error||m.error;if(err)return toast("Birim raporu seçenekleri alınamadı: "+err.message,true);
 const counts=new Map();(m.data||[]).forEach(x=>counts.set(x.unit_id,(counts.get(x.unit_id)||0)+1));
 const old=sel.value;
 sel.innerHTML='<option value="">Birim seçin</option>'+(u.data||[]).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+' ('+(counts.get(x.id)||0)+' personel)</option>').join("");
 if((u.data||[]).some(x=>x.id===old))sel.value=old;
}
async function loadUnitTrainingReport(){
 const unitId=document.getElementById("unit-report-select")?.value;
 const host=document.getElementById("unit-report-output");if(!host)return;
 if(!unitId){host.innerHTML='<p class="muted">Lütfen birim seçin.</p>';return;}
 if(!(await checkAdmin()))return;
 host.innerHTML='<p class="muted">Birim raporu hazırlanıyor…</p>';
 const [mr,pr,lr,ar,cr,qr,tr]=await Promise.all([
  sb.from("org_unit_memberships").select("user_id,assigned_at").eq("unit_id",unitId),
  sb.from("profiles").select("id,full_name,rank,identity_type,identity_last4"),
  sb.from("lesson_completions").select("user_id,course_id,lesson_id,completed_at").order("completed_at",{ascending:false}).limit(5000),
  sb.from("quiz_attempts").select("user_id,course_id,score,passed,completed_at").order("completed_at",{ascending:false}).limit(5000),
  sb.from("certificates").select("user_id,course_id,certificate_no,status,issue_date,end_date").order("issue_date",{ascending:false}).limit(5000),
  sb.from("training_attendance").select("user_id,event_id,status,marked_at").limit(5000),
  sb.from("org_units").select("name").eq("id",unitId).single()
 ]);
 const fail=[mr,pr,lr,ar,cr,qr,tr].find(x=>x.error);
 if(fail){host.innerHTML='<p class="muted">Birim raporu alınamadı: '+esc(explainUserError(fail.error.message))+'</p>';return;}
 const members=mr.data||[],ids=new Set(members.map(x=>x.user_id));
 const people=(pr.data||[]).filter(p=>ids.has(p.id));
 const lessons=lr.data||[],attempts=ar.data||[],certs=cr.data||[],attendance=qr.data||[];
 const profiles=new Map(people.map(p=>[p.id,p]));
 const courseIds=new Set([...lessons,...attempts,...certs].filter(x=>ids.has(x.user_id)).map(x=>x.course_id));
 const courseRes=await sb.from("courses").select("id,title");
 if(courseRes.error){host.innerHTML='<p class="muted">Eğitim adları alınamadı: '+esc(explainUserError(courseRes.error.message))+'</p>';return;}
 const courseMap=new Map((courseRes.data||[]).map(x=>[x.id,x.title]));
 unitTrainingReportRows=people.map(p=>{
  const pc=lessons.filter(x=>x.user_id===p.id),pa=attempts.filter(x=>x.user_id===p.id),px=certs.filter(x=>x.user_id===p.id);
  const valid=px.filter(x=>x.status==="valid");
  const present=attendance.filter(x=>x.user_id===p.id&&x.status==="present").length;
  return {name:p.full_name||"",rank:p.rank||"",identity:(p.identity_type||"")+" ****"+(p.identity_last4||""),lessonCount:pc.length,courseCount:new Set([...pc,...pa,...px].map(x=>x.course_id)).size,examCount:pa.length,passed:pa.filter(x=>x.passed).length,best:pa.length?Math.max(...pa.map(x=>Number(x.score)||0)):null,validCertificates:valid.length,certificateNumbers:valid.map(x=>x.certificate_no).filter(Boolean).join(", "),attendance:present};
 }).sort((a,b)=>a.name.localeCompare(b.name,"tr"));
 const totalExams=unitTrainingReportRows.reduce((n,x)=>n+x.examCount,0),passed=unitTrainingReportRows.reduce((n,x)=>n+x.passed,0);
 const totalLessons=unitTrainingReportRows.reduce((n,x)=>n+x.lessonCount,0),totalCerts=unitTrainingReportRows.reduce((n,x)=>n+x.validCertificates,0);
 host.innerHTML='<div class="report-metrics"><div class="report-metric"><small>Personel</small><b>'+people.length+'</b></div><div class="report-metric"><small>Eğitim katılımı</small><b>'+courseIds.size+'</b></div><div class="report-metric"><small>Tamamlanan ders kaydı</small><b>'+totalLessons+'</b></div><div class="report-metric"><small>Sınav başarı oranı</small><b>%'+(totalExams?Math.round(passed/totalExams*100):0)+'</b></div><div class="report-metric"><small>Geçerli belge</small><b>'+totalCerts+'</b></div></div><p class="report-caption">'+esc(tr.data?.name||"Birim")+' · Birime atanmış personelin mevcut kayıtları esas alınır.</p>'+(people.length?'<div class="table-wrap"><table><thead><tr><th>Personel</th><th>Kimlik</th><th>Ders kaydı</th><th>Eğitim sayısı</th><th>Sınav</th><th>Başarı</th><th>En iyi puan</th><th>Geçerli belge</th><th>Yoklama</th></tr></thead><tbody>'+unitTrainingReportRows.map(x=>'<tr><td>'+esc(x.rank)+' '+esc(x.name)+'</td><td>'+esc(x.identity)+'</td><td>'+x.lessonCount+'</td><td>'+x.courseCount+'</td><td>'+x.examCount+'</td><td>'+x.passed+'</td><td>'+(x.best===null?"—":"%"+x.best)+'</td><td>'+x.validCertificates+'</td><td>'+x.attendance+'</td></tr>').join("")+'</tbody></table></div>':'<p class="muted">Bu birime henüz personel atanmamış.</p>');
}
function exportUnitTrainingReport(){
 if(!unitTrainingReportRows.length)return toast("Dışa aktarılacak birim raporu yok.",true);
 const rows=[["Personel","Rütbe","Kimlik","Ders kaydı","Eğitim sayısı","Sınav","Başarılı sınav","En iyi puan","Geçerli belge","Belge numaraları","Katıldığı planlı eğitim"],...unitTrainingReportRows.map(x=>[x.name,x.rank,x.identity,x.lessonCount,x.courseCount,x.examCount,x.passed,x.best??"",x.validCertificates,x.certificateNumbers,x.attendance])];
 const csv=rows.map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(";")).join("\r\n");
 const blob=new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="msb-akademi-birim-egitim-raporu.csv";a.click();URL.revokeObjectURL(url);
}
document.getElementById("unit-report-load")?.addEventListener("click",loadUnitTrainingReport);
document.getElementById("unit-report-select")?.addEventListener("change",loadUnitTrainingReport);
document.getElementById("unit-report-csv")?.addEventListener("click",exportUnitTrainingReport);
document.getElementById("unit-report-print")?.addEventListener("click",()=>window.print());
document.addEventListener("DOMContentLoaded",prepareUnitTrainingReport);
