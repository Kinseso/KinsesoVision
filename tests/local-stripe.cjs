// Only loaded by local-provider.cjs inside the disposable Next.js test server.
// No transport is used. The test supplies the canonical subscription response.
const assert=require("node:assert/strict")
const {readFileSync,writeFileSync}=require("node:fs")
const {join}=require("node:path")
const dir=process.env.QA_STRIPE_DIR
assert.equal(process.env.KINSESO_BILLING_MODE,"test")
assert.equal(process.env.KINSESO_BILLING_SANDBOX,"true")
assert.equal(process.env.KINSESO_BILLING_ORIGIN,"http://localhost:3456")
const customer="cus_localfixture"
const read=name=>JSON.parse(readFileSync(join(dir,name),"utf8"))
const save=(name,value)=>writeFileSync(join(dir,name),JSON.stringify(value),{mode:0o600})
const sessions=new Map()

module.exports=function mockStripe(path,init){
 const form=new URLSearchParams(init?.body)
 if(path==="/v1/customers")return Response.json({id:customer})
 if(path==="/v1/checkout/sessions"){
  assert.equal(form.get("customer"),customer)
  assert.equal(form.get("mode"),"subscription")
  assert.equal(form.get("subscription_data[trial_period_days]"),"14")
  assert.equal(form.get("subscription_data[trial_settings][end_behavior][missing_payment_method]"),"cancel")
  assert.equal(form.get("line_items[0][quantity]"),"1")
  const id="cs_test_"+(sessions.size+1)
  const session={id,customer,status:"open",mode:"subscription",livemode:false,
    metadata:{terms:form.get("metadata[terms]")},url:"https://checkout.stripe.com/test/"+id}
  sessions.set(path+"/"+id,session)
  save("checkout.json",{id,customer,price:form.get("line_items[0][price]")})
  return Response.json(session)
 }
 if(sessions.has(path))return Response.json(sessions.get(path))
 if(path==="/v1/subscriptions/sub_localfixture")return Response.json(read("subscription.json"))
 if(path==="/v1/billing_portal/sessions"){
  assert.equal(form.get("customer"),customer)
  assert.equal(form.get("flow_data[type]"),"subscription_update_confirm")
  assert.equal(form.get("flow_data[subscription_update_confirm][subscription]"),"sub_localfixture")
  assert.equal(form.get("flow_data[subscription_update_confirm][items][0][id]"),"si_fixture")
  save("change.json",{price:form.get("flow_data[subscription_update_confirm][items][0][price]")})
  return Response.json({url:"https://billing.stripe.com/test/fixture",livemode:false,customer})
 }
 throw Error("Unexpected local Stripe operation")
}
