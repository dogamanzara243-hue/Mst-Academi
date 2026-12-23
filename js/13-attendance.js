/* MSB-AKADEMI | Katılım ve devam takip sistemi */
let attendanceEventRows = [];
const originalLoadPublicTrainingCalendar = loadPublicTrainingCalendar;
loadPublicTrainingCalendar = async function () {
  await originalLoadPublicTrainingCalendar();
  const root = document.getElementById("public-training-calendar");
  if (!root || !sb) return;
  const { data, error } = await sb.from("training_events").select("id").eq("is_published", true).order("start_at", { ascending: true }).limit(300);
  if (error) return;
  const cards = root.querySelectorAll(".training-event-card");
  cards.forEach((card, i) => {
    if (!data[i] || card.querySelector("[data-training-register]")) return;
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "btn btn-soft training-register-btn";
    btn.textContent = "Eğitime kayıt ol"; btn.dataset.trainingRegister = data[i].id;
    btn.addEventListener("click", () => registerForTraining(data[i].id));
    card.querySelector(".training-event-body")?.appendChild(btn);
  });
  await loadMyTrainingAttendance();
};
async function registerForTraining(eventId) {
  if (!student?.id) return toast("Katılım kaydı için önce giriş yapmalısınız.", true);
  const { error } = await sb.from("training_attendance").insert({ event_id:eventId, user_id:student.id, status:"registered" });
  if (error) return toast(error.code === "23505" ? "Bu eğitim için zaten kayıtlısınız." : "Kayıt oluşturulamadı: " + error.message, true);
  toast("Eğitim katılım kaydınız oluşturuldu."); await loadMyTrainingAttendance();
}
async function loadMyTrainingAttendance() {
  const root = document.getElementById("student-training-attendance"); if (!root) return;
  if (!student?.id) { root.innerHTML = '<p class="muted">Katılım geçmişinizi görmek için giriş yapın.</p>'; return; }
  const { data, error } = await sb.from("training_attendance").select("id,event_id,status,registered_at").eq("user_id",student.id).order("registered_at",{ascending:false}).limit(300);
  if (error) { root.textContent = "Katılım geçmişi alınamadı: " + explainUserError(error.message); return; }
  const events = await sb.from("training_events").select("id,title,start_at").in("id",(data||[]).map(x=>x.event_id));
  const map = new Map((events.data||[]).map(x=>[x.id,x]));
  const labels = {registered:"Kayıtlı",present:"Katıldı",absent:"Katılmadı",excused:"İzinli"};
  root.innerHTML = (data||[]).length ? data.map(x => { const ev=map.get(x.event_id); return '<div class="training-attendance-item"><b>'+esc(ev?.title||"Eğitim") + '</b><small>'+(ev?trainingDateLabel(ev.start_at):"") + '</small><span class="attendance-status status-'+esc(x.status)+'">'+(labels[x.status]||x.status)+'</span></div>'; }).join("") : '<p class="muted">Henüz eğitim kaydınız yok.</p>';
}
async function loadAdminAttendanceEvents() {
  if (!(await checkAdmin())) return;
  const sel=document.getElementById("attendance-event-select"); if(!sel) return;
  const {data,error}=await sb.from("training_events").select("id,title,start_at").order("start_at",{ascending:false}).limit(500);
  if(error){toast("Eğitim planları alınamadı: "+error.message,true);return;}
  attendanceEventRows=data||[]; sel.innerHTML='<option value="">Eğitim planı seçin</option>'+attendanceEventRows.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.title)+' · '+trainingDateLabel(x.start_at)+'</option>').join("");
}
async function loadAdminAttendance(eventId) {
  const root=document.getElementById("admin-attendance-list"); if(!root)return;
  if(!eventId){root.innerHTML='<p class="muted">Önce bir eğitim planı seçin.</p>';return;}
  const [{data,error},{data:profiles,error:pe}]=await Promise.all([sb.from("training_attendance").select("id,user_id,status").eq("event_id",eventId).order("registered_at"),sb.from("profiles").select("id,full_name,rank")]);
  if(error||pe){root.textContent="Katılım listesi alınamadı: "+(error||pe).message;return;}
  const rows=data||[], counts={registered:0,present:0,absent:0,excused:0}; rows.forEach(x=>counts[x.status]=(counts[x.status]||0)+1);
  const names={registered:"Kayıtlı",present:"Katıldı",absent:"Katılmadı",excused:"İzinli"};
  root.innerHTML='<div class="attendance-summary"><span>Toplam: <b>'+rows.length+'</b></span><span>Katıldı: <b>'+counts.present+'</b></span><span>Katılmadı: <b>'+counts.absent+'</b></span><span>İzinli: <b>'+counts.excused+'</b></span></div>'+(rows.length?'<div class="table-wrap"><table><thead><tr><th>Katılımcı</th><th>Durum</th><th></th></tr></thead><tbody>'+rows.map(x=>{const p=(profiles||[]).find(y=>y.id===x.user_id);return '<tr><td>'+esc(p?.full_name||"Katılımcı")+(p?.rank?'<small>'+esc(p.rank)+'</small>':"")+'</td><td><select class="field" data-attendance-status="'+esc(x.id)+'">'+Object.entries(names).map(([v,l])=>'<option value="'+v+'"'+(v===x.status?" selected":"")+'">'+l+'</option>').join("")+'</select></td><td><button class="small-btn" type="button" data-attendance-save="'+esc(x.id)+'">Kaydet</button></td></tr>';}).join("")+'</tbody></table></div>':'<p class="muted">Bu eğitim için kayıt bulunmuyor.</p>');
  root.querySelectorAll("[data-attendance-save]").forEach(btn=>btn.addEventListener("click",async()=>{const id=btn.dataset.attendanceSave;const status=root.querySelector('[data-attendance-status="'+id+'"]').value;const {error:err}=await sb.from("training_attendance").update({status,marked_at:new Date().toISOString(),marked_by:(await sb.auth.getUser()).data.user?.id||null}).eq("id",id);if(err)return toast("Durum kaydedilemedi: "+err.message,true);toast("Devam durumu kaydedildi.");await loadAdminAttendance(eventId);}));
}
document.getElementById("attendance-event-select")?.addEventListener("change",e=>loadAdminAttendance(e.target.value));
const oldCalendarAdminLoad = loadAdminTrainingEvents;
loadAdminTrainingEvents = async function(){ await oldCalendarAdminLoad(); await loadAdminAttendanceEvents(); };