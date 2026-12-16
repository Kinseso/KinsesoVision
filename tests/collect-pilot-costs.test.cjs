const {test}=require("node:test")
const assert=require("node:assert/strict")
const {collect}=require("../scripts/collect-pilot-costs.cjs")
const start=Date.UTC(2026,11,14)/1000,day=86400
const options={key:["sk","admin","synthetic"].join("-"),project:"proj_fixture",pendingUSD:0.01}
const bucket=n=>({start_time:start+n*day,end_time:start+(n+1)*day,
 results:[{project_id:options.project,amount:{currency:"usd",value:0.02},extra:"discard"}]})
const first={data:[bucket(0)],has_more:true,next_page:"cursor"}
const last={data:[bucket(1)],has_more:false,next_page:null}
const run=(fn,opts=options)=>collect(opts,fn,(start+2*day+600)*1000)
test("cost collection is GET-only, follows bounded pagination and strips unrelated fields",async()=>{
 let calls=0
 const {file,totals}=await run(async (url,init)=>{
  assert.equal(url.origin+url.pathname,"https://api.openai.com/v1/organization/costs")
  assert.equal(init.redirect,"error")
  assert.equal(init.method,"GET")
  assert.equal(url.searchParams.get("project_ids"),options.project)
  assert.equal(url.searchParams.get("page"),calls?"cursor":null)
  return Response.json(calls++?last:first)
 })
 assert.equal(calls,2)
 assert.equal(JSON.parse(file).through,start+day*2)
 assert.ok(!file.includes(options.key)&&!file.includes("discard"))
 assert.deepEqual(totals,{postedMicrosUSD:"40000",conservativeHeadroomMicrosUSD:"950000",paidCallsEnabled:false})
})
test("cost collection rejects missing authorization, unknown reservations, gaps, redirects and repeated cursors",async()=>{
 let requests=0
 for(const change of [{key:"runtime"},{pendingUSD:undefined},{pendingUSD:-1},{project:""}]){
  await assert.rejects(run(()=>{requests++},{...options,...change}))
 }
 assert.equal(requests,0)
 for(const res of [()=>Response.json(first),()=>Response.json(last),()=>new Response(null,{status:307}),
  ()=>Response.json({...first,next_page:null}),()=>{throw Error("secret text")}]){
  await assert.rejects(run(res),{message:"Cost report unavailable or incomplete"})
 }
})
