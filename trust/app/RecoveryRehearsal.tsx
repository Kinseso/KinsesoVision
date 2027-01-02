"use client"
import {useState} from "react"
import {useSession} from "next-auth/react"
import {exampleFingerprint,rehearseRecovery,sampleProvenance} from "../lib/recovery-rehearsal"
export default function RecoveryRehearsal(){
 const {status,data}=useSession()
 const [result,setResult]=useState<Awaited<ReturnType<typeof rehearseRecovery>>|null>(null),[state,setState]=useState<"idle"|"running"|"done"|"error">("idle")
 const timing=sampleProvenance()
 async function run(){
  setState("running");setResult(null)
  try{const next=await rehearseRecovery(globalThis.crypto.subtle);setResult(next);setState("done")}
  catch{setState("error")}
 }
 const user=data?.user as {id?:string;staffVerified?:boolean;adminVerified?:boolean;chiefVerified?:boolean}|undefined
 if(status!=="authenticated"||!user?.id||user.staffVerified||user.adminVerified||user.chiefVerified)return null
 return <section className="panel" aria-label="Synthetic recovery readiness rehearsal">
  <details>
   <summary>Recovery readiness rehearsal · private synthetic sample</summary>
   <h3>Check a sample original and its context</h3>
   <p>Practise checking a locally built one-second blue test clip. No real recording, account data, camera, cloud access or external sharing is involved.</p>
   <ol><li>Compare the unchanged sample clip with a known SHA-256 checksum.</li><li>Check that changed sample bytes do not match.</li><li>Recognise missing sample bytes as unchecked, not recovered.</li></ol>
   <button type="button" className="btn" disabled={state==="running"} onClick={run}>{state==="running"?"Checking synthetic examples…":"Run synthetic rehearsal"}</button>
   <div role="status" aria-live="polite">
    {state==="error"&&<p>The exercise could not run. No result was verified.</p>}
    {result&&<><p>{result.intact?"Unchanged sample clip: checksum matched.":"Unchanged sample clip: verification failed."}</p>
     <p>{result.alteredRejected?"Changed sample clip: checksum mismatch detected.":"Changed sample clip: expected mismatch was not detected."}</p>
     <p>Missing sample clip: not checked; no bytes available.</p>
     <p>{result.intact&&result.alteredRejected?"Synthetic checksum rehearsal passed.":"Synthetic checksum rehearsal did not pass."}</p>
     <details><summary>Known sample fingerprint</summary><code style={{overflowWrap:"anywhere"}}>{exampleFingerprint}</code></details></>}
   </div>
   <h4>Fictional timing and provenance example (not real evidence)</h4>
   <p>First clip camera-reported start: <time>{timing.firstUTC}</time>, measured duration {timing.firstDurationSeconds} second. Expected next sample at <time>{timing.missingExpectedUTC}</time> is missing. The following sample reports <time>{timing.nextUTC}</time>.</p>
   <p><strong>{timing.gap}.</strong> The missing sample cannot be verified or reconstructed. These known example values illustrate a gap, not proof of footage coverage, an event or real clock accuracy.</p>
   <p>Fictional camera time: <time>{timing.cameraUTC}</time>. Fictional reviewer recollection: <time>{timing.claimedUTC}</time>. The recollection is {timing.differenceSeconds} seconds later. Preserve both, identify the source of each and describe the discrepancy and uncertainty; never rewrite the original or claim a corrected time. {timing.importedTimeSource}.</p>
   <p>In the private Recording library, search by clip ID, date, source or checksum. Use the case timeline and marked moments to find relevant original clips quickly. Keep unedited originals separately; any notes or excerpts are separate. A matching hash does not establish who captured the bytes, the accuracy of the time, completeness, authenticity or legal admissibility.</p>
   <p>Private practice only; nothing is uploaded, sent, stored, certified or submitted to authorities. Not a cloud restore test.</p>
  </details>
 </section>
}
