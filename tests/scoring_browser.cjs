const {chromium}=require('playwright');
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../public');
const mock=`window.firebase={initializeApp:()=>{},auth:Object.assign(()=>({onAuthStateChanged:fn=>{window.__authListener=fn;queueMicrotask(()=>fn(window.__user));},signOut:()=>Promise.resolve()}),{GoogleAuthProvider:function(){}})};`;
async function main(){
 const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+req.url.split('?')[0]);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end();}res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(file));});
 await new Promise(r=>server.listen(8768,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({channel:'msedge',headless:true});const context=await browser.newContext({reducedMotion:'reduce'});
  await context.route('**/firebasejs/**',r=>r.fulfill({contentType:'text/javascript',body:mock}));
  await context.addInitScript(()=>{window.__user={uid:'synthetic',email:'mithunkurian@gmail.com',emailVerified:true,getIdTokenResult:async()=>({token:'synthetic',signInProvider:'google.com'})};});
  const at=new Date().toISOString();const row={symbol:'AAPL',complete:true,score:82,original_score:79,observed_at:at,note:'Synthetic observation fixture',missing:[],components:[{label:'Trend',weight:10,grade:4,points:8,value:.48}]};
  const d={schema:1,scope:'NASDAQ_US',currency:'USD',paper_only:true,published_at:at,source_at:at,source_valid:true,phase:'idle',mode:'paper',money:{native_usd_cash:'21000',native_usd_settled:'19000'},limits:{capital_limit:'20000',configured_limits:{}},schedule:{enabled:false},history:{intents:[],fills:[],performance:{closed_trades:0,verified:true}},daily:{stages:[],loop_id:'L2'},position_health:{active_intents:0,loop_id:'H3'},scorecards:[{day:'2026-12-22',slot:'10:30',loop_id:'L2',scope:'NASDAQ scanner subset; full SPY coverage not enabled',rows:[row,{...row,symbol:'MSFT',complete:false,score:null,original_score:null,missing:['Relative volume']}]}],day_summary:{day:'2026-12-22',final:false,capital_entered_usd:'1000',realized_net_usd:null,closed_strategy_trades:0,open_commitments:1,pending_holds:0,note:'Synthetic report'}};
  d.screening_universe={scope:'SPY_NASDAQ',verified:true,members:160,holdings_as_of:'2026-12-30'};
  await context.route('https://firestore.googleapis.com/**',r=>{assert.equal(r.request().method(),'GET');return r.fulfill({contentType:'application/json',body:JSON.stringify({fields:{payload:{stringValue:JSON.stringify(d)}}})});});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8768/index.html#atlas-dashboard');
  try {await page.getByRole('heading',{name:'Screening scores — observation only'}).waitFor({timeout:8000});}
  catch(error){console.error('Synthetic UI errors:',errors);console.error((await page.locator('body').innerText()).slice(-1800));throw error;}
  assert.equal(await page.locator('.atlas-more-details').evaluate(e=>e.open),false);
  assert.ok(await page.getByText(/NASDAQ-listed SPY stocks.*160 members/).isVisible());
  assert.ok(await page.getByText('82/100',{exact:true}).isVisible());assert.ok(await page.getByText('Not scored',{exact:true}).first().isVisible());
  await page.locator('[data-detail="scores"]').click();await page.getByRole('heading',{name:'Experimental score evidence'}).waitFor();
  assert.ok(await page.getByText('Trend',{exact:true}).first().isVisible());await page.keyboard.press('Escape');
  fs.mkdirSync(path.resolve(__dirname,'../.firebase/ui-qa'),{recursive:true});
  for(const width of [1440,390]){
   await page.setViewportSize({width,height:1000});await page.evaluate(()=>toggleSidebar(false));await page.waitForTimeout(300);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert.ok(await page.locator('.atlas-score-panel').evaluate(e=>e.getBoundingClientRect().right<=innerWidth));
   assert.ok(await page.locator('.atlas-plain-status').evaluate(e=>e.getBoundingClientRect().right<=innerWidth));
   await page.screenshot({path:path.resolve(__dirname,'../.firebase/ui-qa/scoring-'+width+'.png'),fullPage:true});
  }
  await page.locator('.atlas-more-details>summary').click();assert.ok(await page.getByText(/PROVISIONAL DAILY SUMMARY/).isVisible());
  assert.deepEqual(errors,[]);console.log('Scoring browser QA passed: visible shortlist, modal, incomplete evidence, provisional summary, phone/desktop and GET-only access.');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
}
main().catch(e=>{console.error(e);process.exit(1);});
