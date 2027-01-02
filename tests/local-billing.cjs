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
assert.equal(process.env.TRUSTCLOUD_DISPOSABLE_POSTGRES,"yes")
assert.equal(process.env.VERCEL_GIT_COMMIT_REF,"trustcloud-development")
assert.equal(process.env.STRIPE_LIVE_SECRET_KEY,undefined)
assert.equal(process.env.STRIPE_LIVE_WEBHOOK_SECRET,undefined)
const db=new (require("@prisma/client").PrismaClient)()
const id=()=>randomUUID().replaceAll("-","")
const secret=randomUUID()
const subs=new Map()
let fixtureCalls=0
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
// Exercise the actual production Stripe request function with a *strict* local fetch
// replacement. No fallback to network, and no real secret or provider action.
globalThis.fetch=async (input,init)=>{
 const url=new URL(typeof input==="string"?input:input.url??String(input))
 assert.equal(url.origin,"https://api.stripe.com")
 assert.equal(init.method,"GET")
 assert.equal(init.body,undefined)
 assert.equal(init.headers.Authorization,"Bearer "+process.env.STRIPE_TEST_SECRET_KEY)
 assert.equal(init.headers["Stripe-Version"],"2025-02-24.acacia")
 assert.equal(init.redirect,"error")
 assert.match(url.pathname,/^\/v1\/subscriptions\/sub_[a-f0-9]+$/)
 const path=url.pathname.slice(4)+url.search
 assert.ok(subs.has(path),"Unknown fixture subscription")
 fixtureCalls++
 return Response.json(structuredClone(subs.get(path)))
}

const {POST}=load("app/api/billing/webhook/route.ts",{
 "next/server":require("next/server"),"@/lib/prisma":{prisma:db},
 "@/app/lib/stripe-signature":require("../app/lib/stripe-signature.ts"),
 "@/app/lib/stripe-billing":billing
})
const settingsModule=require("../app/lib/business-settings.ts")
const configStore=load("app/lib/config-store.ts",{
 "@/lib/prisma":{prisma:db},"./business-settings":settingsModule,"./stripe-billing":billing,
 "../payments/config":require("../app/payments/config.ts"),"node:crypto":require("node:crypto")
})
const access=load("app/lib/billing-access.ts",{
 "./config-store":configStore,"./business-settings":settingsModule,"@/lib/prisma":{prisma:db},
 "./entitlements":require("../app/lib/entitlements.ts")
})
let requestUser=null
const {GET}=load("app/api/billing/status/route.ts",{
 "next-auth":{getServerSession:async()=>requestUser?{user:{id:requestUser}}:null},
 "@/app/lib/auth":{authOptions:{}},"@/app/lib/billing-access":access,"next/server":require("next/server")
})
async function status(user,expectedPlan,expectedStatus){
 requestUser=user
 const result=await GET()
 if(!user){assert.equal(result.status,401);return}
 assert.equal(result.status,200)
 assert.equal(result.headers.get("cache-control"),"private, no-store")
 const data=await result.json()
 assert.equal(data.plan,expectedPlan)
 assert.equal(data.status,expectedStatus)
 assert.equal(data.paid,expectedPlan!=="free")
 assert.equal(data.limits.cameras,expectedPlan==="free"?0:defaults().plans[expectedPlan].cameras)
 assert.doesNotMatch(JSON.stringify(data),/cus_|sub_|@example.invalid/)
}
async function run(plan,pence){
 const settings=defaults(),tier=settings.plans[plan]
 assert.deepEqual([tier.period,tier.pence,settings.trialDays],["month",pence,14])
 const userId=id(),customer="cus_"+id(),sub="sub_"+id(),now=Math.floor(Date.now()/1000)
 const trial=now+14*86400,first=trial+31*86400,renewal=first+30*86400,later=renewal+30*86400
 await db.user.create({data:{id:userId,email:userId+"@example.invalid",name:"Billing QA",password:"disabled"}})
 await db.billingAccount.create({data:{userId,stripeCustomerId:customer}})
 const account=()=>db.billingAccount.findUniqueOrThrow({where:{userId}})
 const item={price:{id:cfg.prices[plan],currency:"gbp",unit_amount:pence,recurring:{interval:"month"}}}
 const state={customer,id:sub,livemode:false,items:{data:[item]},status:"trialing",trial_start:now,trial_end:trial}
 let invoiceStatus="paid"
 Object.defineProperty(state,"latest_invoice",{enumerable:true,get:()=>({
  status:invoiceStatus,livemode:false,customer,subscription:sub,currency:"gbp",
  amount_paid:invoiceStatus==="paid"?pence:0,amount_due:pence,amount_remaining:invoiceStatus==="paid"?0:pence,
  lines:{data:[{price:item.price,amount:pence,period:{end:item.current_period_end}}]}
 })})
 subs.set("subscriptions/"+sub+"?expand[]=latest_invoice",state)
 const created="evt_"+id()
 async function send(event="evt_"+id(),type="updated",extra="",live=false,object=null){
  const name=type.startsWith("invoice.")?type:"customer.subscription."+type
  const invoice=name.startsWith("invoice.")
  const body=JSON.stringify({id:event,type:name,livemode:live,data:{object:object??(invoice?{parent:{subscription_details:{subscription:sub}}}:{id:sub})}})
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
 await status(null);await status(userId,plan,"trialing")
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

 // No paid evidence for the next period: a failed/action-required/finalization event
 // alone must neither manufacture an extension nor remove an already-paid period.
 item.current_period_end=later
 invoiceStatus="open"
 const failure="evt_"+id()
 assert.deepEqual(await Promise.all([send(failure,"invoice.payment_failed"),send(failure,"invoice.payment_failed")]),[200,200])
 assert.equal(await db.billingWebhookEvent.count({where:{id:failure}}),1)
 const old=await account()
 assert.equal(old.accessUntil.getTime(),renewal*1000)
 assert.equal(activeTier(old,at(renewal-1)),plan)
 assert.equal(activeTier(old,at(renewal)),null)
 assert.equal(await send(undefined,"invoice.payment_action_required"),200)
 assert.equal(await send(undefined,"invoice.finalization_failed","",false,{subscription:sub}),200)
 assert.equal((await account()).accessUntil.getTime(),renewal*1000)
 // Standalone invoice is not a subscription; forged mode is denied.
 const standalone="evt_"+id()
 assert.equal(await send(standalone,"invoice.finalization_failed","",false,{id:"in_standalone"}),200)
 assert.equal(await db.billingWebhookEvent.count({where:{id:standalone}}),0)
 assert.equal(await send(undefined,"invoice.payment_failed","",true),400)
 // A different fixture user must not receive this subscription or access.
 const outsider=id()
 await db.user.create({data:{id:outsider,email:outsider+"@example.invalid",name:"Other billing QA",password:"disabled"}})
 await db.billingAccount.create({data:{userId:outsider,stripeCustomerId:"cus_"+id()}})
 const other=await db.billingAccount.findUniqueOrThrow({where:{userId:outsider}})
 assert.equal(activeTier(other,at(renewal-1)),null)
 await status(outsider,"free","inactive");await status(userId,plan,"active")
 // Canonical delinquency is denied, even for authenticated owner; event type alone
 // is not trusted to determine status.
 state.status="past_due"
 assert.equal(await send(undefined,"invoice.payment_failed"),200)
 assert.equal(activeTier(await account(),at(renewal-1)),null)
 await status(userId,"free","past_due")
 state.status="active"
 assert.equal(await send(undefined,"invoice.payment_action_required"),200)
 assert.equal(activeTier(await account(),at(renewal-1)),null)
 // Actual paid, matching invoice permits recovery; old failure arriving afterwards
 // re-reads the newer canonical state and cannot revoke or extend it incorrectly.
 invoiceStatus="paid"
 assert.equal(await send(undefined,"invoice.paid"),200)
 assert.equal(activeTier(await account(),at(renewal)),plan)
 assert.equal(activeTier(await account(),at(later)),null)
 await status(userId,plan,"active");await status(outsider,"free","inactive")
 assert.equal(await send(undefined,"invoice.payment_failed"),200)
 assert.equal(activeTier(await account(),at(renewal)),plan)
 assert.equal((await account()).accessUntil.getTime(),later*1000)
 assert.equal(activeTier(await db.billingAccount.findUniqueOrThrow({where:{userId:outsider}}),at(renewal)),null)
 state.status="canceled"
 assert.equal(await send(undefined,"deleted"),200)
 state.status="active"
 assert.equal(await send(undefined,"created"),200)
 assert.equal(await send(undefined,"invoice.paid"),200)
 const final=await account()
 assert.equal(final.status,"canceled")
 assert.equal(activeTier(final,at(first)),null)
 assert.equal(final.trialUsedAt.getTime(),now*1000)
 await status(userId,"free","canceled");await status(outsider,"free","inactive")
 console.log(tier.name,pence,"pence • actual signed webhook + loopback PostgreSQL, mock-only Stripe GET, concurrent replay, trial/renew, failure/action/finalization, paid recovery, owner status-API isolation, terminal cancel passed")
}
;(async()=>{for(const [plan,pence] of Object.entries({essential:499,professional:999,premium:2499}))await run(plan,pence);assert.ok(fixtureCalls>0);console.log("All Stripe request traffic intercepted by local fixture; no external provider access:",fixtureCalls,"GETs")})().finally(()=>db.$disconnect())
