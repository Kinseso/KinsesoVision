"use client"
import {useRef,useState} from "react"
import {sensitive} from "../support/answers"

import {marker,questions} from "../lib/pilot-feedback"
const invitation="https://www.kinsesogroups.co.uk/founder#pilot"
function Invite(){
 const [notice,set]=useState("")
 return <div className="border-t border-slate-600 pt-4 space-y-3">
  <h3 className="font-bold text-lg">Know a driver or fleet manager?</h3>
  <p>Invite them to try the sample and give an honest review. Only the public test link is copied.</p>
  <button type="button" className="rounded-xl border px-4 py-3" onClick={async()=>{
   try{await navigator.clipboard.writeText(invitation);set("Test link copied.")}
   catch{set("Select and copy the link below.")}
  }}>Copy pilot link</button>
  <p role="status">{notice}</p>
  <a className="block break-all underline text-teal-200" href={invitation}>{invitation}</a>
 </div>
}
const field="block mt-2 w-full min-w-0 bg-slate-950 border border-slate-500 p-3 rounded-xl text-base"
export default function Review(){
 const [busy,set]=useState(false),[message,say]=useState(""),[done,finish]=useState(false)
 const retry=useRef({text:"",nonce:""})
 return <section id="review" className="scroll-mt-24 rounded-3xl border border-slate-600 p-5 md:p-8 space-y-4">
  <h2 className="text-3xl font-bold">Review the TrustCloud pilot</h2>
  <p>Tell us where you got stuck or what your existing tool does better. All responses are voluntary. Please send one review per person.</p>
  {!done&&<form onSubmit={async e=>{
   e.preventDefault()
   if(busy)return
   const data=new FormData(e.currentTarget)
   const note=String(data.get("note")||"").trim()
   if(sensitive(note)){say("Remove contact information, payment details and secrets before sending.");return}
   const text=[marker,...questions.map(([label],i)=>label+" "+data.get("q"+i)),note].join("\n")
   set(true);say("Sending feedback…")
   try{
    if(retry.current.text!==text)retry.current={text,nonce:crypto.randomUUID()}
    const response=await fetch("/api/v1/support",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(retry.current),signal:AbortSignal.timeout(15000)})
    if(!response.ok)throw Error()
    finish(true);say("Thank you. Your feedback reached the support inbox.")
   }catch{say("Delivery unconfirmed. Check your support inbox before retrying. Staff should use a separate guest browser.")}
   finally{set(false)}
  }}>
   <fieldset className="space-y-5 min-w-0" disabled={busy}>
    {questions.map(([label,...options],i)=><label className="block" key={label}>{label}
     <select required name={"q"+i} defaultValue="" className={field}><option value="">Choose one</option>{options.map(x=><option key={x}>{x}</option>)}</select>
    </label>)}
    <label className="block">What would you change and why? (optional, 350 characters)
     <textarea className={field} rows={4} maxLength={350} name="note"/>
    </label>
    <p>Leave out names, vehicle details, incident data and contact information. Your response goes to Kinseso support for product research. It joins your account conversation or uses a 30-day guest cookie on this browser. Others using the same browser may see it. We won’t publish your words without separate permission. <a className="underline" href="/trust/privacy">Privacy information</a></p>
    <label className="block"><input className="size-5 align-middle" type="checkbox" required/> I agree to Kinseso using this feedback to evaluate the pilot and report combined results.</label>
    <button className="px-5 py-3 bg-teal-200 text-slate-950 rounded-xl font-semibold">Send private feedback</button>
   </fieldset>
  </form>}
  <p role="status" className="text-teal-200">{message}</p>
  <Invite/>
 </section>
}
