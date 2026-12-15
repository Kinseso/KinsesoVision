import {integrationChecks} from "../lib/integrations"

export default function Integrations(){
 return <details className="max-w-5xl mx-auto p-5 border border-slate-700 rounded-xl mt-6">
  <summary className="cursor-pointer font-bold">Service integrations</summary>
  <p className="my-3">Configuration checks only. No partner is contacted. A configured credential does not establish connectivity or permission to launch.</p>
  <div className="grid gap-3 sm:grid-cols-2">
   {integrationChecks(process.env).map(([name,state,next,path])=><section key={name} className="rounded-xl p-4 bg-slate-900">
    <h2 className="font-semibold">{name}</h2>
    <p className="text-teal-200">{state}</p>
    <p className="my-3">{next}</p>
    <a className="underline" href={path}>Open {name}</a>
   </section>)}
  </div>
 </details>
}
