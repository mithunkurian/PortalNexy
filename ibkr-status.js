"use strict";
// Global, owner-only readout. A status light cannot start or log into the broker.
window.IbkrStatus=(()=>{
  const endpoint='https://firestore.googleapis.com/v1/projects/portalnexy/databases/(default)/documents/atlas_operator_live_v1/current';
  let user=null,data=null,epoch=0,timer=null,ticker=null,controller=null;
  const fresh=(at,seconds)=>{const age=(Date.now()-Date.parse(at))/1000;return Number.isFinite(age)&&age>=-2&&age<=seconds;};
  function state(){
    if(!user)return {kind:'checking',label:'IBKR · Not checked',detail:'Sign in to check the private paper connection.'};
    if(!data||!fresh(data.published_at,30))return {kind:'red',label:'IBKR · Status offline',detail:'The portal cannot read a current VM status update. Check the VM reporter or your internet connection. This is a status-check failure, not proof of logout.'};
    if(data.ibkr_session){
      const s=data.ibkr_session;
      if(data.mode==='paper'&&s.paper_only===true&&fresh(s.checked_at,30)){
        if(s.logged_in===true&&fresh(s.last_verified_at,90))return {kind:'green',label:'IBKR · Logged in',detail:'IBKR is currently logged in on the VM. Logged in: True. A fresh authenticated paper API check confirms login. Market data and permission to trade are checked separately.'+(s.automatic_login_paused?' Automatic login is paused until /login.':'')};
        if(s.logged_in===false){
          const label=s.automatic_login_paused?'Paused':['phone_approval_required','awaiting_phone_approval'].includes(s.reason)?'Phone approval':['automatic_login_in_progress','restoring_gateway_helpers','restarting_gateway_safely'].includes(s.reason)?'Logging in':'Not logged in';
          return {kind:'red',label:'IBKR · '+label,detail:'IBKR is not logged in. Logged in: False. '+(typeof s.detail==='string'?s.detail.slice(0,600):'Gateway is waiting for paper login.')};
        }
        return {kind:'red',label:['gateway_starting','restoring_gateway_helpers','restarting_gateway_safely','awaiting_login_verification'].includes(s.reason)?'IBKR · Starting':'IBKR · Check failed',detail:typeof s.detail==='string'?s.detail.slice(0,600):'The authenticated login check is unavailable. The API connection or login helper needs attention.'};
      }
      return {kind:'red',label:'IBKR · Check failed',detail:'The login verification has expired or belongs to a different session. Check the VM reporter and login helper.'};
    }
    if(data.phase==='authentication_required'&&fresh(data.runtime_heartbeat_at,30))return {kind:'red',label:'IBKR · Login needed',detail:'The agent has just reported that paper-session authentication is required. Complete login or approve IB Key if requested.'};
    if(data.mode==='paper'&&data.source_valid===true&&fresh(data.source_at,15)&&fresh(data.runtime_heartbeat_at,30))return {kind:'green',label:'IBKR · Connected',detail:'A fresh native paper-account observation confirms a working API session. This does not mean trading is enabled.'};
    return {kind:'red',label:'IBKR · Check failed',detail:'The authenticated API check is unavailable. Gateway may still be logged in; the API connection needs attention.'};
  }
  function render(){
    const light=document.getElementById('ibkr-status');if(!light)return;
    const s=state();light.dataset.state=s.kind;light.querySelector('.ibkr-status-label').textContent=s.label;
    light.title=s.detail;light.setAttribute('aria-label',s.label+'. '+s.detail);
    const description=document.getElementById('ibkr-status-description');if(description)description.textContent=s.detail;
    const time=document.getElementById('ibkr-status-time');
    if(time)time.textContent=data?'Last portal update: '+new Date(data.published_at).toLocaleString('en-GB',{timeZone:'Europe/Stockholm'})+' Stockholm.':'No verified status update received.';
  }
  async function poll(g){
    if(!user||g!==epoch||document.hidden||controller)return;
    const current=new AbortController();controller=current;const timeout=setTimeout(()=>current.abort(),8000);
    try{
      const owner=user,auth=await owner.getIdTokenResult();if(g!==epoch)return;
      if(owner.email!=='mithunkurian@gmail.com'||owner.emailVerified!==true||auth.signInProvider!=='google.com')throw Error('auth');
      const r=await fetch(endpoint,{method:'GET',headers:{Authorization:'Bearer '+auth.token},credentials:'omit',cache:'no-store',signal:current.signal});
      if(!r.ok)throw Error('unavailable');const raw=await r.text();if(raw.length>180000)throw Error('size');
      const d=JSON.parse(JSON.parse(raw).fields.payload.stringValue);
      if(d.schema!==1||d.scope!=='NASDAQ_US'||d.paper_only!==true||d.currency!=='USD'||!Number.isFinite(Date.parse(d.published_at)))throw Error('scope');
      if(g===epoch){data={published_at:d.published_at,source_at:d.source_at,runtime_heartbeat_at:d.runtime_heartbeat_at,phase:d.phase,mode:d.mode,source_valid:d.source_valid,ibkr_session:d.ibkr_session};render();}
    }catch{if(g===epoch){data=null;render();}}
    finally{clearTimeout(timeout);if(controller===current)controller=null;}
  }
  function setUser(next){
    if(!next)document.getElementById('ibkr-status-dialog')?.close();
    epoch++;controller?.abort();controller=null;clearInterval(timer);clearInterval(ticker);user=next;data=null;render();
    if(next?.email==='mithunkurian@gmail.com'&&next.emailVerified===true&&typeof next.getIdTokenResult==='function'){
      const g=epoch,pending=poll(g);timer=setInterval(()=>poll(g),5000);ticker=setInterval(render,1000);return pending;
    }
  }
  document.addEventListener('visibilitychange',()=>{data=null;render();if(!document.hidden)poll(epoch);});
  document.addEventListener('click',e=>{
    if(e.target.closest?.('#ibkr-status')){const dialog=document.getElementById('ibkr-status-dialog');render();if(!dialog.open)dialog.showModal();}
    if(e.target.closest?.('#ibkr-status-close'))document.getElementById('ibkr-status-dialog')?.close();
  });
  return {setUser};
})();
