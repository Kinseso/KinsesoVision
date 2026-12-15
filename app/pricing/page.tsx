import Recording from "./Recording"
import Compare from "./Compare"
import {getServerSession} from "next-auth"
import {authOptions} from "@/app/lib/auth"
import {billingAccess} from "@/app/lib/billing-access"
export const dynamic="force-dynamic"
// Public planning figures only. This catalogue does not grant access or set Stripe prices.
const plans=[
 {id:"essential",name:"Personal",pence:499,storageGB:10,cameras:1,days:7,team:0,images:5,advanced:false,analytics:"none",priority:false},
 {id:"professional",name:"Professional",pence:999,storageGB:50,cameras:3,days:30,team:0,images:20,advanced:true,analytics:"basic",priority:true},
 {id:"premium",name:"Business",pence:2499,storageGB:150,cameras:10,days:90,team:5,images:50,advanced:true,analytics:"advanced",priority:true}
].map(plan=>({...plan,period:"month",recording:true,creative:true,arrival:true}))
export default async function PricingPage(){
 const session=await getServerSession(authOptions)
 const user=session?.user as {id?:string}|undefined
 const account=user?.id?await billingAccess(user.id).catch(()=>null):null
 const enabled=process.env.VERCEL_ENV==="preview"&&process.env.KINSESO_BILLING_SANDBOX==="true"&&process.env.KINSESO_BILLING_MODE==="test"
 return <main className="mx-auto max-w-5xl p-6">
 <h1 className="text-3xl font-bold">Kinseso TrustCloud subscriptions</h1>
 <p className="my-4">{enabled?"Sandbox preview: no real payments.":"Subscription checkout is not yet available."}</p>
 {user?.id&&<p>Current plan: {account?.plan==="free"?"Free":plans.find(p=>p.id===account?.plan)?.name??"Unavailable"} · {account?.status??"Unknown"}</p>}
 <p className="my-3">{!enabled&&"These proposed allowances are not active. "}Plans include Evidence Vault and Social Hub. Video credits are separate. Paid AI generation is closed. ArrivalID is a simulation.</p>
 <p>Basic social features, account security, privacy controls and access to existing evidence remain available without a subscription.</p>
 <a href="/trust/pricing" className="inline-block my-4 underline">Check free pilot limits</a>
 <a href="#recording" className="block underline">Estimate camera storage</a>
 <Compare plans={plans.map(plan=>({...plan,actions:<>
 <p>{enabled?"14 days free, then automatic monthly billing. Cancel before the trial ends to avoid the first charge.":"Planned 14-day trial. Sign-up for this subscription is closed."}</p>
 {!user?.id?<a href="/login">Sign in</a>:enabled?<form method="POST" action="/api/billing/checkout"><input type="hidden" name="plan" value={plan.id}/><button className="mt-4 underline" type="submit">Start test trial</button></form>:null}
 </>}))}/>
 {enabled&&user?.id&&<a className="mt-6 inline-block underline" href="https://billing.stripe.com/p/login/test_14AeVegg96eg3RH8rf3Ru00">Manage test subscription</a>}
 <Recording plans={plans.filter(p=>p.recording).map(({name,storageGB,cameras,days,id})=>({name,storageGB,cameras,days,eventMinutes:id==="essential"?10:5}))} />
 </main>
}
