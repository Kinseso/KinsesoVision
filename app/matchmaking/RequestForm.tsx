"use client"
import {useRef,useState,type FormEvent} from "react"
import {cities,goals,identities,interests,preferences} from "./options"
import "./request.css"

const blank={identity:"",age:"",city:"",interest:"",seeking:"",min:"18",max:"99",goal:"",desired:""}
export type Draft=typeof blank
type Props={
 initial?:Draft
 handoff?:(draft?:Draft)=>void
 busy?:boolean
 submit?:(profile:object)=>void
}
export default function RequestForm({initial,handoff,busy,submit}:Props){
 const [d,set]=useState(initial||blank)
 const [review,show]=useState(!!initial)
 const heading=useRef<HTMLHeadingElement>(null)
 const invalid=d.min!==""&&d.max!==""&&Number(d.min)>Number(d.max)
 function step(next:boolean){
  show(next)
  requestAnimationFrame(()=>heading.current?.focus())
 }
 function clear(){
  handoff?.()
  set(blank)
  step(false)
 }
 function choice(key:keyof Draft,label:string,items:readonly string[]){
  return <label>{label}<select required name={key} value={d[key]} onChange={e=>set({...d,[key]:e.target.value})}>
   <option value="">Choose…</option>{items.map(x=><option key={x}>{x}</option>)}
  </select></label>
 }
 function age(key:"age"|"min"|"max",label:string){
  return <label>{label}<input required name={key} type="number" min={18} max={99} inputMode="numeric"
   value={d[key]} aria-invalid={key==="max"&&invalid} aria-describedby={key==="max"&&invalid?"range-warning":undefined}
   onChange={e=>set({...d,[key]:e.target.value})}/></label>
 }
 function proceed(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(invalid||busy)return
  if(!review){step(true);return}
  if(!submit)return
  const consent=new FormData(event.currentTarget)
  submit({...d,age:Number(d.age),min:Number(d.min),max:Number(d.max),adult:consent.has("adult"),consent:consent.has("consent")})
 }
 return <form className="kd-panel request-panel" autoComplete="off" onSubmit={proceed} aria-labelledby="request-heading">
  <div className="request-top"><small>STEP {review?2:1} OF 2</small>
   <button type="button" className="kd-link" disabled={busy} onClick={clear}>Clear form</button></div>
  <h2 id="request-heading" tabIndex={-1} ref={heading}>{review?"Review your request":"Matchmaking request form"}</h2>
  {!review?<>
   <p>Complete every field with fictional details. We assign a nickname. Use ages 18–99.</p>
   <div className="request-grid">
    <fieldset><legend>About you</legend>
     {choice("identity","I am",identities)}
     {age("age","My age")}
     {choice("city","My city",cities)}
     {choice("interest","My main interest",interests)}
    </fieldset>
    <fieldset><legend>Who you’d like to meet</legend>
     {choice("seeking","I’d like to meet",preferences)}
     <div className="request-range">{age("min","Minimum age")}{age("max","Maximum age")}</div>
     {invalid&&<p id="range-warning" role="alert">Maximum age must be at least the minimum age.</p>}
     {choice("goal","Relationship goal",goals)}
     {choice("desired","Preferred interest",[...interests,"Any"])}
    </fieldset>
   </div>
   <p>Only you and the review team see your preferences. Compatible participants can see your approved sample profile.</p>
   <button key="review" className="kd-hot" type="submit" disabled={invalid||busy}>Review request</button>
  </>:<>
   <div className="request-grid">
    <section><h3>Shared after approval</h3>
     <p>{d.identity} · {d.age} · {d.city}</p><p>{d.goal} · {d.interest}</p>
     <small>Your assigned nickname and these details will be visible to compatible participants.</small>
    </section>
    <section><h3>Private preferences</h3>
     <p>{d.seeking} · Ages {d.min}–{d.max}</p><p>Preferred interest: {d.desired}</p>
     <small>Visible to you and the review team.</small>
    </section>
   </div>
   <button type="button" disabled={busy} onClick={()=>{handoff?.();step(false)}}>Edit answers</button>
   {submit?<fieldset className="request-consent" disabled={busy}>
    <legend>Consent and review</legend>
    <p>An administrator reviews each request. You can withdraw at any time. Requests expire after 14 days. Moderation records can remain for up to 14 days.</p>
    <label><input required type="checkbox" name="adult"/> I confirm I am at least 18.</label>
    <label><input required type="checkbox" name="consent"/> I agree to administrator review, sharing my approved sample profile with compatible participants and moderated online introductions.</label>
    <button key="submit" type="submit" className="kd-hot">{busy?"Submitting…":"Submit matchmaking request"}</button>
   </fieldset>:<>
    <p>Sign in in a new tab, then return here to confirm your choices. Closing or reloading this tab clears the draft.</p>
    <a className="kd-request" href="/login" target="_blank" rel="noopener noreferrer" onClick={()=>handoff?.(d)}>Sign in to continue (new tab)</a>
   </>}
  </>}
 </form>
}
