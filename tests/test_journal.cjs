const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'../public');
const mock=`window.firebase={initializeApp:()=>{},auth:Object.assign(()=>({onAuthStateChanged:fn=>{window.__authListener=fn;queueMicrotask(()=>fn(window.__user));},signOut:()=>{window.__authListener(null);return Promise.resolve();}}),{GoogleAuthProvider:function(){}})};`;
async function main(){
 const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+req.url.split('?')[0]);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end();}res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(file));});
 await new Promise(r=>server.listen(8769,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||'msedge',headless:true});
  const context=await browser.newContext({viewport:{width:1440,height:1100},reducedMotion:'reduce'});
  await context.route('**/firebasejs/**',r=>r.fulfill({contentType:'text/javascript',body:mock}));
  await context.addInitScript(()=>{window.__user={uid:'synthetic-owner',email:'mithunkurian@gmail.com',emailVerified:true,displayName:'Founder',getIdTokenResult:async()=>({token:'synthetic',signInProvider:'google.com'})};});
  let doc=null,commits=0,conflict=false,unavailable=false,ambiguous=false;const history=[];
  const evidence={schema:1,scope:'NASDAQ_US',paper_only:true,published_at:'2026-12-22T11:00:00Z',planned_start:'2026-12-22',verified_start:null,features:[{id:'gateway',label:'Gateway connection'},{id:'data',label:'Fresh market data'}],days:[{day:'2026-12-22',status:'red',agent_note:'ATLAS could not confirm usable broker data. No stock scan was recorded.',agent_note_hash:'a'.repeat(64),cells:{data:{status:'fail',detail:'Fresh broker data could not be verified.',at:'2026-12-22T11:00:00Z'}}}]};
  await context.route('https://firestore.googleapis.com/**',async r=>{
   const url=r.request().url();assert.equal(r.request().headers().authorization,'Bearer synthetic');
   if(url.endsWith(':commit')){
    commits++;const b=r.request().postDataJSON();assert.equal(b.writes.length,2);const [latest,revision]=b.writes;
    assert.ok(latest.update.name.endsWith('atlas_test_journal_notes_v1/2026-12-22'));assert.equal(revision.currentDocument.exists,false);
    assert.ok(revision.update.name.endsWith('/edits/r'+latest.update.fields.revision.integerValue));
    if(conflict)return r.fulfill({status:409,body:'{}'});
    if(unavailable)return r.fulfill({status:503,body:'{}'});
    if(doc)assert.equal(latest.currentDocument.updateTime,doc.updateTime);else assert.equal(latest.currentDocument.exists,false);
    doc={fields:latest.update.fields,updateTime:'2026-12-22T11:00:'+String(commits).padStart(2,'0')+'Z'};history.push(revision);
    if(ambiguous)return r.abort('failed');
    return r.fulfill({contentType:'application/json',body:'{}'});
   }
   assert.equal(r.request().method(),'GET');
   if(url.includes('atlas_test_journal_v1'))return r.fulfill({contentType:'application/json',body:JSON.stringify({fields:{payload:{stringValue:JSON.stringify(evidence)}}})});
   return r.fulfill({status:doc?200:404,contentType:'application/json',body:JSON.stringify(doc||{})});
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.clock.setFixedTime(new Date('2026-12-22T11:01:00Z'));
  await page.goto((process.env.ATLAS_JOURNAL_TEST_URL||'http://127.0.0.1:8769/index.html')+'#atlas-test-journal');
  await page.getByText('Agent draft · not yet edited',{exact:true}).waitFor();
  assert.equal(await page.locator('.tj-square').count(),70);
  assert.equal(await page.locator('.tj-square.red').count(),1);
  assert.equal(await page.locator('.tj-square.green').count(),0);
  assert.equal(await page.locator('.tj-table-scroll thead th').count(),32);
  await page.locator('#tj-note').fill('I approved the phone notification. <img src=x onerror=alert(1)>');
  await page.getByRole('button',{name:'Save daily note',exact:true}).click();
  await page.getByText('Saved.',{exact:true}).waitFor();assert.equal(history.length,1);
  assert.equal(await page.locator('#tj-detail img').count(),0);
  assert.match(await page.locator('.tj-agent-note').innerText(),/could not confirm/);
  await page.locator('.tj-square[data-day="2026-12-23"]').click();
  assert.equal(await page.locator('#tj-save').isDisabled(),true);
  await page.locator('.tj-square[data-day="2026-12-22"]').click();
  assert.match(await page.locator('#tj-note').inputValue(),/approved/);
  conflict=true;await page.locator('#tj-note').fill('Keep this draft after conflict.');await page.locator('#tj-save').click();
  await page.getByText(/A newer edit exists/).waitFor();assert.equal(await page.locator('#tj-note').inputValue(),'Keep this draft after conflict.');assert.equal(history.length,1);
  conflict=false;unavailable=true;await page.locator('#tj-save').click();await page.getByText(/Save could not be confirmed/).waitFor();assert.equal(history.length,1);
  unavailable=false;ambiguous=true;await page.locator('#tj-save').click();await page.getByText('Saved.',{exact:true}).waitFor();assert.equal(history.length,2);
  await page.locator('#tj-note').fill('A draft that survives a refresh.');await page.clock.runFor(31000);
  assert.equal(await page.locator('#tj-note').inputValue(),'A draft that survives a refresh.');
  fs.mkdirSync(path.resolve(__dirname,'../.firebase/ui-qa'),{recursive:true});
  await page.screenshot({path:path.resolve(__dirname,'../.firebase/ui-qa/test-journal-desktop.png'),fullPage:true});
  for(const width of [390,320]){
   await page.setViewportSize({width,height:844});await page.waitForTimeout(300);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'page overflow at '+width);
   assert.ok(await page.locator('#sidebar').evaluate(e=>e.getBoundingClientRect().right<=0),'closed phone sidebar must be offscreen');
   assert.ok(await page.locator('.tj-table-scroll').evaluate(e=>e.scrollWidth>e.clientWidth));
   await page.screenshot({path:path.resolve(__dirname,`../.firebase/ui-qa/test-journal-${width}.png`),fullPage:true});
  }
  await page.evaluate(()=>window.__authListener(null));assert.equal(await page.locator('#tj-board').innerText(),'');assert.equal(await page.locator('#tj-detail').innerText(),'');
  assert.deepEqual(errors,[]);console.log('Test journal desktop/phone, actual-only empty states, versioned saves, conflict/error/ambiguous delivery, draft refresh, escaping and sign-out passed (synthetic auth/data).');
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
