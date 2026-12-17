const test=require("node:test")
const assert=require("node:assert/strict")
const {createECDH,randomBytes}=require("node:crypto")
const {DatabaseSync}=require("node:sqlite")
const {background,parseTick,subscription}=require("../trust/background.ts")
const {encrypt,decrypt,signReceipt,pair}=require("../trust/signing.ts")
const {reportBody,verifyReport}=require("../trust/lib/case-receipt.ts")
const secret=randomBytes(32).toString("hex")
const fixture=()=>({endpoint:"https://fcm.googleapis.com/fcm/send/"+randomBytes(40).toString("hex"),
 keys:{auth:randomBytes(16).toString("base64url"),p256dh:createECDH("prime256v1").generateKeys().toString("base64url")}})
function setup(){
 const db=new DatabaseSync(":memory:")
 db.exec(require("../trust/sql.ts").default)
 const deliveries=[],messages=[]
 const api=(ms=0,on=true)=>background(db,secret,on,d=>deliveries.push(d),m=>messages.push(m),ms)
 const sub=fixture()
 const add=(owner,calls=false,s=sub)=>api().action(owner,"POST",{action:"enable",subscription:s,calls})
 return {db,api,add,deliveries,messages,sub}
}
test("Browser registrations reject arbitrary destinations, invalid keys and URL tricks",()=>{
 const s=fixture()
 assert.deepEqual(subscription(s),s)
 for(const endpoint of ["https://localhost/","https://fcm.googleapis.com.evil.test/fcm/send/"+s.keys.auth,
  s.endpoint+"?evil=1",s.endpoint+"/../../",s.endpoint.replace("https","http"),s.endpoint.replace(".com",".com:8443"),s.endpoint.replace(".com",".com@127.0.0.1")])
  assert.throws(()=>subscription({...s,endpoint}),x=>x.status===400)
 assert.throws(()=>subscription({...s,keys:{...s.keys,p256dh:"bad"}}))
 const boxed=encrypt(secret,"browser/A",s)
 assert.throws(()=>decrypt(secret,"browser/B",boxed))
})
test("Private subscriptions, opt-in calls, lost device revoke, rate caps and expiration",()=>{
 const {db,api,add,deliveries,sub}=setup()
 const state=add("A")
 assert.equal(state.devices.length,1)
 assert.equal(api().action("B","GET",{}).devices.length,0)
 assert.ok(!JSON.stringify(state).includes(sub.endpoint))
 assert.ok(!db.prepare("SELECT body FROM records WHERE kind='browser'").get().body.includes(sub.endpoint))
 api().event("A","call")
 assert.equal(deliveries.length,0)
 add("A",true)
 api().event("A","call");api().event("A","call")
 assert.equal(deliveries.length,1)
 api().action("B","DELETE",{},state.devices[0].id)
 api(1000,false).event("A","camera")
 assert.equal(deliveries.length,1)
 api().event("A","camera")
 assert.equal(deliveries.length,2)
 add("B")
 assert.equal(api().action("A","GET",{}).devices.length,0)
 for(let i=0;i<2;i++)add("B",false,fixture())
 assert.throws(()=>add("B",false,fixture()),x=>x.status===409)
 assert.equal(api().action("B","DELETE",{},"all").devices.length,0)
 add("C")
 api(91*86400000).event("C","camera")
 assert.equal(deliveries.length,2)
 db.close()
})
test("Delivery updates require separate consent and never expose job details",()=>{
 const {db,api,add,deliveries,sub}=setup()
 add("A",true)
 api().event("A","delivery")
 assert.equal(deliveries.length,0)
 api().action("A","POST",{action:"enable",delivery:true,subscription:sub})
 api().event("B","delivery");api().event("A","call");api().event("A","delivery")
 assert.deepEqual(deliveries.map(x=>[x.owner,x.type]),[["A","delivery"]])
 db.close()
})
test("VAPID produces an encrypted browser request without sending it",async()=>{
 const {generateRequestDetails}=await import("web-push")
 const sub=fixture()
 const req=generateRequestDetails(sub,JSON.stringify({type:"camera"}),{TTL:300,vapidDetails:{subject:"https://www.kinsesogroups.co.uk/support",...pair(secret,"browser-alerts")}})
 assert.equal(req.endpoint,sub.endpoint)
 assert.ok(!req.body.toString().includes("camera"))
 assert.ok(req.headers.Authorization.startsWith("vapid "))
})
test("Delayed camera checks reject stale episodes, stops, tampering, opt-outs and duplicates",()=>{
 const {db,api,add,messages}=setup()
 const check=ms=>api(ms).watch("A","cam","session")
 check(0)
 assert.equal(messages.length,0)
 add("A")
 check(0);check(29000);check(30000)
 assert.equal(messages.length,2)
 const msg=messages[0]
 assert.equal(parseTick(secret,msg,29999),undefined)
 assert.equal(parseTick(secret,msg,310000),undefined)
 assert.equal(parseTick("other",msg,65000),undefined)
 assert.equal(parseTick(secret,"bad"+msg,65000),undefined)
 const t=parseTick(secret,msg,65000)
 assert.equal(t.owner,"A")
 for(const [armed,revoked,episode,lastSeen,active] of [[1,0,"session",0,true],[1,0,"session",58000,false],[1,0,"new",0,false],[0,0,"session",0,false],[1,1,"session",0,false]]){
  db.prepare("INSERT OR REPLACE INTO records(tenant,kind,id,body,created) VALUES('A','devices','cam',?,0)").run(JSON.stringify({armed,revoked,episode,lastSeen}))
  assert.equal(api(65000).active(t),active)
 }
 api().action("A","DELETE",{},"all")
 check(63000);assert.equal(messages.length,2)
 db.close()
})
test("Case signatures bind the result, dates, version and fingerprints to the issuing site",async()=>{
 const key=pair(secret,"case-report").publicKey
 assert.notEqual(key,pair(secret,"browser-alerts").publicKey)
 for(const complete of [true,false]){
  const r={caseId:"sample",checked:1000,complete,changed:false,version:2,rows:[{id:"clip",role:"Main",result:complete?"Verified":"Expired",sha256:"a".repeat(64)}]}
  const document={...reportBody(r,true),signature:signReceipt(secret,r)}
  const raw=JSON.stringify(document,null,2)
  assert.ok(await verifyReport(raw,key))
  assert.ok(!await verifyReport(raw,pair("other","case-report").publicKey))
  for(const patch of [{caseId:"else"},{version:3},{allMatched:!complete},{extra:true},{signature:undefined},{clips:[]}]){
   assert.ok(!await verifyReport(JSON.stringify({...document,...patch}),key))
  }
 }
})
