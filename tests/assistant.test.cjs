const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),ts=require("typescript")
const {assistantIntent,validTitle,taskView}=require("../trust/lib/assistant.ts")
test("assistant accepts only known commands, treats titles as data and never accepts secrets",()=>{
 assert.deepEqual(assistantIntent("Check my TrustCloud"),{tool:"check"})
 assert.deepEqual(assistantIntent("Create incident: Sample issue"),{tool:"incident",title:"Sample issue"})
 for(const q of ["delete account","purchase camera","send evidence","Create incident: password: private","Create incident: member@example.invalid","Create incident:","Create incident: "+"a".repeat(121)])assert.equal(assistantIntent(q),null)
 assert.equal(validTitle("Embedded\nNewline"),false)
 const row={id:"one",title:"Sample",expires:50,status:"pending",incidentId:"hidden",created:20,owner:"private"}
 assert.deepEqual(taskView(row,49),{id:"one",title:"Sample",status:"pending",expires:50,created:20})
 assert.equal(taskView(row,50).status,"expired")
 assert.equal(taskView({...row,status:"completed"},50).incidentId,"hidden")
})
test("assistant entry point overrides client identity and rejects guest, staff and foreign writes",async()=>{
 const source=ts.transpileModule(fs.readFileSync("app/api/v1/[...path]/route.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 let user, requests=0, last
 const route={}
 new Function("exports","require",source)(route,k=>{
   if(k==="@/trust/storage")return {preview:async r=>{requests++;last=r;return Response.json({ok:true})}}
   if(k==="next-auth")return {getServerSession:async()=>user?{user}:null}
   if(k==="@/app/lib/auth")return {authOptions:{}}
   return require(k)
 })
 const url="https://sample.invalid/api/v1/assistant"
 assert.equal((await route.GET(new Request(url))).status,401)
 user={id:"staff",staffVerified:true}
 assert.equal((await route.GET(new Request(url))).status,403)
 user={id:"owner"}
 assert.equal((await route.POST(new Request(url+"/plan",{method:"POST",headers:{origin:"https://other.invalid"},body:"{}"}))).status,403)
 assert.equal(requests,0)
 assert.equal((await route.GET(new Request(url,{headers:{"oai-authenticated-user-id":"other","x-worker-key":"spoof"}}))).status,200)
 assert.equal(last.headers.get("oai-authenticated-user-id"),"owner")
 assert.equal(last.headers.get("x-worker-key"),null)
})
