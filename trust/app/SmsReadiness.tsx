"use client"
import {useReducer,useState} from "react"
import {DEMO_OWNER,DEMO_EVENTS,DEMO_MESSAGE,initialSmsLab,smsLab,labBudget,type LabAction,type DemoEvent,type MockOutcome} from "../lib/sms-readiness"
import styles from "./SmsReadiness.module.css"

type WithoutActor<T> = T extends {actor:string} ? Omit<T,"actor"> : never
export default function SmsReadiness(){
 const [state,dispatch]=useReducer(smsLab,undefined,initialSmsLab)
 const [event,setEvent]=useState<DemoEvent>(DEMO_EVENTS[0])
 const [result,setResult]=useState<MockOutcome>("carrier-delivered")
 const run=(action:WithoutActor<LabAction>)=>dispatch({...action,actor:DEMO_OWNER})
 function reset(){run({type:"reset"});setEvent(DEMO_EVENTS[0]);setResult("carrier-delivered")}
 return <details className={styles.lab}>
  <summary>SMS delivery readiness · fictional rehearsal</summary>
  <p><strong>Real text alerts are disabled and not connected.</strong> This exercise uses an imaginary destination, no phone number or code, no external provider, and no costs. Your existing browser notifications are unchanged.</p>
  <dl className={styles.checks} aria-label="Example SMS readiness">
   <div><dt>Example channel</dt><dd>{state.enabled?"Rehearsal enabled":"Disabled"}</dd></div>
   <div><dt>Destination</dt><dd>{state.verified?"Fixture verified":"Not verified"}</dd></div>
   <div><dt>Permission</dt><dd>{state.stopped?"STOP suppressed":state.consent?"Example opted in":"Not opted in"}</dd></div>
   <div><dt>Example budget</dt><dd>{state.used} / {labBudget} fictional units reserved</dd></div>
  </dl>
  <div className={styles.actions}>
   <button type="button" onClick={()=>run({type:state.enabled?"disable":"enable"})}>{state.enabled?"Disable rehearsal":"Enable rehearsal"}</button>
   <button type="button" disabled={!state.enabled||state.verified||state.stopped} onClick={()=>run({type:"verify",result:"approved"})}>Mock verification approved</button>
   <button type="button" disabled={!state.enabled||state.verified||state.stopped} onClick={()=>run({type:"verify",result:"rejected"})}>Mock verification rejected</button>
   <button type="button" disabled={!state.enabled||state.verified||state.stopped} onClick={()=>run({type:"verify",result:"unknown"})}>Mock verification uncertain</button>
   <button type="button" disabled={!state.enabled||!state.verified||state.consent||state.stopped} onClick={()=>run({type:"consent"})}>Opt in to example security SMS</button>
   <button type="button" disabled={!state.consent} onClick={()=>run({type:"revoke"})}>Withdraw example permission</button>
   <button type="button" disabled={state.stopped} onClick={()=>run({type:"stop"})}>Simulate STOP</button>
  </div>
  <label>Example warning<select value={event} onChange={e=>setEvent(e.target.value as DemoEvent)}>{DEMO_EVENTS.map(item=><option key={item} value={item}>{item.replace("example-","").replaceAll("-"," ")}</option>)}</select></label>
  <label>Mock transport result<select value={result} onChange={e=>setResult(e.target.value as MockOutcome)}><option value="carrier-delivered">Carrier delivery report</option><option value="failed">Failed</option><option value="unknown">Unknown acceptance</option></select></label>
  <p className={styles.message}>Example text: {DEMO_MESSAGE}</p>
  <div className={styles.actions}>
   <button type="button" onClick={()=>run({type:"send",event,result})}>Rehearse example send</button>
   <button type="button" onClick={()=>run({type:"advance"})}>Advance example clock 1 minute</button>
   <button type="button" onClick={reset}>Reset SMS exercise</button>
  </div>
  <p role="status" aria-live="polite">{state.notice}</p>
  <p>Unique events attempted: {state.entries.length}. Example clock: {state.minute} min. The exercise keeps no history after reset or leaving the page. A carrier report never guarantees a person has read a warning; use normal emergency channels for urgent help.</p>
 </details>
}
