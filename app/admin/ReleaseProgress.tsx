import {version,buildRef,localStudioEnabled} from "../lib/release"
export default function ReleaseProgress(){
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
  <a href="/releases" className="block mt-3 text-teal-200 underline">Public release notes</a>
 </details>
}
