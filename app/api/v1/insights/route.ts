import {getServerSession} from "next-auth"
import {authOptions,reference} from "@/app/lib/auth"
import {prisma} from "@/lib/prisma"
import {current} from "@/app/lib/config-store"
import {stripeConfig,stripeRequest} from "@/app/lib/stripe-billing"
import {allowAttempt} from "@/app/lib/accountLimits"
export const dynamic="force-dynamic"
const reply=(data:object,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}})
async function insights(req:Request){
 const user=(await getServerSession(authOptions))?.user as {id?:string,staffVerified?:boolean,adminVerified?:boolean}|undefined
 if(!user?.id||!user.staffVerified||!user.adminVerified)return reply({error:"Administrator verification required."},403)
 const url=new URL(req.url)
 if(req.method==="POST"){
  if(req.headers.get("origin")!==url.origin)return reply({error:"Invalid origin"},403)
  if(!await allowAttempt("configuration",reference(user.id)!,req.headers))return reply({error:"Please retry later."},429)
  const offset=Number(url.searchParams.get("offset")??0)
  const cursor=req.headers.get("x-invoice-cursor")
  if(!Number.isSafeInteger(offset)||offset<0||offset>2147483647||
     cursor!==null&&!/^in_[A-Za-z0-9]{1,120}$/.test(cursor))return reply({error:"Invalid page"},400)
  const cfg=stripeConfig()
  const accounts=await prisma.billingAccount.findMany({where:{stripeSubscriptionId:{not:null}},orderBy:{userId:"asc"},take:11,skip:offset,select:{stripeCustomerId:true,stripeSubscriptionId:true}})
  let checked=0,skipped=0,index=0
  for(const a of accounts.slice(0,10)){
   if(!a.stripeCustomerId||!a.stripeSubscriptionId){index++;skipped++;continue}
   const params=new URLSearchParams({customer:a.stripeCustomerId,subscription:a.stripeSubscriptionId,limit:"100"})
   if(index===0&&cursor)params.set("starting_after",cursor)
   const result=await stripeRequest("invoices?"+params)
   if(!Array.isArray(result.data)||typeof result.has_more!=="boolean"||result.data.length>100)throw Error("Invalid page")
   const next=result.data.at(-1)?.id
   if(result.has_more&&(typeof next!=="string"||!/^in_[A-Za-z0-9]{1,120}$/.test(next)||next===cursor))throw Error("Invalid cursor")
   for(const row of result.data){
    const sub=row.subscription??row.parent?.subscription_details?.subscription
    const item=row.lines?.data?.[0]
    const price=item?.price?.id??item?.pricing?.price_details?.price
    if(row.livemode!==cfg.isLive||row.customer!==a.stripeCustomerId||sub!==a.stripeSubscriptionId||!price||row.currency!=="gbp"||!row.status||!row.id||!Number.isSafeInteger(row.amount_paid)){skipped++;continue}
    const changed=await prisma.$executeRaw`INSERT INTO "BillingInvoices"(invoice,subscription,status,amount,currency,reason,price,issued)
      VALUES(${row.id},${sub},${row.status},${row.amount_paid},'gbp',${row.billing_reason??"unknown"},${price},to_timestamp(${row.created}))
      ON CONFLICT(invoice) DO UPDATE SET status=excluded.status,amount=excluded.amount,updated=now() WHERE "BillingInvoices".subscription=excluded.subscription`
    if(changed===1)checked++
    else skipped++
   }
   // Resume this subscription before moving on. Bound each admin request to ten Stripe calls.
   if(result.has_more)return reply({checked,skipped,more:true,offset:offset+index,cursor:next})
   index++
  }
  return reply({checked,skipped,more:accounts.length>10,offset:offset+index,cursor:null})
 }
 const days=Number(url.searchParams.get("days")||30)
 if(![7,30,90,365].includes(days))return reply({error:"Invalid period"},400)
 const since=new Date(Date.now()-days*86400000)
 const {settings}=await current()
 const tiers=await prisma.$queryRaw<{plan:string,active:number,trial:number,canceled:number,due:number,mrr:number}[]>`
  SELECT plan,count(*) FILTER(WHERE status='active' AND "accessUntil">now())::int AS active,
  count(*) FILTER(WHERE status='trialing' AND "accessUntil">now())::int AS trial,
  count(*) FILTER(WHERE status='canceled')::int AS canceled,count(*) FILTER(WHERE status IN ('past_due','unpaid'))::int AS due,
  coalesce(sum(coalesce(c.pence/(CASE WHEN c.period='year' THEN 12.0 ELSE 1.0 END),
   CASE plan WHEN 'essential' THEN 499 WHEN 'professional' THEN 999 WHEN 'premium' THEN 2499 ELSE 0 END))
   FILTER(WHERE status='active' AND "accessUntil">now()),0)::int AS mrr
  FROM "BillingAccount" a LEFT JOIN "SubscriptionTerms" t ON t.subscription=a."stripeSubscriptionId"
  LEFT JOIN "BillingCatalog" c ON c.price=t.price GROUP BY plan ORDER BY plan`
 const [invoices]=await prisma.$queryRaw<{collected:number,paid:number,converted:number,trials:number,open:number}[]>`
  SELECT coalesce(sum(amount) FILTER(WHERE status='paid'),0)::int AS collected,
  count(*) FILTER(WHERE status='paid' AND amount>0)::int AS paid,
  count(*) FILTER(WHERE status='open')::int AS open,
  (SELECT count(*) FROM "BillingAccount" WHERE "trialUsedAt" IS NOT NULL)::int AS trials,
  (SELECT count(*) FROM "BillingAccount" b WHERE b."trialUsedAt" IS NOT NULL AND EXISTS
    (SELECT 1 FROM "BillingInvoices" i WHERE i.subscription=b."stripeSubscriptionId" AND i.status='paid' AND i.amount>0))::int AS converted
  FROM "BillingInvoices" WHERE currency='gbp' AND issued>=${since}`
 const growth=await prisma.$queryRaw`SELECT to_char("createdAt",'YYYY-MM-DD') AS day,count(*)::int AS joined FROM "User" WHERE "createdAt">=${since} GROUP BY 1 ORDER BY 1`
 const [ai]=await prisma.$queryRaw<{reserved:number,jobs:number}[]>`SELECT coalesce(sum(pence),0)::int AS reserved,count(*)::int AS jobs FROM "CreativeJobs" WHERE created>=${since}`
 const [usage]=await prisma.$queryRaw<{mb:number}[]>`SELECT (coalesce(sum(octet_length(bytes)),0)/1000000.0)::float8 AS mb FROM "TrustPilot" WHERE key LIKE 'clips/%'`
 const mrr=tiers.reduce((s,t)=>s+t.mrr,0)
 const costs=settings.monthlyCostPence
 return reply({tiers,invoices,growth,ai,usage,mrr,arr:mrr*12,costs,margin:costs!==null&&mrr?Math.round(100*(mrr-costs)/mrr):null,sandbox:process.env.VERCEL_ENV!=="production"})
}
async function route(req:Request){try{return await insights(req)}catch{return reply({error:"Reporting unavailable. Check billing access and migrations."},503)}}
export {route as GET,route as POST}
