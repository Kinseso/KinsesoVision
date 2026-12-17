import {getServerSession} from "next-auth"
import {authOptions} from "@/app/lib/auth"
import {allowAttempt} from "@/app/lib/accountLimits"
import {billingAccess} from "@/app/lib/billing-access"
import {prisma} from "@/lib/prisma"
import {current} from "@/app/lib/config-store"
import {checkoutConfig,stripeRequest} from "@/app/lib/stripe-billing"
import {budget} from "@/app/lib/creative/policy"
import {authorised,modelFor,premium} from "@/app/lib/creative/provider"
import {sign,verifyOrder} from "@/app/lib/creative/credits"
import {z} from "zod"

export const dynamic="force-dynamic"
const json=(data:object,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}})
async function handle(r:Request){
 const owner=((await getServerSession(authOptions))?.user as {id?:string})?.id
 if(!owner)return json({error:"Sign in required"},401)
 const cfg=checkoutConfig(),key=authOptions.secret
 const unavailable=()=>r.method==="GET"?json({packages:[]}):json({error:"Credit checkout unavailable"},403)
 // Pilot uses Stripe test mode exclusively, even if live subscription checkout opens.
 if(!cfg||cfg.isLive||!key||process.env.VERCEL_ENV!=="preview"||process.env.VERCEL_GIT_COMMIT_REF!=="trustcloud-development"||
    new URL(r.url).origin!==cfg.origin)return unavailable()
 const account=await prisma.billingAccount.findUnique({where:{userId:owner}})
 const customer=account?.stripeCustomerId
 if(!customer)return unavailable()
 const input=r.method==="POST"?await r.json():null
 if(r.method==="POST"){
  if(r.headers.get("origin")!==cfg.origin||r.headers.get("content-type")!=="application/json")return unavailable()
  if(!await allowAttempt("configuration",owner,r.headers))return json({error:"Rate limited"},429)
  if(typeof input?.session==="string"&&/^cs_test_[a-zA-Z0-9]+$/.test(input.session)){
   const data=await stripeRequest("checkout/sessions/"+input.session+"?expand[]=payment_intent.latest_charge")
   if(data.id!==input.session)return unavailable()
   const order=verifyOrder(data,owner,customer,String(key))
   await prisma.$executeRaw`INSERT INTO "StudioCredits"(receipt,owner,category,credits,pence,actor)
     VALUES(${"sandbox:"+data.id},${owner},${order.category},${order.credits},${order.pence},'stripe-test') ON CONFLICT DO NOTHING`
   return json({verified:true})
  }
 }
 const {settings,revision}=await current()
 const {limits}=await billingAccess(owner)
 if(process.env.CREATIVE_PACKAGES_COSTED_REVISION!==String(revision)||!settings.creativeEnabled||settings.ai.provider==="disabled"||
  !settings.checkout||settings.maintenance||!budget().enabled||!limits.creative)return unavailable()
 const rates=JSON.parse(process.env.CREATIVE_MODEL_MAX_PENCE||"{}")
 const packages=settings.packages.map((item,index)=>({...item,index})).filter(item=>{
  const kind=item.kind==="text"?"script" as const:item.kind
  const model=modelFor(kind,settings.ai)
  const cost=rates[model]?.[kind]
  return (!premium(model)||limits.premiumModels)&&authorised(model)&&Number.isSafeInteger(cost)&&cost>0&&cost<=settings.ai.dailyPence&&cost<=settings.ai.monthlyPence&&cost*item.credits<=item.pence
 })
 if(r.method==="GET")return json({packages,revision})
 const item=packages.find(p=>p.index===input?.index)
 if(!item||input.revision!==revision||!z.string().uuid().safeParse(input.order).success)return unavailable()
 const order={category:item.kind,pence:item.pence,credits:item.credits,order:input.order}
 const signature=sign(String(key),owner,customer,order)
 const checkout=await stripeRequest("checkout/sessions",new URLSearchParams({
  customer,mode:"payment","payment_method_types[0]":"card","line_items[0][quantity]":"1",
  "line_items[0][price_data][currency]":"gbp","line_items[0][price_data][unit_amount]":String(order.pence),
  "line_items[0][price_data][product_data][name]":item.name,"metadata[studio]":JSON.stringify(order),"metadata[signature]":signature,
  success_url:cfg.origin+"/studio?receipt={CHECKOUT_SESSION_ID}",cancel_url:cfg.origin+"/studio"
 }),"studio-"+signature)
 if(checkout.livemode!==false||checkout.customer!==customer||checkout.mode!=="payment"||
   new URL(checkout.url).origin!=="https://checkout.stripe.com")return unavailable()
 return json({url:checkout.url})
}
async function route(r:Request){try{return await handle(r)}catch{return json({error:"Unable to verify test checkout"},503)}}
export {route as GET,route as POST}
