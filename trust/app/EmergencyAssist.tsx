"use client"
import {useEffect,useRef,useState} from "react"
import {alertChoices,incidentChoices,callDetails,localTestDraft,type ActualLocation,type IncidentChoice,type AlertChoice} from "../lib/emergency-assist"
import styles from "./EmergencyAssist.module.css"
type SoundState="silent"|"starting"|"playing"|"finished"|"unavailable"
type Player={ctx:AudioContext;timeout?:ReturnType<typeof setTimeout>}
function closePlayer(p:Player|null){
 if(!p)return
 if(p.timeout)clearTimeout(p.timeout)
 if(p.ctx.state!=="closed")void p.ctx.close().catch(()=>{})
}
export default function EmergencyAssist(){
 const [location,setLocation]=useState<ActualLocation>("unknown"),[incident,setIncident]=useState<IncidentChoice|"">("")
 const [preference,setPreference]=useState<AlertChoice>(alertChoices[0]),[draft,setDraft]=useState(false),[sound,setSound]=useState<SoundState>("silent")
 const player=useRef<Player|null>(null)
 const call=callDetails(location),example=draft?localTestDraft(incident,preference):null
 function stop(next:SoundState="silent"){
  const current=player.current;player.current=null;closePlayer(current);setSound(next)
 }
 useEffect(()=>{
  function hidden(){if(document.hidden)stop()}
  document.addEventListener("visibilitychange",hidden)
  return ()=>{document.removeEventListener("visibilitychange",hidden);closePlayer(player.current);player.current=null}
 },[])
 async function testSound(){
  stop("starting")
  let current:Player|undefined
  try{
   const ctx=new AudioContext()
   current={ctx};player.current=current
   await ctx.resume()
   if(player.current!==current)return
   if(ctx.state!=="running")throw Error("Sound unavailable")
   // Two short quiet test tones, never repeat or imitate a real siren.
   for(const [offset,freq] of [[0,440],[0.28,600]]){
    const start=ctx.currentTime+offset,osc=ctx.createOscillator(),gain=ctx.createGain()
    osc.frequency.value=freq;gain.gain.setValueAtTime(0,start)
    gain.gain.linearRampToValueAtTime(.07,start+.03)
    gain.gain.linearRampToValueAtTime(0,start+.20)
    osc.connect(gain).connect(ctx.destination);osc.start(start);osc.stop(start+.22)
   }
   setSound("playing")
   current.timeout=setTimeout(()=>{if(player.current===current)stop("finished")},700)
  }catch{if(!current||player.current===current)stop("unavailable")}
 }
 return <section className={styles.panel} aria-labelledby="emergency-assist-heading">
  <h3 id="emergency-assist-heading">Emergency Assist · manual help and alert practice</h3>
  <p><strong>If someone is in immediate danger, contact local emergency services now.</strong> Do not wait for Kinseso, a recording, a form, a text alert or alarm. Kinseso does not contact emergency services.</p>
  <p>In the UK, call 999 or 112. The human call handler asks which emergency service is needed. If outside the UK, use the emergency number for your actual location. Display settings do not establish where you are.</p>
  <label>Where are you physically now?<select aria-label="Where are you physically now?" value={location} onChange={e=>setLocation(e.target.value as ActualLocation)}>
   <option value="unknown">Unknown / not selected</option><option value="uk">United Kingdom</option><option value="elsewhere">Outside the United Kingdom</option>
  </select></label>
  {call?<p><a className={styles.call} href={call.href}>{call.label}</a><small>{call.alternate} This link opens your device's calling interface; Kinseso does not place the call.</small></p>:<p role="status">Use your local phone to call the appropriate emergency service. No emergency number has been selected here.</p>}
  <p><strong>Camera and upload notices are informational.</strong> An interrupted signal, possible motion, expired upload or verification warning does not establish a crime, fire, accident or medical emergency.</p>
  <details className={styles.practice} onToggle={e=>{if(!e.currentTarget.open&&player.current)stop()}}>
   <summary>Try owner alert preferences (fictional, nothing sent)</summary>
   <p>This optional example is not for use during an emergency. No phone number, contact, location, image or recording is collected. The SMS delivery setting is disabled. Existing push notices have separate opt-in settings above.</p>
   <label>Sample user-reported concern<select aria-label="Sample user-reported concern" value={incident} onChange={e=>{setIncident(e.target.value as IncidentChoice|"");setDraft(false)}}><option value="">Choose a fictional concern</option>{incidentChoices.map(v=><option key={v}>{v}</option>)}</select></label>
   <label>Sample owner alert preference<select aria-label="Sample owner alert preference" value={preference} onChange={e=>{setPreference(e.target.value as AlertChoice);setDraft(false)}}>{alertChoices.map(v=><option key={v}>{v}</option>)}</select></label>
   <p>Owner phone: •••• 1234 (fictional example, not a verified number). Real delivery would require an owner-verified phone and explicit opt-in.</p>
   <button type="button" disabled={!incident} onClick={()=>setDraft(true)}>Prepare local test alert</button>
   {example&&<div role="status" className={styles.result}><b>{example.status}</b><p>{example.text}</p><p>Delivery disabled · no SMS, trusted contact, police, fire, ambulance or monitoring service notified.</p></div>}
   <div className={styles.controls}>
    <button type="button" disabled={sound==="starting"||sound==="playing"} onClick={()=>void testSound()}>Play quiet TEST tone</button>
    <button type="button" disabled={sound==="silent"} onClick={()=>stop()}>Stop / silence TEST tone</button>
   </div>
   <p role="status">{sound==="playing"?"Playing a short local test tone.":sound==="starting"?"Starting tone…":sound==="finished"?"Local test finished. No alert sent.":sound==="unavailable"?"Sound unavailable. Text remains visible; no alert sent.":"Test sound silent."}</p>
   <p>Sound works only when browser/device audio is available. Silent mode, notification permissions, background sleep and connectivity can prevent audible or text alerts. No background or emergency delivery is promised.</p>
   <p>For future owner-reviewed evidence handoff, verify the relevant recording in your Vault if safe, note what is directly observed versus unknown and follow official instructions. Do not collect evidence instead of seeking help. No recordings, location or summary is sent here.</p>
   <button type="button" onClick={()=>{setIncident("");setPreference(alertChoices[0]);setDraft(false);stop()}}>Clear local alert example</button>
  </details>
  <p><small>No approved emergency-service integration. Trusted-contact or monitored-alarm delivery needs verified recipients, consent and formal service approval.</small></p>
 </section>
}
