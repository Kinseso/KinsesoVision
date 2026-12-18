const {test}=require("node:test")
const assert=require("node:assert/strict")
const {createHash}=require("node:crypto")
const {fixture,ref}=require("./bacs-monitor-fixture.cjs")
const {hostedReport}=require("../app/lib/bacs-monitor.ts")
const env={VERCEL_ENV:"preview",VERCEL_GIT_COMMIT_REF:"trustcloud-development",KINSESO_BILLING_MODE:"test",GOCARDLESS_SANDBOX_TOKEN:"sandbox_only_for_read"}
const hash=id=>createHash("sha256").update(id).digest("hex")
const receipt=(payment,event,action="paid_out",source="sandbox")=>({payment:hash(payment),event:hash(event),source,action})
function setup(){
 const f=fixture(),requests=[],queries=[]
 const delivery={events:["created","submitted","confirmed","paid_out"].map((a,i)=>receipt("PM111","EV10"+i,a,"replay")),receiverSeen:false}
 const other=[]
 const db={$queryRaw:async(sql,...args)=>{
  queries.push({sql:sql.join("?"),args})
  if(sql[0].includes("to_regclass"))return [{ok:true}]
  if(sql[0].includes("trial,request"))return [f.run]
  if(sql[0].includes("SELECT state FROM"))return other
  return [delivery]
 }}
 async function send(url,init){
  const u=new URL(url)
  requests.push([u.origin,init.method,init.redirect,init.body])
  return Response.json(f.paths[u.pathname+u.search])
 }
 const check=()=>hostedReport(env,db,send)
 return {...f,requests,queries,delivery,other,db,send,check}
}
test("The hosted run checks only its protected sandbox and returns an aggregate report",async()=>{
 const f=setup(), r=await f.check()
 assert.deepEqual(r,{status:"checked",pence:999,merchant:"successful",liveApproval:"unverified",checkout:"fulfilled",
  mandate:"active",plan:"active",first:{date:"2026-12-23",stage:"paid_out"},renewal:{date:"2027-01-25",stage:"scheduled"},
  delivery:{direct:0,replay:4,receiverSeen:false,first:"waiting",renewal:"not_issued",chargeback:null}})
 assert.equal(f.requests.length,5)
 for(const call of f.requests)assert.deepEqual(call,["https://api-sandbox.gocardless.com","GET","error",undefined])
 assert.ok(f.queries.every(q=>q.sql.startsWith("SELECT")))
 assert.deepEqual(f.queries[1].args,[ref])
 assert.deepEqual(f.queries[3].args,[[createHash("sha256").update(f.run.first).digest("hex")]])
 f.delivery.receiverSeen=true
 assert.equal((await f.check()).delivery.direct,0)
 f.delivery.events.push(receipt("PM111","EVtest","submitted"))
 assert.equal((await f.check()).delivery.direct,1)
})
test("Missing credentials and non-preview requests never access the private run",async()=>{
 const f=setup()
 for(const patch of [{VERCEL_ENV:"production"},{VERCEL_GIT_COMMIT_REF:"main"},{KINSESO_BILLING_MODE:"live"},{GOCARDLESS_SANDBOX_TOKEN:"live_unexpected_key"}]){
  assert.deepEqual(await hostedReport({...env,...patch},f.db,f.send),{status:"missing"})
 }
 assert.equal(f.queries.length,0)
 assert.deepEqual(await hostedReport(env,{$queryRaw:async()=>[{ok:false}]},f.send),{status:"unavailable"})
 assert.equal(f.requests.length,0)
})
test("Provider outages and missing receipts cannot create a false delivery",async()=>{
 const f=setup()
 assert.deepEqual(await hostedReport(env,f.db,async()=>{throw Error("private provider error")}),{status:"unavailable"})
 const read=f.db.$queryRaw
 f.db.$queryRaw=(q,...args)=>q[0].includes("jsonb_agg")?Promise.reject(Error("private DB error")):read(q,...args)
 const report=await f.check()
 assert.equal(report.status,"checked")
 assert.equal(report.delivery,null)
})
test("A scheduled renewal can be cancelled or withdrawn before a second charge",async()=>{
 const f=setup()
 f.subscription.upcoming_payments=[]
 assert.equal((await f.check()).renewal.stage,"review")
 f.mandate.status="cancelled"
 assert.equal((await f.check()).renewal.stage,"cancelled")
})
test("Provider records supersede local history and preserve reversals, refunds and failed renewals",async()=>{
 const f=setup()
 f.history.payments.unshift(f.renewal)
 for(const [status,stage] of Object.entries({pending_submission:"pending",submitted:"pending",confirmed:"confirmed",paid_out:"paid_out",
  failed:"failed",charged_back:"reversed",cancelled:"cancelled"})){
  f.renewal.status=status
  assert.equal((await f.check()).renewal.stage,stage)
 }
 f.payment.amount_refunded=1
 f.renewal.status="paid_out"
 f.subscription.status="finished"
 f.mandate.status="cancelled"
 const result=await f.check()
 assert.equal(result.first.stage,"reversed")
 assert.equal(result.renewal.stage,"paid_out")
 assert.equal(result.plan,"finished")
})
for(const [name,alter] of Object.entries({
 merchant:f=>f.merchant.name="another company",creditor:f=>f.mandate.links.creditor="CR222",
 checkout:f=>f.checkout.metadata.test_ref="wrong",link:f=>f.checkout.links.mandate_request_mandate="MD000",
 cap:f=>f.subscription.count=3,interval:f=>f.subscription.interval_unit="weekly",
 duplicate:f=>f.renewal.id=f.run.first,currency:f=>f.renewal.currency="USD",amount:f=>f.renewal.amount=1000,
 mandate:f=>f.renewal.links.mandate="MD222",plan:f=>f.renewal.links.subscription="SB222",date:f=>f.renewal.charge_date=f.run.dates[0],
 partial:f=>f.history.meta.cursors.after="later",lost:f=>f.history.payments.shift(),mismatch:f=>f.run.second="PM333"
})){
 test("Hosted report fails closed on "+name,async()=>{
  const f=setup()
  f.history.payments.push(f.renewal)
  alter(f)
  assert.deepEqual(await f.check(),{status:"review"})
 })
}

test("Only a direct receipt for the exact provider event verifies each debit, regardless of API ordering",async()=>{
 const f=setup()
 f.delivery.receiverSeen=true
 f.delivery.events.push(receipt("PM111","EVmanual"))
 assert.equal((await f.check()).delivery.first,"payment_only")
 f.history.payments.unshift(f.renewal)
 f.delivery.events.push(receipt("PM222","EV203","confirmed"),receipt("PM222","EV203","paid_out","replay"))
 assert.equal((await f.check()).delivery.renewal,"waiting")
 f.delivery.events.push(receipt("PM222","EV203"))
 const r=await f.check()
 assert.equal(r.delivery.first,"payment_only")
 assert.equal(r.delivery.renewal,"matched")
 assert.equal(r.delivery.direct,3)
 assert.equal(r.delivery.replay,5)
 f.delivery.events.push(receipt("PM111","EV103"))
 assert.equal((await f.check()).delivery.first,"matched")
 f.payment.status="charged_back"
 assert.equal((await f.check()).first.stage,"reversed")
 assert.ok(f.requests.every(([,method])=>method==="GET"))
 assert.doesNotMatch(JSON.stringify(r),/EV103|PM222|EVmanual|[a-f0-9]{64}/)
})

test("Missing or ambiguous event history leaves payout delivery unverified",async()=>{
 const f=setup(),path="/events?payment=PM111&limit=50"
 f.delivery.events.push(receipt("PM111","EV103"))
 const e=f.paths[path].events[0]
 for(const audit of [undefined,{events:[e,e]},{events:[e],meta:{cursors:{after:"next"}}},
    {events:[{...e,links:{payment:"PM222"}}]},{events:[{...e,action:"failed"}]}]){
   f.paths[path]=audit
   const r=await f.check()
   assert.equal(r.first.stage,"paid_out")
   assert.equal(r.delivery.first,"unverified")
 }
 f.delivery.events=Array(501).fill(receipt("PM111","EV103"))
 assert.equal((await f.check()).delivery,null)
})

test("A separate closed chargeback needs two distinct signed events and cannot certify the monthly run",async()=>{
 const f=setup()
 const evidence={payment:hash("PM333"),payout:hash("EV333"),reversal:hash("EV334")}
 const state={test:"chargeback",complete:true,clean:true,evidence}
 f.other.push({state})
 f.delivery.receiverSeen=true
 f.delivery.events.push(receipt("PM333","EV334","charged_back"),receipt("PM333","EV333","paid_out","replay"))
 const pending=(await f.check()).delivery
 assert.equal(pending.chargeback.payout,false)
 assert.equal(pending.chargeback.reversal,true)
 f.delivery.events.push(receipt("PM333","EV333"))
 const r=await f.check()
 assert.deepEqual(r.delivery.chargeback,{closed:true,reversed:1,collected:0,payout:true,reversal:true})
 assert.equal(r.delivery.direct,0)
 assert.equal(r.delivery.replay,4)
 assert.equal(r.delivery.first,"waiting")
 assert.equal(r.delivery.renewal,"not_issued")
 assert.doesNotMatch(JSON.stringify(r),/PM333|EV33|[a-f0-9]{64}/)
 for(const patch of [{clean:false},{complete:false},{test:"wrong"},{evidence:{}},
    {evidence:{...evidence,payment:hash("PM111")}},{evidence:{...evidence,payout:evidence.reversal}}]){
   f.other[0].state={...state,...patch}
   assert.equal((await f.check()).delivery.chargeback,null)
 }
})
