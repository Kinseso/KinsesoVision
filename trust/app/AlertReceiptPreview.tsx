"use client"
import {useReducer,useState} from "react"
import {initialReceipt,receiptTransition,receiptRows} from "../lib/alert-receipts-preview"
import styles from "./AlertReceiptPreview.module.css"

export default function AlertReceiptPreview(){
 const [state,dispatch]=useReducer(receiptTransition,initialReceipt)
 const [review,reviewSharing]=useState(false)
 const pending=state.delivery==="queued"
 const fresh=state.delivery==="not-requested"
 const accepted=state.delivery==="provider-accepted"
 function reset(){dispatch("reset");reviewSharing(false)}
 return <div className={styles.preview}>
  <h4>Alert delivery &amp; receipt · preview</h4>
  <p><strong>Fictional example — nothing is sent or saved.</strong> Real alerts may not be delivered. This preview does not report the delivery status of any real warning.</p>
  <dl className={styles.rows} aria-label="Example alert stages" aria-live="polite">
   {receiptRows(state).map(row=><div key={row.label}><dt>{row.label}</dt><dd>{row.result}</dd></div>)}
  </dl>
  <div className={styles.actions} role="group" aria-label="Simulate delivery stages">
   <button type="button" disabled={!fresh} onClick={()=>dispatch("queue")}>Simulate queue</button>
   <button type="button" disabled={!pending} onClick={()=>dispatch("provider-accept")}>Simulate provider acceptance</button>
   <button type="button" disabled={!pending} onClick={()=>dispatch("fail")}>Simulate failure</button>
   <button type="button" disabled={!pending} onClick={()=>dispatch("unknown")}>Simulate unknown result</button>
   <button type="button" disabled={!fresh&&!pending} onClick={()=>dispatch("cancel")}>Simulate cancellation</button>
   <button type="button" disabled={state.viewed} onClick={()=>dispatch("view")}>Simulate viewed</button>
   <button type="button" disabled={!accepted||state.ownerAcknowledged} onClick={()=>dispatch("acknowledge")}>Confirm receipt (demo)</button>
   <button type="button" onClick={reset}>Reset preview</button>
  </div>
  <p role="status" className={styles.caution}>{state.ownerAcknowledged?"Example receipt confirmed. This is not proof of anyone taking action or help arriving.":"No owner acknowledgement. Do not assume the warning was received or help is coming."} Use your normal emergency channels if you need urgent help.</p>
  <details className={styles.future}>
   <summary>Future trusted-contact sharing (not available)</summary>
   <p>A future workflow must first confirm the named recipient has opted in. The owner must then review the purpose, exact recording, access expiry and recipient, and actively approve the individual share. Access must be revocable. No automatic contact, location or evidence sharing.</p>
   <label><input type="checkbox" checked={review} onChange={e=>reviewSharing(e.target.checked)}/> Practise reviewing a fictional share (not a consent record)</label>
   <p role="status">{review?"Example reviewed. No recipient selected, consent recorded, evidence link created or message sent.":"No share reviewed. No contact or evidence link exists."}</p>
  </details>
 </div>
}
