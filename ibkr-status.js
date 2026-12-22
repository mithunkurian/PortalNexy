"use strict";
// Global, owner-only readout. A status light cannot start or log into the broker.
window.IbkrStatus=(()=>{
  const endpoint='https://firestore.googleapis.com/v1/projects/portalnexy/databases/(default)/documents/atlas_operator_live_v1/current';
  let user=null,data=null,epoch=0,timer=null,ticker=null,controller=null;
  const fresh=(at,seconds)=>{const age=(Date.now()-Date.parse(at))/1000;return Number.isFinite(age)&&age>=-2&&age<=seconds;};
  function state(){
    if(!user)return {kind:'checking',label:'IBKR · Not checked',detail:'Sign in to check the private paper connection.'};
    if(!data||!fresh(data.published_at,30))return {kind:'red',label:'IBKR · Unconfirmed',detail:'The current paper-session status cannot be verified. This does not prove you are logged out.'};
    if(data.phase==='authentication_required'&&fresh(data.runtime_heartbeat_at,30))return {kind:'red',label:'IBKR · Login needed',detail:'The agent has just reported that paper-session authentication is required. Complete login or approve IB Key if requested.'};
    if(data.mode==='paper'&&data.source_valid===true&&fresh(data.source_at,15)&&fresh(data.runtime_heartbeat_at,30))return {kind:'green',label:'IBKR · Connected',detail:'A fresh native paper-account observation confirms a working API session. This does not mean trading is enabled.'};
    return {kind:'red',label:'IBKR · Unconfirmed',detail:'ATLAS cannot currently verify the paper API session. A broker-data timeout can cause this while Gateway is still logged in; do not assume another login is needed.'};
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
      if(g===epoch){data={published_at:d.published_at,source_at:d.source_at,runtime_heartbeat_at:d.runtime_heartbeat_at,phase:d.phase,mode:d.mode,source_valid:d.source_valid};render();}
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
