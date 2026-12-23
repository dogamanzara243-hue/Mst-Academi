/* MSB-AKADEMI | Birlik / Birim yönetimi */
async function loadOrgUnits() {
  const host = document.getElementById("org-units-list");
  const memberSelect = document.getElementById("org-member-unit");
  const personSelect = document.getElementById("org-member-person");
  if (!host) return;
  if (!(await checkAdmin())) {
    host.innerHTML = '<p class="muted">Bu alan için yönetici yetkisi gerekir.</p>';
    return;
  }
  host.innerHTML = '<p class="muted">Birimler yükleniyor…</p>';
  const [unitRes, memberRes, profileRes] = await Promise.all([
    sb.from("org_units").select("id,name,unit_type,description,is_active,created_at").order("name"),
    sb.from("org_unit_memberships").select("id,unit_id,user_id,assigned_at,note"),
    sb.from("profiles").select("id,full_name,rank,identity_type,identity_last4").order("full_name")
  ]);
  const error = unitRes.error || memberRes.error || profileRes.error;
  if (error) {
    host.innerHTML = '<p class="muted">Birim verileri alınamadı: '+esc(explainUserError(error.message))+'</p>';
    return;
  }
  const units=unitRes.data||[], memberships=memberRes.data||[], people=profileRes.data||[];
  if (memberSelect) {
    const old=memberSelect.value;
    memberSelect.innerHTML='<option value="">Birim seçin</option>'+units.filter(x=>x.is_active).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join("");
    if(units.some(x=>x.id===old)) memberSelect.value=old;
  }
  if (personSelect) {
    const old=personSelect.value;
    personSelect.innerHTML='<option value="">Personel seçin</option>'+people.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.full_name||"İsimsiz personel")+(p.rank?" — "+esc(p.rank):"")+'</option>').join("");
    if(people.some(x=>x.id===old)) personSelect.value=old;
  }
  host.innerHTML = units.length ? units.map(u=>{
    const assigned=memberships.filter(m=>m.unit_id===u.id);
    return '<article class="org-unit-card"><div class="org-unit-head"><div><span class="eyebrow">'+esc(u.unit_type||"Birim")+'</span><h4>'+esc(u.name)+'</h4><p class="muted">'+esc(u.description||"Açıklama girilmemiş")+'</p></div><span class="org-unit-state '+(u.is_active?"active":"")+'">'+(u.is_active?"Aktif":"Pasif")+'</span></div><div class="org-unit-members"><b>Personel ('+assigned.length+')</b>'+(assigned.length?'<ul>'+assigned.map(m=>{const p=people.find(x=>x.id===m.user_id);return '<li>'+esc(p?.full_name||"Kullanıcı kaydı bulunamadı")+(p?.rank?" — "+esc(p.rank):"")+' <button type="button" class="text-btn" data-org-unassign="'+esc(m.id)+'">Atamayı kaldır</button></li>';}).join("")+'</ul>':'<p class="muted">Bu birime henüz personel atanmamış.</p>')+'</div><div class="actions"><button type="button" class="btn btn-soft" data-org-edit="'+esc(u.id)+'">Düzenle</button><button type="button" class="btn btn-soft" data-org-toggle="'+esc(u.id)+'" data-active="'+String(u.is_active)+'">'+(u.is_active?"Pasife al":"Aktifleştir")+'</button></div></article>';
  }).join("") : '<p class="muted">Henüz birim oluşturulmamış.</p>';
}
function resetOrgUnitForm(){
  document.getElementById("org-unit-form")?.reset();
  const id=document.getElementById("org-unit-id"); if(id) id.value="";
  const active=document.getElementById("org-unit-active"); if(active) active.checked=true;
}
async function saveOrgUnit(e){
  e.preventDefault();
  if(!(await checkAdmin())) return toast("Yönetici yetkisi gerekli.",true);
  const id=document.getElementById("org-unit-id")?.value||"";
  const payload={name:(document.getElementById("org-unit-name")?.value||"").trim(),unit_type:document.getElementById("org-unit-type")?.value||"Birim",description:(document.getElementById("org-unit-description")?.value||"").trim()||null,is_active:Boolean(document.getElementById("org-unit-active")?.checked),updated_at:new Date().toISOString()};
  if(!payload.name) return toast("Birim adı zorunludur.",true);
  if(!id) payload.created_by=adminUser?.id||null;
  const {error}=id?await sb.from("org_units").update(payload).eq("id",id):await sb.from("org_units").insert(payload);
  if(error) return toast("Birim kaydedilemedi: "+error.message,true);
  resetOrgUnitForm(); await loadOrgUnits(); toast("Birim kaydedildi.");
}
async function assignOrgMember(e){
  e.preventDefault();
  if(!(await checkAdmin())) return toast("Yönetici yetkisi gerekli.",true);
  const unit_id=document.getElementById("org-member-unit")?.value;
  const user_id=document.getElementById("org-member-person")?.value;
  if(!unit_id||!user_id) return toast("Birim ve personel seçmelisin.",true);
  const {error}=await sb.from("org_unit_memberships").upsert({unit_id,user_id,assigned_by:adminUser?.id||null,note:(document.getElementById("org-member-note")?.value||"").trim()||null},{onConflict:"user_id"});
  if(error) return toast("Personel atanamadı: "+error.message,true);
  document.getElementById("org-member-form")?.reset(); await loadOrgUnits(); toast("Personel birime atandı.");
}
document.addEventListener("click",async e=>{
  const el=e.target instanceof Element?e.target:null;
  const edit=el?.closest("[data-org-edit]");
  const toggle=el?.closest("[data-org-toggle]");
  const unassign=el?.closest("[data-org-unassign]");
  if(edit){
    const {data,error}=await sb.from("org_units").select("*").eq("id",edit.dataset.orgEdit).single();
    if(error) return toast("Birim bilgisi alınamadı: "+error.message,true);
    document.getElementById("org-unit-id").value=data.id;
    document.getElementById("org-unit-name").value=data.name||"";
    document.getElementById("org-unit-type").value=data.unit_type||"Birim";
    document.getElementById("org-unit-description").value=data.description||"";
    document.getElementById("org-unit-active").checked=!!data.is_active;
    document.getElementById("org-unit-form")?.scrollIntoView({behavior:"smooth",block:"center"});
  }
  if(toggle){
    const active=toggle.dataset.active==="true";
    const {error}=await sb.from("org_units").update({is_active:!active,updated_at:new Date().toISOString()}).eq("id",toggle.dataset.orgToggle);
    if(error) return toast("Birim durumu değiştirilemedi: "+error.message,true);
    await loadOrgUnits(); toast(active?"Birim pasife alındı.":"Birim aktifleştirildi.");
  }
  if(unassign){
    if(!confirm("Personelin birim ataması kaldırılsın mı?")) return;
    const {error}=await sb.from("org_unit_memberships").delete().eq("id",unassign.dataset.orgUnassign);
    if(error) return toast("Atama kaldırılamadı: "+error.message,true);
    await loadOrgUnits(); toast("Birim ataması kaldırıldı.");
  }
});
document.getElementById("org-unit-form")?.addEventListener("submit",saveOrgUnit);
document.getElementById("org-unit-reset")?.addEventListener("click",resetOrgUnitForm);
document.getElementById("org-member-form")?.addEventListener("submit",assignOrgMember);

document.getElementById("org-units-refresh")?.addEventListener("click",loadOrgUnits);
