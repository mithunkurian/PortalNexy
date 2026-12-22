"use strict";
// Evidence is publisher-owned. Owner notes are a separate, versioned document.
window.AtlasTestJournal = (() => {
  const base='https://firestore.googleapis.com/v1/projects/portalnexy/databases/(default)/documents';
  const prefix='projects/portalnexy/databases/(default)/documents/atlas_test_journal_notes_v1/';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const iso=d=>d.toISOString().slice(0,10), date=s=>new Date(s+'T12:00:00Z');
  const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm'}).format(new Date());
  const shift=(s,n)=>{const d=date(s);d.setUTCDate(d.getUTCDate()+n);return iso(d);};
  const title=s=>date(s).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
  let user=null,active=false,epoch=0,timer=null,data=null,selected=today(),month=selected.slice(0,7),drafts=new Map(),notes=new Map(),saving=false;
  const states={pass:'Passed',fail:'Failed',pending:'Not confirmed',na:'Not exercised'};
  function view(){return `<div class="test-journal"><header><p class="eyebrow">ATLAS / PAPER TESTING</p><h1>Test Journal</h1><p>One day. One clear record of what worked and what needs attention.</p></header><p id="tj-status" role="status">Sign in to load recorded results.</p><div id="tj-board"></div><section id="tj-detail" aria-live="polite"></section></div>`;}
  function current(){return data?.days.find(d=>d.day===selected);}
  function setStatus(s){const el=document.getElementById('tj-status');if(el)el.textContent=s;}
  async function token(){
    if(!user||user.email!=='mithunkurian@gmail.com'||user.emailVerified!==true)throw Error('Sign in with the verified owner account.');
    const auth=await user.getIdTokenResult();if(auth.signInProvider!=='google.com')throw Error('Use Google sign-in.');return auth.token;
  }
  async function request(url,options={},signal){
    const g=epoch,bearer=await token();if(g!==epoch)throw Error('Authentication changed.');
    const response=await fetch(url,{...options,signal,credentials:'omit',cache:'no-store',headers:{'Authorization':'Bearer '+bearer,'Content-Type':'application/json'}});
    return response;
  }
  function decode(doc){
    const f=doc.fields;const value={day:f?.day?.stringValue,note:f?.note?.stringValue,revision:Number(f?.revision?.integerValue),agent_hash:f?.agent_hash?.stringValue,updateTime:doc.updateTime};
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value.day)||typeof value.note!=='string'||value.note.length>3000||!Number.isSafeInteger(value.revision)||value.revision<1||!/^\w{64}$/.test(value.agent_hash)||!value.updateTime)throw Error('The saved note could not be verified.');
    return value;
  }
  async function getNote(day,signal){
    const r=await request(base+'/atlas_test_journal_notes_v1/'+day,{},signal);
    if(r.status===404)return null;
    if(!r.ok)throw Error('The saved note could not be loaded.');
    const result=decode(await r.json());if(result.day!==day)throw Error('The saved note has the wrong date.');return result;
  }
  function rememberDraft(){const box=document.getElementById('tj-note');if(box&&box.value!==(notes.get(selected)?.note??current()?.agent_note??''))drafts.set(selected,{text:box.value,base:drafts.get(selected)?.base??notes.get(selected)});}
  function select(day){rememberDraft();selected=day;month=day.slice(0,7);render();loadNote();}
  function render(){
    const board=document.getElementById('tj-board');if(!board||!data)return;
    const byDay=new Map(data.days.map(d=>[d.day,d]));
    const start=data.planned_start, d=date(start), offset=(d.getUTCDay()+6)%7, monday=shift(start,-offset);
    const heat=Array.from({length:7},(_,row)=>`<span class="tj-weekday">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][row]}</span>`+Array.from({length:10},(_,col)=>{
      const day=shift(monday,col*7+row),entry=day>=start&&day<=today()?byDay.get(day):null;
      const status=entry?.status||'blank';return `<button class="tj-square ${status}${day===selected?' selected':''}" data-day="${day}" aria-label="${title(day)}: ${status==='blank'?'No result':status==='green'?'Passed':status==='red'?'Needs attention':'Incomplete'}" title="${title(day)} · ${status==='blank'?'No result':status}"></button>`;
    }).join('')).join('');
    const monthStart=month+'-01',days=new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate();
    const available=new Set([today().slice(0,7),...data.days.map(d=>d.day.slice(0,7)),...Array.from({length:70},(_,i)=>shift(monday,i).slice(0,7))]);
    board.innerHTML=`<section class="tj-overview"><div class="tj-caption"><p class="eyebrow">THE TEN-WEEK VIEW</p><h2>Daily results</h2><p>Green: required daily checks passed.<br>Yellow: incomplete evidence.<br>Red: a recorded check failed.</p><p class="tj-muted">Blank means no result. Colours show system testing, not profit.</p></div><div class="tj-map-wrap"><div class="tj-map"><span></span>${Array.from({length:10},(_,i)=>`<span class="tj-week">WK${i+1}</span>`).join('')}${heat}</div><p class="tj-muted">Planned from ${title(start)} · ${data.verified_start?'Verified start '+title(data.verified_start):'Operational campaign start not yet verified'}</p></div></section><section class="tj-month"><div class="tj-month-heading"><div><p class="eyebrow">MONTHLY CHECKLIST</p><h2>What worked each day</h2></div><label>Month <select id="tj-month">${[...available].sort().map(m=>`<option value="${m}"${m===month?' selected':''}>${date(m+'-01').toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'})}</option>`).join('')}</select></label></div><p class="tj-muted">✓ Passed · ● Failed · — Not exercised · · Not confirmed. Empty cells have no recorded evidence. Select any day for details.</p><div class="tj-table-scroll" tabindex="0" aria-label="Monthly checklist, scroll to see more dates"><table><thead><tr><th>Agent feature</th>${Array.from({length:days},(_,i)=>`<th class="${monthStart.slice(0,8)+(i+1+'').padStart(2,'0')===selected?'tj-day-selected':''}"><button data-day="${month}-${String(i+1).padStart(2,'0')}">${i+1}</button></th>`).join('')}</tr></thead><tbody>${data.features.map(f=>`<tr><th scope="row">${esc(f.label)}</th>${Array.from({length:days},(_,i)=>{
      const day=month+'-'+String(i+1).padStart(2,'0'),cell=day<=today()?byDay.get(day)?.cells[f.id]:null;
      return `<td class="${day===selected?'tj-day-selected':''}"><button data-day="${day}" class="tj-cell ${cell?.status||''}" aria-label="${esc(f.label)}, ${title(day)}: ${states[cell?.status]||'Not recorded'}">${({pass:'✓',fail:'●',pending:'·',na:'—'}[cell?.status])||''}</button></td>`;
    }).join('')}</tr>`).join('')}</tbody></table></div></section>`;
    board.querySelectorAll('[data-day]').forEach(b=>b.onclick=()=>select(b.dataset.day));
    document.getElementById('tj-month').onchange=e=>{rememberDraft();month=e.target.value;selected=month+'-01';render();loadNote();};
    renderDetail();
  }
  function renderDetail(){
    const el=document.getElementById('tj-detail');if(!el||!data)return;
    const entry=current(),note=notes.get(selected),draft=drafts.get(selected);
    const editable=selected<=today()&&Boolean(entry);
    el.innerHTML=`<div class="tj-detail-heading"><div><p class="eyebrow">DAILY RECORD</p><h2>${title(selected)}</h2></div><span class="tj-day-state ${entry?.status||''}">${entry?{green:'Checks passed',yellow:'Incomplete',red:'Needs attention'}[entry.status]:'No result recorded'}</span></div><p class="tj-agent-note">${esc(entry?.agent_note||'There are no recorded test results for this date. Future days and missing evidence are left blank.')}</p>${entry?`<details class="tj-evidence"><summary>See the recorded checks and times</summary><ul>${data.features.filter(f=>entry.cells[f.id]).map(f=>{
      const c=entry.cells[f.id];return `<li><strong>${esc(f.label)} · ${states[c.status]}</strong><p>${esc(c.detail)}</p><small>${esc(new Date(c.at).toLocaleString('en-GB',{timeZone:'Europe/Stockholm'}))} Stockholm${c.failure?` · Earlier failure: ${esc(c.failure.detail)} (${esc(new Date(c.failure.at).toLocaleString('en-GB',{timeZone:'Europe/Stockholm'}))})`:''}</small></li>`;
    }).join('')}</ul></details>`:''}<div class="tj-editor"><label for="tj-note">${note?'Your edited daily note':'Daily note — edit or add your own words'}</label><p class="tj-muted">The agent’s original summary stays above. Your saved version changes the note only, never the test results.</p><textarea id="tj-note" maxlength="3000" rows="4"${editable?'':' disabled'}></textarea><div class="tj-save-row"><button id="tj-save" type="button"${editable&&!saving&&notes.has(selected)?'':' disabled'}>Save daily note</button><button id="tj-reload" type="button"${editable?'':' disabled'}>Reload saved note</button><span id="tj-note-status" role="status">${editable?'Loading saved note…':'No note to edit for this day yet.'}</span></div></div>`;
    const box=document.getElementById('tj-note');box.value=draft?.text??note?.note??entry?.agent_note??'';box.disabled=!editable||saving;
    box.oninput=()=>{drafts.set(selected,{text:box.value,base:draft?.base??notes.get(selected)});document.getElementById('tj-note-status').textContent='Unsaved changes';};
    document.getElementById('tj-save').onclick=save;
    document.getElementById('tj-reload').onclick=()=>{if(drafts.has(selected)&&!confirm('Discard your unsaved changes and reload the saved note?'))return;drafts.delete(selected);notes.delete(selected);renderDetail();loadNote();};
    if(editable&&notes.has(selected))document.getElementById('tj-note-status').textContent=draft?'Unsaved changes':note?'Saved · '+new Date(note.updateTime).toLocaleString('en-GB',{timeZone:'Europe/Stockholm'})+' Stockholm':'Agent draft · not yet edited';
  }
  async function loadNote(){
    if(!active||!user||!current())return;const day=selected,g=epoch;
    if(notes.has(day)){renderDetail();return;}
    try{const note=await getNote(day,AbortSignal.timeout(12000));if(g!==epoch||!active)return;notes.set(day,note);if(day===selected)renderDetail();}
    catch(e){if(g===epoch&&active&&day===selected){const s=document.getElementById('tj-note-status');if(s)s.textContent='Saved note unavailable. Your draft is kept; reload before saving.';}}
  }
  async function save(){
    if(saving||!current()||!notes.has(selected))return;
    rememberDraft();const day=selected,g=epoch,draft=drafts.get(day)||{text:document.getElementById('tj-note').value,base:notes.get(day)},previous=draft.base,revision=(previous?.revision||0)+1;
    const text=draft.text;const fields={day:{stringValue:day},note:{stringValue:text},revision:{integerValue:String(revision)},agent_hash:{stringValue:current().agent_note_hash}};
    const latest=prefix+day,history=latest+'/edits/r'+revision;
    const body={writes:[{update:{name:latest,fields},currentDocument:previous?{updateTime:previous.updateTime}:{exists:false}},{update:{name:history,fields},currentDocument:{exists:false}}]};
    saving=true;document.getElementById('tj-save').disabled=true;document.getElementById('tj-note').disabled=true;document.getElementById('tj-note-status').textContent='Saving…';
    let message='Save could not be confirmed. Your draft is kept. Reload the saved note before trying again.';
    try{
      const r=await request(base+':commit',{method:'POST',body:JSON.stringify(body)},AbortSignal.timeout(15000));
      if(r.status===409||r.status===412){message='A newer edit exists. Your draft is kept. Copy it, then reload the saved note.';throw Error('conflict');}
      if(!r.ok)throw Error('save');
      const saved=await getNote(day,AbortSignal.timeout(12000));
      if(g!==epoch||!active)return;
      if(saved?.note===text&&saved.revision===revision){notes.set(day,saved);drafts.delete(day);message='Saved.';}else throw Error('unconfirmed');
    }catch(e){
      // A transport timeout may occur after a committed write. Read back, never blindly retry.
      if(g===epoch&&active){try{const saved=await getNote(day,AbortSignal.timeout(12000));if(saved?.note===text&&saved.revision===revision){notes.set(day,saved);drafts.delete(day);message='Saved.';}}catch{}}
    }finally{
      saving=false;if(g===epoch&&active&&day===selected){renderDetail();document.getElementById('tj-note-status').textContent=message;}
    }
  }
  function valid(d){
    return d?.schema===1&&d.scope==='NASDAQ_US'&&d.paper_only===true&&/^\d{4}-\d{2}-\d{2}$/.test(d.planned_start)&&Array.isArray(d.features)&&d.features.length<=30&&d.features.every(f=>/^[a-z_]+$/.test(f.id)&&typeof f.label==='string')&&Array.isArray(d.days)&&d.days.length<=100&&d.days.every(day=>/^\d{4}-\d{2}-\d{2}$/.test(day.day)&&['green','yellow','red'].includes(day.status)&&typeof day.agent_note==='string'&&/^[a-f0-9]{64}$/.test(day.agent_note_hash)&&day.cells&&Object.values(day.cells).every(c=>states[c.status]&&typeof c.detail==='string'&&Number.isFinite(Date.parse(c.at))));
  }
  async function refresh(){
    if(!active||!user)return;const g=epoch;
    try{
      const r=await request(base+'/atlas_test_journal_v1/current',{},AbortSignal.timeout(12000));if(!r.ok)throw Error('unavailable');
      const doc=await r.json(),next=JSON.parse(doc.fields?.payload?.stringValue);if(!valid(next))throw Error('invalid');
      if(g!==epoch||!active)return;
      rememberDraft();data=next;render();loadNote();const stale=Date.now()-Date.parse(data.published_at)>180000;
      setStatus((stale?'Updates are delayed. Showing saved evidence. ':'')+'Last journal update: '+new Date(data.published_at).toLocaleString('en-GB',{timeZone:'Europe/Stockholm'})+' Stockholm. Historical results do not confirm today’s broker connection.');
    }catch{if(g===epoch&&active)setStatus(data?'Updates unavailable. Showing the last loaded evidence; saved results may be incomplete.':'Recorded results are not available yet. No passes are assumed.');}
  }
  function leave(){rememberDraft();active=false;epoch++;clearInterval(timer);timer=null;}
  function enter(){active=true;refresh();timer=setInterval(refresh,30000);}
  function setUser(next){
    if(next&&user&&next.uid===user.uid&&next.email===user.email&&next.emailVerified===true){user=next;if(active)refresh();return;}
    epoch++;user=next;data=null;notes.clear();drafts.clear();saving=false;
    const board=document.getElementById('tj-board'),detail=document.getElementById('tj-detail');if(board)board.replaceChildren();if(detail)detail.replaceChildren();
    if(active&&user)refresh();else setStatus('Sign in to view the private test journal.');
  }
  return {view,enter,leave,setUser};
})();
