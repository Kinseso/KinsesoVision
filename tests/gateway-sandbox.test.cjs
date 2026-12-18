const assert=require("node:assert/strict")
const {test}=require("node:test")
const {runTrial,gatewayKeys}=require("../app/lib/gateway-sandbox.ts")
const env={VERCEL_ENV:"preview",VERCEL_GIT_COMMIT_REF:"trustcloud-development",KINSESO_BILLING_MODE:"test",
 PAYPAL_SANDBOX_CLIENT_ID:"test-client-placeholder",PAYPAL_SANDBOX_CLIENT_SECRET:"not-a-real-secret",GOCARDLESS_SANDBOX_TOKEN:"sandbox_fixture_only"}
const origin="https://test-site.vercel.app",ref="a".repeat(32)
const response=x=>Response.json(x)
test("Sandbox disabled by default, in production, on other branches, and with a live bank token",async()=>{
 for(const cfg of [{},{...env,VERCEL_ENV:"production"},{...env,VERCEL_GIT_COMMIT_REF:"main"},{...env,KINSESO_BILLING_MODE:"live"}]){
  assert.deepEqual(gatewayKeys(cfg),{paypal:false,gocardless:false})
  await assert.rejects(runTrial(cfg,"paypal","essential",ref,{},origin,async()=>{},()=>assert.fail()))
 }
 assert.equal(gatewayKeys({...env,GOCARDLESS_SANDBOX_TOKEN:"live_abcdefghijklmnop"}).gocardless,false)
 await assert.rejects(runTrial(env,"paypal","essential",ref,{},"https://example.com",async()=>{},()=>assert.fail()))
})
for(const [tier,pence] of Object.entries({essential:499,professional:999,premium:2499})){
 test("PayPal "+tier+" checks plan, approval, owner and replay for a single subscription",async()=>{
  let product,plan,sub,created=0,trial={}
  const fake=async(url,init)=>{
   const u=new URL(url)
   assert.equal(u.origin,"https://api-m.sandbox.paypal.com")
   assert.equal(init.redirect,"error")
   if(u.pathname.endsWith("/token"))return response({token_type:"Bearer",access_token:"mock"})
   const body=init.body&&JSON.parse(init.body)
   if(body)assert.ok(init.headers["PayPal-Request-Id"].startsWith(ref+"-"))
   if(u.pathname==="/v1/catalogs/products")return response(product={...body,id:"PROD-1234"})
   if(u.pathname==="/v1/billing/plans")return response(plan={...body,id:"P-1234"})
   if(u.pathname==="/v1/billing/plans/P-1234")return response(plan)
   if(u.pathname==="/v1/billing/subscriptions"){
    const landing=origin+"/payments?sandboxProvider=paypal&sandboxPlan="+tier+"&sandboxStep="
    assert.equal(body.application_context.return_url,landing+"return#sandbox")
    assert.equal(body.application_context.cancel_url,landing+"exit#sandbox")
    created++
    return response(sub={...body,id:"I-1234",status:"APPROVAL_PENDING",links:[{rel:"approve",href:"https://www.sandbox.paypal.com/approve"}]})
   }
   assert.equal(u.pathname,"/v1/billing/subscriptions/I-1234")
   return response(sub)
  }
  const run=()=>runTrial(env,"paypal",tier,ref,{...trial},origin,async x=>{trial=x},fake)
  assert.equal((await run()).stage,"approval")
  assert.equal(plan.billing_cycles[0].pricing_scheme.fixed_price.value,(pence/100).toFixed(2))
  const link=trial.approval
  trial.approval="https://www.paypal.com/checkout"
  await assert.rejects(run())
  trial.approval=link
  sub.status="ACTIVE"
  assert.deepEqual(await run(),{stage:"active"})
  sub.custom_id="wrong"
  await assert.rejects(run())
  sub.custom_id=ref
  plan.billing_cycles[0].pricing_scheme.fixed_price.value="0.01"
  await assert.rejects(run())
  assert.equal(created,1)
 })
 test("GoCardless "+tier+" requires a verified Bacs mandate before scheduling, never accepts a redirect as payment",async()=>{
  let br,sub,created=0,trial={},mandate="submitted"
  const fake=async(url,init)=>{
   const u=new URL(url)
   assert.equal(u.origin,"https://api-sandbox.gocardless.com")
   assert.equal(init.headers["GoCardless-Version"],"2015-07-06")
   const body=init.body&&JSON.parse(init.body)
   if(body)assert.ok(init.headers["Idempotency-Key"].startsWith(ref+"-"))
   switch(u.pathname){
    case "/billing_requests":return response({billing_requests:br={...body.billing_requests,id:"BRQ123",status:"pending"}})
    case "/billing_requests/BRQ123":return response({billing_requests:br})
    case "/billing_request_flows":{
     const landing=origin+"/payments?sandboxProvider=gocardless&sandboxPlan="+tier+"&sandboxStep="
     assert.equal(body.billing_request_flows.redirect_uri,landing+"return#sandbox")
     assert.equal(body.billing_request_flows.exit_uri,landing+"exit#sandbox")
     return response({billing_request_flows:{...body.billing_request_flows,authorisation_url:"https://pay-sandbox.gocardless.com/test"}})
    }
    case "/billing_requests/BRQ123/actions/fulfil":br.status="fulfilled";br.links={mandate_request_mandate:"MD123"};return response({billing_requests:br})
    case "/mandates/MD123":return response({mandates:{scheme:"bacs",id:"MD123",status:mandate}})
    case "/subscriptions":created++;return response({subscriptions:sub={...body.subscriptions,id:"SB123",status:"active"}})
    case "/subscriptions/SB123":return response({subscriptions:sub})
    default:assert.fail(u.pathname)
   }
  }
  const run=()=>runTrial(env,"gocardless",tier,ref,{...trial},origin,async x=>{trial=x},fake)
  assert.equal((await run()).stage,"approval")
  br.status="ready_to_fulfil"
  assert.equal((await run()).stage,"pending")
  assert.equal((await run()).stage,"pending")
  assert.equal(created,0)
  mandate="active"
  assert.deepEqual(await run(),{stage:"active"})
  assert.equal(sub.amount,pence)
  assert.deepEqual(await run(),{stage:"active"})
  assert.equal(created,1)
  sub.currency="USD"
  await assert.rejects(run())
  br.metadata.test_ref="another"
  await assert.rejects(run())
 })
}

const {readCollections}=require("../app/lib/gateway-sandbox.ts")
const {summarise}=require("../app/lib/test-collections.ts")
const bank={id:"PM100",status:"confirmed",amount:499,amount_refunded:0,currency:"GBP",links:{subscription:"SB1234"}}
const wallet={id:"tx1",status:"COMPLETED",amount_with_breakdown:{gross_amount:{currency_code:"GBP",value:"4.99"}},payer_email:"private@example.org"}
test("PayPal reads only the last 30 days for the matched test subscription and omits payer data",async()=>{
 const trial={subscription:"I-1234",plan:"P-1234"}
 const calls=[]
 const fake=async(url,init)=>{
  const u=new URL(url)
  assert.equal(u.origin,"https://api-m.sandbox.paypal.com")
  assert.equal(init.redirect,"error")
  calls.push([init.method,u.pathname])
  if(u.pathname.endsWith("/token"))return response({token_type:"Bearer",access_token:"mock"})
  if(u.pathname.endsWith("/I-1234"))return response({id:trial.subscription,plan_id:trial.plan,custom_id:ref})
  assert.equal(Date.parse(u.searchParams.get("end_time"))-Date.parse(u.searchParams.get("start_time")),30*86400000)
  return response({transactions:["COMPLETED","PENDING","DECLINED","PARTIALLY_REFUNDED"].map((status,i)=>({...wallet,status,id:"tx"+i})),total_pages:2})
 }
 assert.deepEqual(await readCollections(env,"paypal","essential",ref,trial,fake),
   {collected:1,pending:1,failed:1,reversed:1,partial:true})
 const path="/v1/billing/subscriptions/I-1234"
 assert.deepEqual(calls,[["POST","/v1/oauth2/token"],["GET",path],["GET",path+"/transactions"]])
 await assert.rejects(readCollections(env,"paypal","essential","b".repeat(32),trial,fake))
 await assert.rejects(readCollections(env,"paypal","essential",ref,{...trial,plan:"P-4567"},fake))
 assert.equal(calls.filter(c=>c[1].endsWith("/transactions")).length,1)
})
test("GoCardless checks only the linked sandbox subscription, separating chargebacks and partial refunds",async()=>{
 const fake=async(url,init)=>{
  assert.equal(init.method,"GET")
  assert.equal(new URL(url).origin,"https://api-sandbox.gocardless.com")
  if(url.endsWith("/subscriptions/SB1234"))return response({subscriptions:{id:"SB1234",metadata:{test_ref:ref},amount:499,currency:"GBP",interval_unit:"monthly",interval:1}})
  assert.ok(url.endsWith("/payments?subscription=SB1234&limit=100"))
  return response({payments:[bank,{...bank,id:"PM101",status:"submitted"},{...bank,id:"PM102",status:"cancelled"},
    {...bank,id:"PM103",status:"charged_back"},{...bank,id:"PM104",status:"paid_out",amount_refunded:1}],meta:{cursors:{after:"more"}}})
 }
 const trial={subscription:"SB1234"}
 assert.deepEqual(await readCollections(env,"gocardless","essential",ref,trial,fake),
  {collected:1,pending:1,failed:1,reversed:2,partial:true})
 await assert.rejects(readCollections(env,"gocardless","premium",ref,trial,fake))
 await assert.rejects(readCollections(env,"gocardless","essential","b".repeat(32),trial,fake))
})
test("Collection checks reject ambiguous histories and stay offline outside the preview",async()=>{
 for(const patch of [{amount:999},{currency:"USD"},{links:{subscription:"SB5678"}},{amount_refunded:500},{status:"unknown"}])
  assert.throws(()=>summarise("gocardless",{payments:[{...bank,...patch}]},"SB1234",499))
 for(const gross of [{currency_code:"GBP",value:"4.990"},{currency_code:"EUR",value:"4.99"},{currency_code:"GBP",value:"9.99"}])
  assert.throws(()=>summarise("paypal",{transactions:[{...wallet,amount_with_breakdown:{gross_amount:gross}}]},"I-1234",499))
 assert.throws(()=>summarise("paypal",{transactions:[wallet,wallet]},"I-1234",499))
 assert.deepEqual(summarise("paypal",{transactions:[]},"I-1234",499),{collected:0,pending:0,failed:0,reversed:0,partial:false})
 let calls=0
 for(const method of ["paypal","gocardless"]){
  await assert.rejects(readCollections({...env,VERCEL_ENV:"production"},method,"essential",ref,
   {subscription:method==="paypal"?"I-1234":"SB1234"},async()=>{calls++}))
 }
 assert.equal(calls,0)
})

const {checkConnection}=require("../app/lib/gateway-sandbox.ts")
test("Connection checks use only sandbox authentication and reads and withhold provider data",async()=>{
 const requests=[]
 const fake=async(url,opts)=>{
  requests.push([url,opts.method])
  assert.equal(opts.redirect,"error")
  assert.equal(opts.cache,"no-store")
  if(url.endsWith("token"))return response({token_type:"Bearer",access_token:"fixture"})
  if(url.includes("billing/plans"))return response({plans:[]})
  return response({creditors:[{id:"CR_PRIVATE"}]})
 }
 for(const method of ["paypal","gocardless"])
  assert.deepEqual(await checkConnection(env,method,fake),{connected:true,method})
 assert.deepEqual(requests,[
  ["https://api-m.sandbox.paypal.com/v1/oauth2/token","POST"],
  ["https://api-m.sandbox.paypal.com/v1/billing/plans?page_size=1","GET"],
  ["https://api-sandbox.gocardless.com/creditors?limit=1","GET"]
 ])
})
test("Connection checks reject absent keys, production, redirects, invalid auth and malformed replies",async()=>{
 let count=0
 for(const method of ["paypal","gocardless"]){
  for(const cfg of [{},{...env,VERCEL_ENV:"production"},{...env,KINSESO_BILLING_MODE:"live"}])
   await assert.rejects(checkConnection(cfg,method,()=>{count++}))
  await assert.rejects(checkConnection(env,method,async()=>new Response("",{status:302})))
  await assert.rejects(checkConnection(env,method,async()=>response({})))
 }
 assert.equal(count,0)
})

test("Automatic six-plan review reads only the verified owner's sandbox records and removes provider identifiers",async()=>{
 const {gatewayReview}=require("../app/lib/gateway-review.ts")
 const owner="9".repeat(32)
 const fake=async(url,init)=>{
  const path=new URL(url).pathname
  if(path==="/v1/oauth2/token")return response({access_token:"secret",token_type:"Bearer"})
  assert.equal(init.method,"GET")
  if(path==="/creditors")return response({creditors:[]})
  if(path==="/v1/billing/plans")return response({plans:[]})
  if(path==="/subscriptions/SB1234")return response({subscriptions:{id:"SB1234",metadata:{test_ref:ref},amount:499,currency:"GBP",interval_unit:"monthly",interval:1}})
  if(path==="/payments")return response({payments:[bank]})
  throw Error("Unexpected route")
 }
 const rows=[{slot:owner+"-gocardless-essential",ref,state:{subscription:"SB1234"}},
  {slot:owner+"-paypal-professional",ref,state:{approval:"https://example.invalid"}},
  {slot:"other-gocardless-premium",ref,state:{subscription:"SB5678"}}]
 const result=await gatewayReview(env,owner,rows,fake)
 assert.deepEqual(result.checks.map(x=>x.stage),["new","incomplete","new","checked","new","new"])
 assert.equal(result.checks[3].counts.collected,1)
 for(const raw of ["SB1234","SB5678","secret","example.invalid",ref,owner])assert.ok(!JSON.stringify(result).includes(raw))
 const offline=await gatewayReview({...env,GOCARDLESS_SANDBOX_TOKEN:""},owner,rows,async()=>{throw Error()})
 assert.deepEqual(offline.checks.map(x=>x.stage),["unavailable","unavailable","unavailable","missing","missing","missing"])
 await assert.rejects(gatewayReview({...env,VERCEL_ENV:"production"},owner,rows,fake))
 await assert.rejects(gatewayReview(env,owner,[rows[0],rows[0]],fake))
})
