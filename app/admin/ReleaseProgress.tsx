import {prisma} from "@/lib/prisma"
import {providerReadiness} from "../lib/provider-readiness"
import {version,buildRef,localStudioEnabled} from "../lib/release"
async function acceptance(){
 if(process.env.VERCEL_ENV!=="preview"||process.env.VERCEL_GIT_COMMIT_REF!=="trustcloud-development")return null
 try{
  const [table]=await prisma.$queryRaw<{present:boolean}[]>`SELECT to_regclass('public."CreativeAcceptance"') IS NOT NULL AS present`
  if(!table?.present)return null
  const [row]=await prisma.$queryRaw<{passed:number,estimate:number,reserved:number}[]>`
   SELECT count(*) FILTER (WHERE item->>'ok'='true')::int AS passed,
    sum((item->>'maxMicroUSD')::int)::int AS estimate,reservation_us_cents AS reserved
   FROM public."CreativeAcceptance",LATERAL jsonb_each(results) j(kind,item)
   WHERE campaign='dec14-creative-qa' AND started IS NOT NULL
    AND kind IN ('assistant','script','voice','transcribe','image','edit')
   GROUP BY reservation_us_cents HAVING count(*)=6 AND count(item->>'maxMicroUSD')=6`
  return row
 }catch{return null}
}
export default async function ReleaseProgress(){
 const sample=await acceptance()
 const production=process.env.VERCEL_ENV==="production"
 return <details className="max-w-5xl mx-auto p-5 border border-slate-700 rounded-xl mt-6">
  <summary className="cursor-pointer font-bold">Release progress · {version}</summary>
  <p className="my-3">{production?"Production":"Development"} · {buildRef()}</p>
  <ul className="list-disc pl-6 space-y-2">
   <li>Local studio · {localStudioEnabled()?"available":"paused"} · browser export requires WebM support</li>
   <li>Cloud creative projects · development validation only</li>
   <li>Provider generation · pending budget and provider verification</li>
   <li>Subscription launch · pending Stripe review and hosted acceptance</li>
   <li>Recording · pilot limits apply until hardware and capacity tests pass</li>
  </ul>
  <h3 className="font-bold my-3">AI service readiness</h3>
  <p>Presence checks only. Credentials remain server-side. This view never calls a paid provider.</p>
  <ul>{providerReadiness(process.env).map(([name,state,detail])=><li className="my-2" key={name}><strong>{name}</strong> · {state} · {detail}</li>)}</ul>
  {sample&&<section className="my-4 border-l-2 border-teal-300 pl-3">
   <h3 className="font-bold">OpenAI development test · 14 Dec 2026</h3>
   <p>{sample.passed} of 6 checks passed · estimated USD {(sample.estimate/1000000).toFixed(6)} · reserved USD {(sample.reserved/100).toFixed(2)}</p>
   <p>One-time synthetic test. Separate from customer credits and GBP budgets. Supplier invoice pending. No public generation enabled by this test.</p>
  </section>}
  <a href="https://dashboard.stripe.com/" target="_blank" rel="noopener noreferrer" className="underline">Review Stripe account requirements</a>
  <a href="/releases" className="block mt-3 text-teal-200 underline">Public release notes</a>
 </details>
}
