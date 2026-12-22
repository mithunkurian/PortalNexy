const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'../public');
const mock=`window.firebase={initializeApp:()=>{},auth:Object.assign(()=>({onAuthStateChanged:fn=>{window.__authListener=fn;queueMicrotask(()=>fn(window.__user));},signOut:()=>{window.__authListener(null);return Promise.resolve();}}),{GoogleAuthProvider:function(){}})};`;
async function main(){
 const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+req.url.split('?')[0]);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end();}res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(file));});
 await new Promise(r=>server.listen(8770,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||'msedge',headless:true});
  const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
  await context.route('**/firebasejs/**',r=>r.fulfill({contentType:'text/javascript',body:mock}));
  await context.addInitScript(()=>{window.__user={uid:'synthetic-owner',email:'mithunkurian@gmail.com',emailVerified:true,displayName:'Founder',getIdTokenResult:async()=>({token:'synthetic',signInProvider:'google.com'})};});
  let scenario='connected',requests=0;
  const now='2026-12-22T12:00:00Z';
  await context.route('https://firestore.googleapis.com/**',r=>{
   requests++;assert.equal(r.request().method(),'GET');
   const d={schema:1,scope:scenario==='foreign'?'OTHER':'NASDAQ_US',currency:'USD',paper_only:true,published_at:scenario==='stale'?'2020-01-01T00:00:00Z':now,source_at:now,runtime_heartbeat_at:scenario==='old_login'?'2020-01-01T00:00:00Z':now,phase:['login','old_login'].includes(scenario)?'authentication_required':'idle',mode:'paper',source_valid:!['login','old_login','timeout'].includes(scenario),session_open:false};
   if(scenario==='offline')return r.abort('failed');
   if(['session_in','session_out','session_unknown','session_expired'].includes(scenario)){
    d.source_valid=false;d.ibkr_session={paper_only:true,checked_at:now,last_verified_at:scenario==='session_expired'?'2026-12-22T11:58:29Z':now,logged_in:scenario==='session_out'?false:scenario==='session_unknown'?null:true,reason:'login_form_visible'};
   }
   return r.fulfill({contentType:'application/json',body:JSON.stringify({fields:{payload:{stringValue:JSON.stringify(d)}}})});
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.clock.setFixedTime(new Date(now));
  await page.goto((process.env.IBKR_STATUS_TEST_URL||'http://127.0.0.1:8770/index.html')+'#overview');
  const light=page.locator('#ibkr-status');await page.getByText('IBKR · Connected',{exact:true}).waitFor();
  assert.equal(await light.getAttribute('data-state'),'green'); // Closed regular session alone does not turn it red.
  await light.click();await page.getByRole('dialog',{name:'IBKR paper connection'}).waitFor();
  assert.match(await page.locator('#ibkr-status-description').innerText(),/does not mean trading is enabled/);
  await page.getByRole('button',{name:'Close',exact:true}).click();
  for(const hash of ['development-journal','development-tracker','agentic-architecture','communication-room','agent-activity-monitor','ledger','atlas-test-journal','atlas-dashboard','overview']){
   await page.evaluate(h=>location.hash='#'+h,hash);await page.waitForTimeout(60);assert.equal(await light.isVisible(),true);
  }
  async function check(next,label){scenario=next;await page.evaluate(()=>window.IbkrStatus.setUser(window.__user));await page.getByText(label,{exact:true}).waitFor();}
  await check('login','IBKR · Login needed');assert.equal(await light.getAttribute('data-state'),'red');
  await check('session_in','IBKR · Logged in');assert.equal(await light.getAttribute('data-state'),'green');
  await check('session_out','IBKR · Logged out');assert.equal(await light.getAttribute('data-state'),'red');
  for(const s of ['session_unknown','session_expired'])await check(s,'IBKR · Unconfirmed');
  for(const s of ['old_login','timeout','stale','foreign','offline'])await check(s,'IBKR · Unconfirmed');
  await check('connected','IBKR · Connected');
  await page.clock.setFixedTime(new Date('2026-12-22T12:00:16Z'));await page.waitForTimeout(1100);
  assert.equal(await light.innerText(),'IBKR · Unconfirmed');
  await page.clock.setFixedTime(new Date(now));await check('session_in','IBKR · Logged in');
  fs.mkdirSync(path.resolve(__dirname,'../.firebase/ui-qa'),{recursive:true});
  for(const width of [1440,390,320]){
   await page.setViewportSize({width,height:900});await page.waitForTimeout(250);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'header overflow at '+width);
   assert.ok(await light.isVisible());assert.equal(await light.locator('.ibkr-status-dot').evaluate(e=>getComputedStyle(e).animationName),'none');
   await page.screenshot({path:path.resolve(__dirname,`../.firebase/ui-qa/ibkr-status-${width}.png`),fullPage:true});
  }
  await light.click();await page.evaluate(()=>window.__authListener(null));
  assert.equal(await page.locator('#ibkr-status-dialog').evaluate(d=>d.open),false);
  const before=requests;await page.waitForTimeout(5500);assert.equal(requests,before);
  assert.equal(await light.getAttribute('data-state'),'checking');assert.deepEqual(errors,[]);
  console.log('Global IBKR indicator passed: all routes, fresh connected/closed market, login required, unknown timeout, stale/malformed/offline data, automatic expiry, reduced motion, phone layout, private GET-only access and logout. Synthetic auth/status fixtures.');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
