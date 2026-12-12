/* MSB-AKADEMI | Personel gelişim karnesi - mevcut verileri salt okunur kullanır. */
const baseShowStudentDashboard = showStudentDashboard;
showStudentDashboard = async function () {
  await baseShowStudentDashboard();
  const root = document.getElementById("student-dashboard");
  if (!root || !student?.id || !sb) return;
  const host = document.createElement("section");
  host.className = "panel development-card";
  host.innerHTML = '<div class="section-head"><div><span class="eyebrow">KİŞİSEL GELİŞİM KAYDI</span><h3>Personel gelişim karnesi</h3><p class="muted">Eğitim, sınav, belge ve devam kayıtlarının özeti.</p></div><button type="button" class="btn btn-soft" id="development-card-print">Yazdır / PDF</button></div><div class="development-loading">Gelişim kayıtları hazırlanıyor…</div>';
  root.appendChild(host);
  const [quiz, cert, attendance, evaluation] = await Promise.all([
    sb.from("quiz_attempts").select("course_id,score,passed,completed_at").eq("user_id",student.id).order("completed_at",{ascending:false}).limit(500),
    sb.from("certificates").select("course_id,certificate_no,status,issue_date").eq("user_id",student.id).order("issue_date",{ascending:false}).limit(300),
    sb.from("training_attendance").select("event_id,status,registered_at").eq("user_id",student.id).limit(500),
    sb.from("course_evaluations").select("course_id,overall_rating,created_at").eq("user_id",student.id).limit(300)
  ]);
  const failed=[quiz,cert,attendance,evaluation].find(x=>x.error);
  if(failed){host.querySelector(".development-loading").textContent="Gelişim karnesi alınamadı: "+failed.error.message;return;}
  const attempts=quiz.data||[], certificates=cert.data||[], attend=attendance.data||[], ratings=evaluation.data||[];
  const courseMap=new Map((courses||[]).map(x=>[String(x.id),x.title]));
  const avg=attempts.length?Math.round(attempts.reduce((n,x)=>n+(Number(x.score)||0),0)/attempts.length):null;
  const passed=attempts.filter(x=>x.passed).length;
  const valid=certificates.filter(x=>x.status==="valid").length;
  const present=attend.filter(x=>x.status==="present").length;
  const courseIds=[...new Set([...attempts,...certificates,...ratings].map(x=>String(x.course_id)).filter(Boolean))];
  const rows=courseIds.map(id=>{
    const a=attempts.filter(x=>String(x.course_id)===id);
    const c=certificates.find(x=>String(x.course_id)===id);
    const r=ratings.find(x=>String(x.course_id)===id);
    return {title:courseMap.get(id)||"Eğitim",attempts:a.length,best:a.length?Math.max(...a.map(x=>Number(x.score)||0)):null,passed:a.some(x=>x.passed),certificate:c?.certificate_no||"",rating:r?.overall_rating??null};
  });
  host.querySelector(".development-loading").outerHTML=
    '<div class="development-metrics">'+
    '<article><small>Sınav denemesi</small><b>'+attempts.length+'</b></article>'+
    '<article><small>Ortalama sınav puanı</small><b>'+(avg===null?"—":"%"+avg)+'</b></article>'+
    '<article><small>Başarılı sınav</small><b>'+passed+'</b></article>'+
    '<article><small>Geçerli belge</small><b>'+valid+'</b></article>'+
    '<article><small>Katıldığı planlı eğitim</small><b>'+present+'</b></article>'+
    '<article><small>Değerlendirme</small><b>'+ratings.length+'</b></article></div>'+
    '<div class="table-wrap"><table><thead><tr><th>Eğitim</th><th>Sınav</th><th>En iyi puan</th><th>Başarı</th><th>Belge</th><th>Değerlendirme</th></tr></thead><tbody>'+
    (rows.length?rows.map(x=>'<tr><td>'+esc(x.title)+'</td><td>'+x.attempts+'</td><td>'+(x.best===null?"—":"%"+x.best)+'</td><td>'+(x.passed?"Başarılı":"—")+'</td><td>'+esc(x.certificate||"—")+'</td><td>'+(x.rating===null?"—":x.rating+"/5")+'</td></tr>').join(""):'<tr><td colspan="6">Henüz eğitim veya sınav kaydı bulunmuyor.</td></tr>')+
    '</tbody></table></div><p class="development-footnote">Bu karne sistemde kayıtlı ders, sınav, belge, eğitim devam ve değerlendirme verilerinden otomatik oluşturulur.</p>';
  host.querySelector("#development-card-print").addEventListener("click",()=>{
    const w=window.open("","_blank"); if(!w)return toast("Yazdırma penceresine izin verin.",true);
    w.document.write('<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Personel Gelişim Karnesi</title><style>body{font:12px Arial;padding:28px;color:#172b40}h1{font-size:20px}.development-metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.development-metrics article{border:1px solid #bbb;padding:12px}.development-metrics small,.development-metrics b{display:block}table{width:100%;border-collapse:collapse;margin-top:20px}td,th{border:1px solid #aaa;padding:8px;text-align:left}</style></head><body><h1>MSB-Akademi · Personel Gelişim Karnesi</h1><p>'+esc(student.full_name||"Katılımcı")+' · '+new Date().toLocaleDateString("tr-TR")+'</p>'+host.querySelector(".development-metrics").outerHTML+host.querySelector(".table-wrap").outerHTML+'</body></html>');
    w.document.close();w.focus();w.print();
  });
};
