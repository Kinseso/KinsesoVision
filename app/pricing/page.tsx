import Recording from "./Recording"
import Compare from "./Compare"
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
 const candidate=settings.checkout&&!settings.maintenance?checkoutConfig():null
 const enabled=candidate?.isLive&&(!config.revision||settings.approvedRevision!==config.revision)?null:candidate
 return <main className="mx-auto max-w-5xl p-6">
 <h1 className="text-3xl font-bold">Kinseso TrustCloud subscriptions</h1>
 <p className="my-4">{enabled?.isLive?"Subscriptions billed in GBP.":enabled?"Sandbox preview: no real payments.":"Subscription checkout is not yet available."}</p>
 {user?.id&&<p>Current plan: {account?.limits.name??"Unavailable"} · {account?.status??"Unknown"}</p>}

 {enabled&&!enabled.isLive&&<p>Sandbox storage is limited to 256 MB shared across accounts. Listed allowances are plan limits.</p>}
 <p className="my-3">{!enabled&&"These proposed allowances are not active. "}Plans include Evidence Vault and Social Hub. Video credits are separate. Paid AI generation is closed. ArrivalID is a simulation.</p>
 <p>Basic social features, account security, privacy controls and access to existing evidence remain available without a subscription.</p>
 <a href="/trust/pricing" className="inline-block my-4 underline">Check free pilot limits</a>
 {plans.some(p=>p.recording)&&<a href="#recording" className="block underline">Estimate camera storage</a>}
 <Compare plans={plans.map(plan=>({...plan,actions:<>
 <p>{trial&&(!account||account.status==="inactive")?trial+" days free for eligible new subscribers. Cancel before the trial ends to avoid the first charge. ":""}Renews automatically each {plan.period}.</p>
 {!user?.id?<a href="/login">Sign in</a>:enabled&&account?.status==="inactive"?<form method="POST" action="/api/billing/checkout"><input type="hidden" name="plan" value={plan.id}/><button className="mt-4 underline" type="submit">{(enabled.isLive?"":"Test · ")+(trial?"Start "+trial+"-day trial":"Subscribe")}</button></form>:null}
 {enabled&&account?.status==="active"&&account.plan!==plan.id&&
 (tierKeys.findIndex(k=>k===account.plan)<tierKeys.indexOf(plan.id)?settings.upgrades:settings.downgrades)&&
 <form method="POST" action={"/api/v1/billing-portal?plan="+plan.id}><button className="underline">Review change to {plan.name} in Stripe</button></form>}
 </>}))}/>
 {account&&account.status!=="inactive"&&<form method="POST" action="/api/v1/billing-portal"><button type="submit" className="mt-6 underline">Manage subscription and payment method</button></form>}
 <Recording plans={plans.filter(p=>p.recording).map(({name,storageGB,cameras,days,eventMinutes})=>({name,storageGB,cameras,days,eventMinutes}))} alert={settings.storageAlert} reserve={settings.mediaRates.reservePercent}/>
 </main>
}
