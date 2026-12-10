(function(){
function C(){return window.sakinaSharingContext&&window.sakinaSharingContext()}
function T(a,b){return document.documentElement.lang==="ar"?a:b}
function E(x){return String(x==null?"":x).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function pack(s){return {tasks:s.tasks||[],lessons:s.lessons||{},cards:s.cards||[],quizResults:s.quizResults||[],minutes:Number(s.minutes)||0}}
window.syncSakinaStudyProgress=async function(){
 var c=C();if(!c||!c.userId||c.role!=="student")return;
 var r=await c.client.from("study_progress").upsert({student_id:c.userId,data:pack(c.state),updated_at:new Date().toISOString()},{onConflict:"student_id"});
 if(r.error)console.error(r.error.message)
};
window.loadSakinaCloudProgress=async function(){
 var c=C();if(!c||!c.userId||c.role!=="student")return;
 var r=await c.client.from("study_progress").select("data").eq("student_id",c.userId).maybeSingle();
 if(r.error){console.error(r.error.message);return}
 if(r.data&&r.data.data)window.sakinaApplySharedData(r.data.data);else await window.syncSakinaStudyProgress()
};
window.renderSakinaStudentPanel=async function(){
 var c=C(),v=document.getElementById("view");if(!c||!c.userId||c.role!=="student"||!v)return;
 var old=document.getElementById("sakinaLinkPanel");if(old)old.remove();
 var p=document.createElement("section");p.className="card";p.id="sakinaLinkPanel";p.style.marginTop="18px";
 p.innerHTML="<h3>"+T("ربط حساب الداعم","Connect your supporter")+"</h3><p class='muted'>"+T("سيتمكن الداعم من رؤية تقدمك الدراسي بعد موافقتك فقط. اليوميات لا تتم مشاركتها أبداً.","Your supporter can see your study progress only after you approve. Your journal is never shared.")+"</p><div id='sakinaLinkRequests' class='muted'>"+T("جارٍ تحميل طلبات الربط…","Loading link requests…")+"</div>";
 v.appendChild(p);
 var r=await c.client.from("study_links").select("supporter_id,status,created_at").eq("student_id",c.userId).order("created_at",{ascending:false});
 var box=document.getElementById("sakinaLinkRequests");if(!box)return;
 if(r.error){box.textContent=r.error.message;return}
 var rows=r.data||[];
 if(!rows.length){box.textContent=T("لا توجد طلبات ربط حالياً.","There are no link requests yet.");return}
 box.innerHTML=rows.map(function(x){
  var pending=x.status==="pending";
  var status=x.status==="approved"?T("تمت الموافقة","Approved"):pending?T("بانتظار موافقتك","Waiting for your approval"):T("ملغى","Revoked");
  return "<div class='task' style='margin-top:8px'><span>"+E(status)+" · "+E(x.supporter_id.slice(0,8))+"…</span>"+(pending?" <button class='btn' data-approve-link='"+E(x.supporter_id)+"'>"+T("موافقة","Approve")+"</button>":"")+"</div>";
 }).join("");
 box.querySelectorAll("[data-approve-link]").forEach(function(b){b.onclick=async function(){
  b.disabled=true;var q=await c.client.rpc("approve_sakina_link",{p_supporter_id:b.dataset.approveLink});
  if(q.error){alert(q.error.message);b.disabled=false;return}
  await window.renderSakinaStudentPanel();
 }});
};
window.renderSakinaSupporter=async function(){
 var c=C(),v=document.getElementById("view");if(!c||!c.userId||!v)return;
 v.innerHTML="<section class='card'><h3>"+T("ربط حسابك بسكينة","Connect to Sakina")+"</h3><p class='muted'>"+T("أدخل البريد الإلكتروني لحساب سكينة. سيصلها طلب لتوافق عليه من حسابها.","Enter Sakina's account email. She will receive a request to approve from her account.")+"</p><form id='sakinaLinkForm'><input class='field' name='email' type='email' required placeholder='sakina@example.com'><button class='btn'>"+T("إرسال طلب الربط","Send link request")+"</button></form><p id='sakinaLinkMessage' class='muted' role='status'></p></section><div id='sakinaSharedReports'></div>";
 document.getElementById("sakinaLinkForm").onsubmit=async function(e){
  e.preventDefault();var f=this,b=f.querySelector("button"),m=document.getElementById("sakinaLinkMessage");b.disabled=true;m.textContent=T("جارٍ إرسال الطلب…","Sending request…");
  var q=await c.client.rpc("request_sakina_link",{p_student_email:new FormData(f).get("email").trim()});
  b.disabled=false;if(q.error){m.textContent=q.error.message;return}
  m.textContent=T("تم إرسال الطلب. انتظر موافقة سكينة.","Request sent. Waiting for Sakina's approval.");f.reset();
 };
 await window.loadSakinaSharedReports();
};
window.loadSakinaSharedReports=async function(){
 var c=C(),box=document.getElementById("sakinaSharedReports");if(!c||!box)return;
 var l=await c.client.from("study_links").select("student_id").eq("supporter_id",c.userId).eq("status","approved");
 if(l.error){box.textContent=l.error.message;return}
 if(!l.data||!l.data.length){box.innerHTML="<section class='card' style='margin-top:18px'><p class='muted'>"+T("ستظهر تقارير سكينة هنا بعد موافقتها على طلب الربط.","Sakina's study reports will appear here after she approves the link request.")+"</p></section>";return}
 var r=await c.client.from("study_progress").select("student_id,data,updated_at").in("student_id",l.data.map(function(x){return x.student_id}));
 if(r.error){box.textContent=r.error.message;return}
 box.innerHTML=(r.data||[]).map(function(row){
  var d=row.data||{},tasks=d.tasks||[],done=tasks.filter(function(x){return x.done}).length,lessons=d.lessons||{},cards=d.cards||[],quizzes=d.quizResults||[];
  var ls=Object.entries(lessons).map(function(x){return "<p class='muted'><strong>"+E(x[0])+"</strong>: "+(Array.isArray(x[1])?x[1].map(E).join("، "):"")+"</p>"}).join("");
  return "<section class='card' style='margin-top:18px'><h3>"+T("تقرير التقدم الدراسي","Study progress report")+"</h3><div class='stats'><div class='stat'><strong>"+done+"/"+tasks.length+"</strong><span>"+T("المهام المنجزة","Tasks completed")+"</span></div><div class='stat'><strong>"+(Number(d.minutes)||0)+"</strong><span>"+T("دقائق التركيز","Focus minutes")+"</span></div><div class='stat'><strong>"+Object.values(lessons).reduce(function(n,a){return n+(Array.isArray(a)?a.length:0)},0)+"</strong><span>"+T("الدروس","Lessons")+"</span></div><div class='stat'><strong>"+cards.length+"</strong><span>"+T("البطاقات","Flashcards")+"</span></div></div><h4>"+T("المهام","Tasks")+"</h4>"+(tasks.map(function(x){return "<div class='task'><span>"+E(x.title)+"</span><small>"+(x.done?T("مكتملة","Completed"):T("غير مكتملة","Pending"))+"</small></div>"}).join("")||"—")+"<h4>"+T("الدروس","Lessons")+"</h4>"+(ls||"—")+"<h4>"+T("البطاقات التعليمية","Flashcards")+"</h4>"+(cards.map(function(x){return "<div class='task'><span>"+E(x.front)+"</span><small>"+E(x.back)+"</small></div>"}).join("")||"—")+"<h4>"+T("نتائج الاختبارات","Quiz results")+"</h4>"+(quizzes.map(function(x){return "<div class='task'><span>"+E(x.date)+"</span><small>"+x.score+"/"+x.total+"</small></div>"}).join("")||T("لا توجد نتائج محفوظة بعد.","No saved quiz results yet."))+"<p class='muted'>"+T("آخر تحديث: ","Last updated: ")+new Date(row.updated_at).toLocaleString()+"</p></section>";
 }).join("");
};
})();