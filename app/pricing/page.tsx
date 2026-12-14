import {monthlyPence} from "@/app/lib/subscription-summary"
import {getServerSession} from "next-auth"
import {authOptions} from "@/app/lib/auth"
import {billingAccess} from "@/app/lib/billing-access"
export const dynamic="force-dynamic"
const plans=[{id:"essential",name:"Personal",price:(monthlyPence.essential/100).toFixed(2)},{id:"professional",name:"Professional",price:(monthlyPence.professional/100).toFixed(2)},{id:"premium",name:"Business",price:(monthlyPence.premium/100).toFixed(2)}]
export default async function PricingPage(){
 const session=await getServerSession(authOptions)
 const user=session?.user as {id?:string}|undefined
 const account=user?.id?await billingAccess(user.id).catch(()=>null):null
 const enabled=process.env.VERCEL_ENV==="preview"&&process.env.KINSESO_BILLING_SANDBOX==="true"&&process.env.KINSESO_BILLING_MODE==="test"
 return <main className="mx-auto max-w-5xl p-6">
 <h1 className="text-3xl font-bold">Kinseso TrustCloud subscriptions</h1>
 <p className="my-4">{enabled?"Sandbox preview: no real payments.":"Subscription checkout is not yet available."}</p>
 {user?.id&&<p>Current plan: {account?.plan??"Unavailable"} · {account?.status??"Unknown"}</p>}
 <div className="grid gap-4 md:grid-cols-3">{plans.map(plan=><section key={plan.id} className="rounded-xl border p-5">
 <h2 className="text-xl font-semibold">{plan.name}</h2><p className="my-3 text-2xl">£{plan.price} / month</p>
 <p>14 days free, then automatic monthly billing. Cancel before the trial ends to avoid the first charge.</p>
 {!user?.id?<a href="/login">Sign in</a>:enabled?<form method="POST" action="/api/billing/checkout"><input type="hidden" name="plan" value={plan.id}/><button className="mt-4 underline" type="submit">Start test trial</button></form>:null}
 </section>)}</div>
 {enabled&&user?.id&&<a className="mt-6 inline-block underline" href="https://billing.stripe.com/p/login/test_14AeVegg96eg3RH8rf3Ru00">Manage test subscription</a>}
 </main>
}
