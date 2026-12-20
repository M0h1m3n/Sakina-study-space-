(function(){
var lastSeenAt=null,presenceTimer=null;
function C(){return window.sakinaSharingContext&&window.sakinaSharingContext()}
function T(a,b){return document.documentElement.lang==="ar"?a:b}
function E(x){return String(x==null?"":x).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function pack(s){return {tasks:s.tasks||[],lessons:s.lessons||{},cards:s.cards||[],journal:s.journal||[],quizResults:s.quizResults||[],minutes:Number(s.minutes)||0,lastSeenAt:lastSeenAt}}
function savedDateLabel(value){if(!value)return "";var d=new Date(value);if(!Number.isNaN(d.getTime())&&/^\d{4}-\d{2}-\d{2}T/.test(String(value)))return d.toLocaleString(document.documentElement.lang==="ar"?"ar":"en",{dateStyle:"medium",timeStyle:"short"});return String(value)}
function dayOf(x){var v=x.dateEstimated?(x.createdAt||x.created_at):(x.date||x.createdAt||x.created_at)||"";if(!v)return "undated";var d=String(v).slice(0,10);return /^\d{4}-\d{2}-\d{2}$/.test(d)?d:"undated"}
function dayLabel(k){if(k==="undated")return T("سجلات قديمة بلا تاريخ محفوظ","Older records without a saved date");var p=k.split("-");return new Date(Date.UTC(+p[0],+p[1]-1,+p[2],12)).toLocaleDateString(document.documentElement.lang==="ar"?"ar":"en",{weekday:"long",year:"numeric",month:"long",day:"numeric",timeZone:"Asia/Baghdad"})}
window.ensureSakinaAutoLink=async function(){
 var c=C();if(!c||!c.userId)return false;
 var q=c.role==="student"?c.client.from("study_links").select("student_id").eq("student_id",c.userId).eq("status","approved").limit(1):c.client.from("study_links").select("student_id").eq("supporter_id",c.userId).eq("status","approved").limit(1);
 var r=await q;
 if(r.error){window.sakinaLinkError=r.error.message;console.error("Shared space link:",r.error.message);return false}
 window.sakinaLinkError=null;return !!(r.data&&r.data.length);
};
window.markSakinaLastSeen=async function(){
 var c=C();if(!c||!c.userId||c.role!=="student")return;
 lastSeenAt=new Date().toISOString();
 var r=await c.client.from("study_progress").upsert({student_id:c.userId,data:pack(c.state),updated_at:lastSeenAt},{onConflict:"student_id"});
 if(r.error)console.error("Last-seen update:",r.error.message);
 if(!presenceTimer)presenceTimer=setInterval(function(){if(document.visibilityState==="visible")void window.markSakinaLastSeen()},60000);
};
window.syncSakinaStudyProgress=async function(){
 var c=C();if(!c||!c.userId||c.role!=="student")return false;
 var pendingKey="sakina:pending:"+c.userId;
 try{
  var r=await c.client.from("study_progress").upsert({student_id:c.userId,data:pack(c.state),updated_at:new Date().toISOString()},{onConflict:"student_id"});
  if(r.error){localStorage.setItem(pendingKey,"1");console.error(r.error.message);return false}
  localStorage.removeItem(pendingKey);return true;
 }catch(e){localStorage.setItem(pendingKey,"1");console.error("Study sync failed:",e);return false}
};
window.loadSakinaCloudProgress=async function(){
 var c=C();if(!c||!c.userId||c.role!=="student")return;
 if(localStorage.getItem("sakina:pending:"+c.userId)==="1"){await window.syncSakinaStudyProgress();return}
 var r=await c.client.from("study_progress").select("data").eq("student_id",c.userId).maybeSingle();
 if(r.error){console.error(r.error.message);return}
 if(r.data&&r.data.data)window.sakinaApplySharedData(r.data.data);else await window.syncSakinaStudyProgress()
};
window.renderSakinaSupporter=async function(){
 var c=C(),v=document.getElementById("view");if(!c||!c.userId||!v)return;
 v.innerHTML="<section class='card'><h3>"+T("تقارير سكينة الدراسية","Sakina's study reports")+"</h3><p class='muted'>"+T("تتم مشاركة المهام والدروس والبطاقات ونتائج الاختبارات واليوميات تلقائياً مع الحساب المرتبط.","Tasks, lessons, flashcards, quiz results, and journal entries sync automatically with the linked account.")+"</p><div id='sakinaSharedReports' class='muted'>"+T("جارٍ تحميل التقارير…","Loading reports…")+"</div></section>";
 await window.ensureSakinaAutoLink();
 if(window.sakinaLinkError){var status=document.getElementById("sakinaSharedReports");if(status)status.textContent=T("تعذر إكمال الربط التلقائي: ","Automatic linking failed: ")+window.sakinaLinkError;return;}
 await window.loadSakinaSharedReports();
};
window.loadSakinaSharedReports=async function(){
 var c=C(),box=document.getElementById("sakinaSharedReports");if(!c||!box)return;
 var l=await c.client.from("study_links").select("student_id").eq("supporter_id",c.userId).eq("status","approved");
 if(l.error){box.textContent=l.error.message;return}
 if(!l.data||!l.data.length){box.textContent=T("لم يظهر ربط سكينة بعد. تأكد من تسجيل دخولها إلى حسابها.","Sakina's account link is not available yet.");return}
 var r=await c.client.from("study_progress").select("student_id,data,updated_at").in("student_id",l.data.map(function(x){return x.student_id}));
 if(r.error){box.textContent=r.error.message;return}
 if(!r.data||!r.data.length){box.textContent=T("تم الربط تلقائياً. ستظهر البيانات بعد أن تفتح سكينة الموقع.","Accounts linked automatically. Data will appear after Sakina opens the site.");return}
 box.innerHTML=r.data.map(function(row){
  var d=row.data||{},tasks=d.tasks||[],done=tasks.filter(function(x){return x.done}).length,lessons=d.lessons||{},cards=d.cards||[],journal=d.journal||[],quizzes=d.quizResults||[];
  var groups={};tasks.forEach(function(x){var k=dayOf(x);(groups[k]||(groups[k]=[])).push(x)});
  var keys=Object.keys(groups).sort(function(a,b){return a==="undated"?1:b==="undated"?-1:b.localeCompare(a)});
  var daily=keys.map(function(k){var list=groups[k],n=list.filter(function(x){return x.done}).length;return "<section class='card' style='margin:14px 0;padding:16px'><h4>"+E(dayLabel(k))+"</h4><p class='muted'>"+n+"/"+list.length+" "+T("مهام منجزة","tasks completed")+"</p>"+list.map(function(x){return "<div class='task'><span>"+E(x.title)+"</span><small>"+(x.done?T("مكتملة","Completed"):T("غير مكتملة","Pending"))+"</small></div>"}).join("")+"</section>"}).join("");
  var ls=Object.entries(lessons).map(function(x){return "<p class='muted'><strong>"+E(x[0])+"</strong>: "+(Array.isArray(x[1])?x[1].map(E).join("، "):"")+"</p>"}).join("");
  return "<h4>"+T("ملخص التقدم","Progress summary")+"</h4><div class='stats'><div class='stat'><strong>"+done+"/"+tasks.length+"</strong><span>"+T("المهام المنجزة","Tasks completed")+"</span></div><div class='stat'><strong>"+(Number(d.minutes)||0)+"</strong><span>"+T("دقائق التركيز","Focus minutes")+"</span></div><div class='stat'><strong>"+Object.values(lessons).reduce(function(n,a){return n+(Array.isArray(a)?a.length:0)},0)+"</strong><span>"+T("الدروس","Lessons")+"</span></div><div class='stat'><strong>"+cards.length+"</strong><span>"+T("البطاقات","Flashcards")+"</span></div></div><h4>"+T("المهام حسب اليوم","Tasks by day")+"</h4>"+(daily||"—")+"<h4>"+T("الدروس (لا يتوفر تاريخ إضافتها في السجلات القديمة)","Lessons (dates were not saved in older records)")+"</h4>"+(ls||"—")+"<h4>"+T("البطاقات التعليمية","Flashcards")+"</h4>"+(cards.map(function(x){return "<div class='task'><span>"+E(x.front)+"</span><small>"+E(x.back)+"</small></div>"}).join("")||"—")+"<h4>"+T("نتائج الاختبارات","Quiz results")+"</h4>"+(quizzes.map(function(x){return "<div class='task'><span>"+E(savedDateLabel(x.date))+"</span><small>"+x.score+"/"+x.total+"</small></div>"}).join("")||T("لا توجد نتائج محفوظة بعد.","No saved quiz results yet."))+"<h4>"+T("اليوميات المشتركة تلقائياً","Journal entries shared automatically")+"</h4>"+(journal.slice().reverse().map(function(x){return "<div class='task'><div><small>"+E(savedDateLabel(x.date))+"</small><p>"+E(x.body)+"</p></div></div>"}).join("")||T("لا توجد تدوينات بعد.","No journal entries yet."))+"<p class='muted'>"+T("آخر ظهور لسكينة: ","Sakina was last seen: ")+savedDateLabel(d.lastSeenAt||row.updated_at)+"</p>";
 }).join("");
};

var sharedHeartbeatTimer=null,sharedPresencePair=null,sharedPresenceVisibilityBound=false;window.sakinaPresencePing=null;
window.startSakinaPresence=async function(){
 var c=C();if(!c||!c.userId)return false;
 var q=c.role==="student"
  ?c.client.from("study_links").select("student_id,supporter_id").eq("student_id",c.userId).eq("status","approved").limit(1)
  :c.client.from("study_links").select("student_id,supporter_id").eq("supporter_id",c.userId).eq("status","approved").limit(1);
 var result=await q;if(result.error||!result.data||!result.data.length)return false;
 sharedPresencePair=result.data[0];
 async function ping(typing){
  var current=C();if(!sharedPresencePair||!current||current.userId!==c.userId||!c.userId)return;
  var now=new Date().toISOString();
  var row={user_id:c.userId,student_id:sharedPresencePair.student_id,supporter_id:sharedPresencePair.supporter_id,last_seen_at:now,is_typing:!!typing,updated_at:now};
  var saved=await c.client.from("shared_presence").upsert(row,{onConflict:"user_id"});
  if(saved.error)console.warn("Shared presence is not available yet:",saved.error.message);
 }
 window.sakinaPresencePing=ping;window.setSakinaTyping=function(typing){return ping(!!typing)};
 await ping(false);
 if(sharedHeartbeatTimer)clearInterval(sharedHeartbeatTimer);
 sharedHeartbeatTimer=setInterval(function(){if(document.visibilityState==="visible")void ping(false)},30000);
 if(!sharedPresenceVisibilityBound){
  document.addEventListener("visibilitychange",function(){if(window.sakinaPresencePing)void window.sakinaPresencePing(false)});
  sharedPresenceVisibilityBound=true;
 }
 return true;
};

window.stopSakinaPresence=function(){
 if(sharedHeartbeatTimer){clearInterval(sharedHeartbeatTimer);sharedHeartbeatTimer=null}
 if(window.sakinaPresencePing)void window.sakinaPresencePing(false);
 sharedPresencePair=null;window.sakinaPresencePing=null;window.setSakinaTyping=null;
};
})();