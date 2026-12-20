(function(){
"use strict";
var pair=null, refreshTimer=null, chatChannel=null, activePage="reports", oldSupporterRender=window.renderSakinaSupporter;
function ctx(){return window.sakinaSharingContext&&window.sakinaSharingContext()}
function ar(){return document.documentElement.lang==="ar"}
function tr(a,b){return ar()?a:b}
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function stamp(v){return v?new Date(v).toLocaleString(ar()?"ar":"en",{dateStyle:"medium",timeStyle:"short"}):""}
function stopRefresh(){if(refreshTimer){clearInterval(refreshTimer);refreshTimer=null}if(chatChannel){var c=ctx();if(c&&c.client)void c.client.removeChannel(chatChannel);chatChannel=null}}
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
 await loadPair();await window.startSakinaPresence?.();s.textContent=tr("تم الربط. أصبحت المساحة مشتركة بين الحسابين.","Connected. Your space is now shared between both accounts.");renderPage(activePage);
 };
}
function toolbar(isStudent){
 return "<div class='tabs shared-tabs'><button data-space='chat'>"+tr("المحادثات","Chat")+"</button><button data-space='journal'>"+tr("اليوميات","Journal")+"</button><button data-space='memories'>"+tr("ذكرياتنا","Memories")+"</button><button data-space='session'>"+tr("جلسة دراسة","Study together")+"</button><button data-space='surprises'>"+tr("صندوق المفاجآت","Surprise box")+"</button><button data-space='window'>"+tr("نافذتنا","Our window")+"</button>"+(isStudent?"":"<button data-space='reports'>"+tr("تقارير الدراسة","Study reports")+"</button>")+"</div><div id='sharedSpaceContent'></div>";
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
 if(page==="session")await renderStudySession(content);
 if(page==="surprises")await renderSurprises(content);
 if(page==="window")await renderWindow(content);
}
async function renderChat(box){
 var c=ctx(),replyTo=null,typingActive=false,typingTimeout=null,typingPingAt=0,readReceiptsAvailable=true;
 box.innerHTML="<section class='card chat-shell'><header class='chat-topbar'><div class='chat-person'><div class='chat-avatar'>♡</div><div><h3>"+tr("محادثتنا","Our chat")+"</h3><span class='chat-presence'><i></i><span id='chatPresenceText'>"+tr("مساحة خاصة بينكما","A private space for two")+"</span></span></div></div><span class='chat-heart' aria-hidden='true'>♡</span></header><div id='chatMessages' class='shared-list chat-messages' role='log' aria-live='polite' aria-relevant='additions text'><div class='chat-loading'>"+tr("جارٍ تحميل محادثتكما…","Loading your conversation…")+"</div></div><div id='chatReplyPreview' class='chat-reply-preview' hidden></div><form id='chatForm' class='shared-compose chat-compose'><div class='chat-input-wrap'><textarea class='field' name='body' rows='1' maxlength='5000' required placeholder='"+tr("اكتب رسالة...","Message...")+"' aria-label='"+tr("نص الرسالة","Message text")+"'></textarea></div><button class='btn chat-send' type='submit' aria-label='"+tr("إرسال الرسالة","Send message")+"'><span aria-hidden='true'>➤</span></button></form><p class='chat-hint'>"+tr("هذه المحادثة بينكما فقط ♡","Just the two of you here ♡")+"</p></section>";
 async function updatePresence(){
  var el=document.getElementById("chatPresenceText");if(!el)return;
  var otherId=c.role==="student"?pair.supporter_id:pair.student_id;
  var p=await c.client.from("shared_presence").select("last_seen_at,is_typing,updated_at").eq("user_id",otherId).maybeSingle();
  if(p.error||!p.data){el.textContent=tr("مساحة خاصة بينكما","A private space for two");return}
  var age=Date.now()-new Date(p.data.last_seen_at).getTime(),online=Number.isFinite(age)&&age<90000;
  var typingFresh=Date.now()-new Date(p.data.updated_at||p.data.last_seen_at).getTime()<8000;if(online&&p.data.is_typing&&typingFresh)el.textContent=tr("يكتب الآن…","typing…");
  else if(online)el.textContent=tr("متصل الآن","Online now");
  else el.textContent=p.data.last_seen_at?tr("آخر ظهور: ","Last seen: ")+stamp(p.data.last_seen_at):tr("غير متصل","Offline");
 }
 async function load(initial){
  var query=c.client.from("shared_messages").select("id,sender_id,body,created_at,read_at").eq("student_id",pair.student_id).eq("supporter_id",pair.supporter_id).order("created_at",{ascending:false}).limit(120);
  var r=await query;
  if(r.error&&/read_at|column/i.test(r.error.message||"")){readReceiptsAvailable=false;r=await c.client.from("shared_messages").select("id,sender_id,body,created_at").eq("student_id",pair.student_id).eq("supporter_id",pair.supporter_id).order("created_at",{ascending:false}).limit(120)};
  var el=document.getElementById("chatMessages");if(!el)return;
  if(r.error){el.innerHTML="<p class='empty'>"+esc(r.error.message)+"</p>";return}
  var wasNearBottom=el.scrollHeight-el.scrollTop-el.clientHeight<90;
  var rows=(r.data||[]).reverse(),lastDay="";
  var unread=rows.filter(m=>m.sender_id!==c.userId&&!m.read_at).map(m=>m.id);
  if(unread.length&&readReceiptsAvailable)c.client.from("shared_messages").update({read_at:new Date().toISOString()}).in("id",unread).eq("student_id",pair.student_id).eq("supporter_id",pair.supporter_id).neq("sender_id",c.userId).then(function(x){if(x.error)readReceiptsAvailable=false});
  el.innerHTML=rows.map(function(m){
   var date=new Date(m.created_at),dayKey=date.getFullYear()+"-"+date.getMonth()+"-"+date.getDate();
   var dayLabel=date.toLocaleDateString(ar()?"ar":"en",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
   var separator=dayKey!==lastDay?"<div class='chat-day'><span>"+esc(dayLabel)+"</span></div>":"";
   lastDay=dayKey;
   var mine=m.sender_id===c.userId,time=date.toLocaleTimeString(ar()?"ar":"en",{hour:"numeric",minute:"2-digit"});
   var body=String(m.body||""),match=body.match(/^↪ ([^\n]*)\n\n([\s\S]*)$/),reply=match?match[1]:"",visible=match?match[2]:body;
   var actions="<div class='chat-message-actions'><button type='button' data-chat-reply='"+esc(m.id)+"' data-chat-quote='"+esc(visible.slice(0,180))+"'>"+tr("رد","Reply")+"</button><button type='button' data-chat-copy='"+esc(m.id)+"'>"+tr("نسخ","Copy")+"</button>"+(mine?"<button type='button' class='chat-delete' data-chat-delete='"+esc(m.id)+"'>"+tr("حذف","Delete")+"</button>":"")+"</div>";
   var receipt=mine?"<span class='chat-read-state "+(m.read_at?"is-read":"")+"'>"+(m.read_at?"✓✓":"✓")+"</span>":"";
   return separator+"<article class='shared-bubble "+(mine?"mine":"theirs")+"' data-chat-message='"+esc(m.id)+"'>"+(reply?"<div class='chat-quoted'>"+tr("رد على","Replying to")+": "+esc(reply)+"</div>":"")+"<p>"+esc(visible).replace(/\n/g,"<br>")+"</p><small>"+esc(time)+" "+receipt+"</small>"+actions+"</article>";
  }).join("")||"<div class='chat-empty'><div>♡</div><strong>"+tr("أول رسالة تبدأ حكاية","Every conversation starts somewhere")+"</strong><p>"+tr("أرسل أول رسالة وابدأوا حكايتكم هنا","Send the first message and start your story here")+"</p></div>";
  el.querySelectorAll("[data-chat-reply]").forEach(function(b){b.onclick=function(){replyTo={id:b.dataset.chatReply,quote:b.dataset.chatQuote||""};showReply();input.focus()}});
  el.querySelectorAll("[data-chat-copy]").forEach(function(b){b.onclick=async function(){var item=rows.find(x=>x.id===b.dataset.chatCopy);if(!item)return;try{await navigator.clipboard.writeText(item.body);b.textContent=tr("تم النسخ","Copied")}catch(e){var t=document.createElement("textarea");t.value=item.body;document.body.appendChild(t);t.select();try{document.execCommand("copy");b.textContent=tr("تم النسخ","Copied")}finally{t.remove()}}}});
  el.querySelectorAll("[data-chat-delete]").forEach(function(b){b.onclick=async function(){if(!confirm(tr("هل تريد حذف هذه الرسالة؟","Delete this message?")))return;b.disabled=true;var d=await c.client.from("shared_messages").delete().eq("id",b.dataset.chatDelete).eq("sender_id",c.userId);if(d.error){alert(d.error.message);b.disabled=false;return}await load(false)}});
  if(initial||wasNearBottom)el.scrollTop=el.scrollHeight;
  await updatePresence();
 }
 var f=document.getElementById("chatForm"),input=f.querySelector("textarea"),send=f.querySelector("button");
 function resize(){input.style.height="auto";input.style.height=Math.min(input.scrollHeight,120)+"px"}
 function showReply(){var p=document.getElementById("chatReplyPreview");if(!p)return;p.hidden=!replyTo;p.innerHTML=replyTo?"<span>"+tr("الرد على","Replying to")+" · "+esc(replyTo.quote)+"</span><button type='button' id='cancelChatReply' aria-label='"+tr("إلغاء الرد","Cancel reply")+"'>×</button>":"";var cancel=document.getElementById("cancelChatReply");if(cancel)cancel.onclick=function(){replyTo=null;showReply()}}
 input.addEventListener("input",function(){resize();if(!typingActive){typingActive=true;typingPingAt=Date.now();window.setSakinaTyping?.(true)}else if(Date.now()-typingPingAt>4000){typingPingAt=Date.now();window.setSakinaTyping?.(true)}clearTimeout(typingTimeout);typingTimeout=setTimeout(function(){typingActive=false;typingPingAt=0;window.setSakinaTyping?.(false)},1400)});
 input.addEventListener("blur",function(){clearTimeout(typingTimeout);typingActive=false;window.setSakinaTyping?.(false)});
 input.addEventListener("keydown",function(e){if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();f.requestSubmit()}});
 f.onsubmit=async function(e){
  e.preventDefault();var body=input.value.trim();if(!body||send.disabled)return;
  var finalBody=(replyTo?"↪ "+replyTo.quote.replace(/\n/g," ").slice(0,180)+"\n\n":"")+body;
  send.disabled=true;send.classList.add("is-sending");clearTimeout(typingTimeout);typingActive=false;typingPingAt=0;window.setSakinaTyping?.(false);
  var r=await c.client.from("shared_messages").insert({student_id:pair.student_id,supporter_id:pair.supporter_id,sender_id:c.userId,body:finalBody});
  send.disabled=false;send.classList.remove("is-sending");
  if(r.error){alert(r.error.message);return}
  f.reset();replyTo=null;showReply();resize();await load(true);input.focus();
 };
 showReply();await load(true);
 function startFallback(){if(!refreshTimer)refreshTimer=setInterval(function(){load(false)},5000)}
 startFallback();
 try{
  chatChannel=c.client.channel("sakina-chat-"+pair.student_id+"-"+pair.supporter_id)
   .on("postgres_changes",{event:"*",schema:"public",table:"shared_messages",filter:"student_id=eq."+pair.student_id},function(){void load(false)})
   .on("postgres_changes",{event:"*",schema:"public",table:"shared_presence",filter:"student_id=eq."+pair.student_id},function(){void updatePresence()})
   .subscribe(function(status){if(status==="CHANNEL_ERROR"||status==="TIMED_OUT"||status==="CLOSED"){if(document.getElementById("chatMessages"))startFallback()}});
 }catch(e){console.warn("Realtime unavailable; using periodic sync.",e)}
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

async function renderStudySession(box){
 var c=ctx();
 box.innerHTML="<section class='card'><h3>"+tr("جلسة دراسة مشتركة","Study together")+"</h3><p class='muted'>"+tr("ابدؤوا جلسة تركيز، وسيظهر للطرف الآخر أنكم تدرسون الآن.","Start a focus session and the other person will see that you are studying.")+"</p><div id='studySessionState' class='shared-list'></div><button class='btn' id='startSharedSession'>"+tr("ابدأ جلسة","Start a session")+" ♡</button><button class='btn light' id='endSharedSession' hidden>"+tr("إنهاء الجلسة","End session")+"</button></section>";
 async function load(){
  var r=await c.client.from("shared_study_sessions").select("id,started_by,started_at,ended_at").eq("student_id",pair.student_id).eq("supporter_id",pair.supporter_id).order("started_at",{ascending:false}).limit(8);
  var el=document.getElementById("studySessionState");if(!el)return;if(r.error){el.textContent=r.error.message;return}
  var rows=r.data||[],active=rows.find(x=>!x.ended_at),mine=active&&active.started_by===c.userId;
  document.getElementById("startSharedSession").hidden=!!active;
  document.getElementById("endSharedSession").hidden=!(active&&mine);
  el.innerHTML=(active?"<article class='shared-entry session-live'><strong>● "+tr("هناك جلسة جارية الآن","A session is live now")+"</strong><p>"+(active.started_by===c.userId?tr("أنت بدأت الجلسة","You started this session"):tr("الطرف الآخر بدأ الجلسة","The other person started this session"))+"</p><small>"+esc(stamp(active.started_at))+"</small></article>":"<p class='empty'>"+tr("لا توجد جلسة جارية حاليا. ابدأوا واحدة عندما تكونون مستعدين.","No active session. Start one when you're ready.")+"</p>")+
  rows.filter(x=>x.ended_at).slice(0,4).map(x=>"<article class='shared-entry'><small>"+(x.started_by===c.userId?tr("أنت","You"):tr("الطرف الآخر","Other person"))+" · "+esc(stamp(x.started_at))+"</small><p>"+tr("انتهت الجلسة","Session ended")+" · "+esc(stamp(x.ended_at))+"</p></article>").join("");
 }
 await load();
 document.getElementById("startSharedSession").onclick=async()=>{var b=document.getElementById("startSharedSession");b.disabled=true;var r=await c.client.from("shared_study_sessions").insert({student_id:pair.student_id,supporter_id:pair.supporter_id,started_by:c.userId});b.disabled=false;if(r.error){alert(r.error.message);return}await load()};
 document.getElementById("endSharedSession").onclick=async()=>{var r=await c.client.from("shared_study_sessions").update({ended_at:new Date().toISOString()}).eq("student_id",pair.student_id).eq("supporter_id",pair.supporter_id).eq("started_by",c.userId).is("ended_at",null);if(r.error){alert(r.error.message);return}await load()};
 refreshTimer=setInterval(load,5000);
}
async function renderSurprises(box){
 var c=ctx();
 box.innerHTML="<section class='card'><h3>"+tr("صندوق المفاجآت","Surprise box")+"</h3><p class='muted'>"+tr("اكتب رسالة للطرف الآخر وحدد متى يُسمح له بفتحها. الرسائل المؤجلة لا تظهر له قبل موعدها.","Write a note and choose when the other person can open it. Locked notes stay hidden until their opening time.")+"</p><form id='surpriseForm'><label>"+tr("عنوان المفاجأة","Surprise title")+"</label><input class='field' name='title' maxlength='120' required placeholder='"+tr("رسالة صغيرة لك ♡","A little note for you ♡")+"'><label>"+tr("الرسالة","Message")+"</label><textarea class='field' name='body' rows='4' maxlength='4000' required></textarea><label>"+tr("موعد فتحها","Unlock date and time")+"</label><input class='field' name='unlock' type='datetime-local'><button class='btn'>"+tr("ضعها في الصندوق","Place in the box")+"</button></form><div id='surpriseList' class='shared-list'></div></section>";
 async function load(){
  var r=await c.client.from("shared_surprises").select("id,author_id,title,body,unlock_at,created_at").eq("student_id",pair.student_id).eq("supporter_id",pair.supporter_id).order("unlock_at",{ascending:true}).limit(60);
  var el=document.getElementById("surpriseList");if(!el)return;if(r.error){el.textContent=r.error.message;return}
  el.innerHTML=(r.data||[]).map(x=>{var locked=new Date(x.unlock_at)>new Date()&&x.author_id===c.userId;return "<article class='shared-entry surprise-card'><div class='surprise-icon'>"+(locked?"🔒":"💌")+"</div><h4>"+esc(x.title)+"</h4><small>"+(x.author_id===c.userId?tr("أنت أرسلتها","Sent by you"):tr("مفاجأة لك","A surprise for you"))+" · "+esc(stamp(x.unlock_at))+"</small>"+(locked?"<p>"+tr("مفاجأتك محفوظة وستُفتح في موعدها","Your surprise is safely waiting until its opening time.")+"</p>":"<p>"+esc(x.body).replace(/\n/g,"<br>")+"</p>")+"</article>"}).join("")||"<p class='empty'>"+tr("الصندوق فارغ حاليا. أضيفوا أول مفاجأة ♡","The box is empty. Add your first surprise ♡")+"</p>";
 }
 await load();
 document.getElementById("surpriseForm").onsubmit=async e=>{e.preventDefault();var d=new FormData(e.target),unlock=d.get("unlock")?new Date(d.get("unlock")).toISOString():new Date().toISOString(),b=e.target.querySelector("button");b.disabled=true;var r=await c.client.from("shared_surprises").insert({student_id:pair.student_id,supporter_id:pair.supporter_id,author_id:c.userId,title:d.get("title").trim(),body:d.get("body").trim(),unlock_at:unlock});b.disabled=false;if(r.error){alert(r.error.message);return}e.target.reset();await load()};
 refreshTimer=setInterval(load,10000);
}
async function renderWindow(box){
 var c=ctx(),zone=c.role==="student"?"Asia/Baghdad":"Africa/Tripoli",otherZone=c.role==="student"?"Africa/Tripoli":"Asia/Baghdad";
 function clock(z){return new Intl.DateTimeFormat(ar()?"ar":"en",{timeZone:z,hour:"2-digit",minute:"2-digit",weekday:"long",day:"numeric",month:"short"}).format(new Date())}
 box.innerHTML="<section class='card'><h3>"+tr("نافذتنا","Our window")+"</h3><p class='muted'>"+tr("لحظة صغيرة من يوم كل واحد منكم، مع توقيت ليبيا والعراق.","A little glimpse of each day, with Libya and Iraq time.")+"</p><div class='window-clocks'><div class='window-clock'><span>🇱🇾 "+tr("ليبيا","Libya")+"</span><strong id='libyaClock'></strong></div><div class='window-clock'><span>🇮🇶 "+tr("العراق","Iraq")+"</span><strong id='iraqClock'></strong></div></div><form id='windowForm'><label>"+tr("كيف تبدو نافذتك اليوم؟","What's your window like today?")+"</label><select class='field' name='mood'><option value='☀️'>☀️ "+tr("مشمس","Sunny")+"</option><option value='☁️'>☁️ "+tr("غائم","Cloudy")+"</option><option value='🌧️'>🌧️ "+tr("ممطر","Rainy")+"</option><option value='🌙'>🌙 "+tr("ليل هادئ","Quiet night")+"</option><option value='🌸'>🌸 "+tr("يوم لطيف","A lovely day")+"</option></select><textarea class='field' name='note' rows='2' maxlength='500' placeholder='"+tr("اكتب شيئا بسيطا عن لحظتك…","Share a little about this moment…")+"'></textarea><button class='btn'>"+tr("شارك لحظتي","Share my moment")+" ♡</button></form><div id='windowUpdates' class='shared-list'></div></section>";
 function tick(){var l=document.getElementById("libyaClock"),i=document.getElementById("iraqClock");if(l)l.textContent=clock("Africa/Tripoli");if(i)i.textContent=clock("Asia/Baghdad")}
 async function load(){var r=await c.client.from("shared_window_updates").select("author_id,mood,note,updated_at").eq("student_id",pair.student_id).eq("supporter_id",pair.supporter_id).order("updated_at",{ascending:false});var el=document.getElementById("windowUpdates");if(!el)return;if(r.error){el.textContent=r.error.message;return}el.innerHTML=(r.data||[]).map(x=>"<article class='shared-entry window-entry'><div class='window-mood'>"+esc(x.mood)+"</div><strong>"+(x.author_id===c.userId?tr("نافذتك","Your window"):tr("نافذة الطرف الآخر","The other person's window"))+"</strong><small>"+esc(stamp(x.updated_at))+"</small><p>"+(esc(x.note)||tr("لا توجد ملاحظة","No note"))+"</p></article>").join("")||"<p class='empty'>"+tr("لم يشارك أحد لحظته بعد","No moments shared yet")+"</p>"}
 tick();await load();
 document.getElementById("windowForm").onsubmit=async e=>{e.preventDefault();var d=new FormData(e.target),b=e.target.querySelector("button");b.disabled=true;var r=await c.client.from("shared_window_updates").upsert({student_id:pair.student_id,supporter_id:pair.supporter_id,author_id:c.userId,mood:d.get("mood"),note:d.get("note").trim(),updated_at:new Date().toISOString()},{onConflict:"student_id,supporter_id,author_id"});b.disabled=false;if(r.error){alert(r.error.message);return}e.target.reset();await load()};
 refreshTimer=setInterval(function(){tick();load()},15000);
}

function addStudentNav(){
 var nav=document.getElementById("nav");if(!nav||nav.querySelector("[data-shared-space]"))return;
 [["chat","♡ "+tr("المحادثات","Chat")],["journal","✎ "+tr("اليوميات المشتركة","Shared journal")],["memories","✿ "+tr("ذكرياتنا","Memories")],["session","◷ "+tr("جلسة دراسة","Study together")],["surprises","✉ "+tr("صندوق المفاجآت","Surprises")],["window","☼ "+tr("نافذتنا","Our window")]].forEach(([key,label])=>{var b=document.createElement("button");b.type="button";b.dataset.sharedSpace=key;b.textContent=label;b.onclick=()=>renderPage(key);nav.appendChild(b)});
 var oldJournal=nav.querySelector('[data-tab="journal"]');if(oldJournal)oldJournal.onclick=()=>renderPage("journal");
}
window.renderSakinaSupporter=async function(){var v=document.getElementById("view");if(!v)return;await loadPair();if(!pair){v.innerHTML=pairNotice();return}await renderPage(activePage==="reports"?"reports":activePage)};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",function(){setTimeout(addStudentNav,0)});else setTimeout(addStudentNav,0);
var mo=new MutationObserver(function(){var c=ctx();if(c&&c.role==="student")addStudentNav()});
mo.observe(document.getElementById("nav")||document.body,{childList:true});
})();
