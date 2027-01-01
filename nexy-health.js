'use strict';
window.NexyHealth=(()=>{
 const base='https://firestore.googleapis.com/v1/projects/portalnexy/databases/(default)/documents/nexy_health_days';
 const keys=['weight','fat','eaten','burned'];
 const units=['kg','%','kcal','kcal'];
 const labels=['Weight','Body fat','Calories eaten','Total burned'];
 const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm'}).format(new Date());
 function parse(raw){
  const [day,...values]=raw.split(',');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day||day>today()||values.length!==4)throw Error('Invalid date');
  const row={day};
  values.forEach((v,i)=>{
   if(v==='')return;
   if(!/^\d+(\.\d+)?$/.test(v)||Number(v)>[1000,100,100000,100000][i]||(!i&&!Number(v)))throw Error('Invalid reading');
   row[keys[i]]=Number(v);
  });
  if(Object.keys(row).length===1)throw Error('Missing readings');
  return row;
 }
 let pending=null,invalid=false;
 function capture(){
  if(!location.hash.startsWith('#health-import='))return;
  pending=null;invalid=false;
  const raw=location.hash.slice(15);
  history.replaceState(null,'','/#health');
  try{pending=parse(raw)}catch{invalid=true}
 }
 capture();
 window.addEventListener('hashchange',capture);
 const fmt=(v,i)=>v==null?'—':v.toLocaleString('en-GB',{maximumFractionDigits:2})+' '+units[i];
 const cards=row=>'<div class="nh-stats">'+keys.map((k,i)=>`<section><div class="nh-label">${labels[i]}</div><div class="nh-value">${fmt(row[k],i)}</div></section>`).join('')+'</div>';
 function view(){
  return `<div class="nh"><div class="nh-head"><div><h1>Nexy Health</h1><small>Samsung Health · Stockholm time</small></div><button id="nh-refresh">Refresh</button></div>
   <div id="nh-review"></div><p role="status" id="nh-status">Loading private records…</p>
   <div id="nh-results"></div></div>`;
 }
 async function request(url,method='GET',body){
  const owner=firebase.auth().currentUser;
  if(!owner)throw Error('Sign in required');
  const token=await owner.getIdToken();
  const response=await fetch(url,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},cache:'no-store',body:body?JSON.stringify(body):undefined});
  if(!response.ok||firebase.auth().currentUser!==owner)throw Error('Request failed');
  return response.json();
 }
 function trend(rows,k){
  const available=rows.filter(r=>r[k]!=null);
  if(available.length<2)return '<small>Sync two or more measurement dates to see a trend.</small>';
  const dates=available.map(r=>Date.parse(r.day));
  const values=available.map(r=>r[k]);
  const low=Math.min(...values),high=Math.max(...values);
  const points=values.map((v,i)=>[12+376*(dates[i]-dates[0])/(dates.at(-1)-dates[0]),high===low?56:98-84*(v-low)/(high-low)]);
  return `<svg viewBox="0 0 400 125" role="img" aria-label="${labels[keys.indexOf(k)]} trend"><polyline points="${points.join(' ')}" fill="none" stroke="#009c81" stroke-width="3"/>${points.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="4" fill="#087d70"><title>${available[i].day} · ${values[i]}</title></circle>`).join('')}<text x="0" y="122">${available[0].day}</text><text x="400" y="122" text-anchor="end">${available.at(-1).day}</text></svg>`;
 }
 function enter(){
  const root=document.querySelector('.nh');
  const status=root.querySelector('#nh-status');
  const preview=root.querySelector('#nh-review');
  const results=root.querySelector('#nh-results');
  let rows=[];
  function render(selected){
   const current=rows.find(r=>r.day===selected)||rows.at(-1);
   if(!current){results.innerHTML='<section><h2>No synced days yet</h2>Choose a day in the Android companion and tap Sync to portal.</section>';return}
   const recent=rows.filter(r=>r.day<=current.day&&Date.parse(current.day)-Date.parse(r.day)<7*86400000&&r.weight!=null);
   const mean=recent.length?recent.reduce((s,r)=>s+r.weight,0)/recent.length:null;
   results.innerHTML=`<div class="nh-head"><h2>Daily readings</h2><select aria-label="Synced day">${rows.slice().reverse().map(r=>`<option ${r===current?'selected':''}>${r.day}</option>`).join('')}</select></div>
    ${cards(current)}<div class="nh-charts"><section><h2>Weight · kg</h2><p>7-day average · ${fmt(mean,0)} (${recent.length} readings)</p>${trend(rows,'weight')}</section>
    <section><h2>Body fat · %</h2><p>Latest synced measurements</p>${trend(rows,'fat')}</section></div>
    <section class="nh-history"><h2>Calorie history</h2><small>Daily deficit = total burned − eaten. Check food logs before using these estimates.</small>
    <table><thead><tr><th>Date</th><th>Eaten</th><th>Burned</th><th>Deficit</th></tr></thead><tbody>${rows.slice().reverse().map(r=>`<tr><td>${r.day}</td><td>${r.eaten??'—'}</td><td>${r.burned??'—'}</td><td>${r.eaten==null||r.burned==null?'—':r.burned-r.eaten}</td></tr>`).join('')}</tbody></table></section>`;
   results.querySelector('select').onchange=e=>render(e.target.value);
  }
  async function load(selected){
   try{
    const response=await request(base+'?pageSize=90&orderBy=day%20desc');
    if(!root.isConnected)return;
    rows=(response.documents||[]).map(doc=>{
     const fields=doc.fields;
     return parse([fields.day.stringValue,...keys.map(k=>fields[k]?.doubleValue??fields[k]?.integerValue??'')].join(','));
    }).reverse();
    status.textContent='Last 90 synced dates · '+new Date().toLocaleTimeString();
    render(selected);
   }catch{status.textContent='Unable to load records. Check your connection and sign-in, then refresh.'}
  }
  if(invalid)preview.textContent='Invalid readings. Reopen Sync to portal on your phone.';
  if(pending){
   const draft=pending;
   preview.innerHTML=`<section><h2>Review ${draft.day}</h2>${cards(draft)}<p>Save available readings to your private portal. Existing values for the same date will be updated. Missing readings leave prior values intact.</p><button id="nh-save">Save to portal</button> <button id="nh-dismiss">Cancel</button><p role="status"></p></section>`;
   preview.querySelector('#nh-dismiss').onclick=()=>{pending=null;preview.replaceChildren()};
   preview.querySelector('#nh-save').onclick=async()=>{
    preview.querySelectorAll('button').forEach(b=>b.disabled=true);
    const fields={day:{stringValue:draft.day}};
    for(const k of keys)if(draft[k]!=null)fields[k]={doubleValue:draft[k]};
    const mask=Object.keys(fields).map(k=>'updateMask.fieldPaths='+k).join('&');
    try{
     await request(base+'/'+draft.day+'?'+mask,'PATCH',{fields});
     pending=null;
     preview.textContent='Saved to Nexy Health · '+draft.day;
     await load(draft.day);
    }catch{
     preview.querySelector('p[role=status]').textContent='Save unconfirmed. Check your connection and retry.';
     preview.querySelectorAll('button').forEach(b=>b.disabled=false);
    }
   };
  }
  root.querySelector('#nh-refresh').onclick=()=>load();
  load();
 }
 return {view,enter};
})();
