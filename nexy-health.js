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
 const colors=['#00a98b','#8863e4','#f2a832','#287cf3'];
 const icons=[
  'M12 3v18M6 21h12M3 6h18M6 6l-4 10h8L6 6m12 0-4 10h8L18 6',
  'M12 2C10 6 4 11 4 15a8 8 0 0 0 16 0c0-4-6-9-8-13ZM8 17l8-8M9 10h.2M15 16h.2',
  'M4 3v6q0 3 3 3t3-3V3M7 3v18M19 21V3q-5 3-5 11h5',
  'M12 2c1 6-7 8-7 13a7 7 0 0 0 14 0c0-4-2-6-3-7l-2 4q1-6-2-10Z'
 ];
 const shortDate=d=>new Date(d).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
 const dot=i=>`<i style="background:${colors[i]}"></i>`;
 function spark(history,k,i){
  const valid=history.filter(r=>r[k]!=null);
  if(!valid.length)return '';
  const vals=valid.map(r=>r[k]),min=Math.min(...vals),max=Math.max(...vals);
  const pts=vals.map((v,j)=>[vals.length===1?38:4+68*j/(vals.length-1),max===min?21:36-30*(v-min)/(max-min)]);
  const d=pts.map(([x,y],j)=>j?'C'+(x+pts[j-1][0])/2+' '+pts[j-1][1]+' '+(x+pts[j-1][0])/2+' '+y+' '+x+' '+y:'M'+x+' '+y).join(' ');
  return `<svg class="nh-spark" viewBox="0 0 76 48" aria-hidden="true"><defs><linearGradient id="nh-grad${i}" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path d="${d} V48 H4Z" fill="url(#nh-grad${i})"/><path d="${d}" stroke="currentColor" fill="none" stroke-width="2.4"/><circle cx="${pts.at(-1)[0]}" cy="${pts.at(-1)[1]}" r="3" fill="currentColor"/></svg>`;
 }
 function cards(row,history=[]){
  return '<div class="nh-stats">'+keys.map((k,i)=>{
   const prev=history.filter(r=>r.day<row.day&&r[k]!=null).at(-1);
   const change=prev&&row[k]!=null?Number((row[k]-prev[k]).toFixed(2)):null;
   const note=change==null?(row[k]==null?'No reading':''):`<b>${change>0?'+':''}${fmt(change,i)}</b> vs ${shortDate(prev.day)}`;
   return `<section style="--accent:${colors[i]}"><div class="nh-label"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[i]}"/></svg>${labels[i]}</div><div class="nh-value">${fmt(row[k],i).replace(' ',' <small>')}${row[k]!=null?'</small>':''}</div><small>${note}</small>${history.length>1?spark(history,k,i):''}</section>`;
  }).join('')+'</div>';
 }
 function plot(rows,indices){
  const points=indices.flatMap(i=>rows.filter(r=>r[keys[i]]!=null).map(r=>r[keys[i]]));
  if(!points.length)return '<p>No readings for this period.</p>';
  const start=Date.parse(rows[0].day),span=Date.parse(rows.at(-1).day)-start;
  const x=r=>span?54+417*(Date.parse(r.day)-start)/span:260;
  const min=Math.min(...points),max=Math.max(...points);
  const step=Math.max(indices.length===2?100:0.1,Math.ceil((max-min)*3)/10);
  const bottom=indices.length===2?0:Math.max(0,Math.floor(min/step)*step-step);
  const top=indices.length===2?Math.max(400,Math.ceil(max/400)*400):bottom+4*step;
  const y=v=>190-170*(v-bottom)/(top-bottom);
  const grid=Array.from({length:5},(_,i)=>`<path d="M50 ${190-i*42.5}H475" stroke="#e1e7ee" stroke-dasharray="3 4"/><text x="44" y="${194-i*42.5}" text-anchor="end">${Number((bottom+i*(top-bottom)/4).toFixed(2)).toLocaleString('en-GB')}</text>`).join('');
  const series=indices.map(i=>{
   const values=rows.filter(r=>r[keys[i]]!=null);
   if(!values.length)return '';
   if(rows.length===1&&indices.length===2){
    const v=values[0][keys[i]];
    return `<rect x="${i===2?190:270}" y="${y(v)}" width="60" height="${190-y(v)}" rx="5" fill="${colors[i]}"><title>${fmt(v,i)}</title></rect>`;
   }
   const path=values.map(r=>[x(r),y(r[keys[i]])]);
   const d='M'+path.join(' L');
   return `<defs><linearGradient id="nh-fill${i}" x2="0" y2="1"><stop stop-color="${colors[i]}" stop-opacity=".18"/><stop offset="1" stop-color="${colors[i]}" stop-opacity="0"/></linearGradient></defs>
    <path d="${d} V190 H${path[0][0]}Z" fill="url(#nh-fill${i})"/><path d="${d}" fill="none" stroke="${colors[i]}" stroke-width="3" stroke-linejoin="round"/>
    ${path.map(([a,b],j)=>`<circle cx="${a}" cy="${b}" r="4.5" stroke="white" stroke-width="1.5" fill="${colors[i]}"><title>${values[j].day} · ${fmt(values[j][keys[i]],i)}</title></circle>`).join('')}`;
  }).join('');
  let last=-100;
  const ticks=rows.filter((r,i)=>{if(i===rows.length-1)return true;if(x(r)-last<72||471-x(r)<72)return false;last=x(r);return true});
  return `<svg viewBox="0 0 506 224" role="img" aria-label="${indices.map(i=>labels[i]).join(' and ')} trend">${grid}${series}${ticks.map(r=>`<text x="${x(r)}" y="215" text-anchor="middle">${shortDate(r.day)}</text>`).join('')}</svg>`;
 }
 function balance(row){
  const {eaten,burned}=row;
  const diff=eaten==null||burned==null?null:burned-eaten;
  const pct=diff==null||!Math.max(eaten,burned)?0:100*Math.min(eaten,burned)/Math.max(eaten,burned);
  return `<section><div class="nh-head"><h2>Daily energy balance</h2><small>${shortDate(row.day)}</small></div>
  <div class="nh-macros"><div class="nh-ring" style="--portion:${pct}%;--part:${diff<0?colors[3]:colors[2]};--rest:${diff==null||!Math.max(eaten,burned)?'#e7edf3':diff<0?colors[2]:colors[3]}"><div><strong>${diff==null?'—':Math.abs(diff).toLocaleString('en-GB')}</strong><small>${diff==null?'Incomplete':diff===0?'Balanced':diff>0?'kcal deficit':'kcal surplus'}</small></div></div>
  <div>${[2,3].map(i=>`<div class="nh-item">${dot(i)}${labels[i]}<strong>${fmt(row[keys[i]],i)}</strong></div>`).join('')}</div></div></section>`;
 }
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
 function enter(){
  const root=document.querySelector('.nh');
  const status=root.querySelector('#nh-status');
  const preview=root.querySelector('#nh-review');
  const results=root.querySelector('#nh-results');
  let rows=[],period=7;
  function render(selected){
   const current=rows.find(r=>r.day===selected)||rows.at(-1);
   if(!current){results.innerHTML='<section><h2>No synced days yet</h2>Choose a day in the Android companion and tap Sync to portal.</section>';return}
   const recent=rows.filter(r=>r.day<=current.day&&Date.parse(current.day)-Date.parse(r.day)<7*86400000&&r.weight!=null);
   const mean=recent.length?recent.reduce((s,r)=>s+r.weight,0)/recent.length:null;
   const history=rows.filter(r=>r.day<=current.day&&Date.parse(current.day)-Date.parse(r.day)<period*86400000);
   results.innerHTML=`<div class="nh-head"><h2>Daily readings</h2><div class="nh-actions"><select aria-label="Chart period">${[7,14,30,90].map(n=>`<option value="${n}" ${period===n?'selected':''}>Last ${n} days</option>`).join('')}</select><select aria-label="Synced day">${rows.slice().reverse().map(r=>`<option ${r===current?'selected':''}>${r.day}</option>`).join('')}</select></div></div>
    ${cards(current,history)}
    <div class="nh-charts"><section><div class="nh-head"><h2>Energy · kcal</h2><div class="nh-key"><small>${dot(2)}Eaten</small><small>${dot(3)}Burned</small></div></div><div id="nh-energy">${plot(history,[2,3])}</div></section>${balance(current)}</div>
    <div class="nh-charts nh-body"><section><h2>${dot(0)}Weight · kg</h2><p>7-day average · ${fmt(mean,0)} (${recent.length} readings)</p>${plot(history,[0])}</section>
    <section><h2>${dot(1)}Body fat · %</h2><p>${history.filter(r=>r.fat!=null).length} readings in this period</p>${plot(history,[1])}</section></div>
    <section class="nh-history"><h2>Calorie history</h2><small>Daily deficit = total burned − eaten. Check food logs before using these estimates.</small>
    <table><thead><tr><th>Date</th><th>Eaten</th><th>Burned</th><th>Deficit</th></tr></thead><tbody>${rows.slice().reverse().map(r=>`<tr><td>${r.day}</td><td>${r.eaten??'—'}</td><td>${r.burned??'—'}</td><td>${r.eaten==null||r.burned==null?'—':r.burned-r.eaten}</td></tr>`).join('')}</tbody></table></section>`;
   results.querySelector('[aria-label="Chart period"]').onchange=e=>{period=Number(e.target.value);render(current.day)};
   results.querySelector('[aria-label="Synced day"]').onchange=e=>render(e.target.value);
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
