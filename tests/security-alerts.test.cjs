const test=require("node:test")
const assert=require("node:assert/strict")
const {createECDH,randomBytes}=require("node:crypto")
const {DatabaseSync}=require("node:sqlite")
const {background}=require("../trust/background.ts")
const {securityNotice}=require("../trust/lib/security-alerts.ts")
const vm=require("node:vm")
const fs=require("node:fs")
const sub=()=>({endpoint:"https://fcm.googleapis.com/fcm/send/"+randomBytes(40).toString("hex"),
 keys:{auth:randomBytes(16).toString("base64url"),p256dh:createECDH("prime256v1").generateKeys().toString("base64url")}})
test("Security pushes require explicit opt-in, do not cross accounts, and are rate limited",()=>{
 const db=new DatabaseSync(":memory:")
 db.exec(require("../trust/sql.ts").default)
 const sent=[],secret=randomBytes(32).toString("hex")
 const api=(now=0,enabled=true)=>background(db,secret,enabled,d=>sent.push(d),undefined,now)
 const a=sub(),b=sub()
 api().action("A","POST",{action:"enable",subscription:a})
 api().action("B","POST",{action:"enable",subscription:b,security:true})
 api().event("A","security")
 assert.equal(sent.length,0)
 api().action("A","POST",{action:"enable",subscription:a,security:true})
 assert.equal(api().action("A","GET",{}).devices[0].security,true)
 api().event("A","security");api().event("A","security");api(59000).event("A","security")
 assert.equal(sent.length,1)
 assert.equal(sent[0].owner,"A")
 api(60001).event("A","security")
 assert.equal(sent.length,2)
 api(120001,false).event("A","security")
 assert.equal(sent.length,2)
 api().action("A","POST",{action:"enable",subscription:a,security:false})
 api(180000).event("A","security")
 assert.equal(sent.length,2)
 api(180000).event("B","security")
 assert.equal(sent.length,3)
 assert.equal(sent[2].owner,"B")
 api().action("B","DELETE",{},"all")
 api(300000).event("B","security")
 assert.equal(sent.length,3)
 db.close()
})
test("Security notice identifies verified fact and clearly limits its interpretation",()=>{
 const a=securityNotice("upload-mismatch","synthetic-clip",1)
 assert.equal(a.id,securityNotice("upload-mismatch","synthetic-clip",2).id)
 assert.notEqual(a.id,securityNotice("stored-mismatch","synthetic-clip",1).id)
 assert.match(a.body.detail,/cause is unknown/)
 assert.equal(a.body.observed,1)
 assert.equal(a.body.security,true)
 assert.match(securityNotice("upload-expired","synthetic-clip",1).body.confidence,/expiry only/)
})
test("Service worker renders generic security warning only, not unknown events",async()=>{
 const hooks={},notifications=[]
 vm.runInNewContext(fs.readFileSync("public/trust/alerts/sw.js","utf8"),{self:{
 addEventListener:(event,cb)=>hooks[event]=cb,
 registration:{showNotification:(title,data)=>notifications.push({title,data})}
 }})
 const push=kind=>hooks.push({data:{json:()=>({type:kind,clip:"sensitive",location:"home"})},waitUntil:()=>{}})
 push("unknown");assert.equal(notifications.length,0)
 push("security");assert.equal(notifications.length,1)
 const raw=JSON.stringify(notifications[0])
 assert.match(raw,/recording or upload needs review/)
 assert.doesNotMatch(raw,/sensitive|home|emergency|theft|detected/)
})

test("Explicit security TEST targets one opted-in subscription, shares the generic cooldown and creates no incident",()=>{
 const db=new DatabaseSync(":memory:")
 db.exec(require("../trust/sql.ts").default)
 const sent=[],secret=randomBytes(32).toString("hex")
 const api=(now=0,enabled=true)=>background(db,secret,enabled,d=>sent.push(d),undefined,now)
 const a=sub(),b=sub(),c=sub(),without=sub()
 const add=(owner,subscription,security)=>api().action(owner,"POST",{action:"enable",subscription,security})
 const first=add("A",a,true).devices[0].id
 add("A",b,true);const other=add("B",c,true).devices[0].id
 const noOpt=add("C",without,false).devices[0].id
 const run=(owner,id,now=0,consent=true)=>api(now).action(owner,"POST",{id,consent},"security-test")
 for(const bad of [undefined,false,"true"]){
  assert.throws(()=>api().action("A","POST",{id:first,consent:bad},"security-test"),x=>x.status===400)
 }
 assert.throws(()=>api().action("A","POST",{id:first,consent:true,body:"incident"},"security-test"),x=>x.status===400)
 assert.throws(()=>run("A","not-a-device"),x=>x.status===400)
 assert.throws(()=>run("A",other),x=>x.status===429)
 assert.throws(()=>run("C",noOpt),x=>x.status===429)
 assert.throws(()=>api(0,false).action("A","POST",{id:first,consent:true},"security-test"),x=>x.status===403)
 assert.equal(sent.length,0)
 assert.deepEqual(run("A",first),{requested:true})
 assert.deepEqual(sent.map(x=>[x.owner,x.id,x.type]),[["A",first,"security-test"]])
 assert.throws(()=>run("A",first,1),x=>x.status===429)
 assert.throws(()=>api(59999).action("A","POST",{action:"test",id:first}),x=>x.status===429)
 assert.equal(api(60000).action("A","POST",{action:"test",id:first}).devices.length,2)
 assert.throws(()=>run("A",first,60001),x=>x.status===429)
 api(120000).event("A","security")
 assert.equal(sent.filter(x=>x.type==="security").length,2) // Real warnings keep their own cooldown.
 api(120001).action("A","POST",{action:"enable",subscription:a,security:false})
 assert.throws(()=>run("A",first,180000),x=>x.status===429)
 api(180001).action("B","DELETE",{},"all")
 assert.throws(()=>run("B",other,180002),x=>x.status===429)
 assert.throws(()=>run("A",first,91*86400000),x=>x.status===429)
 assert.deepEqual(db.prepare("SELECT DISTINCT kind FROM records ORDER BY kind").all().map(x=>x.kind),[])
 db.close()
})
test("Service worker displays a separate generic TEST tag and ignores sensitive fields in mock transport",()=>{
 const hooks={},notifications=[]
 vm.runInNewContext(fs.readFileSync("public/trust/alerts/sw.js","utf8"),{self:{
  addEventListener:(event,cb)=>hooks[event]=cb,
  registration:{showNotification:(title,data)=>notifications.push({title,data})}
 }})
 hooks.push({data:{json:()=>({type:"security-test",name:"fictional person",location:"private place",clip:"sample"})},waitUntil:()=>{}})
 assert.equal(notifications.length,1)
 const {title,data}=notifications[0]
 assert.equal(title,"TrustCloud · SECURITY TEST")
 assert.equal(data.tag,"kinseso-security-test")
 assert.match(data.body,/TEST notification only/)
 assert.match(data.body,/This test does not report a security incident or emergency/)
 assert.doesNotMatch(JSON.stringify(notifications),/fictional person|private place|sample|theft/)
})

test("Direct alert API rejects unauthenticated, foreign-origin and other-account test attempts",async()=>{
 const {handle}=require("../trust/lib/api.ts")
 const db=new DatabaseSync(":memory:")
 db.exec(require("../trust/sql.ts").default)
 const sent=[],secret=randomBytes(32).toString("hex")
 const pushApi=background(db,secret,true,d=>sent.push(d))
 const info=pushApi.action("owner","POST",{action:"enable",subscription:sub(),security:true})
 const env={
  DB:{prepare(sql){const p=db.prepare(sql);return{bind(...args){return{
   first(key){const result=p.get(...args);return key?result?.[key]:result},
   all(){return{results:p.all(...args)}},run(){return{meta:{changes:Number(p.run(...args).changes)}}}
  }}}}},BUCKET:{},push:pushApi
 }
 const request=(owner,origin="https://test.invalid",body={id:info.devices[0].id,consent:true})=>handle(new Request(
  "https://test.invalid/api/v1/push/security-test",{method:"POST",headers:{"oai-authenticated-user-id":owner,origin},body:JSON.stringify(body)}
 ),env)
 assert.equal((await request("")).status,401)
 assert.equal((await request("owner","https://other.invalid")).status,403)
 assert.equal((await request("other")).status,429)
 assert.equal((await request("owner","https://test.invalid",{id:info.devices[0].id,consent:false})).status,400)
 assert.equal(sent.length,0)
 const response=await request("owner")
 assert.equal(response.status,200)
 assert.deepEqual((await response.json()).data,{requested:true})
 assert.equal(sent.length,1)
 assert.equal(sent[0].type,"security-test")
 assert.equal((await request("owner")).status,429)
 db.close()
})

test("Public Next route enforces personal session, exact origin and replaces forged owner headers",async()=>{
 const ts=require("typescript")
 const source=fs.readFileSync("app/api/v1/[...path]/route.ts","utf8")
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 let session=null
 const calls=[]
 const exports={}
 const mockedRequire=key=>{
  if(key==="next-auth")return {getServerSession:async()=>session}
  if(key==="@/app/lib/auth")return {authOptions:{}}
  if(key==="@/trust/storage")return {preview:async(req,admin)=>{calls.push({id:req.headers.get("oai-authenticated-user-id"),worker:req.headers.get("x-worker-key"),admin});return Response.json({data:{requested:true}})}}
  throw Error("Unexpected dependency "+key)
 }
 new Function("exports","require",js)(exports,mockedRequire)
 const run=(origin="https://test.invalid",path="/api/v1/push/security-test")=>exports.POST(new Request("https://test.invalid"+path,{
  method:"POST",headers:{origin,"oai-authenticated-user-id":"spoofed","x-worker-key":"forged"},body:JSON.stringify({id:"a".repeat(64),consent:true})
 }))
 assert.equal((await run()).status,401)
 for(const role of ["staffVerified","adminVerified","chiefVerified"]){
  session={user:{id:"owner",[role]:true}}
  assert.equal((await run()).status,403)
  assert.equal((await run("https://test.invalid","/api/v1/push/security-test/")).status,403)
 }
 session={user:{id:"owner"}}
 assert.equal((await run("https://evil.invalid")).status,403)
 assert.equal((await run("")).status,403)
 assert.deepEqual(calls,[])
 assert.equal((await run()).status,200)
 assert.deepEqual(calls,[{id:"owner",worker:null,admin:undefined}])
})
