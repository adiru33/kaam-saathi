(function(){
  const config=window.KAAMSAATHI_CONFIG||{};
  const enabled=Boolean(config.supabaseUrl&&config.publishableKey);
  const base=(config.supabaseUrl||"").replace(/\/+$/,"");
  const sessionKey="kaamsaathi-vendor-session-v1";
  const services=[
    ["driver","ड्राइवर / Driver"],["carpenter","बढ़ई / Carpenter"],["electrician","इलेक्ट्रीशियन / Electrician"],
    ["plumber","प्लंबर / Plumber"],["beauty","ब्यूटी सेवा / Beauty service"],["tailor","दर्ज़ी / Tailor"],
    ["cleaning","सफ़ाई / Cleaning"],["cook","रसोइया / Cook"],["painter","पेंटर / Painter"],["mason","राजमिस्त्री / Mason"]
  ];
  const $=s=>document.querySelector(s);
  let mode="signin",session=null,profile=null;
  function escapeHtml(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]))}
  function note(selector,message,error){const el=$(selector);el.textContent=message||"";el.classList.toggle("portal-error",Boolean(error))}
  async function request(path,body,token){
    const headers={"Content-Type":"application/json",apikey:config.publishableKey};
    if(token)headers.Authorization="Bearer "+token;
    const response=await fetch(base+path,{method:"POST",headers,body:JSON.stringify(body||{})});
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(result.msg||result.message||result.error_description||result.error||"अनुरोध पूरा नहीं हुआ। Please try again.");
    return result;
  }
  function saveSession(value){session=value;sessionStorage.setItem(sessionKey,JSON.stringify(value))}
  function clearSession(){session=null;sessionStorage.removeItem(sessionKey)}
  async function refreshSession(){
    if(!session||!session.refresh_token)return false;
    try{saveSession(await request("/auth/v1/token?grant_type=refresh_token",{refresh_token:session.refresh_token}));return true}catch{clearSession();return false}
  }
  async function portal(action,body,retry){
    if(!session||!session.access_token)throw new Error("साइन इन करें। Please sign in.");
    const headers={"Content-Type":"application/json",apikey:config.publishableKey,Authorization:"Bearer "+session.access_token};
    const response=await fetch(base+"/functions/v1/merchant-portal",{method:"POST",headers,body:JSON.stringify(Object.assign({action:action},body||{}))});
    const result=await response.json().catch(()=>({}));
    if(response.status===401&&!retry&&await refreshSession())return portal(action,body,true);
    if(!response.ok)throw new Error(result.error||"खाता जानकारी नहीं खुल सकी। Could not load account.");
    return result;
  }
  function setMode(next){
    mode=next;
    $("#mode-signin").classList.toggle("active",mode==="signin");
    $("#mode-signup").classList.toggle("active",mode==="signup");
    $("#auth-title").textContent=mode==="signin"?"अपने खाते में आएँ":"नया विक्रेता खाता बनाएँ";
    $("#auth-submit").textContent=mode==="signin"?"साइन इन / Sign in":"खाता बनाएँ / Create account";
    $("#auth-password").autocomplete=mode==="signin"?"current-password":"new-password";
    note("#auth-note","");
  }
  function showSignedOut(){
    $("#dashboard").classList.add("hidden");
    $("#auth-panel").classList.remove("hidden");
  }
  function showStatus(value){
    const el=$("#profile-status");
    const labels={approved:"मंज़ूर / Approved",pending:"जाँच बाकी / Review pending",rejected:"फिर से भेजें / Needs changes"};
    el.textContent=value?labels[value.status]||"प्रोफ़ाइल / Profile":"प्रोफ़ाइल बनाएँ / Create profile";
    el.className="portal-profile-status"+(value&&value.status==="approved"?" approved":value&&value.status==="pending"?" pending":"");
  }
  function fillProfile(value){
    profile=value||null;
    $("#profile-name").value=value?.full_name||"";
    $("#profile-phone").value=value?.phone||"";
    $("#profile-service").value=value?.service||"";
    $("#profile-area").value=value?.area||"";
    $("#profile-pin").value=value?.pin||"";
    $("#profile-experience").value=value?.experience||0;
    $("#profile-bio").value=value?.bio||"";
    showStatus(value);
    $("#profile-submit").textContent=value?"बदलाव समीक्षा के लिए भेजें / Resubmit for review":"प्रोफ़ाइल समीक्षा के लिए भेजें / Submit profile";
    note("#profile-note",value&&value.status==="approved"?"आपकी प्रोफ़ाइल सार्वजनिक सूची में है। विवरण बदलने पर दोबारा जाँच होगी। Your approved profile is public; edits need another review.":value?"स्थानीय समन्वयक की आमने-सामने जाँच के बाद प्रोफ़ाइल दिखाई देगी।":"अपनी जानकारी भरकर प्रोफ़ाइल बनाएँ।");
  }
  function formatDate(value){try{return new Date(value).toLocaleString("hi-IN",{dateStyle:"medium",timeStyle:"short"})}catch{return ""}}
  function renderInbox(items){
    const list=$("#inbox-list");
    if(!profile){list.innerHTML='<div class="portal-inbox-empty">पहले अपनी कामगार प्रोफ़ाइल बनाएँ। / Create your work profile first.</div>';return}
    if(!items||!items.length){list.innerHTML='<div class="portal-inbox-empty">अभी कोई नया संदेश नहीं है। / No inquiries yet. When someone contacts you, the message appears here.</div>';return}
    list.innerHTML=items.map(item=>{
      const phone=String(item.sender_phone||"").replace(/\D/g,"");
      const reply="नमस्ते "+(item.sender_name||"")+" — आपके संदेश के लिए धन्यवाद।";
      const whatsapp="https://wa.me/91"+phone+"?text="+encodeURIComponent(reply);
      return '<article class="inquiry-card"><div class="inquiry-head"><div><h3>'+escapeHtml(item.sender_name)+'</h3><div class="inquiry-time">'+escapeHtml(formatDate(item.created_at))+'</div></div>'+(item.read_at?'':'<span class="inquiry-new">नया / New</span>')+'</div><p class="inquiry-message">'+escapeHtml(item.message)+'</p><div class="inquiry-phone">फ़ोन / Phone: +91 '+escapeHtml(phone)+'</div><div class="inquiry-actions"><a href="tel:+91'+escapeHtml(phone)+'">कॉल / Call</a><a href="'+escapeHtml(whatsapp)+'" target="_blank" rel="noopener">WhatsApp पर जवाब / Reply</a>'+(item.read_at?'':'<button type="button" data-read="'+escapeHtml(item.id)+'">पढ़ लिया / Mark read</button>')+'</div></article>';
    }).join("");
    list.querySelectorAll("[data-read]").forEach(button=>button.addEventListener("click",async()=>{
      button.disabled=true;
      try{await portal("mark-read",{inquiryId:button.dataset.read});await loadDashboard()}catch(error){note("#inbox-note",error.message,true);button.disabled=false}
    }));
  }
  async function loadDashboard(){
    $("#auth-panel").classList.add("hidden");
    $("#dashboard").classList.remove("hidden");
    $("#account-email").textContent=session.user?.email||"साइन इन / Signed in";
    try{
      const result=await portal("load");
      fillProfile(result.profile);
      renderInbox(result.inquiries||[]);
      note("#inbox-note","");
    }catch(error){
      note("#inbox-note",error.message,true);
      if(/sign in|expired/i.test(error.message)){clearSession();showSignedOut()}
    }
  }
  async function authSubmit(event){
    event.preventDefault();
    const form=Object.fromEntries(new FormData(event.currentTarget));
    const button=$("#auth-submit");button.disabled=true;note("#auth-note","कृपया प्रतीक्षा करें…");
    try{
      const result=mode==="signin"
        ? await request("/auth/v1/token?grant_type=password",{email:form.email,password:form.password})
        : await request("/auth/v1/signup",{email:form.email,password:form.password,data:{account_type:"local_vendor"}});
      if(result.access_token){saveSession(result);await loadDashboard()}
      else note("#auth-note","खाता बन गया। ईमेल में आए लिंक से पुष्टि करें, फिर साइन इन करें। Account created. Confirm your email, then sign in.");
    }catch(error){note("#auth-note",error.message,true)}
    finally{button.disabled=false}
  }
  async function saveProfile(event){
    event.preventDefault();
    const form=Object.fromEntries(new FormData(event.currentTarget));
    if(!$("#profile-consent").checked){note("#profile-note","प्रोफ़ाइल भेजने से पहले सहमति दें। Consent is required.",true);return}
    const button=$("#profile-submit");button.disabled=true;note("#profile-note","प्रोफ़ाइल भेजी जा रही है…");
    try{
      const result=await portal("save-profile",{
        fullName:form.fullName,phone:form.phone,service:form.service,area:form.area,pin:form.pin,
        experience:Number(form.experience)||0,bio:form.bio,consent:true
      });
      const refreshed=await portal("load");
      fillProfile(refreshed.profile);
      renderInbox(refreshed.inquiries||[]);
      note("#profile-note",result.message+" / आमने-सामने जाँच के बाद सूची सार्वजनिक होगी।");
    }catch(error){note("#profile-note",error.message,true)}
    finally{button.disabled=false}
  }
  async function signOut(){
    try{if(session?.access_token)await request("/auth/v1/logout",{},session.access_token)}catch{}
    clearSession();profile=null;$("#auth-form").reset();$("#profile-form").reset();showSignedOut();setMode("signin");
  }
  function init(){
    $("#profile-service").innerHTML='<option value="">काम चुनें / Choose service</option>'+services.map(item=>'<option value="'+item[0]+'">'+item[1]+'</option>').join("");
    $("#mode-signin").addEventListener("click",()=>setMode("signin"));
    $("#mode-signup").addEventListener("click",()=>setMode("signup"));
    $("#auth-form").addEventListener("submit",authSubmit);
    $("#profile-form").addEventListener("submit",saveProfile);
    $("#signout").addEventListener("click",signOut);
    if(!enabled){
      $("#setup-warning").classList.remove("hidden");
      $("#auth-panel").classList.add("hidden");
      return;
    }
    try{session=JSON.parse(sessionStorage.getItem(sessionKey)||"null")}catch{session=null}
    if(session?.access_token)loadDashboard();else showSignedOut();
  }
  init();
})();
