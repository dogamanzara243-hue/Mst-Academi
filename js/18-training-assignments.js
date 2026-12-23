/* MSB-AKADEMI | Zorunlu eğitim atamaları */
async function loadTrainingAssignments(){
 const host=document.getElementById("training-assignments-list"); if(!host)return;
 if(!(await checkAdmin())){host.innerHTML='<p class="muted">Yönetici yetkisi gerekir.</p>';return;}
 const [a,c,p,u]=await Promise.all([
  sb.from("training_assignments").select("*").order("assigned_at",{ascending:false}),
  sb.from("courses").select("id,title"),
  sb.from("profiles").select("id,full_name,rank"),
  sb.from("org_units").select("id,name")
 ]);
 const err=a.error||c.error||p.error||u.error;
 if(err){host.innerHTML='<p class="muted">Atamalar yüklenemedi: '+esc(explainUserError(err.message))+'</p>';return;}
 const coursesMap=new Map((c.data||[]).map(x=>[x.id,x.title]));
 const peopleMap=new Map((p.data||[]).map(x=>[x.id,x.full_name||"İsimsiz personel"]));
 const unitsMap=new Map((u.data||[]).map(x=>[x.id,x.name]));
 const rows=a.data||[];
 host.innerHTML=rows.length?'<div class="table-wrap"><table><thead><tr><th>Eğitim</th><th>Hedef</th><th>Son tarih</th><th>Atama</th><th>İşlem</th></tr></thead><tbody>'+rows.map(x=>{
  const target=x.user_id?peopleMap.get(x.user_id)||"Personel kaydı bulunamadı":unitsMap.get(x.unit_id)||"Birim kaydı bulunamadı";
  const overdue=x.is_active&&x.due_date&&x.due_date<todayISO();
  return '<tr><td>'+esc(coursesMap.get(x.course_id)||"Eğitim kaydı bulunamadı")+'</td><td>'+esc(x.user_id?"Personel: "+target:"Birim: "+target)+'</td><td>'+(x.due_date?esc(x.due_date):"Belirtilmedi")+(overdue?' <span class="org-unit-state">Süresi geçti</span>':'')+'</td><td>'+(x.is_active?"Aktif":"Pasif")+'</td><td><button class="text-btn" type="button" data-assignment-toggle="'+esc(x.id)+'" data-active="'+String(x.is_active)+'">'+(x.is_active?"Pasife al":"Aktifleştir")+'</button> <button class="text-btn" type="button" data-assignment-delete="'+esc(x.id)+'">Sil</button></td></tr>';
 }).join("")+'</tbody></table></div>':'<p class="muted">Henüz zorunlu eğitim ataması yok.</p>';
}
async function prepareAssignmentForm(){
 const [c,p,u]=await Promise.all([
  sb.from("courses").select("id,title").order("title"),
  sb.from("profiles").select("id,full_name,rank").order("full_name"),
  sb.from("org_units").select("id,name").eq("is_active",true).order("name")
 ]);
 const err=c.error||p.error||u.error;
 if(err){toast("Atama seçenekleri alınamadı: "+err.message,true);return;}
 const fill=(id,placeholder,items,label)=>{const el=document.getElementById(id);if(el)el.innerHTML='<option value="">'+placeholder+'</option>'+items.map(x=>'<option value="'+esc(x.id)+'">'+esc(label(x))+'</option>').join("");};
 fill("assignment-course","Eğitim seçin",c.data||[],x=>x.title);
 fill("assignment-person","Personel seçin",p.data||[],x=>(x.full_name||"İsimsiz personel")+(x.rank?" — "+x.rank:""));
 fill("assignment-unit","Birim seçin",u.data||[],x=>x.name);
}
async function saveTrainingAssignment(e){
 e.preventDefault();if(!(await checkAdmin()))return toast("Yönetici yetkisi gerekir.",true);
 const course_id=document.getElementById("assignment-course").value;
 const target=document.getElementById("assignment-target").value;
 const user_id=target==="person"?document.getElementById("assignment-person").value:null;
 const unit_id=target==="unit"?document.getElementById("assignment-unit").value:null;
 if(!course_id||(!user_id&&!unit_id))return toast("Eğitim ve atama hedefi seçmelisin.",true);
 const payload={course_id,user_id,unit_id,due_date:document.getElementById("assignment-due").value||null,note:document.getElementById("assignment-note").value.trim()||null,assigned_by:adminUser?.id||null,is_active:true};
 const {error}=await sb.from("training_assignments").insert(payload);
 if(error)return toast("Atama kaydedilemedi: "+error.message,true);
 document.getElementById("training-assignment-form").reset();toggleAssignmentTarget();await loadTrainingAssignments();toast("Zorunlu eğitim atandı.");
}
function toggleAssignmentTarget(){
 const mode=document.getElementById("assignment-target")?.value||"person";
 const person=document.getElementById("assignment-person-wrap"),unit=document.getElementById("assignment-unit-wrap");
 if(person)person.classList.toggle("hidden",mode!=="person");
 if(unit)unit.classList.toggle("hidden",mode!=="unit");
}
document.getElementById("training-assignment-form")?.addEventListener("submit",saveTrainingAssignment);
document.getElementById("assignment-target")?.addEventListener("change",toggleAssignmentTarget);
document.getElementById("assignments-refresh")?.addEventListener("click",()=>{prepareAssignmentForm();loadTrainingAssignments();});
document.addEventListener("click",async e=>{
 const el=e.target instanceof Element?e.target:null;
 const toggle=el?.closest("[data-assignment-toggle]"),del=el?.closest("[data-assignment-delete]");
 if(toggle){const active=toggle.dataset.active==="true";const {error}=await sb.from("training_assignments").update({is_active:!active}).eq("id",toggle.dataset.assignmentToggle);if(error)return toast("Atama güncellenemedi: "+error.message,true);await loadTrainingAssignments();toast("Atama durumu güncellendi.");}
 if(del){if(!confirm("Bu zorunlu eğitim ataması silinsin mi?"))return;const {error}=await sb.from("training_assignments").delete().eq("id",del.dataset.assignmentDelete);if(error)return toast("Atama silinemedi: "+error.message,true);await loadTrainingAssignments();toast("Atama silindi.");}
});
const baseDashboardForAssignments=showStudentDashboard;
showStudentDashboard=async function(){
 await baseDashboardForAssignments();
 const root=document.getElementById("student-dashboard");if(!root||!student?.id||!sb)return;
 const panel=document.createElement("section");panel.className="panel mandatory-training-panel";panel.innerHTML='<span class="eyebrow">ZORUNLU EĞİTİMLER</span><h3>Atanmış eğitimlerim</h3><p class="muted">Size veya bağlı olduğunuz birime atanan eğitimler.</p><div class="mandatory-training-list">Yükleniyor…</div>';root.appendChild(panel);
 const [ar,mr,lr,cr,qr,ur]=await Promise.all([
  sb.from("training_assignments").select("*").eq("is_active",true),
  sb.from("org_unit_memberships").select("unit_id").eq("user_id",student.id),
  sb.from("lessons").select("id,course_id,is_required").eq("is_published",true),
  sb.from("lesson_completions").select("lesson_id,course_id").eq("user_id",student.id),
  sb.from("quiz_attempts").select("course_id,passed").eq("user_id",student.id),
  sb.from("courses").select("id,title")
 ]);
 const fail=[ar,mr,lr,cr,qr,ur].find(x=>x.error);
 const list=panel.querySelector(".mandatory-training-list");
 if(fail){list.textContent="Zorunlu eğitimler alınamadı: "+fail.error.message;return;}
 const unitIds=new Set((mr.data||[]).map(x=>x.unit_id));
 const assigned=(ar.data||[]).filter(x=>x.user_id===student.id||(x.unit_id&&unitIds.has(x.unit_id)));
 const courseMap=new Map((ur.data||[]).map(x=>[x.id,x.title]));
 const lessons=lr.data||[],done=cr.data||[];
 if(!assigned.length){list.innerHTML='<p class="muted">Şu anda atanmış zorunlu eğitimin bulunmuyor.</p>';return;}
 list.innerHTML=assigned.map(a=>{
  const req=lessons.filter(x=>x.course_id===a.course_id&&x.is_required!==false);
  const completed=req.filter(x=>done.some(d=>d.lesson_id===x.id)).length;
  const pct=req.length?Math.round(completed/req.length*100):0;
  const passed=(qr.data||[]).some(x=>x.course_id===a.course_id&&x.passed);
  const complete=req.length>0&&completed===req.length;
  const overdue=a.due_date&&a.due_date<todayISO()&&!complete;
  return '<article class="mandatory-training-item"><div><b>'+esc(courseMap.get(a.course_id)||"Eğitim")+'</b><small>'+(a.due_date?'Son tarih: '+esc(a.due_date):"Son tarih belirtilmedi")+'</small></div><span class="org-unit-state '+(complete?"active":"")+'">'+(complete?"Dersler tamamlandı":overdue?"Süresi geçti":pct+"% tamamlandı")+'</span><div class="progress-track"><span style="width:'+pct+'%"></span></div><small>'+completed+'/'+req.length+' zorunlu ders'+(passed?' · Sınav başarılı':'')+'</small><button type="button" class="btn btn-soft" data-mandatory-course="'+esc(a.course_id)+'">Eğitime git</button></article>';
 }).join("");
 panel.querySelectorAll("[data-mandatory-course]").forEach(btn=>btn.addEventListener("click",()=>{const course=(courses||[]).find(x=>x.id===btn.dataset.mandatoryCourse);if(course&&typeof openCourse==="function")openCourse(course.id);else showView("courses","Eğitim Kataloğu");}));
};
