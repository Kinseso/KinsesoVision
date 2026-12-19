import {getServerSession} from "next-auth"
import {authOptions} from "@/app/lib/auth"
import {sandboxSelection} from "../lib/sandbox-return"
import Sandbox from "./Sandbox"
import CustomerDebit from "./CustomerDebit"
import {customerInvite,customerRef} from "../lib/member-bacs"
import {prisma} from "@/lib/prisma"
import {rehearsal,gatewayKeys} from "../lib/gateway-sandbox"
import {billing} from "./receipts"
export const dynamic="force-dynamic"
export default async function Payments({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const params=rehearsal(process.env)?await searchParams:{}
 const selection=sandboxSelection(params)
 const step=params.directDebit==="return"||params.directDebit==="exit"?params.directDebit:null
 const user=(await getServerSession(authOptions))?.user as {staffVerified?:boolean;adminVerified?:boolean}|undefined
 const ref=customerRef(process.env,user)
 const invited=ref?await customerInvite(prisma,ref).catch(()=>null):null
 const signed=!!user
 const {checkout,portal}=billing(process.env)
 return <main className="mx-auto max-w-3xl p-6 space-y-6">
  <h1 className="text-3xl font-bold">Payments and billing</h1>
  {invited&&<CustomerDebit step={step}/>}
  {step&&!signed&&<section id="direct-debit" className="rounded-xl border border-slate-600 p-5 space-y-2">
    <h2 className="font-semibold">Returning from a Direct Debit test?</h2>
    <a className="text-teal-200 underline" href="/login">Sign in to check your test status</a>
  </section>}
  {rehearsal(process.env)&&user?.adminVerified&&user.staffVerified&&<Sandbox key={JSON.stringify(selection)} ready={gatewayKeys(process.env)} selection={selection}/>}
  <section className="rounded-2xl bg-slate-900 text-white p-6 space-y-4">
   <h2 className="text-xl font-semibold">Stripe checkout</h2>
   {!checkout?<div><p>Card payments are currently unavailable. No trial starts when you compare plans.</p>
    <a className="inline-block mt-3 underline text-teal-200" href="/pricing">Compare subscription plans</a></div>:!signed?<a href="/login">Sign in to review payment options</a>:<>
    <p>Real payment for <strong>{checkout.name}</strong>. Review the amount, currency and any recurring charges on Stripe before paying. This purchase does not fund your wallet or change test orders or storage limits.</p>
    <a className="inline-block rounded-lg bg-teal-300 text-slate-950 p-3" href={checkout.link} rel="noreferrer">Review on Stripe ↗</a>
   </>}
   {signed&&portal&&<p><a className="underline" rel="noreferrer" href={portal}>Manage existing billing on Stripe ↗</a></p>}
   <p>Never share card details in chat. Withdrawals are unavailable.</p>
  </section>
  <section className="space-y-3">
   <h2 className="text-xl font-semibold">Crypto payment practice</h2>
   <p>Add sample goods or services to your plan or basket. Open the crypto payment simulator to compare fictional BTC and ETH amounts. Real crypto payments are unavailable. Kinseso Token has no monetary value.</p>
   <a className="underline" href="/marketplace">Browse sample goods and services</a>
  </section>
  <section className="space-y-3"><h2 className="text-xl font-semibold">Practice services</h2>
   <p>These tools use simulated balances. No money moves.</p>
   <div className="flex flex-wrap gap-5 underline"><a href="/trust/app/billing">Test plans</a><a href="/trust/creators?view=earnings">Test earnings</a><a href="/crypto">Crypto terminal</a></div>
  </section>
 </main>
}
