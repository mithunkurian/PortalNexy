'use strict';
window.NexyHealth = (() => {
  const colors = ['#00a98b','#287cf3','#ef6579','#8863e4','#f2a832'];
  const icons = [
    'M12 3v18M5 21h14M3 6h18M6 6l-4 10h8L6 6m12 0-4 10h8L18 6',
    'M6 3q-4 2-2 10h6Q11 2 6 3M5 16v3h4v-3zM17 7q-4 0-3 10h6Q22 7 17 7M15 20v2h4v-2z',
    'M2 10C0 3 8 1 12 7c5-7 14-2 9 6l-9 9-9-9M3 12h5l2-4 4 8 2-4h5',
    'M21 13A9 9 0 1 1 11 3a8 8 0 0 0 10 10Z'
  ];
  function icon(i){
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${colors[i]}" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="${icons[i]}"/></svg>`;
  }
  function line(values,width,height){
    const points=values.map((v,i)=>[i*width/(values.length-1),height*(1-v)]);
    return points.slice(1).reduce((path,[x,y],i)=>{
      const [prevX,prevY]=points[i];
      const mid=(prevX+x)/2;
      return path+' C'+mid+' '+prevY+' '+mid+' '+y+' '+x+' '+y;
    },'M'+points[0].join(' '));
  }
  function stat(label,value,unit,delta,values,i){
    const d=line(values,76,38);
    return `<section><div class="nh-label">${icon(i)} ${label}</div>
      <div class="nh-value">${value} <small>${unit}</small></div>
      <small><b>${delta}</b> vs yesterday</small>
      <svg class="nh-spark" viewBox="0 0 76 46" aria-hidden="true">
      <defs><linearGradient id="spark${i}" x2="0" y2="1"><stop stop-color="${colors[i]}" stop-opacity=".2"/><stop offset="1" stop-color="${colors[i]}" stop-opacity="0"/></linearGradient></defs>
      <path d="${d} V46 H0Z" fill="url(#spark${i})"/><path d="${d}" stroke="${colors[i]}" stroke-width="2.3" fill="none"/></svg></section>`;
  }
  function chart(days){
    const intake=[1900,2100,1800,2020,1950,2140,1900,2020,2180,2010,1840,2120,2000,1910,2050,1870,2010,2200,2080,1960,2150,2040,1920,2210,2070,1750,2020,1840,2100,2100].slice(-days);
    const burn=intake.map((v,i)=>v+[440,450,400,530,590,570,630][(i+35-days)%7]);
    const labels=[1600,2000,2400,2800];
    const y=v=>195-(v-1600)*.15;
    const x=i=>52+i*472/(days-1);
    const series=[intake,burn].map((values,i)=>{
      const d=line(values.map(v=>(v-1600)/1200),472,180);
      return `<g transform="translate(52 15)"><defs><linearGradient id="energy${i}" x2="0" y2="1"><stop stop-color="${colors[i]}" stop-opacity=".14"/><stop offset="1" stop-color="${colors[i]}" stop-opacity="0"/></linearGradient></defs>
        <path d="${d} V180 H0Z" fill="url(#energy${i})"/><path d="${d}" fill="none" stroke="${colors[i]}" stroke-width="2.8"/></g>`+
        values.map((v,j)=>`<circle cx="${x(j)}" cy="${y(v)}" r="${days===7?4:2.5}" stroke="white" fill="${colors[i]}"><title>Dec ${31-days+j} · ${v} kcal</title></circle>`).join('');
    }).join('');
    return `<svg viewBox="0 0 550 228" role="img" aria-label="Sample daily energy intake and expenditure for ${days} days">${labels.map(v=>`<text x="0" y="${y(v)+4}">${v.toLocaleString('en-US')}</text><path d="M47 ${y(v)}H530" stroke="#dfe6ee" stroke-dasharray="3 4"/>`).join('')}${series}
      ${intake.map((v,i)=>i%Math.ceil(days/7)===0||i===days-1?`<text x="${x(i)}" y="221" text-anchor="middle">${31-days+i} Dec</text>`:'').join('')}</svg>`;
  }
  function view(){
    return `<div class="nh"><div class="nh-head"><div><h1>Health overview</h1><small>Wednesday, 30 December 2026</small></div>
    <div class="nh-actions"><small>🟠 Sample data</small><a href="http://localhost:4781/" target="_blank" rel="noopener noreferrer">Open personal dashboard ↗</a></div></div>
    <div class="nh-stats">
    ${stat('Body weight','88.4','kg','−0.2 kg',[.9,.75,.83,.44,.57,.22,.07],0)}
    ${stat('Steps','8,426','steps','+1,220',[.08,.64,.34,.91,.49,.43,.69],1)}
    ${stat('Resting heart rate','62','bpm','−2 bpm',[.3,.86,.06,.7,.36,.91,.53],2)}
    ${stat('Sleep duration','7h 24m','','+18 min',[.05,.8,.2,.9,.42,.49,.71],3)}
    </div>
    <div class="nh-charts"><section><div class="nh-head"><h2>Energy balance (kcal)</h2><select aria-label="Energy balance period"><option value="7">Last 7 days</option><option value="14">Last 14 days</option><option value="30">Last 30 days</option></select></div>
    <div class="nh-key"><small><i></i>Consumed</small><small><i style="background:#287cf3"></i>Burned</small></div>
    <div id="nh-energy">${chart(7)}</div></section>
    <section><div class="nh-head"><h2>Macronutrients</h2><small>30 Dec</small></div>
    <div class="nh-macros"><div class="nh-ring"><div><strong>2,100</strong><small>kcal</small></div></div><div>
    ${['Carbs','Protein','Fat'].map((name,i)=>`<div class="nh-item"><div class="nh-head"><span><i style="background:${colors[[0,1,4][i]]}"></i>${name}</span><strong>${[45,28,27][i]}%</strong></div><small>${[235,146,64][i]} g</small></div>`).join('')}</div></div></section></div>
    <div class="nh-bottom"><section><h2>Daily goals</h2>${[['Steps','8,426 / 10,000',84,1],['Active time','52 / 60 min',87,0],['Protein','146 / 160 g',91,4]].map(([label,val,n,i])=>`<div class="nh-head">${label}<small>${val}</small></div><div class="nh-track"><div style="width:${n}%;background:${colors[i]}"></div></div>`).join('')}</section>
    <section><div class="nh-head"><h2>Sleep stages</h2><small>Last night</small></div><div class="nh-value">7h 24m</div>
    <div class="nh-sleep"></div>${['Deep · 1h 24m','Light · 4h','REM · 2h','Awake · 18m'].map((v,i)=>`<small><i style="background:${colors[[3,1,0,4][i]]}"></i>${v}</small>`).join(' ')}</section>
    <section><h2>Recent workouts</h2>${['Strength training','Outdoor walk','Cycling'].map((v,i)=>`<div class="nh-item nh-head"><div>${v}<small>${30-i} Dec</small></div><strong>${[35,42,25][i]} min</strong></div>`).join('')}</section></div></div>`;
  }
  function enter(){
    const select=document.querySelector('.nh select');
    select.onchange=()=>document.querySelector('#nh-energy').innerHTML=chart(Number(select.value));
  }
  return {view,enter};
})();
