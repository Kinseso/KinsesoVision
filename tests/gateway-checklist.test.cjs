const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),ts=require("typescript")
const {gatewayTasks,gatewayTaskId,gatewayChecklist}=require("../trust/lib/gateway-checklist.ts")
test("only fixed IDs are recognised; only known true marks appear",()=>{
 assert.equal(new Set(gatewayTasks.map(t=>t.id)).size,8)
 assert.equal(gatewayTasks.filter(t=>t.group==="resident").length,4)
 assert.equal(gatewayTasks.filter(t=>t.group==="move").length,4)
 for(const id of [null,{},"personal passport", "unknown","move-housing "])assert.equal(gatewayTaskId(id),false)
 assert.equal(gatewayTaskId("move-housing"),true)
 const result=gatewayChecklist([{id:"move-housing",done:true,owner:"private"},{id:"unknown",done:true},{id:"resident-records",done:1}])
 assert.deepEqual(result.filter(item=>item.done),[{task:"move-housing",done:true}])
 assert.doesNotMatch(JSON.stringify(result),/private|unknown/)
})
test("life checklist entry rejects guest, staff and foreign writes; server controls identity",async()=>{
 const source=ts.transpileModule(fs.readFileSync("app/api/v1/[...path]/route.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 let user, requests=0, last
 const route={}
 new Function("exports","require",source)(route,k=>{
   if(k==="@/trust/storage")return {preview:async r=>{requests++;last=r;return Response.json({ok:true})}}
   if(k==="next-auth")return {getServerSession:async()=>user?{user}:null}
   if(k==="@/app/lib/auth")return {authOptions:{}}
   return require(k)
 })
 const url="https://sample.invalid/api/v1/gateway/checklist"
 assert.equal((await route.GET(new Request(url))).status,401)
 user={id:"staff",staffVerified:true}
 assert.equal((await route.GET(new Request(url))).status,403)
 user={id:"owner"}
 assert.equal((await route.PATCH(new Request(url,{method:"PATCH",headers:{origin:"https://other.invalid"},body:"{}"}))).status,403)
 assert.equal(requests,0)
 assert.equal((await route.GET(new Request(url,{headers:{"oai-authenticated-user-id":"other","x-worker-key":"spoof"}}))).status,200)
 assert.equal(last.headers.get("oai-authenticated-user-id"),"owner")
 assert.equal(last.headers.get("x-worker-key"),null)
})
