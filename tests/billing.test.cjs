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
 const account={userId:"local",stripeCustomerId:"cus_test"}
 const db={
  billingAccount:{
   findUnique:async({where})=>where.stripeCustomerId===account.stripeCustomerId?account:null,
   update:async({data})=>Object.assign(account,data)
  },
  billingWebhookEvent:{createMany:async({data:[{id}]})=>{
   if(seen.has(id))return {count:0}
   seen.add(id)
   return {count:1}
  }},
  $transaction:fn=>fn(db)
 }
 const item={price:{id:"price_test"}}
 const start=Math.floor(Date.now()/1000)
 const sub={customer:"cus_test",items:{data:[item]},status:"trialing",trial_start:start,trial_end:start+3600}
 const deps={
  "./entitlements":require("../app/lib/entitlements.ts"),
  "@/lib/prisma":{prisma:db},
  "@/app/lib/stripe-signature":require("../app/lib/stripe-signature.ts"),
  "@/app/lib/stripe-billing":{
   stripeConfig:()=>({secret,isLive:false,prices:{essential:"price_test"}}),
   stripeRequest:async()=>sub
  }
 }
 const {POST}=load("app/api/billing/webhook/route.ts",deps)
 const {hasPaidAccess}=load("app/lib/billing-access.ts",deps)
 async function deliver(id,live=false,key=secret){
  const type=sub.status==="canceled"?"customer.subscription.deleted":"customer.subscription.updated"
  const body=JSON.stringify({id,livemode:live,type,data:{object:{id:"sub_test"}}})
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
 assert.equal(await deliver("charge"),200)
 assert.equal(account.accessUntil.getTime(),sub.current_period_end*1000)
 delete sub.current_period_end
 item.current_period_end=start+172800
 assert.equal(await deliver("charge"),200)
 assert.equal(account.accessUntil.getTime(),(start+86400)*1000)
 assert.equal(await deliver("renew"),200)
 assert.equal(account.accessUntil.getTime(),item.current_period_end*1000)
 assert.equal(hasPaidAccess(account),true)
 assert.equal(hasPaidAccess(account,account.accessUntil),false)
 sub.status="canceled"
 assert.equal(await deliver("cancel"),200)
 assert.equal(hasPaidAccess(account),false)
 assert.equal(seen.size,4)
})

test("subscription estimates exclude expired, trial, past due and unknown plans",()=>{
 const {subscriptionSummary}=require("../app/lib/subscription-summary.ts")
 const active={plan:"essential",status:"active",total:1,current:true}
 assert.deepEqual(subscriptionSummary([active,{...active,plan:"professional"},{...active,plan:"premium"},
  {...active,status:"trialing"},{...active,status:"past_due"},{...active,status:"canceled"},
  {...active,current:false},{...active,plan:"invalid"}]),
  {active:3,monthlyPence:3997,trialing:1,pastDue:1,canceled:1})
})
