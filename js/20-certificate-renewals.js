/* MSB-AKADEMI | Belge süresi ve yenileme takibi - salt okunur */
let certificateRenewalRows=[];
function renewalState(cert,days){
 if(cert.status!=="valid")return {key:"expired",label:cert.status==="revoked"?"İptal":"Geçersiz"};
 if(!cert.end_date)return {key:"unlimited",label:"Süresiz"};
 const today=todayISO();
 if(cert.end_date<today)return {key:"expired",label:"Süresi dolmuş"};
 const remaining=Math.ceil((new Date(cert.end_date+"T12:00:00")-new Date(today+"T12:00:00"))/86400000);
 if(remaining<=days)return {key:"soon",label:"Yenileme gerekli · "+remaining+" gün"};
 return {key:"valid",label:"Geçerli · "+remaining+" gün"};
}
async function loadCertificateRenewals(){
 const host=document.getElementById("certificate-renewal-report");if(!host)return;
 if(!(await checkAdmin())){host.innerHTML='<p class="muted">Bu alan için yönetici yetkisi gerekir.</p>';return;}
 host.innerHTML='<p class="muted">Belge kayıtları yükleniyor…</p>';
 const [cert,profiles]=await Promise.all([
  sb.from("certificates").select("user_id,course_id,course_title,certificate_no,status,issue_date,start_date,end_date,revoked_at").order("issue_date",{ascending:false}).limit(5000),
  sb.from("profiles").select("id,full_name,rank,identity_type,identity_last4")
 ]);
 const error=cert.error||profiles.error;
 if(error){host.innerHTML='<p class="muted">Belge kayıtları alınamadı: '+esc(explainUserError(error.message))+'</p>';return;}
 const pmap=new Map((profiles.data||[]).map(p=>[p.id,p]));
 certificateRenewalRows=(cert.data||[]).map(c=>({...c,person:pmap.get(c.user_id)||null}));
 renderCertificateRenewals();
}
function renderCertificateRenewals(){
 const host=document.getElementById("certificate-renewal-report");if(!host)return;
 const filter=document.getElementById("renewal-status-filter")?.value||"all";
 const search=(document.getElementById("renewal-search")?.value||"").trim().toLocaleLowerCase("tr-TR");
 const days=Number(document.getElementById("renewal-days")?.value)||90;
 const rows=certificateRenewalRows.map(c=>({...c,state:renewalState(c,days)})).filter(c=>{
  const p=c.person||{};
  const hay=[p.full_name,p.rank,p.identity_last4,c.certificate_no,c.course_title].join(" ").toLocaleLowerCase("tr-TR");
  return (filter==="all"||c.state.key===filter)&&(!search||hay.includes(search));
 });
 const counts={expired:0,soon:0,valid:0,unlimited:0};
 certificateRenewalRows.forEach(c=>{const k=renewalState(c,days).key;counts[k]=(counts[k]||0)+1;});
 host.innerHTML='<div class="development-metrics renewal-metrics"><article><small>Toplam belge</small><b>'+certificateRenewalRows.length+'</b></article><article><small>Süresi dolmuş / iptal</small><b>'+counts.expired+'</b></article><article><small>90 gün içinde yenileme</small><b>'+counts.soon+'</b></article><article><small>Geçerli</small><b>'+counts.valid+'</b></article><article><small>Süresiz</small><b>'+counts.unlimited+'</b></article></div><div class="panel"><div class="section-head"><div><h3>Belge listesi</h3><p class="muted">'+rows.length+' kayıt listeleniyor · Tarih ve durum bilgileri mevcut sertifika kayıtlarından hesaplanır.</p></div></div>'+(rows.length?'<div class="table-wrap"><table><thead><tr><th>Personel</th><th>Eğitim</th><th>Belge no</th><th>Veriliş</th><th>Geçerlilik sonu</th><th>Durum</th></tr></thead><tbody>'+rows.map(c=>'<tr><td>'+esc(c.person?.full_name||"Personel kaydı bulunamadı")+(c.person?.rank?'<small>'+esc(c.person.rank)+'</small>':"")+(c.person?.identity_last4?'<small>'+esc(c.person.identity_type||"Kimlik")+' · ****'+esc(c.person.identity_last4)+'</small>':"")+'</td><td>'+esc(c.course_title||"Eğitim")+'</td><td>'+esc(c.certificate_no||"—")+'</td><td>'+esc(c.issue_date||"—")+'</td><td>'+(c.end_date?esc(c.end_date):"Süresiz")+'</td><td><span class="renewal-state renewal-'+c.state.key+'">'+esc(c.state.label)+'</span></td></tr>').join("")+'</tbody></table></div>':'<p class="muted">Seçilen filtrelerde belge bulunamadı.</p>')+'</div>';
}
function exportCertificateRenewals(){
 const days=Number(document.getElementById("renewal-days")?.value)||90;
 const rows=certificateRenewalRows.map(c=>({...c,state:renewalState(c,days)}));
 const header=["Personel","Rütbe","Kimlik türü","Kimlik son 4","Eğitim","Belge no","Veriliş tarihi","Geçerlilik sonu","Durum"];
 const csv=[header,...rows.map(c=>[c.person?.full_name||"",c.person?.rank||"",c.person?.identity_type||"",c.person?.identity_last4||"",c.course_title||"",c.certificate_no||"",c.issue_date||"",c.end_date||"Süresiz",c.state.label])].map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(";")).join("\r\n");
 const blob=new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"});
 const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="msb-akademi-belge-yenileme-raporu.csv";a.click();URL.revokeObjectURL(url);
}
document.getElementById("renewal-refresh")?.addEventListener("click",loadCertificateRenewals);
document.getElementById("renewal-status-filter")?.addEventListener("change",renderCertificateRenewals);
document.getElementById("renewal-search")?.addEventListener("input",renderCertificateRenewals);
document.getElementById("renewal-days")?.addEventListener("change",renderCertificateRenewals);
document.getElementById("renewal-export")?.addEventListener("click",exportCertificateRenewals);
document.getElementById("renewal-print")?.addEventListener("click",()=>window.print());
