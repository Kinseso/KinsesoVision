import {getServerSession} from "next-auth"
import {authOptions} from "@/app/lib/auth"
import {prisma} from "@/lib/prisma"
import {stripeConfig,stripeRequest} from "@/app/lib/stripe-billing"
import {NextResponse} from "next/server"

export async function POST(req:Request){
 const session=await getServerSession(authOptions)
 const id=(session?.user as {id?:string})?.id
 if(!id)return new Response("Sign in required",{status:401})
 try{
  const cfg=stripeConfig()
  const origin=cfg.isLive?"https://www.kinsesogroups.co.uk":process.env.KINSESO_BILLING_ORIGIN
  if(!origin||new URL(req.url).origin!==origin||req.headers.get("origin")!==origin)return new Response("Invalid origin",{status:403})
  const account=await prisma.billingAccount.findUnique({where:{userId:id},select:{stripeCustomerId:true}})
  const customer=account?.stripeCustomerId
  if(!customer)return new Response("No billing customer",{status:404})
  const portal=await stripeRequest("billing_portal/sessions",new URLSearchParams({customer,return_url:origin+"/pricing"}))
  if(portal.customer!==customer||portal.livemode!==cfg.isLive||new URL(portal.url).origin!=="https://billing.stripe.com")throw Error()
  return NextResponse.redirect(portal.url,303)
 }catch{return new Response("Billing portal unavailable",{status:503})}
}
