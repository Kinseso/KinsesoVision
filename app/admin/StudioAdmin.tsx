"use client"
import {useState} from "react"
type Report={metrics:Record<string,number>,jobs:{reference:string,kind:string,state:string,pence:number,actual:number|null,model:string,created:string}[]}
const field="bg-slate-950 p-2 border border-slate-600 rounded-lg w-full"
const button="rounded-lg bg-slate-700 px-3 py-2 disabled:opacity-50"
async function api(body?:object){
 const r=await fetch("/api/v1/studio-admin",body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{cache:"no-store"})
 const d=await r.json()
 if(!r.ok)throw Error(d.error||"Check access")
 return d
}
export default function StudioAdmin(){
 const [report,show]=useState<Report>(),[note,say]=useState(""),[busy,lock]=useState(false)
 async function load(){
  lock(true)
  try{show(await api())}catch(e){say((e as Error).message)}finally{lock(false)}
 }
 async function record(op:Record<string,unknown>){
  lock(true);say("")
  try{
   const review=await api({op})
   const confirm=prompt("Review this permanent entry in pence or credits. Type "+String(op.type).toUpperCase()+" to record it.\n"+JSON.stringify(op))
   if(!confirm)return
   await api({op,...review,confirm})
   say("Entry recorded.");await load()
  }catch(e){say((e as Error).message)}finally{lock(false)}
 }
 const m=report?.metrics
 return <details className="mt-4 space-y-4 bg-slate-900 rounded-2xl p-5 border border-slate-700">
  <summary className="cursor-pointer font-bold text-xl">Creative Pilot usage and costs</summary>
  <p>UTC month to date · GBP pence. Provider charges are entered manually against verified statements. Lower charges never release a reservation.</p>
  <button className={button} disabled={busy} onClick={load}>Load studio activity</button>
  <output className="block">{note}</output>
  {m&&<><p>{m.users} creators · {m.jobs} jobs · {m.failures} failed · {m.pending} unconfirmed charges</p>
   <p>Reserved {m.reserved}p · confirmed {m.actual}p · counted against budget {m.committed}p · test package receipts {m.packages}p</p>
   <details><summary>Grant promotional credits</summary>
    <form className="grid sm:grid-cols-2 gap-2" onSubmit={e=>{
     e.preventDefault();const f=new FormData(e.currentTarget)
     void record({type:"promo",email:f.get("email"),credits:Number(f.get("credits")),category:f.get("category"),receipt:f.get("receipt")})
    }}>
     <label>Recipient email<input required className={field} type="email" name="email"/></label>
     <label>Credit type<select name="category" className={field}>{["image","text","voice","video"].map(x=><option key={x}>{x}</option>)}</select></label>
     <label>Credits<input required type="number" name="credits" min={1} max={500} className={field}/></label>
     <label>Unique campaign receipt<input required name="receipt" className={field}/></label>
     <button className={button} disabled={busy}>Review grant</button>
    </form>
   </details>
   <p>Latest 60 jobs · use the provider statement line reference, never a key.</p>
   {report?.jobs.map(j=><div className="border-t border-slate-700 py-2 break-all" key={j.reference}>
    {new Date(j.created).toLocaleString()} · {j.kind} · {j.model} · {j.state} · {j.pence}p reserved · {j.actual===null?"unconfirmed":j.actual+"p confirmed"}
    <p>{j.reference}</p>
    {j.actual===null&&j.state!=="running"&&<button className={button} disabled={busy} onClick={()=>{
     const receipt=prompt("Unique statement line reference")
     if(!receipt)return
     const amount=prompt("Verified actual cost in whole pence, rounded up")
     if(amount?.trim())void record({type:"charge",receipt,reference:j.reference,pence:Number(amount)})
    }}>Reconcile cost</button>}
   </div>)}
  </>}
 </details>
}
