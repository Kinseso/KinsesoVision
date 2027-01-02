const test=require("node:test")
const assert=require("node:assert/strict")
const {blank,parseCareRequest,careView,summarize,tasks,retentionMs}=require("../trust/lib/care-operations.ts")
const fs=require("node:fs"),ts=require("typescript")
test("care rehearsal has exactly fixed statuses and no resident or worker fields",()=>{
 const initial={...blank(),baseRev:null}
 assert.equal(tasks.length,6)
 assert.deepEqual(parseCareRequest(initial),initial)
 for(const bad of [{...initial,resident:"sample private text"},{...initial,workerId:"x"},{...initial,organisationId:"y"},{...initial,accepted:false},{...initial,shift:"real place"},{...initial,checks:["notes"]},{...initial,checks:["ready","ready","ready","ready","ready","medical info"]},{...initial,baseRev:-1},null,{}])assert.equal(parseCareRequest(bad),null)
 const view=careView({...blank(),rev:0,savedAt:123,owner:"private identity",internal:"redacted"})
 assert.deepEqual(view,{...blank(),revision:0,savedAt:123,expiresAt:123+retentionMs})
 assert.deepEqual(summarize(["ready","follow-up","not-reviewed","ready","not-reviewed","ready"]),{ready:3,followUp:1,notReviewed:2})
})
test("care-specific API requires current personal member and same origin; caller identity cannot select tenant",async()=>{
 let user, forwarded=[]
 const route={}
 const source=ts.transpileModule(fs.readFileSync("app/api/v1/care-operations/route.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 new Function("exports","require",source)(route,k=>({
  "next-auth":{getServerSession:async()=>user?{user}:null},
  "@/app/lib/auth":{authOptions:{}},
  "@/trust/storage":{preview:async(req)=>{forwarded.push({tenant:req.headers.get("oai-authenticated-user-id"),stale:req.headers.get("x-kv-care-session"),worker:req.headers.get("x-worker-key")});return Response.json({data:null})}}
 })[k]??require(k))
 const call=(method,head={},body)=>route[method](new Request("https://pilot.test/api/v1/care-operations",{method,headers:{...head},body}))
 assert.equal((await call("GET")).status,401)
 user={id:"a",staffVerified:true}
 assert.equal((await call("GET",{"x-kv-care-session":"a"})).status,403)
 user={id:"a",adminVerified:true}
 assert.equal((await call("GET",{"x-kv-care-session":"a"})).status,403)
 user={id:"a"}
 assert.equal((await call("GET",{"x-kv-care-session":"b"})).status,409)
 assert.equal((await call("PUT",{"x-kv-care-session":"a",origin:"https://other.test","content-type":"application/json"},"{}")).status,403)
 assert.equal((await call("PUT",{"x-kv-care-session":"a",origin:"https://pilot.test"},"{}")).status,415)
 assert.equal((await call("PUT",{"x-kv-care-session":"a",origin:"https://pilot.test","content-type":"application/json"},"x".repeat(1025))).status,413)
 assert.equal((await call("GET",{"x-kv-care-session":"a","oai-authenticated-user-id":"b","x-worker-key":"spoof"})).status,200)
 assert.deepEqual(forwarded,[{tenant:"a",stale:null,worker:null}])
 assert.match(fs.readFileSync("app/api/v1/[...path]/route.ts","utf8"),/care-operations/)
})
test("care page never requests clinical free text, media or third-party calls",()=>{
 const page=fs.readFileSync("app/health/care-operations/CareOperations.tsx","utf8")
 assert.doesNotMatch(page,/type=["']text|<textarea|type=["']file|navigator\.mediaDevices|https:\/\//)
 assert.match(page,/fictional/);assert.match(page,/No employer, team or care manager receives it/)
 assert.match(page,/expires after 30 days/);assert.match(page,/Clear saved rehearsal/)
 assert.match(fs.readFileSync("middleware.ts","utf8"),/health\\\/care-operations/)
})

test("Both fictional settings contain three independent fixed cases and watermarked synthetic summaries",()=>{
 const {careModes,careModeQuery,careRecordId,modeTasks}=require("../trust/lib/care-operations.ts")
 const {scenarios,comparison,rehearsalText}=require("../trust/lib/care-guided.ts")
 assert.equal(careModeQuery(new URLSearchParams(),"GET"),"residential")
 assert.equal(careModeQuery(new URLSearchParams("mode=home-visit"),"GET"),"home-visit")
 assert.equal(careModeQuery(new URLSearchParams("mode=home-visit&mode=residential"),"GET"),null)
 assert.equal(careModeQuery(new URLSearchParams("mode=home-visit&location=sensitive"),"GET"),null)
 assert.equal(careModeQuery(new URLSearchParams("mode=unknown"),"GET"),null)
 assert.equal(careModeQuery(new URLSearchParams("mode=home-visit&revision=3"),"DELETE"),"home-visit")
 assert.notEqual(careRecordId("residential"),careRecordId("home-visit"))
 let matched=0,followUps=0
 for(const mode of careModes){
  assert.equal(modeTasks(mode).length,6);assert.equal(scenarios(mode).length,3)
  for(const scenario of scenarios(mode)){
   const choices=scenario.cues.map(c=>c.status),result=comparison(mode,scenario.id,choices)
   assert.equal(result.matched,6);assert.equal(result.missedFollowUps,0)
   matched+=result.matched
   followUps+=comparison(mode,scenario.id,Array(6).fill("ready")).missedFollowUps
   assert.equal(comparison(mode,scenario.id,Array(6).fill("not-reviewed")),null)
   const exportText=rehearsalText(mode,scenario.id,scenario.shift,choices)
   assert.equal(exportText.match(/FICTIONAL TRAINING ONLY/g).length,2)
   assert.doesNotMatch(exportText,/owner|@|https?:\/\//)
   assert.match(exportText,/No real people, visits, consent/)
   assert.equal(rehearsalText(mode,scenario.id,scenario.shift,Array(6).fill("not-reviewed")),null)
  }
 }
 assert.equal(matched,36);assert.equal(followUps,13)
})
