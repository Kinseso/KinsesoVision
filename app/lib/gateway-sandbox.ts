import {sandboxLanding} from "./sandbox-return.ts"
import {summarise} from "./test-collections.ts"
import {monthlyPence} from "./subscription-summary.ts"

// Isolated rehearsals only. No code here can grant a plan or contact a live endpoint.
type Env=Record<string,string|undefined>
type Tier=keyof typeof monthlyPence
export type Method="paypal"|"gocardless"
export type Trial={product?:string;plan?:string;subscription?:string;request?:string;approval?:string;attempt?:number}
type Result={stage:"approval"|"pending"|"active"|"stopped";url?:string}
const paypal="https://api-m.sandbox.paypal.com"
const gc="https://api-sandbox.gocardless.com"
export function rehearsal(e:Env){
 return e.VERCEL_ENV==="preview"&&e.VERCEL_GIT_COMMIT_REF==="trustcloud-development"&&e.KINSESO_BILLING_MODE==="test"
}
export function gatewayKeys(e:Env){
 const valid=(s?:string)=>!!s&&s.length>=16&&!/\s/.test(s)
 return {paypal:rehearsal(e)&&valid(e.PAYPAL_SANDBOX_CLIENT_ID)&&valid(e.PAYPAL_SANDBOX_CLIENT_SECRET),
 gocardless:rehearsal(e)&&valid(e.GOCARDLESS_SANDBOX_TOKEN)&&e.GOCARDLESS_SANDBOX_TOKEN!.startsWith("sandbox_")}
}
function requireMatch(ok:unknown):asserts ok{
 if(!ok)throw Error("Sandbox response did not match this test")
}
function identifier(id:unknown,prefix:string):string{
 requireMatch(typeof id==="string"&&id.startsWith(prefix)&&/^[a-zA-Z0-9_-]{4,100}$/.test(id))
 return id
}
function approval(method:Method,value:unknown){
 requireMatch(typeof value==="string")
 const u=new URL(value)
 const allowed=method==="paypal"?["https://www.sandbox.paypal.com","https://sandbox.paypal.com"]:["https://pay-sandbox.gocardless.com"]
 requireMatch(allowed.includes(u.origin)&&!u.username&&!u.password)
 return u.href
}
async function sandboxClient(env:Env,method:Method,ref:string,send:typeof fetch){
 requireMatch(gatewayKeys(env)[method]&&/^[a-f0-9]{32}$/.test(ref))
 async function request(url:string,headers:Record<string,string>,body?:string){
  const res=await send(url,{method:body?"POST":"GET",body,headers,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)})
  if(!res.ok)throw Error("Sandbox provider unavailable")
  return res.json()
 }
 if(method==="paypal"){
  const basic=Buffer.from(env.PAYPAL_SANDBOX_CLIENT_ID+":"+env.PAYPAL_SANDBOX_CLIENT_SECRET).toString("base64")
  const auth=await request(paypal+"/v1/oauth2/token",{Authorization:"Basic "+basic,"Content-Type":"application/x-www-form-urlencoded"},"grant_type=client_credentials")
  requireMatch(auth.token_type==="Bearer"&&typeof auth.access_token==="string"&&auth.access_token.length>0)
  return (path:string,op?:string,body?:object)=>request(paypal+path,{
    Authorization:"Bearer "+auth.access_token,"Content-Type":"application/json",Prefer:"return=representation",
    ...(op?{"PayPal-Request-Id":ref+"-"+op}:{})
  },body?JSON.stringify(body):undefined)
 }
 return (path:string,op?:string,body?:object)=>request(gc+path,{
  Authorization:"Bearer "+env.GOCARDLESS_SANDBOX_TOKEN,"GoCardless-Version":"2015-07-06","Content-Type":"application/json",
  ...(op?{"Idempotency-Key":ref+"-"+op}:{})
 },body?JSON.stringify(body):undefined)
}

export async function readCollections(env:Env,method:Method,tier:Tier,ref:string,trial:Trial,send:typeof fetch=fetch){
 requireMatch(Object.hasOwn(monthlyPence,tier))
 const id=identifier(trial.subscription,method==="paypal"?"I-":"SB")
 const call=await sandboxClient(env,method,ref,send)
 const expected=monthlyPence[tier]
 if(method==="paypal"){
  const path="/v1/billing/subscriptions/"+id
  const sub=await call(path)
  requireMatch(sub.id===id&&sub.custom_id===ref&&sub.plan_id===identifier(trial.plan,"P-")&&!sub.plan_overridden&&Number(sub.quantity??1)===1)
  const end=Date.now()
  const range=new URLSearchParams({start_time:new Date(end-30*86400000).toISOString(),end_time:new Date(end).toISOString()})
  const payload=await call(path+"/transactions?"+range)
  return summarise(method,payload,id,expected)
 }
 const {subscriptions:sub}=await call("/subscriptions/"+id)
 requireMatch(sub.id===id&&sub.metadata?.test_ref===ref&&sub.amount===expected&&sub.currency==="GBP"&&sub.interval_unit==="monthly"&&sub.interval===1)
 const payload=await call("/payments?subscription="+id+"&limit=100")
 return summarise(method,payload,id,expected)
}

export async function runTrial(env:Env,method:Method,tier:Tier,ref:string,trial:Trial,origin:string,
  save:(state:Trial)=>Promise<void>,send:typeof fetch=fetch,limit?:2):Promise<Result>{
 requireMatch(limit===undefined||(method==="gocardless"&&limit===2))
 requireMatch(gatewayKeys(env)[method]&&Object.hasOwn(monthlyPence,tier)&&/^[a-f0-9]{32}$/.test(ref))
 requireMatch(/^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(origin))
 const pence=monthlyPence[tier],amount=(pence/100).toFixed(2)
 const label="Kinseso test "+tier+" GBP "+amount
 const landing=sandboxLanding(origin,method,tier,"return")
 const exit=sandboxLanding(origin,method,tier,"exit")
 const update=async(patch:Trial)=>{Object.assign(trial,patch);await save({...trial})}
 const call=await sandboxClient(env,method,ref,send)
 if(method==="paypal"){
  if(!trial.product){
   const item=await call("/v1/catalogs/products","p",{name:label,type:"SERVICE"})
   await update({product:identifier(item.id,"PROD-")})
  }
  if(!trial.plan){
   const item=await call("/v1/billing/plans","b",{name:label,product_id:trial.product,status:"ACTIVE",
    billing_cycles:[{frequency:{interval_unit:"MONTH",interval_count:1},tenure_type:"REGULAR",sequence:1,total_cycles:0,
      pricing_scheme:{fixed_price:{currency_code:"GBP",value:amount}}}],
    payment_preferences:{auto_bill_outstanding:false,payment_failure_threshold:1}})
   await update({plan:identifier(item.id,"P-")})
  }
  const plan=await call("/v1/billing/plans/"+identifier(trial.plan,"P-"))
  const c=plan.billing_cycles?.[0],price=c?.pricing_scheme?.fixed_price
  requireMatch(plan.id===trial.plan&&plan.status==="ACTIVE"&&plan.product_id===trial.product&&plan.billing_cycles?.length===1&&
    c?.tenure_type==="REGULAR"&&c.frequency?.interval_unit==="MONTH"&&c.frequency.interval_count===1&&
    price?.currency_code==="GBP"&&Number(price.value)===Number(amount))
  if(!trial.subscription){
   const item=await call("/v1/billing/subscriptions","s",{plan_id:trial.plan,custom_id:ref,
     application_context:{shipping_preference:"NO_SHIPPING",user_action:"SUBSCRIBE_NOW",return_url:landing,cancel_url:exit}})
   await update({subscription:identifier(item.id,"I-")})
   const link=item.links?.find((v:{rel:string})=>v.rel==="approve")
   if(link)await update({approval:approval(method,link.href)})
  }
  const sub=await call("/v1/billing/subscriptions/"+identifier(trial.subscription,"I-"))
  requireMatch(sub.id===trial.subscription&&sub.custom_id===ref&&sub.plan_id===trial.plan&&!sub.plan_overridden&&Number(sub.quantity??1)===1)
  if(sub.status==="ACTIVE")return {stage:"active"}
  if(sub.status==="APPROVAL_PENDING")return {stage:"approval",url:approval(method,trial.approval??sub.links?.find((l:{rel:string})=>l.rel==="approve")?.href)}
  return {stage:sub.status==="APPROVED"?"pending":"stopped"}
 }
 // Bacs needs a mandate before a separate subscriptions request.
 if(!trial.request){
  const {billing_requests:br}=await call("/billing_requests","r",{billing_requests:{mandate_request:{scheme:"bacs",currency:"GBP"},metadata:{test_ref:ref}}})
  await update({request:identifier(br.id,"BRQ")})
 }
 const {billing_requests:br}=await call("/billing_requests/"+identifier(trial.request,"BRQ"))
 requireMatch(br.id===trial.request&&br.metadata?.test_ref===ref&&br.mandate_request?.scheme==="bacs")
 if(br.status==="pending"){
  if(!trial.approval){
   const {billing_request_flows:flow}=await call("/billing_request_flows","f",{billing_request_flows:{
    redirect_uri:landing,exit_uri:exit,links:{billing_request:trial.request}}})
   requireMatch(flow.links?.billing_request===trial.request)
   await update({approval:approval(method,flow.authorisation_url)})
  }
  return {stage:"approval",url:approval(method,trial.approval)}
 }
 if(br.status==="ready_to_fulfil"){
  await call("/billing_requests/"+br.id+"/actions/fulfil","a",{data:{}})
  return {stage:"pending"}
 }
 if(br.status!=="fulfilled")return {stage:["cancelled","failed","expired"].includes(br.status)?"stopped":"pending"}
 const mandate=identifier(br.links?.mandate_request_mandate,"MD")
 const {mandates:m}=await call("/mandates/"+mandate)
 requireMatch(m.id===mandate&&m.scheme==="bacs")
 if(m.status!=="active")return {stage:["pending_submission","submitted","pending_customer_approval"].includes(m.status)?"pending":"stopped"}
 if(!trial.subscription){
  if(!trial.attempt)await update({attempt:Date.now()})
  requireMatch(Date.now()-trial.attempt!<5*3600_000)
  const {subscriptions:sub}=await call("/subscriptions","s",{subscriptions:{name:label,amount:pence,currency:"GBP",
    interval_unit:"monthly",interval:1,...(limit?{count:limit}:{}),metadata:{test_ref:ref},links:{mandate}}})
  await update({subscription:identifier(sub.id,"SB")})
 }
 const {subscriptions:sub}=await call("/subscriptions/"+identifier(trial.subscription,"SB"))
 requireMatch(sub.id===trial.subscription&&sub.links?.mandate===mandate&&sub.metadata?.test_ref===ref&&sub.amount===pence&&
   sub.currency==="GBP"&&sub.interval_unit==="monthly"&&sub.interval===1&&(limit===undefined||sub.count===limit))
 return {stage:sub.status==="active"?"active":sub.status==="pending_customer_approval"?"pending":"stopped"}
}

// Authentication plus a provider read. Never create a product, mandate or
// subscription while checking access. Discard all merchant and plan details.
export async function checkConnection(env:Env,method:Method,send:typeof fetch=fetch){
 const call=await sandboxClient(env,method,"0".repeat(32),send)
 if(method==="paypal"){
  const result=await call("/v1/billing/plans?page_size=1")
  requireMatch(Array.isArray(result.plans))
 }else{
  const result=await call("/creditors?limit=1")
  requireMatch(Array.isArray(result.creditors))
 }
 return {connected:true,method}
}

// All paths come from the designated synthetic run. A review cannot call
// runTrial, invoke the simulator or write to a provider.
export async function readBacsRun(env:Env,ref:string,run:{request:string;mandate:string;subscription:string},send=fetch){
 const call=await sandboxClient(env,"gocardless",ref,send)
 const request=identifier(run.request,"BRQ")
 const mandate=identifier(run.mandate,"MD")
 const subscription=identifier(run.subscription,"SB")
 const [merchants,checkout,authority,plan,payments]=await Promise.all([
  call("/creditors?limit=1"),call("/billing_requests/"+request),call("/mandates/"+mandate),
  call("/subscriptions/"+subscription),call("/payments?subscription="+subscription+"&limit=10")
 ])
 return {merchant:merchants.creditors?.[0],checkout:checkout.billing_requests,authority:authority.mandates,
  plan:plan.subscriptions,payments}
}

// A delayed webhook can be reconciled after the disposable test has closed.
// Only read the cancelled test with this reference, never create a second debit.
export async function readClosedReversal(env:Env,ref:string,ended:Date,send=fetch){
 const call=await sandboxClient(env,"gocardless",ref,send)
 const window=new URLSearchParams({"created_at[gte]":new Date(ended.getTime()-180000).toISOString(),
  "created_at[lte]":new Date(ended.getTime()+30000).toISOString(),status:"cancelled",limit:"20"})
 const plans=await call("/subscriptions?"+window)
 requireMatch(!plans.meta?.cursors?.after && Array.isArray(plans.subscriptions))
 const found=plans.subscriptions.filter((s:{metadata?:{test_ref?:string}})=>s.metadata?.test_ref===ref)
 const s=found[0],expected=monthlyPence.professional
 requireMatch(found.length===1 && s.count===2 && s.status==="cancelled" && s.currency==="GBP" &&
   s.interval_unit==="monthly" && s.interval===1 && s.amount===expected)
 const subscription=identifier(s.id,"SB"),mandate=identifier(s.links?.mandate,"MD")
 const [{mandates:m},history]=await Promise.all([call("/mandates/"+mandate),call("/payments?subscription="+subscription+"&limit=10")])
 requireMatch(m.id===mandate && m.scheme==="bacs" && m.status==="cancelled")
 const summary=summarise("gocardless",history,subscription,expected)
 const p=history.payments[0]
 requireMatch(!summary.partial && history.payments.length===1 && summary.reversed===1 && p.status==="charged_back" && p.links?.mandate===mandate)
 const payment=identifier(p.id,"PM")
 return {payment,audit:await call("/events?payment="+payment+"&limit=50")}
}

// A dashboard test can name a real sandbox debit. Only an event listed by
// GoCardless for that same payment can corroborate an automatic payout.
export async function readPayoutEvent(env:Env,ref:string,payment:string,send=fetch){
 const call=await sandboxClient(env,"gocardless",ref,send)
 const audit=await call("/events?payment="+identifier(payment,"PM")+"&limit=50")
 requireMatch(Array.isArray(audit.events) && !audit.meta?.cursors?.after)
 const rows=audit.events.filter((e:{resource_type:string;action:string;links?:{payment:string}})=>
   e.resource_type==="payments" && e.action==="paid_out" && e.links?.payment===payment)
 requireMatch(rows.length===1)
 return identifier(rows[0].id,"EV")
}

// The invited customer rehearsal can only request and close a test mandate.
// It cannot start a subscription, create a payment, or change account access.
export async function customerCheckout(env:Env,invite:import("./member-bacs.ts").Invite,action:"start"|"status"|"close",
 origin:string,save:(request:string,closed:boolean)=>Promise<void>,send=fetch):
 Promise<{stage:import("./member-bacs.ts").CheckoutStage;url?:string}>{
 const {ref}=invite
 const call=await sandboxClient(env,"gocardless",ref,send)
 requireMatch(/^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(origin))
 if(invite.closed)return {stage:"closed"}
 let request=invite.request
 if(!request){
   if(action!=="start")return {stage:"invited"}
   const {billing_requests:item}=await call("/billing_requests","member-request",{billing_requests:{
     mandate_request:{scheme:"bacs",currency:"GBP"},metadata:{test_ref:ref}}})
   request=identifier(item.id,"BRQ")
   await save(request,false)
 }
 const path="/billing_requests/"+identifier(request,"BRQ")
 async function readRequest(){
   const {billing_requests:r}=await call(path)
   requireMatch(r.id===request&&r.metadata?.test_ref===ref&&r.mandate_request?.scheme==="bacs"&&!r.payment_request)
   return r
 }
 const item=await readRequest()
 if(["cancelled","failed","expired"].includes(item.status)){
   if(action==="close")await save(request,true)
   return {stage:"closed"}
 }
 if(item.status==="fulfilled"){
   const mid=identifier(item.links?.mandate_request_mandate,"MD")
   const mandate=async()=>{
     const {mandates:m}=await call("/mandates/"+mid)
     requireMatch(m.id===mid&&m.scheme==="bacs")
     return m.status
   }
   const status=await mandate()
   if(status!=="cancelled"){
     requireMatch(["pending_submission","submitted","active","pending_customer_approval"].includes(status))
     if(action!=="close")return {stage:"fulfilled"}
     await call("/mandates/"+mid+"/actions/cancel","member-close-mandate",{data:{}})
     requireMatch(await mandate()==="cancelled")
   }
   if(action==="close")await save(request,true)
   return {stage:"closed"}
 }
 requireMatch(["pending","ready_to_fulfil"].includes(item.status))
 if(action==="close"){
   await call(path+"/actions/cancel","member-close-request",{data:{}})
   requireMatch((await readRequest()).status==="cancelled")
   await save(request,true)
   return {stage:"closed"}
 }
 if(item.status==="ready_to_fulfil")return {stage:"approved"}
 if(action!=="start")return {stage:"pending"}
 const {billing_request_flows:flow}=await call("/billing_request_flows","member-flow",{billing_request_flows:{
   links:{billing_request:request},redirect_uri:origin+"/payments?directDebit=return#direct-debit",
   exit_uri:origin+"/payments?directDebit=exit#direct-debit"}})
 requireMatch(flow.links?.billing_request===request)
 return {stage:"pending",url:approval("gocardless",flow.authorisation_url)}
}
