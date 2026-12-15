import {current} from "@/app/lib/config-store"
import {tierKeys} from "@/app/lib/business-settings"
import {getServerSession} from "next-auth"
import {authOptions} from "@/app/lib/auth"
import {prisma} from "@/lib/prisma"
import {approvedForCheckout,checkoutConfig,stripeConfig,stripeRequest} from "@/app/lib/stripe-billing"
import {NextResponse} from "next/server"

export async function POST(req:Request){
 const session=await getServerSession(authOptions)
 const id=(session?.user as {id?:string})?.id
 if(!id)return new Response("Sign in required",{status:401})
 try{
  const cfg=stripeConfig()
  const origin=cfg.isLive?"https://www.kinsesogroups.co.uk":process.env.KINSESO_BILLING_ORIGIN
  if(!origin||new URL(req.url).origin!==origin||req.headers.get("origin")!==origin)return new Response("Invalid origin",{status:403})
  const account=await prisma.billingAccount.findUnique({where:{userId:id},select:{stripeCustomerId:true,stripeSubscriptionId:true,plan:true,status:true}})
  const customer=account?.stripeCustomerId
  if(!customer)return new Response("No billing customer",{status:404})
  const fields=new URLSearchParams({customer,return_url:origin+"/pricing"})
  const target=new URL(req.url).searchParams.get("plan")
  if(target){
   const {settings,prices,revision}=await current()
   if(cfg.isLive&&!await approvedForCheckout(revision,settings))return new Response("Plan change unavailable",{status:403})
   const from=tierKeys.findIndex(k=>k===account.plan),to=tierKeys.findIndex(k=>k===target)
   if(!checkoutConfig()||!settings.checkout||!account.stripeSubscriptionId||account.status!=="active"||from<0||to<0||to===from||settings.maintenance||
      !settings.plans[tierKeys[to]].available||!(to>from?settings.upgrades:settings.downgrades))return new Response("Plan change unavailable",{status:403})
   const sub=await stripeRequest("subscriptions/"+account.stripeSubscriptionId)
   if(sub.customer!==customer||sub.status!=="active"||sub.livemode!==cfg.isLive||sub.items.data.length!==1)throw Error()
   fields.set("flow_data[type]","subscription_update_confirm")
   fields.set("flow_data[subscription_update_confirm][subscription]",sub.id)
   fields.set("flow_data[subscription_update_confirm][items][0][id]",sub.items.data[0].id)
   fields.set("flow_data[subscription_update_confirm][items][0][price]",prices?.[tierKeys[to]]??cfg.prices[tierKeys[to]])
  }
  const portal=await stripeRequest("billing_portal/sessions",fields)
  if(portal.customer!==customer||portal.livemode!==cfg.isLive||new URL(portal.url).origin!=="https://billing.stripe.com")throw Error()
  return NextResponse.redirect(portal.url,303)
 }catch{return new Response("Billing portal unavailable",{status:503})}
}
