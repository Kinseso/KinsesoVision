"use client"
import {useState} from "react"
import {cameraFamilies,sourceChoices,cameraPlan,type Family,type Source,type CameraPlan} from "../lib/camera-capabilities"
import CameraReview from "./CameraReview"
import s from "./Connect.module.css"

export default function CameraOnboarding(){
 const [family,setFamily]=useState<Family>(cameraFamilies[0]),[model,setModel]=useState(""),[firmware,setFirmware]=useState("")
 const [sources,setSources]=useState<Source[]>([]),[consent,allow]=useState(false)
 const [plan,show]=useState<CameraPlan|null>(null),[review,open]=useState(false),[error,warn]=useState("")
 function clear(){show(null);open(false);warn("")}
 function prepare(){
  const result=cameraPlan({family,model,firmware,sources,consent})
  show(result);open(false)
  warn(result?"":"Enter only ordinary model/version labels, or leave them blank. Confirm permission first.")
 }
 return <section className={s.onboarding} aria-labelledby="camera-onboarding-title">
   <small>Independent camera setup</small>
   <h2 id="camera-onboarding-title">Identify your camera and check its functions</h2>
   <p>This check stays in this browser. It does not discover devices, request camera permission, pair over Wi-Fi, call a camera or send files. Use your camera's exterior label and its user-accessible information screen. Set up while parked.</p>
   <form onSubmit={e=>{e.preventDefault();prepare()}}>
    <div className={s.fields}>
     <label>Camera family<select value={family} onChange={e=>{clear();setFamily(e.target.value as Family)}}>{cameraFamilies.map(f=><option key={f}>{f}</option>)}</select></label>
     <label>Exact model label (optional)<input value={model} maxLength={48} placeholder="Model, not serial number" onChange={e=>{clear();setModel(e.target.value)}}/></label>
     <label>Firmware version (optional)<input value={firmware} maxLength={48} placeholder="Version from camera menu" onChange={e=>{clear();setFirmware(e.target.value)}}/></label>
    </div>
    <p>Do not enter a Wi-Fi name, serial number, IP address, URL, password or network credentials. A family name or Wi-Fi prefix alone does not identify a compatible protocol.</p>
    <fieldset><legend>Which interfaces have you actually checked?</legend>
     {sourceChoices.map(source=><label key={source.id}><input type="checkbox" checked={sources.includes(source.id)} onChange={e=>{clear();setSources(old=>e.target.checked?[...old,source.id]:old.filter(id=>id!==source.id))}}/>{source.label}</label>)}
    </fieldset>
    <label className={s.ownership}><input type="checkbox" checked={consent} onChange={e=>{clear();allow(e.target.checked)}}/> I own or have permission to use this camera and its recordings. I understand that this is a local check, not device pairing.</label>
    <button type="submit" disabled={!consent}>Check camera functions</button>
   </form>
   {error&&<p role="alert">{error}</p>}
   {plan&&<div className={s.plan} aria-live="polite" aria-label="Camera function check">
    <h3>{plan.identified?"Model and firmware labels supplied":"Exact model and firmware still needed"}</h3>
    <p>Your answers are not manufacturer or physical compatibility verification. No device was connected.</p>
    <ul>
     <li><strong>Original card / USB / export:</strong> {plan.localReview?"Local file review available.":"Not selected."}</li>
     <li><strong>System camera:</strong> {plan.systemPreview?"Try permission-based preview, photo and recording with local controls.":"Not selected."}</li>
     <li><strong>Authorised gateway:</strong> {plan.authorisedGateway?"Experimental bridge; setup and converted clips only.":"Not ready (exact model, firmware and documented gateway required)."}</li>
     <li><strong>Direct Wi-Fi pairing, camera live view, hardware recording, settings and card playback:</strong> Not available through a direct adapter. {plan.documentationLeads.length?"Documented interface leads recorded for this check; adapter and physical tests still required.":"Obtain a permitted model-specific interface first."}</li>
    </ul>
    <div className={s.actions}>
     {plan.localReview&&<button type="button" onClick={()=>open(v=>!v)}>{review?"Close and clear local review":"Review selected originals here"}</button>}
     {plan.localReview&&<a href="/trust/app/evidence#import">Import into the Vault</a>}
     {plan.systemPreview&&<a href="/trust/demo#camera">Open local camera controls</a>}
     {plan.authorisedGateway&&<a href="/trust/app/live">Open experimental bridge setup</a>}
    </div>
    <p>Keep original files. Local preview or a fingerprint alone is not a verified cloud backup. Any cloud import is a separate choice in your signed-in Vault.</p>
   </div>}
   {review&&plan?.localReview&&<CameraReview/>}
 </section>
}
