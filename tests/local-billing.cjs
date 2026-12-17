// Actual webhook handler, HMAC, advisory locks, receipts, PostgreSQL and entitlements.
// Stripe subscription GETs are local fixtures. There is no network provider or charge.
const assert=require("node:assert/strict")
const {randomUUID,createHmac}=require("node:crypto")
const ts=require("typescript")
const {readFileSync}=require("node:fs")
const {activeTier}=require("../app/lib/entitlements.ts")
const {defaults}=require("../app/lib/business-settings.ts")
assert.match(process.env.DATABASE_URL||"",/^postgresql:\/\/qa@127\.0\.0\.1:55437\/qa_[a-f0-9]{24}$/)
assert.equal(process.env.VERCEL_ENV,"preview")
assert.equal(process.env.KINSESO_BILLING_MODE,"test")
const db=new (require("@prisma/client").PrismaClient)()
const id=()=>randomUUID().replaceAll("-","")
const secret=randomUUID()
const subs=new Map()
function load(file,modules){
 const api={}
 const js=ts.transpileModule(readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 new Function("exports","require",js)(api,key=>{assert.ok(Object.hasOwn(modules,key),key);return modules[key]})
 return api
}
process.env.STRIPE_TEST_SECRET_KEY=["sk","test",id()].join("_")
process.env.STRIPE_TEST_WEBHOOK_SECRET=secret
const billing=load("app/lib/stripe-billing.ts",{"../payments/config":{},"./commercial":{},"./entitlements":{}})
const cfg=billing.stripeConfig()
assert.equal(cfg.isLive,false)
const {POST}=load("app/api/billing/webhook/route.ts",{
 "next/server":require("next/server"),"@/lib/prisma":{prisma:db},
 "@/app/lib/stripe-signature":require("../app/lib/stripe-signature.ts"),
 "@/app/lib/stripe-billing":{stripeConfig:billing.stripeConfig,stripeRequest:async path=>{
   assert.ok(subs.has(path));return structuredClone(subs.get(path))
 }}
})
async function run(plan,pence){
 const settings=defaults(),tier=settings.plans[plan]
 assert.deepEqual([tier.period,tier.pence,settings.trialDays],["month",pence,14])
 const userId=id(),customer="cus_"+id(),sub="sub_"+id(),now=Math.floor(Date.now()/1000)
 const trial=now+14*86400,first=trial+31*86400,renewal=first+30*86400
 await db.user.create({data:{id:userId,email:userId+"@example.invalid",name:"Billing QA",password:"disabled"}})
 await db.billingAccount.create({data:{userId,stripeCustomerId:customer}})
 const account=()=>db.billingAccount.findUniqueOrThrow({where:{userId}})
 const item={price:{id:cfg.prices[plan],currency:"gbp",unit_amount:pence,recurring:{interval:"month"}}}
 const state={customer,id:sub,livemode:false,items:{data:[item]},status:"trialing",trial_start:now,trial_end:trial}
 Object.defineProperty(state,"latest_invoice",{enumerable:true,get:()=>({
  status:"paid",livemode:false,customer,subscription:sub,currency:"gbp",amount_paid:pence,
  amount_due:pence,amount_remaining:0,lines:{data:[{price:item.price,amount:pence,period:{end:item.current_period_end}}]}
 })})
 subs.set("subscriptions/"+sub+"?expand[]=latest_invoice",state)
 const created="evt_"+id()
 async function send(event="evt_"+id(),type="updated",extra="",live=false){
  const body=JSON.stringify({id:event,type:"customer.subscription."+type,livemode:live,data:{object:{id:sub}}})
  const t=Math.floor(Date.now()/1000)
  const sig=createHmac("sha256",secret).update(t+"."+body).digest("hex")
  return (await POST(new Request("http://localhost/api/billing/webhook",{method:"POST",body:body+extra,headers:{"stripe-signature":"t="+t+",v1="+sig}}))).status
 }
 const at=t=>new Date(t*1000)
 assert.equal(await send(created,"created"," "),400)
 assert.equal(await send(created,"created","",true),400)
 assert.equal(activeTier(await account()),null)
 assert.deepEqual(await Promise.all([send(created,"created"),send(created,"created")]),[200,200])
 assert.equal(await db.billingWebhookEvent.count({where:{id:created}}),1)
 const initial=await account()
 assert.equal(activeTier(initial,at(trial-1)),plan)
 assert.equal(activeTier(initial,at(trial)),null)
 assert.equal(initial.trialUsedAt.getTime(),now*1000)
 state.status="active"
 const retry="evt_"+id()
 assert.equal(await send(retry),503)
 assert.equal(await db.billingWebhookEvent.count({where:{id:retry}}),0)
 item.current_period_end=first
 assert.equal(await send(retry),200)
 assert.equal(activeTier(await account(),at(first-1)),plan)
 item.current_period_end=renewal
 assert.equal(await send(),200)
 assert.equal(activeTier(await account(),at(first)),plan)
 assert.equal(activeTier(await account(),at(renewal)),null)
 state.status="past_due"
 assert.equal(await send(),200)
 assert.equal(activeTier(await account(),at(first)),null)
 state.status="active"
 assert.equal(await send(),200)
 assert.equal(activeTier(await account(),at(first)),plan)
 state.status="canceled"
 assert.equal(await send(undefined,"deleted"),200)
 state.status="active"
 assert.equal(await send(undefined,"created"),200)
 const final=await account()
 assert.equal(final.status,"canceled")
 assert.equal(activeTier(final,at(first)),null)
 assert.equal(final.trialUsedAt.getTime(),now*1000)
 console.log(tier.name,pence,"pence • signature, mode, concurrent replay, expiry, retry, renewal, delinquency, recovery, cancellation and stale creation passed")
}
;(async()=>{for(const [plan,pence] of Object.entries({essential:499,professional:999,premium:2499}))await run(plan,pence)})().finally(()=>db.$disconnect())
