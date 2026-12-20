(function(){
"use strict";
var pair=null, refreshTimer=null, activePage="reports", oldSupporterRender=window.renderSakinaSupporter;
function ctx(){return window.sakinaSharingContext&&window.sakinaSharingContext()}
function ar(){return document.documentElement.lang==="ar"}
function tr(a,b){return ar()?a:b}
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function stamp(v){return v?new Date(v).toLocaleString(ar()?"ar":"en",{dateStyle:"medium",timeStyle:"short"}):""}
function stopRefresh(){if(refreshTimer){clearInterval(refreshTimer);refreshTimer=null}}
async function migrateOldJournal(c,p){
 if(!p||c.role!=="student"||!Array.isArray(c.state.journal)||!c.state.journal.length)return;
 var key="sakina_shared_journal_migrated:"+c.userId;
 if(localStorage.getItem(key)==="1")return;
 var rows=c.state.journal.filter(x=>x&&x.body).map(x=>({student_id:p.student_id,supporter_id:p.supporter_id,author_id:c.userId,body:(x.body||""),created_at:x.date||new Date().toISOString()}));
 if(!rows.length){localStorage.setItem(key,"1");return}
 var r=await c.client.from("shared_journal_entries").insert(rows);
 if(!r.error)localStorage.setItem(key,"1");else console.error("Journal migration:",r.error.message);
}
async function loadPair(){
 var c=ctx(); if(!c||!c.userId)return null;
 var q=c.role==="student"
  ? c.client.from("study_links").select("student_id,supporter_id,status").eq("student_id",c.userId).eq("status","approved").limit(1)
  : c.client.from("study_links").select("student_id,supporter_id,status").eq("supporter_id",c.userId).eq("status","approved").limit(1);
 var r=await q;
 if(r.error){console.error("Shared space link:",r.error.message);pair=null;return null}
 pair=r.data&&r.data[0]?r.data[0]:null;if(pair)await migrateOldJournal(c,pair);return pair;
}
window.ensureSakinaAutoLink=async function(){await loadPair();window.sakinaLinkError=null;return !!pair};
function pairNotice(){
 var c=ctx();
 if(c.role==="student")return "<section class='card'><h3>"+tr("مساحتنا المشتركة","Our shared space")+"</h3><p class='muted'>"+tr("اضغطي الزر لمشاركة المساحة مع حساب الداعم المرتبط بالموقع. ستتم مزامنة المحادثات واليوميات والذكريات تلقائيا.","Press once to share this space with the supporter account connected to this site. Messages, journal entries and memories will then sync automatically.")+"</p><form id='spaceLinkForm'><button class='btn'>"+tr("مشاركة المساحة","Share space")+"</button></form><p id='spaceLinkStatus' class='muted' aria-live='polite'></p></section>";
 return "<section class='card'><h3>"+tr("بانتظار ربط الحساب","Waiting for account connection")+"</h3><p class='muted'>"+tr("يجب على سكينة تسجيل الدخول واختيار مشاركة المساحة مع بريد حسابك مرة واحدة. بعد الربط ستظهر المحادثات واليوميات تلقائيا.","Sakina needs to sign in and link your account once. After that, messages and shared journal entries will appear automatically.")+"</p></section>";
}
function bindLink(){
 var f=document.getElementById("spaceLinkForm");if(!f)return;
 f.onsubmit=async function(e){e.preventDefault();var c=ctx(),s=document.getElementById("spaceLinkStatus"),b=f.querySelector("button");b.disabled=true;s.textContent=tr("جارٍ ربط الحساب…","Connecting account…");
 var r=await c.client.rpc("link_shared_space");b.disabled=false;
 if(r.error){s.textContent=r.error.message;return}
 await loadPair();s.textContent=tr("تم الربط. أصبحت المساحة مشتركة بين الحسابين.","Connected. Your space is now shared between both accounts.");renderPage(activePage);
 };
}
function toolbar(isStudent){
 return "<div class='tabs shared-tabs'><button data-space='chat'>"+tr("المحادثات","Chat")+"</button><button data-space='journal'>"+tr("اليوميات","Journal")+"</button><button data-space='memories'>"+tr("ذكرياتنا","Memories")+"</button>"+(isStudent?"":"<button data-space='reports'>"+tr("تقارير الدراسة","Study reports")+"</button>")+"</div><div id='sharedSpaceContent'></div>";
}
async function renderPage(page){
 activePage=page;stopRefresh();
 var c=ctx(),v=document.getElementById("view");if(!c||!v)return;
 if(!pair)await loadPair();
 if(!pair){v.innerHTML=pairNotice();bindLink();return}
 if(page==="reports"&&c.role==="supporter"){v.innerHTML=toolbar(false)+"<section class=\"card\"><h3>"+tr("تقارير سكينة الدراسية","Sakina\u0027s study reports")+"</h3><div id=\"sakinaSharedReports\" class=\"muted\">"+tr("جارٍ تحميل التقارير…","Loading reports…")+"</div></section>";document.querySelectorAll("[data-space]").forEach(b=>{b.classList.toggle("active",b.dataset.space===page);b.onclick=()=>renderPage(b.dataset.space)});if(window.loadSakinaSharedReports)await window.loadSakinaSharedReports();return}
 v.innerHTML=toolbar(c.role==="student");
 var content=document.getElementById("sharedSpaceContent");
 document.querySelectorAll("[data-space]").forEach(b=>{b.classList.toggle("active",b.dataset.space===page);b.onclick=()=>renderPage(b.dataset.space)});
 if(page==="chat")await renderChat(content);
 if(page==="journal")await renderJournal(content);
 if(page==="memories")await renderMemories(content);
}
async function renderChat(box){
 var c=ctx();box.innerHTML="<section class='card'><h3>"+tr("محادثاتنا","Our conversation")+"</h3><div id='chatMessages' class='shared-list'>"+tr("جارٍ تحميل الرسائل…","Loading messages…")+"</div><form id='chatForm' class='shared-compose'><textarea class='field' name='body' rows='2' maxlength='5000' required placeholder='"+tr("اكتب رسالة…","Write a message…")+"'></textarea><button class='btn'>"+tr("إرسال","Send")+"</button></form></section>";
 async function load(){
  var r=await c.client.from("shared_messages").select("id,sender_id,body,created_at").eq("student_id",pair.student_id).eq("supporter_id",pair.supporter_id).order("created_at",{ascending:true}).limit(150);
  var el=document.getElementById("chatMessages");if(!el)return;
  if(r.error){el.textContent=r.error.message;return}
  el.innerHTML=(r.data||[]).map(m=>"<article class='shared-bubble "+(m.sender_id===c.userId?"mine":"theirs")+"'><p>"+esc(m.body).replace(/\n/g,"<br>")+"</p><small>"+(m.sender_id===c.userId?tr("أنت","You"):tr("الطرف الآخر","Other person"))+" · "+esc(stamp(m.created_at))+"</small></article>").join("")||"<p class='empty'>"+tr("لا توجد رسائل بعد. ابدآ أول محادثة ♡","No messages yet. Start your first conversation ♡")+"</p>";
  el.scrollTop=el.scrollHeight;
 }
 await load();
 var f=document.getElementById("chatForm");f.onsubmit=async e=>{e.preventDefault();var body=new FormData(f).get("body").trim();if(!body)return;var b=f.querySelector("button");b.disabled=true;var r=await c.client.from("shared_messages").insert({student_id:pair.student_id,supporter_id:pair.supporter_id,sender_id:c.userId,body});b.disabled=false;if(r.error){alert(r.error.message);return}f.reset();await load()};
 refreshTimer=setInterval(load,5000);
}
async function renderJournal(box){
 var c=ctx();
 box.innerHTML="<section class='card journal-page'><div class='journal-heading'><div><span class='journal-kicker'>"+tr("مساحة خاصة بيننا","A LITTLE SPACE FOR US")+"</span><h3>"+tr("دفتر يومياتنا","Our shared journal")+"</h3><p class='muted'>"+tr("مكان نجمع فيه تفاصيل أيامنا والكلمات التي نحب أن تبقى.","A place to keep the little moments and words we want to remember.")+"</p></div><div class='journal-mark' aria-hidden='true'>♡</div></div><form id='sharedJournalForm' class='journal-form'><label>"+tr("عنوان التدوينة","Entry title")+"</label><input class='field' name='title' maxlength='160' required placeholder='"+tr("مثلا: يوم جميل معك","e.g. A lovely day together")+"'><label>"+tr("احكِ لنا عن يومك","Write about your day")+"</label><textarea class='field' name='body' rows='4' maxlength='10000' required placeholder='"+tr("اكتب ما تريد أن تتذكره…","Write what you want to remember…")+"'></textarea><div class='journal-form-footer'><span class='muted'>"+tr("ستظهر التدوينة للطرف الآخر تلقائيا ♡","The other person will see this automatically ♡")+"</span><button class='btn'>"+tr("حفظ التدوينة","Save entry")+" ♡</button></div></form><div class='journal-list-heading'><h4>"+tr("حكاياتنا","Our entries")+"</h4><span class='muted' id='journalCount'></span></div><div id='sharedJournalList' class='shared-list journal-list'></div></section>";
 async function load(){
  var r=await c.client.from("shared_journal_entries").select("id,author_id,body,created_at").eq("student_id",pair.student_id).eq("supporter_id",pair.supporter_id).order("created_at",{ascending:false}).limit(100);
  var el=document.getElementById("sharedJournalList");if(!el)return;
  if(r.error){el.textContent=r.error.message;return}
  var rows=r.data||[],count=document.getElementById("journalCount");if(count)count.textContent=rows.length+" "+tr("تدوينة","entries");
  el.innerHTML=rows.map(x=>{
   var raw=String(x.body||""),parts=raw.split(/\n\s*\n/),hasTitle=parts.length>1,title=hasTitle?parts.shift().trim():tr("من يومياتنا","From our journal"),body=hasTitle?parts.join("\n\n"):raw;
   return "<article class='shared-entry journal-entry'><div class='journal-entry-top'><span class='journal-author'><span class='journal-avatar'>"+(x.author_id===c.userId?"♡":"✿")+"</span>"+(x.author_id===c.userId?tr("أنت","You"):tr("سكينة","Sakina"))+"</span><time>"+esc(stamp(x.created_at))+"</time></div><h4>"+esc(title)+"</h4><p>"+esc(body).replace(/\n/g,"<br>")+"</p>"+(x.author_id===c.userId?"<div class='journal-entry-actions'><button class='btn danger' data-jdel='"+x.id+"'>"+tr("حذف التدوينة","Delete entry")+"</button></div>":"")+"</article>";
  }).join("")||"<div class='journal-empty'><span>♡</span><strong>"+tr("هنا تبدأ حكاياتكم","Your story starts here")+"</strong><p>"+tr("لم تضيفوا أي تدوينة بعد. اكتبوا أول ذكرى لكم.","You haven't added an entry yet. Write your first memory.")+"</p></div>";
  el.querySelectorAll("[data-jdel]").forEach(b=>b.onclick=async()=>{if(!confirm(tr("هل تريد حذف هذه التدوينة؟","Delete this entry?")))return;var d=await c.client.from("shared_journal_entries").delete().eq("id",b.dataset.jdel).eq("author_id",c.userId);if(d.error)alert(d.error.message);else load()});
 }
 await load();
 document.getElementById("sharedJournalForm").onsubmit=async e=>{e.preventDefault();var d=new FormData(e.target),button=e.target.querySelector("button");button.disabled=true;var r=await c.client.from("shared_journal_entries").insert({student_id:pair.student_id,supporter_id:pair.supporter_id,author_id:c.userId,body:(d.get("title").trim()+"\n\n"+d.get("body").trim())});button.disabled=false;if(r.error){alert(r.error.message);return}e.target.reset();await load()};
 refreshTimer=setInterval(load,7000);
}
async function renderMemories(box){
 var c=ctx();box.innerHTML="<section class='card'><h3>"+tr("ذكرياتنا","Our memories")+"</h3><form id='memoryForm'><input class='field' name='title' maxlength='160' required placeholder='"+tr("عنوان الذكرى","Memory title")+"'><textarea class='field' name='body' rows='3' maxlength='5000' placeholder='"+tr("اكتب تفاصيل الذكرى…","Add details…")+"'></textarea><button class='btn'>"+tr("حفظ الذكرى","Save memory")+"</button></form><div id='memoryList' class='shared-list'></div></section>";
 async function load(){var r=await c.client.from("shared_memories").select("id,author_id,title,body,created_at").eq("student_id",pair.student_id).eq("supporter_id",pair.supporter_id).order("created_at",{ascending:false}).limit(100);var el=document.getElementById("memoryList");if(!el)return;if(r.error){el.textContent=r.error.message;return}el.innerHTML=(r.data||[]).map(x=>"<article class='shared-entry'><h4>"+esc(x.title)+"</h4><small>"+(x.author_id===c.userId?tr("أنت","You"):tr("الطرف الآخر","Other person"))+" · "+esc(stamp(x.created_at))+"</small><p>"+esc(x.body).replace(/\n/g,"<br>")+"</p>"+(x.author_id===c.userId?"<button class='btn danger' data-mdel='"+x.id+"'>"+tr("حذف","Delete")+"</button>":"")+"</article>").join("")||"<p class='empty'>"+tr("لا توجد ذكريات محفوظة بعد.","No saved memories yet.")+"</p>";el.querySelectorAll("[data-mdel]").forEach(b=>b.onclick=async()=>{if(!confirm(tr("حذف هذه الذكرى؟","Delete this memory?")))return;var d=await c.client.from("shared_memories").delete().eq("id",b.dataset.mdel).eq("author_id",c.userId);if(d.error)alert(d.error.message);else load()})}
 await load();document.getElementById("memoryForm").onsubmit=async e=>{e.preventDefault();var d=new FormData(e.target),r=await c.client.from("shared_memories").insert({student_id:pair.student_id,supporter_id:pair.supporter_id,author_id:c.userId,title:d.get("title").trim(),body:d.get("body").trim()});if(r.error){alert(r.error.message);return}e.target.reset();load()};refreshTimer=setInterval(load,7000);
}
function addStudentNav(){
 var nav=document.getElementById("nav");if(!nav||nav.querySelector("[data-shared-space]"))return;
 [["chat","♡ "+tr("المحادثات","Chat")],["journal","✎ "+tr("اليوميات المشتركة","Shared journal")],["memories","✿ "+tr("ذكرياتنا","Memories")]].forEach(([key,label])=>{var b=document.createElement("button");b.type="button";b.dataset.sharedSpace=key;b.textContent=label;b.onclick=()=>renderPage(key);nav.appendChild(b)});
 var oldJournal=nav.querySelector('[data-tab="journal"]');if(oldJournal)oldJournal.onclick=()=>renderPage("journal");
}
window.renderSakinaSupporter=async function(){var v=document.getElementById("view");if(!v)return;await loadPair();if(!pair){v.innerHTML=pairNotice();return}await renderPage(activePage==="reports"?"reports":activePage)};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",function(){setTimeout(addStudentNav,0)});else setTimeout(addStudentNav,0);
var mo=new MutationObserver(function(){var c=ctx();if(c&&c.role==="student")addStudentNav()});
mo.observe(document.getElementById("nav")||document.body,{childList:true});
})();
