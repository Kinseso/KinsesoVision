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
    case "/billing_request_flows":return response({billing_request_flows:{...body.billing_request_flows,authorisation_url:"https://pay-sandbox.gocardless.com/test"}})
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
