import {NextResponse} from "next/server"
import {prisma} from "@/lib/prisma"
import {validStripeSignature} from "@/app/lib/stripe-signature"
import {stripeConfig,stripeRequest} from "@/app/lib/stripe-billing"
export const runtime="nodejs"
// Active can arrive before Stripe has collected a new invoice. Only the
// latest invoice for this exact period can extend non-trial access.
function settled(sub:any,customer:string,price:string,end:number){
 const inv=sub.latest_invoice
 const parent=inv?.parent?.subscription_details?.subscription??inv?.subscription
 return inv?.status==="paid"&&inv.livemode===sub.livemode&&inv.customer===customer&&
   parent===sub.id&&!inv.paid_out_of_band&&inv.currency==="gbp"&&
   Number.isSafeInteger(inv.amount_paid)&&inv.amount_paid>0&&inv.amount_remaining===0&&
   inv.amount_paid===inv.amount_due&&Array.isArray(inv.lines?.data)&&
   inv.lines.data.some((line:any)=>line.period?.end===end&&
    (line.pricing?.price_details?.price??line.price?.id)===price&&line.amount>0)
}

export async function POST(req:Request){
 try{
 const cfg=stripeConfig()
 if(!cfg.secret)return new Response("Unavailable",{status:503})
 const raw=await req.text()
 if(!validStripeSignature(raw,req.headers.get("stripe-signature")||"",cfg.secret))return new Response("Invalid signature",{status:400})
 const event=JSON.parse(raw)
 if(event.livemode!==cfg.isLive||typeof event.id!=="string")return new Response("Invalid event",{status:400})
 if(event.type==="checkout.session.expired"){
 const checkout=event.data?.object
 if(typeof checkout?.id==="string"&&typeof checkout?.customer==="string")await prisma.billingAccount.updateMany({where:{checkoutSessionId:checkout.id,stripeCustomerId:checkout.customer,stripeSubscriptionId:null,trialUsedAt:null},data:{checkoutSessionId:null,checkoutReservedAt:null}})
 return NextResponse.json({received:true})
 }
 // An invoice failure/action/finalization can arrive independently of subscription.updated.
 // Resolve the subscription through the invoice, then re-read canonical Stripe state.
 // A late failure must not overwrite a later paid invoice; an unpaid current period never extends access.
 const invoiceEvent=["invoice.paid","invoice.payment_failed","invoice.payment_action_required","invoice.finalization_failed"].includes(event.type)
 if(!invoiceEvent&&!["customer.subscription.created","customer.subscription.updated","customer.subscription.deleted"].includes(event.type))return NextResponse.json({received:true})
 const obj=event.data?.object
 const id=invoiceEvent?(obj?.parent?.subscription_details?.subscription??obj?.subscription):obj?.id
 if(invoiceEvent&&!id)return NextResponse.json({received:true})
 if(typeof id!=="string"||!/^sub_[a-zA-Z0-9]+$/.test(id))return new Response("Invalid subscription",{status:400})
 // Serialize the canonical read as well as the write. A slow earlier
 // delivery must never overwrite a newer payment or cancellation.
 return await prisma.$transaction(async tx=>{
 await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(81233994,hashtext(${id}))`
 const sub=await stripeRequest("subscriptions/"+id+"?expand[]=latest_invoice")
 const customer=typeof sub.customer==="string"?sub.customer:sub.customer?.id
 const item=sub.items?.data?.[0]
 if(sub.id!==id||sub.livemode!==cfg.isLive||typeof customer!=="string"||!/^cus_[a-zA-Z0-9]+$/.test(customer))return new Response("Invalid subscription",{status:400})
 let plan=Object.entries(cfg.prices).find(([,price])=>price===item?.price?.id)?.[0]
 if(!plan&&typeof item?.price?.id==="string"){
  const [match]=await tx.$queryRaw<{tier:string}[]>`SELECT tier FROM "BillingCatalog" WHERE price=${item.price.id} AND live=${cfg.isLive}`
  plan=match?.tier
 }
 if(!plan||sub.items?.data?.length!==1)return NextResponse.json({received:true})
 // Stripe moved period boundaries to subscription items in 2025-03-31.basil.
 const end=sub.status==="trialing"?sub.trial_end:(item.current_period_end??sub.current_period_end)
 if(["active","trialing"].includes(sub.status)&&(!Number.isSafeInteger(end)||end<=0)){
  return new Response("Missing subscription period",{status:503})
 }
 await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${customer}))`
 const account=await tx.billingAccount.findUnique({where:{stripeCustomerId:customer}})
 if(!account)return NextResponse.json({received:true})
 const inserted=await tx.billingWebhookEvent.createMany({data:[{id:event.id}],skipDuplicates:true})
 if(!inserted.count)return NextResponse.json({received:true})
 if(account.stripeSubscriptionId&&account.stripeSubscriptionId!==id)return NextResponse.json({received:true})
 if(account.status==="canceled"&&sub.status!=="canceled")return NextResponse.json({received:true})
 if(account.status==="active"&&sub.status==="trialing")return NextResponse.json({received:true})
 if(sub.status==="active"&&!settled(sub,customer,item.price.id,end)){
  // Preserve only the previously approved period. The separate invoice.paid
  // delivery re-reads the subscription, even if an older event arrives late.
  if(!account.stripeSubscriptionId)await tx.billingAccount.update({where:{userId:account.userId},data:{stripeSubscriptionId:id}})
  return NextResponse.json({received:true})
 }
 await tx.$executeRaw`INSERT INTO "SubscriptionTerms"(subscription,price) VALUES(${id},${item.price.id}) ON CONFLICT(subscription) DO UPDATE SET price=excluded.price`
 await tx.billingAccount.update({where:{userId:account.userId},data:{stripeSubscriptionId:id,plan,status:sub.status,accessUntil:typeof end==="number"?new Date(end*1000):null,trialUsedAt:account.trialUsedAt??(sub.trial_start?new Date(sub.trial_start*1000):null)}})
 return NextResponse.json({received:true})
 },{timeout:10000})
 }catch{return new Response("Retry later",{status:503})}
}
