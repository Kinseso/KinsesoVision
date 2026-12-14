import {checkoutConfig} from "@/app/lib/stripe-billing"
import {current} from "@/app/lib/config-store"
import {tierKeys} from "@/app/lib/business-settings"
import {getServerSession} from "next-auth"
import {authOptions} from "@/app/lib/auth"
import {billingAccess} from "@/app/lib/billing-access"
export const dynamic="force-dynamic"
export default async function PricingPage(){
 const session=await getServerSession(authOptions)
 const user=session?.user as {id?:string}|undefined
 const account=user?.id?await billingAccess(user.id).catch(()=>null):null
 const config=await current().catch(()=>null)
 if(!config)return <main className="mx-auto max-w-5xl p-6">
  <h1 className="text-3xl font-bold">Kinseso TrustCloud subscriptions</h1>
  <p role="status" className="my-4">Current plan details are temporarily unavailable. Subscription checkout is not yet available.</p>
  <a className="underline" href="/pricing">Try again</a>
 </main>
 const {settings}=config
 const plans=tierKeys.filter(id=>settings.plans[id].available).map(id=>({id,...settings.plans[id]}))
 const trial=settings.trialEligible?settings.trialDays:0
 const enabled=settings.checkout&&!settings.maintenance?checkoutConfig():null
 return <main className="mx-auto max-w-5xl p-6">
 <h1 className="text-3xl font-bold">Kinseso TrustCloud subscriptions</h1>
 <p className="my-4">{enabled?.isLive?"Subscriptions billed in GBP.":enabled?"Sandbox preview: no real payments.":"Subscription checkout is not yet available."}</p>
 {user?.id&&<p>Current plan: {account?.limits.name??"Unavailable"} · {account?.status??"Unknown"}</p>}
 <p className="my-4">All subscriptions include Evidence Vault, driving insights and Social Hub. Video credits are separate. AI generation is unavailable until the pilot opens.</p>
 {enabled&&!enabled.isLive&&<p>Sandbox storage is limited to 256 MB shared across accounts. Listed allowances are plan limits.</p>}
 <div className="grid gap-4 md:grid-cols-3">{plans.map(plan=>{const quota=plan;return <section key={plan.id} className="rounded-xl border p-5">
 <h2 className="text-xl font-semibold">{plan.name}</h2><p className="my-3 text-2xl">£{(plan.pence/100).toFixed(2)} / {plan.period}</p>
 <ul className="my-4 space-y-2">
 {quota.recording&&<><li>{quota.storageGB} GB storage · {quota.cameras} {quota.cameras===1?"camera":"cameras"}</li>
 <li>{quota.days} days of recording retention</li></>}
 <li>{quota.advanced?"Advanced":"Basic"} driving insights{quota.arrival?" and ArrivalID":""}</li>
 {quota.priority&&<li>Priority support</li>}
 {quota.analytics!=="none"&&<li>{quota.analytics==="advanced"?"Advanced":"Basic"} company analytics</li>}
 {quota.team>0&&<li>{quota.team} team reporting seats</li>}
 {quota.creative&&<li>{quota.images} monthly AI image credits</li>}
 </ul>
 <p>{trial&&(!account||account.status==="inactive")?trial+" days free for eligible new subscribers. Cancel before the trial ends to avoid the first charge. ":""}Renews automatically each {plan.period}.</p>
 {!user?.id?<a href="/login">Sign in</a>:enabled&&account?.status==="inactive"?<form method="POST" action="/api/billing/checkout"><input type="hidden" name="plan" value={plan.id}/><button className="mt-4 underline" type="submit">{(enabled.isLive?"":"Test · ")+(trial?"Start "+trial+"-day trial":"Subscribe")}</button></form>:null}
 {enabled&&account?.status==="active"&&account.plan!==plan.id&&
 (tierKeys.findIndex(k=>k===account.plan)<tierKeys.indexOf(plan.id)?settings.upgrades:settings.downgrades)&&
 <form method="POST" action={"/api/v1/billing-portal?plan="+plan.id}><button className="underline">Review change to {plan.name} in Stripe</button></form>}
 </section>})}</div>
 {account&&account.status!=="inactive"&&<form method="POST" action="/api/v1/billing-portal"><button type="submit" className="mt-6 underline">Manage subscription and payment method</button></form>}
 </main>
}
