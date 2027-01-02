const {test}=require("node:test")
const assert=require("node:assert/strict")
const {readFileSync}=require("node:fs")
const ts=require("typescript")
const {createHmac,randomUUID}=require("node:crypto")

function load(path,dependencies){
 const code=ts.transpileModule(readFileSync(path,"utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
 }).outputText
 const api={}
 new Function("exports","require",code)(api,key=>dependencies[key]??require(key))
 return api
}

test("signed subscription lifecycle supports legacy and item period ends",async()=>{
 const secret=randomUUID()
 const seen=new Set()
 let locked=false
 const account={userId:"local",stripeCustomerId:"cus_test"}
 const db={
  $queryRaw:async(sql,id)=>{if(sql[0].includes("81233994")&&id==="sub_test")locked=true;return []},$executeRaw:async()=>1,
  billingAccount:{
   findUnique:async({where})=>where.stripeCustomerId===account.stripeCustomerId?account:null,
   update:async({data})=>Object.assign(account,data)
  },
  billingWebhookEvent:{createMany:async({data:[{id}]})=>{
   if(seen.has(id))return {count:0}
   seen.add(id)
   return {count:1}
  }},
  $transaction:fn=>{locked=false;return fn(db)}
 }
 const item={price:{id:"price_test"}}
 const start=Math.floor(Date.now()/1000)
 const sub={id:"sub_test",livemode:false,customer:"cus_test",items:{data:[item]},status:"trialing",trial_start:start,trial_end:start+3600}
 const deps={
  "./config-store":{},"./business-settings":require("../app/lib/business-settings.ts"),
  "./entitlements":require("../app/lib/entitlements.ts"),
  "@/lib/prisma":{prisma:db},
  "@/app/lib/stripe-signature":require("../app/lib/stripe-signature.ts"),
  "@/app/lib/stripe-billing":{
   stripeConfig:()=>({secret,isLive:false,prices:{essential:"price_test"}}),
   stripeRequest:async path=>{assert.ok(locked);assert.equal(path,"subscriptions/sub_test?expand[]=latest_invoice");return sub}
  }
 }
 const {POST}=load("app/api/billing/webhook/route.ts",deps)
 const {hasPaidAccess}=load("app/lib/billing-access.ts",deps)
 async function deliver(id,live=false,key=secret,invoiceType=null,object=null){
  const type=invoiceType??(id==="renew"?"invoice.paid":sub.status==="canceled"?"customer.subscription.deleted":"customer.subscription.updated")
  const body=JSON.stringify({id,livemode:live,type,data:{object:object??(type.startsWith("invoice.")?{parent:{subscription_details:{subscription:"sub_test"}}}:{id:"sub_test"})}})
  const sig=createHmac("sha256",key).update(start+"."+body).digest("hex")
  return (await POST(new Request("http://localhost/api/billing/webhook",{
   method:"POST",body,headers:{"stripe-signature":"t="+start+",v1="+sig}
  }))).status
 }
 assert.equal(await deliver("bad",false,"wrong"),400)
 assert.equal(await deliver("live",true),400)
 assert.equal(await deliver("trial"),200)
 assert.equal(account.accessUntil.getTime(),sub.trial_end*1000)
 sub.status="active"
 assert.equal(await deliver("charge"),503)
 assert.equal(seen.size,1)
 sub.current_period_end=start+86400
 sub.latest_invoice={status:"paid",customer:sub.customer,subscription:sub.id,livemode:false,
  amount_paid:499,amount_due:499,amount_remaining:0,currency:"gbp",
  lines:{data:[{price:item.price,amount:499,period:{end:sub.current_period_end}}]}}
 assert.equal(await deliver("charge"),200)
 assert.equal(account.accessUntil.getTime(),sub.current_period_end*1000)
 delete sub.current_period_end
 item.current_period_end=start+172800
 assert.equal(await deliver("charge"),200)
 assert.equal(account.accessUntil.getTime(),(start+86400)*1000)
 const inv=sub.latest_invoice
 const line=inv.lines.data[0]
 const old=(start+86400)*1000
 // A previous settled period, wrong price, wrong customer or open invoice
 // must not unlock the next period.
 for(const [index,patch] of [{},{status:"open"},{customer:"cus_other"},{subscription:"sub_other"},{amount_paid:0},{paid_out_of_band:true},{livemode:true},{currency:"usd"},{amount_remaining:1}].entries()){
  sub.latest_invoice={...inv,...patch}
  assert.equal(await deliver("unsettled_"+index),200)
  assert.equal(account.accessUntil.getTime(),old)
  line.period.end=item.current_period_end
 }
 sub.latest_invoice={...inv,subscription:undefined,parent:{subscription_details:{subscription:sub.id}}}
 line.price=undefined
 line.pricing={price_details:{price:"price_other"}}
 assert.equal(await deliver("wrong_price"),200)
 assert.equal(account.accessUntil.getTime(),old)
 line.pricing.price_details.price="price_test"
 assert.equal(await deliver("renew"),200)
 assert.equal(account.accessUntil.getTime(),item.current_period_end*1000)
 assert.equal(hasPaidAccess(account),true)
 assert.equal(hasPaidAccess(account,account.accessUntil),false)
 // A failed invoice can arrive before subscription.updated; re-read, don't extend
 // a previously paid period until matching paid evidence exists.
 const approved=account.accessUntil.getTime()
 item.current_period_end+=86400
 line.period.end=item.current_period_end
 sub.latest_invoice={...inv,subscription:undefined,parent:{subscription_details:{subscription:sub.id}},status:"open",amount_paid:0,amount_remaining:499}
 assert.equal(await deliver("invoice_failure",false,secret,"invoice.payment_failed",{subscription:"sub_test"}),200)
 assert.equal(account.accessUntil.getTime(),approved)
 assert.equal(hasPaidAccess(account,new Date(approved)),false)
 assert.equal(await deliver("invoice_failure",false,secret,"invoice.payment_failed",{subscription:"sub_test"}),200)
 assert.equal(account.accessUntil.getTime(),approved)
 assert.equal(await deliver("invoice_action",false,secret,"invoice.payment_action_required"),200)
 assert.equal(await deliver("invoice_finalization",false,secret,"invoice.finalization_failed"),200)
 assert.equal(account.accessUntil.getTime(),approved)
 sub.status="past_due"
 assert.equal(await deliver("invoice_delinquent",false,secret,"invoice.payment_failed"),200)
 assert.equal(hasPaidAccess(account),false)
 sub.status="active"
 assert.equal(await deliver("invoice_recovery_pending",false,secret,"invoice.payment_action_required"),200)
 assert.equal(hasPaidAccess(account),false)
 sub.latest_invoice={...inv,subscription:undefined,parent:{subscription_details:{subscription:sub.id}}}
 assert.equal(await deliver("invoice_recovery_paid",false,secret,"invoice.paid"),200)
 assert.equal(account.accessUntil.getTime(),item.current_period_end*1000)
 assert.equal(hasPaidAccess(account),true)
 assert.equal(await deliver("old_failure",false,secret,"invoice.payment_failed"),200)
 assert.equal(account.accessUntil.getTime(),item.current_period_end*1000)
 assert.equal(hasPaidAccess(account),true)
 sub.status="canceled"
 assert.equal(await deliver("cancel"),200)
 assert.equal(hasPaidAccess(account),false)
 sub.status="active"
 assert.equal(await deliver("late"),200)
 assert.equal(account.status,"canceled")
 assert.equal(seen.size,22)
 // A terminal cancellation stays terminal even when a historical invoice message arrives.
 assert.equal(await deliver("late_failure",false,secret,"invoice.payment_failed",{subscription:"sub_test"}),200)
 assert.equal(account.status,"canceled")
 assert.equal(hasPaidAccess(account),false)
 // Standalone invoices do not map to a subscription or alter the ledger.
 const before=seen.size
 assert.equal(await deliver("standalone",false,secret,"invoice.finalization_failed",{id:"in_other"}),200)
 assert.equal(seen.size,before)
})

test("subscription estimates exclude expired, trial, past due and unknown plans",()=>{
 const {subscriptionSummary}=require("../app/lib/subscription-summary.ts")
 const active={plan:"essential",status:"active",total:1,current:true}
 assert.deepEqual(subscriptionSummary([active,{...active,plan:"professional"},{...active,plan:"premium"},
  {...active,status:"trialing"},{...active,status:"past_due"},{...active,status:"canceled"},
  {...active,current:false},{...active,plan:"invalid"}]),
  {active:3,monthlyPence:3997,trialing:1,pastDue:1,canceled:1})
})

test("checkout locks duplicate attempts, recovers expiry and preserves trial history",async()=>{
 const origin="https://preview.example"
 const account={userId:"fixture",stripeSubscriptionId:null,trialUsedAt:null,checkoutSessionId:null,checkoutReservedAt:null}
 const checkoutSessions=new Map()
 let calls=0
 const {POST}=load("app/api/billing/checkout/route.ts",{
  "next-auth":{getServerSession:async()=>({user:{id:"fixture"}})},"@/app/lib/auth":{},
  "@/app/lib/config-store":{current:async()=>({settings:require("../app/lib/business-settings.ts").defaults(),prices:{}})},
  "@/lib/prisma":{prisma:{billingAccount:{
   upsert:async()=>{},findUniqueOrThrow:async()=>({...account}),
   updateMany:async({where,data})=>{
    if(!Object.entries(where).every(([k,v])=>account[k]===v))return {count:0}
    Object.assign(account,data);return {count:1}
   },
   update:async({data})=>Object.assign(account,data)
  }}},
  "@/app/lib/stripe-billing":{
   checkoutConfig:()=>({origin,isLive:false,prices:{essential:"price1",professional:"price2"}}),
   stripeRequest:async(path,body)=>{
    if(path==="customers")return {id:"cus_1"}
    if(path==="checkout/sessions"){
     assert.equal(body.get("subscription_data[trial_period_days]"),"14")
     assert.equal(body.get("line_items[0][price]"),"price1")
     const id="cs_"+(++calls)
     const session={id,metadata:{terms:body.get("metadata[terms]")},url:"https://checkout.stripe.com/test/"+id,customer:"cus_1",mode:"subscription",livemode:false,status:"open"}
     checkoutSessions.set(id,session)
     return session
    }
    return checkoutSessions.get(path.split("/").pop())
   }
  }
 })
 const start=(from=origin,plan="essential")=>POST(new Request(origin+"/api/billing/checkout",{method:"POST",headers:{origin:from},body:new URLSearchParams({plan})}))
 assert.equal((await start("https://other.invalid")).status,403)
 assert.equal((await start(origin,"bogus")).status,400)
 const replies=await Promise.all([start(),start()])
 assert.deepEqual(replies.map(r=>r.status).sort(),[303,409])
 assert.equal((await start()).status,303)
 assert.equal(calls,1)
 assert.equal((await start(origin,"professional")).status,409)
 assert.equal(calls,1)
 checkoutSessions.get("cs_1").status="expired"
 assert.equal((await start()).status,303)
 assert.equal(calls,2)
 account.trialUsedAt=new Date()
 assert.equal((await start()).status,409)
 assert.equal(calls,2)
})

test("price change creates a separate GBP recurring price without mutating the old price",async()=>{
 const settings=require("../app/lib/business-settings.ts")
 const before={settings:settings.defaults(),revision:1,prices:{essential:"price_old"}}
 const calls=[]
 const {syncPrices}=load("app/lib/config-store.ts",{
  "@/lib/prisma":{},"./business-settings":settings,"../payments/config":require("../app/payments/config.ts"),
  "./stripe-billing":{stripeConfig:()=>({isLive:false,prices:{essential:"price_old"}}),stripeRequest:async(path,body,key)=>{
   calls.push(path)
   if(!body)return {product:"prod_1",currency:"gbp",livemode:false}
   assert.equal(body.get("unit_amount"),"599")
   assert.ok(key.startsWith("kinseso-price-"))
   return {active:true,id:"price_new",unit_amount:599,product:"prod_1",currency:"gbp",livemode:false,recurring:{interval:"month"}}
  }}
 })
 const next=settings.defaults()
 next.plans.essential.pence=599
 assert.equal((await syncPrices(before,next)).essential,"price_new")
 assert.deepEqual(calls,["prices/price_old","prices"])
 assert.equal(before.prices.essential,"price_old")
})

test("independent live catalog hold prevents Price requests while ordinary non-price config changes remain possible",async()=>{
 const settings=require("../app/lib/business-settings.ts")
 const before={settings:settings.defaults(true),revision:1,prices:{essential:"price_live_fixture"}}
 let requests=0
 const {syncPrices}=load("app/lib/config-store.ts",{
  "@/lib/prisma":{},"./business-settings":settings,"../payments/config":require("../app/payments/config.ts"),
  "./stripe-billing":{stripeConfig:()=>({isLive:true,prices:{essential:"price_live_fixture"}}),stripeRequest:async()=>{requests++;throw Error("Unexpected provider call")}}
 })
 assert.equal(require("../app/payments/config.ts").livePriceChangesAllowed(),false)
 const next=settings.defaults(true)
 next.alerts=false
 assert.deepEqual(await syncPrices(before,next),before.prices)
 next.plans.essential.pence=599
 await assert.rejects(syncPrices(before,next),/Live price changes are disabled/)
 assert.equal(requests,0)
 assert.equal(before.prices.essential,"price_live_fixture")
})

test("portal keeps billing management available while blocking unapproved plan changes",async()=>{
 const origin="https://www.kinsesogroups.co.uk"
 const settings=require("../app/lib/business-settings.ts").defaults(true)
 let approved=false,calls=0
 const {POST}=load("app/api/v1/billing-portal/route.ts",{
  "@/app/lib/config-store":{current:async()=>({settings})},
  "@/app/lib/business-settings":require("../app/lib/business-settings.ts"),
  "next-auth":{getServerSession:async()=>({user:{id:"fixture"}})},
  "@/app/lib/auth":{},
  "@/lib/prisma":{prisma:{billingAccount:{findUnique:async()=>({
   stripeCustomerId:"cus_test",stripeSubscriptionId:"sub_test",plan:"essential",status:"active"
  })}}},
  "@/app/lib/stripe-billing":{
   stripeConfig:()=>({isLive:true,prices:{professional:"price_pro"}}),
   checkoutConfig:()=>approved?{origin}:null,approvedForCheckout:async()=>approved,
   stripeRequest:async(path,body)=>{
    calls++
    if(path==="subscriptions/sub_test")return {id:"sub_test",customer:"cus_test",livemode:true,status:"active",items:{data:[{id:"si_test"}]}}
    assert.equal(path,"billing_portal/sessions")
    assert.equal(body.get("customer"),"cus_test")
    if(approved)assert.equal(body.get("flow_data[subscription_update_confirm][items][0][price]"),"price_pro")
    return {customer:"cus_test",livemode:true,url:"https://billing.stripe.com/fixture"}
   }
  }
 })
 const send=async(query="")=>(await POST(new Request(origin+"/api/v1/billing-portal"+query,{method:"POST",headers:{origin}}))).status
 assert.equal(await send("?plan=professional"),403)
 assert.equal(calls,0)
 assert.equal(await send(),303)
 approved=true
 settings.checkout=false
 assert.equal(await send("?plan=professional"),403)
 settings.checkout=true
 settings.upgrades=false
 assert.equal(await send("?plan=professional"),403)
 assert.equal(calls,1)
 settings.upgrades=true
 assert.equal(await send("?plan=professional"),303)
 assert.equal(calls,3)
})

function invoiceFixture(fetchPage,admin=true){
 const writes=[]
 const accounts=["A","B","C"].map(s=>({stripeCustomerId:"cus_"+s,stripeSubscriptionId:"sub_"+s}))
 const route=load("app/api/v1/insights/route.ts",{
  "next-auth":{getServerSession:async()=>({user:{id:"tester",staffVerified:true,adminVerified:admin}})},
  "@/app/lib/auth":{reference:()=>"test"},
  "@/lib/prisma":{prisma:{billingAccount:{findMany:async({skip})=>accounts.slice(skip)},$executeRaw:async(_,id)=>{writes.push(id);return 1}}},
  "@/app/lib/config-store":{},
  "@/app/lib/stripe-billing":{stripeConfig:()=>({isLive:false}),stripeRequest:path=>fetchPage(new URL(path,"https://example.invalid").searchParams)},
  "@/app/lib/accountLimits":{allowAttempt:async()=>true}
 })
 return {writes,post:(offset=0,cursor="",origin="https://example.invalid")=>route.POST(new Request("https://example.invalid/api/v1/insights?offset="+offset,{
  method:"POST",headers:{origin,...(cursor?{"x-invoice-cursor":cursor}:{})}
 }))}
}
test("admin reconciliation resumes a 101-invoice subscription and clears its cursor before the next account",async()=>{
 const calls=[]
 const {post,writes}=invoiceFixture(q=>{
  const sub=q.get("subscription"),after=q.get("starting_after")
  calls.push([sub,after])
  const row=n=>({id:"in_"+sub.slice(-1)+n,livemode:false,customer:q.get("customer"),subscription:sub,lines:{data:[{price:{id:"price_a"}}]},status:"paid",amount_paid:499,currency:"gbp",created:1})
  if(sub==="sub_B"&&!after)return {data:Array.from({length:100},(_,i)=>row(i)),has_more:true}
  return {data:[row(100),{...row(101),livemode:true}],has_more:false}
 })
 const first=await (await post()).json()
 assert.deepEqual(first,{offset:1,cursor:"in_B99",checked:101,skipped:1,more:true})
 const last=await (await post(first.offset,first.cursor)).json()
 assert.deepEqual(last,{offset:3,cursor:null,checked:2,skipped:2,more:false})
 assert.deepEqual(calls,[["sub_A",null],["sub_B",null],["sub_B","in_B99"],["sub_C",null]])
 assert.equal(new Set(writes).size,103)
 assert.equal(writes.length,103)
})
test("reconciliation rejects unverified staff, bad origins, invalid offsets and stalled Stripe pages",async()=>{
 let count=0
 const page=()=>{count++;return {data:[{id:"in_X"}],has_more:true}}
 assert.equal((await invoiceFixture(page,false).post()).status,403)
 const {post,writes}=invoiceFixture(page)
 assert.equal((await post(0,"","https://other.invalid")).status,403)
 for(const offset of [-1,1.5,"NaN"])assert.equal((await post(offset)).status,400)
 assert.equal((await post(1,"not-an-invoice")).status,400)
 assert.equal(count,0)
 assert.equal((await post(0,"in_X")).status,503)
 assert.deepEqual(writes,[])
})

test("Live subscription checkout stays locked even with launch flags and valid-looking credentials",t=>{
 t.mock.property(process,"env",{...process.env,VERCEL_ENV:"production",VERCEL_GIT_COMMIT_REF:"main",KINSESO_BILLING_MODE:"live",KINSESO_LIVE_CHECKOUT:"true",KINSESO_RESOURCE_COSTS_APPROVED:"true",KINSESO_BILLING_SANDBOX:"false",KINSESO_BILLING_ORIGIN:"https://www.kinsesogroups.co.uk",STRIPE_LIVE_SECRET_KEY:"sk_live_"+randomUUID(),STRIPE_LIVE_WEBHOOK_SECRET:randomUUID()})
 const cfg=load("app/lib/stripe-billing.ts",{"./commercial":require("../app/lib/commercial.ts"),"./entitlements":require("../app/lib/entitlements.ts"),"../payments/config":require("../app/payments/config.ts")})
 assert.equal(cfg.stripeConfig().isLive,true)
 assert.equal(cfg.checkoutConfig(),null)
})
test("Subscription approval is bound to account, release and revision and fails closed",async()=>{
 const {eligible}=require("../app/lib/commercial.ts")
 const settings=require("../app/lib/business-settings.ts").defaults(true)
 const sha="a".repeat(40)
 const env={VERCEL_ENV:"production",VERCEL_GIT_COMMIT_REF:"main",VERCEL_GIT_COMMIT_SHA:sha,STRIPE_APPROVED_ACCOUNT:"acct_fixture",KINSESO_BILLING_MODE:"live",KINSESO_RESOURCE_COSTS_APPROVED:"true",KINSESO_SUBSCRIPTION_APPROVAL:"acct_fixture:"+sha+":5"}
 const requirements={disabled_reason:null,currently_due:[],past_due:[],pending_verification:[],errors:[]}
 const account={id:"acct_fixture",details_submitted:true,charges_enabled:true,payouts_enabled:true,capabilities:{card_payments:"active"},requirements}
 const read=async()=>account
 assert.equal(await eligible(env,5,settings,read),true)
 assert.equal(await eligible(env,6,settings,read),false)
 for(const patch of [{VERCEL_ENV:"preview"},{VERCEL_GIT_COMMIT_SHA:"b".repeat(40)},{KINSESO_SUBSCRIPTION_APPROVAL:""},{KINSESO_RESOURCE_COSTS_APPROVED:"false"}])assert.equal(await eligible({...env,...patch},5,settings,read),false)
 for(const patch of [{id:"acct_other"},{payouts_enabled:false},{charges_enabled:false},{requirements:{}},{requirements:{...requirements,pending_verification:["fixture"]}}])assert.equal(await eligible(env,5,settings,async()=>({...account,...patch})),false)
 assert.equal(await eligible(env,5,settings,async()=>{throw Error()}),false)
})
