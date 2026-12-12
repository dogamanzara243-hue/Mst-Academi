/* MSB-AKADEMI | QR kodlu yoklama */
async function createAttendanceQr(){
 if(!(await checkAdmin()))return;
 const eventId=document.getElementById("attendance-event-select")?.value;
 if(!eventId)return toast("Önce eğitim planı seçin.",true);
 const minutes=Number(document.getElementById("attendance-qr-duration")?.value)||15;
 const expires=new Date(Date.now()+minutes*60000).toISOString();
 const user=(await sb.auth.getUser()).data.user;
 const {data,error}=await sb.from("training_attendance_qr_sessions").insert({event_id:eventId,expires_at:expires,created_by:user?.id||null}).select("token,expires_at").single();
 if(error)return toast("QR oturumu oluşturulamadı: "+error.message,true);
 const url=new URL(window.location.href);url.search="";url.hash="";url.searchParams.set("attendance_qr",data.token);
 const box=document.getElementById("attendance-qr-output");
 box.innerHTML='<p><b>QR kod hazır.</b> '+minutes+' dakika geçerlidir.</p><div id="attendance-qr-image" class="attendance-qr-image"></div><p class="muted">Katılımcılar telefon kamerasıyla QR kodu okutarak giriş yapabilir.</p><a href="'+esc(url.toString())+'" target="_blank" rel="noopener">Yoklama bağlantısını aç</a>';
 if(typeof QRCode!=="undefined")new QRCode(document.getElementById("attendance-qr-image"),{text:url.toString(),width:220,height:220,colorDark:"#102a43",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M});
 else box.insertAdjacentHTML("beforeend",'<p class="muted">QR kitaplığı yüklenemedi. Bağlantıyı kullanabilirsiniz.</p>');
}
async function processAttendanceQr(){
 const params=new URLSearchParams(window.location.search),token=params.get("attendance_qr");
 if(!token)return;
 const cleanUrl=new URL(window.location.href);cleanUrl.searchParams.delete("attendance_qr");
 history.replaceState({},document.title,cleanUrl.pathname+cleanUrl.search+cleanUrl.hash);
 if(!sb)return;
 const {data:session}=await sb.auth.getSession();
 if(!session?.session){sessionStorage.setItem("pendingAttendanceQr",token);showView("dashboard");toast("Yoklama için önce giriş yapın.");return;}
 const {data,error}=await sb.rpc("check_in_training_with_qr",{p_token:token});
 if(error){toast("Yoklama yapılamadı: "+error.message,true);return;}
 toast(data?.already_checked_in?"Bu eğitim için yoklamanız zaten alınmış.":"Yoklamanız başarıyla alındı.");
 if(typeof loadMyTrainingAttendance==="function")await loadMyTrainingAttendance();
 showView("calendar","Eğitim Takvimi");
}
document.getElementById("attendance-qr-create")?.addEventListener("click",createAttendanceQr);
document.addEventListener("DOMContentLoaded",async()=>{
 const pending=sessionStorage.getItem("pendingAttendanceQr");
 if(pending&&sb){
  const {data}=await sb.auth.getSession();
  if(data?.session){sessionStorage.removeItem("pendingAttendanceQr");const {data:result,error}=await sb.rpc("check_in_training_with_qr",{p_token:pending});if(error)toast("Yoklama yapılamadı: "+error.message,true);else toast(result?.already_checked_in?"Yoklamanız zaten alınmış.":"Yoklamanız başarıyla alındı.");}
 }
 await processAttendanceQr();
});
