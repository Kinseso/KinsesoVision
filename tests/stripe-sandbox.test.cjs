const {test}=require("node:test")
const assert=require("node:assert/strict")
const {randomUUID,createHmac}=require("node:crypto")

test("sandbox receiver validates raw signatures and isolates test deliveries",async t=>{
  const {default:receiver}=await import("../scripts/stripe-sandbox/receiver.mjs")
  const env={...process.env,STRIPE_TEST_WEBHOOK_SECRET:randomUUID(),
    BILLING_SANDBOX_DB:"postgresql://kinseso_test_receiver@ep-old-wind-test.eu-west-2.aws.neon.tech/neondb"}
  t.mock.property(process,"env",env)
  const event={id:"evt_test",type:"customer.subscription.updated",livemode:false,
    data:{object:{livemode:false,customer:"cus_test",id:"sub_test",metadata:{private:"omit"}}}}
  const now=Math.floor(Date.now()/1000)
  const send=(data=event,time=now,extra="",path="/api/billing/webhook")=>{
    const raw=JSON.stringify(data)
    const sig=createHmac("sha256",env.STRIPE_TEST_WEBHOOK_SECRET).update(time+"."+raw).digest("hex")
    return receiver.fetch(new Request("https://example.invalid"+path,{method:"POST",
      headers:{"stripe-signature":"t="+time+",v1="+sig},body:raw+extra}))
  }
  const db=t.mock.method(global,"fetch",async()=>Response.json({rows:[{result:"duplicate"}]}))
  assert.equal((await send(event,now," ")).status,400)
  assert.equal((await send(event,now-301)).status,400)
  assert.equal((await send({...event,livemode:true})).status,400)
  assert.equal((await send(event,now,"","/")).status,404)
  assert.equal(db.mock.callCount(),0)
  assert.equal((await send()).status,200)
  const [url,request]=db.mock.calls[0].arguments
  assert.equal(url,"https://ep-old-wind-test.eu-west-2.aws.neon.tech/sql")
  assert.equal(request.redirect,"error")
  assert.ok(!request.body.includes("metadata"))
  env.BILLING_SANDBOX_DB="postgresql://kinseso_test_receiver@example.invalid/neondb"
  assert.equal((await send()).status,503)
  assert.equal(db.mock.callCount(),1)
})
