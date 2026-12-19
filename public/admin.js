const cfg=window.KAAMSAATHI_CONFIG||{};
const tokenKey="kaamsaathi-coordinator-token";
const $=selector=>document.querySelector(selector);
let accessToken=sessionStorage.getItem(tokenKey)||"";
function esc(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]))}
function message(selector,text){$(selector).textContent=text||""}
async function api(action,extra={}){
  const response=await fetch(`${cfg.supabaseUrl.replace(/\/$/,"")}/functions/v1/admin-review`,{method:"POST",headers:{"Content-Type":"application/json",apikey:cfg.publishableKey,Authorization:`Bearer ${accessToken}`},body:JSON.stringify({action,...extra})});
  const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||"अनुरोध पूरा नहीं हो सका।");return data;
}
function showQueue(show){$("#login-panel").classList.toggle("admin-hidden",show);$("#queue-panel").classList.toggle("admin-hidden",!show);$("#signout").classList.toggle("admin-hidden",!show)}
function card(entity,item){
  const id=esc(item.id),service=esc(item.service),stamp=esc(new Date(item.created_at).toLocaleString("hi-IN"));
  let title="",detail="",who="",phone="",check="";
  if(entity==="worker"){
    title=item.full_name;detail=`${item.role==="worker"?"कामगार":"काम देने वाले"} · ${item.experience||0} साल का अनुभव<br>${item.bio||""}`;who=item.area+(item.pin?` · ${item.pin}`:"");phone=item.phone;check=`<label class="queue-check"><input type="checkbox" data-inperson="${id}"> मैंने इस व्यक्ति से मिलकर फ़ोन नंबर और जानकारी की पुष्टि की है।</label>`;
  }else if(entity==="job"){
    title=item.title;detail=`${item.details||"काम की अतिरिक्त जानकारी नहीं"}<br>भुगतान: ${item.pay||"बातचीत से"}`;who=`${item.area}${item.pin?` · ${item.pin}`:""}${item.hirer?` · ${item.hirer.full_name}`:""}`;phone=item.hirer?.phone||"";check=`<label class="queue-check"><input type="checkbox" data-inperson="${id}"> अगर काम देने वाले की जाँच पहले नहीं हुई है, तो उनसे मिलकर फ़ोन की पुष्टि करें।</label>`;
  }else{title=item.title;detail=item.story;who=`${item.author_name} · ${service}`;}
  return `<article class="queue-card"><div><span class="section-kicker">${entity==="worker"?"कामगार प्रोफ़ाइल":entity==="job"?"नया स्थानीय काम":"काम की कहानी"} · ${service}</span><h3>${esc(title)}</h3><div class="queue-meta">${esc(detail)}<br>${esc(who)}${phone?`<br><span class="queue-contact">फ़ोन: +91 ${esc(phone)}</span>`:""}<br>भेजा गया: ${stamp}</div></div><div class="queue-actions"><button class="button button-dark" data-review="approve" data-entity="${entity}" data-id="${id}">मंज़ूर करें</button><button class="button button-outline" data-review="reject" data-entity="${entity}" data-id="${id}">अस्वीकार</button></div>${check}<textarea class="queue-note" data-note="${id}" maxlength="300" placeholder="समन्वयक नोट (वैकल्पिक)"></textarea></article>`;
}
async function loadQueue(){
  message("#queue-message","सूची लोड हो रही है…");
  try{const data=await api("pending");const rows=[...(data.profiles||[]).map(x=>({entity:"worker",item:x})),...(data.jobs||[]).map(x=>({entity:"job",item:x})),...(data.stories||[]).map(x=>({entity:"story",item:x}))];$("#queue-list").innerHTML=rows.length?rows.map(x=>card(x.entity,x.item)).join(""):`<div class="admin-empty">अभी समीक्षा के लिए कुछ नहीं है।</div>`;message("#queue-message","")}
  catch(error){message("#queue-message",error.message);if(error.message.includes("साइन इन"))signout()}
}
async function login(event){
  event.preventDefault();message("#login-message","साइन इन हो रहा है…");
  if(!cfg.supabaseUrl||!cfg.publishableKey){message("#login-message","पहले supabase-config.js में Supabase URL और publishable key जोड़ें।");return}
  try{const response=await fetch(`${cfg.supabaseUrl.replace(/\/$/,"")}/auth/v1/token?grant_type=password`,{method:"POST",headers:{"Content-Type":"application/json",apikey:cfg.publishableKey},body:JSON.stringify({email:$("#admin-email").value,password:$("#admin-password").value})});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.msg||data.message||"ईमेल या पासवर्ड सही नहीं है।");accessToken=data.access_token;sessionStorage.setItem(tokenKey,accessToken);showQueue(true);await loadQueue()}
  catch(error){message("#login-message",error.message)}
}
function signout(){accessToken="";sessionStorage.removeItem(tokenKey);showQueue(false);$("#login-form").reset();message("#login-message","आप साइन आउट हो गए।")}
async function review(event){
  const button=event.target.closest("[data-review]");if(!button)return;
  const id=button.dataset.id,entity=button.dataset.entity,decision=button.dataset.review;
  const inPersonChecked=$(`[data-inperson="${CSS.escape(id)}"]`)?.checked||false;
  if(decision==="approve"&&entity==="worker"&&!inPersonChecked){message("#queue-message","कामगार को मंज़ूर करने से पहले आमने-सामने की जाँच करें।");return}
  button.disabled=true;message("#queue-message","समीक्षा सहेजी जा रही है…");
  try{await api("review",{id,entity,decision,inPersonChecked,note:$(`[data-note="${CSS.escape(id)}"]`)?.value||""});await loadQueue()}
  catch(error){message("#queue-message",error.message);button.disabled=false}
}
$("#login-form").addEventListener("submit",login);
$("#refresh-queue").addEventListener("click",loadQueue);
$("#queue-list").addEventListener("click",review);
$("#signout").addEventListener("click",signout);
if(accessToken){showQueue(true);loadQueue()}else showQueue(false);
