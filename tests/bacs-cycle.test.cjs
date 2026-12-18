const {test}=require("node:test")
const assert=require("node:assert/strict")
const {collect,cycle}=require("../scripts/bacs-cycle.mjs")
const {summarise}=require("../app/lib/test-collections.ts")
const ref="8".repeat(32)
const dates=["2026-12-23","2027-01-25"]
function fixture(){
  const state={trial:{request:"BRQ123",approval:"sensitive"}}
  const log=[],writes=[]
  const br={id:"BRQ123",metadata:{test_ref:ref},mandate_request:{scheme:"bacs"},status:"fulfilled",links:{mandate_request_mandate:"MD111"}}
  const mandate={id:"MD111",scheme:"bacs",status:"pending_submission"}
  const plan={id:"SB111",links:{mandate:"MD111"},amount:999,currency:"GBP",interval:1,interval_unit:"monthly",
    metadata:{test_ref:ref},count:2,status:"active",upcoming_payments:dates.map(charge_date=>({amount:999,charge_date}))}
  const payment=n=>({id:"PM00"+n,amount:999,amount_refunded:0,currency:"GBP",charge_date:dates[n],status:"pending_submission",
    links:{subscription:plan.id,mandate:mandate.id}})
  const list=[payment(0)]
  const api=async(path,body)=>{
    if(body)writes.push(path)
    if(path==="/billing_requests/BRQ123")return {billing_requests:br}
    if(path==="/mandates/MD111")return {mandates:mandate}
    if(path==="/subscriptions/SB111")return {subscriptions:plan}
    if(path==="/payments?subscription=SB111&limit=10")return {payments:structuredClone(list).reverse()}
    if(path.startsWith("/events?payment="))return {events:[]}
    if(path==="/scenario_simulators/mandate_activated/actions/run")mandate.status="active"
    else if(path==="/scenario_simulators/payment_paid_out/actions/run"){
      const target=list.find(p=>p.id===body.data.links.resource)
      assert.equal(target.status,"pending_submission")
      target.status="paid_out"
    }else if(path==="/subscriptions/SB111/actions/cancel")plan.status="cancelled"
    else if(path==="/mandates/MD111/actions/cancel")mandate.status="cancelled"
    else assert.fail(path)
  }
  const run=async()=>{assert.equal(mandate.status,"active");state.trial.subscription=plan.id;return {stage:"active"}}
  const execute=task=>collect({ref,state,task,run,api,save:async()=>{},history:async()=>summarise("gocardless",{payments:list},plan.id,999),
    sleep:async()=>{},log:s=>log.push(s)})
  return {execute,state,list,plan,payment,writes,log,mandate}
}
test("Two distinct Bacs cycles, delayed renewal, payout, cancellation and replay",async()=>{
  const f=fixture()
  await f.execute("first")
  assert.equal(f.state.first,"PM000")
  assert.equal(f.state.trial.approval,undefined)
  assert.deepEqual(f.state.dates,dates)
  await f.execute("renewal")
  assert.equal(f.state.second,undefined)
  assert.equal(f.mandate.status,"active")
  f.list.push(f.payment(1))
  await f.execute("renewal")
  assert.equal(f.state.second,"PM001")
  assert.equal(f.plan.status,"cancelled")
  assert.equal(f.mandate.status,"cancelled")
  assert.equal(f.state.closed,true)
  const n=f.writes.length
  await f.execute("renewal")
  assert.equal(f.writes.length,n)
  assert.equal(f.writes.filter(w=>w.includes("payment_paid_out")).length,2)
  assert.doesNotMatch(f.log.join(" "),/sensitive|SB111|MD111|PM001/)
})
for(const [label,patch] of Object.entries({duplicate:{id:"PM000"},amount:{amount:998},currency:{currency:"EUR"},
  date:{charge_date:dates[0]},refund:{amount_refunded:100},mandate:{links:{subscription:"SB111",mandate:"MD222"}},
  subscription:{links:{subscription:"SB222",mandate:"MD111"}},failure:{status:"failed"}})){
  test("Reject mismatched renewal without provider writes — "+label,async()=>{
    const f=fixture()
    await f.execute("first")
    f.list.push({...f.payment(1),...patch})
    const n=f.writes.length
    await assert.rejects(f.execute("renewal"))
    assert.equal(f.writes.length,n)
    assert.equal(f.state.second,undefined)
  })
}
test("A renewal cannot create a plan or run on production",async()=>{
  const f=fixture()
  await assert.rejects(f.execute("renewal"))
  assert.deepEqual(f.writes,[])
  await assert.rejects(cycle({VERCEL:"1",VERCEL_ENV:"production",KINSESO_BILLING_MODE:"test"},ref,"first"))
})
