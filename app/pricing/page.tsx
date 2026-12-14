import {limits,type Tier} from "@/app/lib/entitlements"
import {checkoutConfig} from "@/app/lib/stripe-billing"
import {monthlyPence} from "@/app/lib/subscription-summary"
import {getServerSession} from "next-auth"
import {authOptions} from "@/app/lib/auth"
import {billingAccess} from "@/app/lib/billing-access"
export const dynamic="force-dynamic"
const plans:{id:Tier,name:string,price:string}[]=[{id:"essential",name:"Personal",price:(monthlyPence.essential/100).toFixed(2)},{id:"professional",name:"Professional",price:(monthlyPence.professional/100).toFixed(2)},{id:"premium",name:"Business",price:(monthlyPence.premium/100).toFixed(2)}]
export default async function PricingPage(){
 const session=await getServerSession(authOptions)
 const user=session?.user as {id?:string}|undefined
 const account=user?.id?await billingAccess(user.id).catch(()=>null):null
 const enabled=checkoutConfig()
 return <main className="mx-auto max-w-5xl p-6">
 <h1 className="text-3xl font-bold">Kinseso TrustCloud subscriptions</h1>
 <p className="my-4">{enabled?.isLive?"Monthly subscriptions in GBP.":enabled?"Sandbox preview: no real payments.":"Subscription checkout is not yet available."}</p>
 {user?.id&&<p>Current plan: {account?.plan??"Unavailable"} · {account?.status??"Unknown"}</p>}
 <p className="my-4">All subscriptions include Evidence Vault, driving insights, ArrivalID and Social Hub. Video credits are separate. AI generation is unavailable until the pilot opens.</p>
 {enabled&&!enabled.isLive&&<p>Sandbox storage is limited to 256 MB shared across accounts. Listed allowances are plan limits.</p>}
 <div className="grid gap-4 md:grid-cols-3">{plans.map(plan=>{const quota=limits(plan.id);return <section key={plan.id} className="rounded-xl border p-5">
 <h2 className="text-xl font-semibold">{plan.name}</h2><p className="my-3 text-2xl">£{plan.price} / month</p>
 <ul className="my-4 space-y-2">
 <li>{quota.storageGB} GB storage · {quota.cameras} {quota.cameras===1?"camera":"cameras"}</li>
 <li>{quota.days} days of recording retention</li>
 <li>{quota.advanced?"Advanced":"Basic"} driving insights and ArrivalID</li>
 {quota.priority&&<li>Priority support · {quota.analytics} company analytics</li>}
 {quota.team>0&&<li>{quota.team} team reporting seats</li>}
 <li>{quota.images} monthly AI image credits</li>
 </ul>
 <p>14 days free, then automatic monthly billing. Cancel before the trial ends to avoid the first charge.</p>
 {!user?.id?<a href="/login">Sign in</a>:enabled&&account?.status==="inactive"?<form method="POST" action="/api/billing/checkout"><input type="hidden" name="plan" value={plan.id}/><button className="mt-4 underline" type="submit">{enabled.isLive?"Start 14-day trial":"Start test trial"}</button></form>:null}
 </section>})}</div>
 {account&&account.status!=="inactive"&&<form method="POST" action="/api/v1/billing-portal"><button type="submit" className="mt-6 underline">Manage subscription and payment method</button></form>}
 </main>
}
