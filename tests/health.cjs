const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const http=require('node:http')
const fs=require('node:fs')
const server=http.createServer((req,res)=>{
 const name=req.url.split('?')[0].slice(1)||'index.html'
 if(!/^[a-z0-9.-]+$/.test(name)||!fs.existsSync('public/'+name))return res.writeHead(404).end()
 res.setHeader('content-type',name.endsWith('.js')?'application/javascript':name.endsWith('.css')?'text/css':'text/html')
 res.end(fs.readFileSync('public/'+name))
})
;(async()=>{
 const b=await chromium.launch({channel:'msedge'})
 try{
 await new Promise(resolve=>server.listen(8778,'127.0.0.1',resolve))
 const p=await b.newPage({viewport:{width:375,height:820}})
 p.setDefaultTimeout(4500)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/firebasejs/**',r=>r.fulfill({contentType:'text/javascript',body:`window.firebase={initializeApp:()=>{},auth:Object.assign(()=>({currentUser:window.__user,onAuthStateChanged:f=>queueMicrotask(()=>f(window.__user)),signOut:async()=>{}}),{GoogleAuthProvider:function(){}})}`}))
 await p.addInitScript(()=>{window.__user={uid:'offline',email:'mithunkurian@gmail.com',getIdToken:async()=>'test',displayName:'Founder'}})
 let fields={},writes=0
 await p.route('https://firestore.googleapis.com/**',r=>{
  const req=r.request()
  if(!req.url().includes('nexy_health_days'))return r.abort()
  if(req.method()==='PATCH'){
   Object.assign(fields,req.postDataJSON().fields)
   writes++
   return r.fulfill({json:{fields}})
  }
  return r.fulfill({json:{documents:fields.day?[{fields}]:[]}})
 })
 for(const data of ['2026-12-30,85,20,1800,2300','2026-12-30,,,1900,']){
  await p.goto('http://127.0.0.1:8778/#health-import='+data)
  await p.waitForSelector('#nh-save')
  assert.equal(new URL(p.url()).hash,'#health')
  await p.click('#nh-save')
  await p.waitForSelector('#nh-results .nh-stats')
  assert.equal(await p.locator('#nh-energy rect').count(),2)
  assert.equal(await p.locator('.nh-ring strong').innerText(),writes===1?'500':'400')
  await p.reload()
  await p.waitForSelector('#nh-results .nh-stats')
  assert.equal(await p.evaluate(()=>document.body.scrollWidth),375)
 }
 assert.equal(fields.weight.doubleValue,85)
 assert.equal(fields.eaten.doubleValue,1900)
 assert.equal(writes,2)
 await p.route('https://firestore.googleapis.com/**',r=>r.fulfill({json:{documents:Array.from({length:14},(_,i)=>({fields:{day:{stringValue:'2026-12-'+(30-i)},weight:{doubleValue:85+i*.1+Math.sin(i)*.15},fat:{doubleValue:20+i*.1+Math.cos(i)*.25},eaten:{doubleValue:1900+Math.round(Math.cos(i)*180)},burned:{doubleValue:2300+Math.round(Math.sin(i)*140)}}}))}}))
 await p.click('#nh-refresh')
 await p.waitForSelector('.nh-spark',{state:'attached'})
 assert.equal(await p.locator('#nh-energy circle').count(),14)
 await p.selectOption('.nh select[aria-label="Chart period"]','14')
 assert.equal(await p.locator('#nh-energy circle').count(),28)
 await p.setViewportSize({width:1440,height:1030})
 await p.locator('.nh').screenshot({path:require('os').tmpdir()+'/nh-check.png'})
 assert.deepEqual(errors,[])
 console.log('Mobile import, correction, missing values, refresh passed')
 }finally{await b.close();server.close()}
})()
