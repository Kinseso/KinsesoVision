import {createHash} from "node:crypto"
import {current} from "@/app/lib/config-store"
import type {Tier} from "@/app/lib/entitlements"
import {getServerSession} from "next-auth"
import {authOptions} from "@/app/lib/auth"
import {prisma} from "@/lib/prisma"
import {approvedForCheckout,checkoutConfig,stripeRequest} from "@/app/lib/stripe-billing"
import {NextResponse} from "next/server"
export const dynamic="force-dynamic"
export async function POST(req:Request){
 const session=await getServerSession(authOptions)
 const user=session?.user as {id?:string,email?:string}|undefined
 if(!user?.id)return NextResponse.json({error:"Sign in required"},{status:401})
 try{
 const cfg=checkoutConfig()
 if(!cfg)return new Response("Checkout disabled",{status:503})
 const {origin}=cfg
 if(!origin||req.headers.get("origin")!==origin)return new Response("Invalid origin",{status:403})
 if(new URL(req.url).origin!==origin)return new Response("Invalid host",{status:403})
 if(req.headers.get("content-type")?.split(";")[0]!=="application/x-www-form-urlencoded")return new Response("Invalid form",{status:415})
 const plan=String((await req.formData()).get("plan")||"")
 if(!Object.hasOwn(cfg.prices,plan))return new Response("Invalid plan",{status:400})
 const {settings,prices,revision}=await current()
 if(cfg.isLive&&!await approvedForCheckout(revision,settings))return new Response("Checkout disabled",{status:503})
 const selected=settings.plans[plan as Tier]
 if(!settings.checkout||settings.maintenance||!selected.available)return new Response("Checkout disabled",{status:503})
 const trial=settings.trialEligible&&settings.trialDays>0?{"subscription_data[trial_period_days]":String(settings.trialDays),"subscription_data[trial_settings][end_behavior][missing_payment_method]":"cancel"}:undefined
 const promotion:Record<string,string>|undefined=settings.coupon?{"discounts[0][coupon]":settings.coupon}:settings.promotionCodes?{allow_promotion_codes:"true"}:undefined
 const price=prices?.[plan as Tier]??cfg.prices[plan as Tier]
 const terms=createHash("sha256").update(JSON.stringify([plan,price,trial,promotion])).digest("hex")
 const mode=cfg.isLive?"live":"test"
 const userId=user.id
 await prisma.billingAccount.upsert({where:{userId},create:{userId},update:{}})
 const prior=await prisma.billingAccount.findUniqueOrThrow({where:{userId}})
 if(prior.checkoutSessionId&&!prior.stripeSubscriptionId&&!prior.trialUsedAt){
 const old=await stripeRequest("checkout/sessions/"+prior.checkoutSessionId)
 if(old.id!==prior.checkoutSessionId||old.mode!=="subscription"||old.livemode!==cfg.isLive||old.customer!==prior.stripeCustomerId)throw Error("Invalid session")
 if(old.status==="expired")await prisma.billingAccount.updateMany({where:{userId,checkoutSessionId:prior.checkoutSessionId,stripeSubscriptionId:null,trialUsedAt:null},data:{checkoutSessionId:null,checkoutReservedAt:null}})
 else if(old.status==="open"&&old.metadata?.terms!==terms)return new Response("A different checkout is pending. Wait for it to expire or contact support.",{status:409})
 else if(old.status==="open"&&typeof old.url==="string"&&new URL(old.url).origin==="https://checkout.stripe.com")return NextResponse.redirect(old.url,303)
 }
 const reserved=await prisma.billingAccount.updateMany({where:{userId,checkoutReservedAt:null,stripeSubscriptionId:null,trialUsedAt:null},data:{checkoutReservedAt:new Date()}})
 // Retry only the same reservation within Stripe's idempotency window.
 const age=prior.checkoutReservedAt?Date.now()-prior.checkoutReservedAt.getTime():0
 const recover=prior.checkoutReservedAt&&!prior.checkoutSessionId&&!prior.stripeSubscriptionId&&!prior.trialUsedAt&&age>60000&&age<23*3600000
 if(!reserved.count&&!recover)return new Response("Existing subscription or checkout. Check billing or contact support.",{status:409})
 const account=await prisma.billingAccount.findUniqueOrThrow({where:{userId}})
 if(!account.checkoutReservedAt||account.stripeSubscriptionId||account.trialUsedAt||account.checkoutSessionId||
    (recover&&+account.checkoutReservedAt!==+prior.checkoutReservedAt!))return new Response("Checkout changed",{status:409})
 const customer=account.stripeCustomerId|| (await stripeRequest("customers",new URLSearchParams({"metadata[kinseso_user]":userId}),"kinseso-"+mode+"-customer-"+userId)).id
 await prisma.billingAccount.update({where:{userId},data:{stripeCustomerId:customer}})
 const checkout=await stripeRequest("checkout/sessions",new URLSearchParams({mode:"subscription",customer,"metadata[terms]":terms,"line_items[0][price]":price,"line_items[0][quantity]":"1",...trial,...promotion,payment_method_collection:"always",success_url:origin+"/pricing",cancel_url:origin+"/pricing","automatic_tax[enabled]":"false"}),"kinseso-"+mode+"-checkout-"+userId+"-"+account.checkoutReservedAt!.getTime())
 if(checkout.livemode!==cfg.isLive||checkout.customer!==customer||checkout.mode!=="subscription")throw Error("Invalid checkout session")
 const attached=await prisma.billingAccount.updateMany({where:{userId,checkoutReservedAt:account.checkoutReservedAt,checkoutSessionId:null,stripeSubscriptionId:null},data:{checkoutSessionId:checkout.id}})
 if(!attached.count)return new Response("Checkout changed",{status:409})
 if(typeof checkout.url!=="string"||new URL(checkout.url).origin!=="https://checkout.stripe.com")throw Error("Invalid checkout URL")
 return NextResponse.redirect(checkout.url,303)
 }catch{return new Response("Billing unavailable; contact support",{status:503})}
}
