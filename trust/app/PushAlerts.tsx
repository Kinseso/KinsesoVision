"use client"

import {useEffect,useState} from "react"
import {BellRing} from "lucide-react"
import {api} from "./site"
import styles from "./PushAlerts.module.css"
import AlertReceiptPreview from "./AlertReceiptPreview"
import SmsReadiness from "./SmsReadiness"

type Config={publicKey:string;enabled:boolean;watchdog:boolean;devices:{id:string;until:number;calls:boolean;delivery:boolean;security:boolean}[]}
const scope="/trust/alerts/"
async function device(sub?:PushSubscription|null){
 if(!sub)return ""
 const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(sub.endpoint))
 return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("")
}
async function registration(){
 const reg=await navigator.serviceWorker.register(scope+"sw.js",{scope})
 if(!reg.active){
  const sw=reg.installing||reg.waiting
  if(!sw)throw Error("Try connecting again.")
  await new Promise<void>((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error("Service worker unavailable. Try again.")),12000)
   const check=()=>{if(sw.state==="activated"){clearTimeout(timer);sw.removeEventListener("statechange",check);resolve()}}
   sw.addEventListener("statechange",check);check()
  })
 }
 return reg
}
async function existing(){
 const reg=await navigator.serviceWorker.getRegistration(scope)
 if(reg&&new URL(reg.scope).pathname===scope)return reg.pushManager.getSubscription()
}

export default function PushAlerts({enabled,offline}:{enabled:boolean;offline:boolean}){
 const [config,set]=useState<Config>(),[id,identify]=useState(""),[calls,include]=useState(false)
 const [delivery,track]=useState(false),[security,protect]=useState(false)
 const [message,show]=useState(""),[busy,wait]=useState(false),[supported,support]=useState(false)
 const current=config?.devices.find(x=>x.id===id)
 useEffect(()=>{
  let gone=false
  const ok=window.isSecureContext&&"serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window
  support(ok)
  Promise.all([api("push"),ok?existing().then(device).catch(()=>""):Promise.resolve("")])
    .then(([state,key]:[Config,string])=>{
     if(gone)return
     set(state);identify(key);include(state.devices.find(x=>x.id===key)?.calls??false);track(state.devices.find(x=>x.id===key)?.delivery??false);protect(state.devices.find(x=>x.id===key)?.security??false)
    }).catch(()=>{if(!gone)show("Unable to load alert devices. Reload to retry.")})
  return ()=>{gone=true}
 },[])
 async function run(action:"enable"|"test"|"security-test"|"remove"|"all"){
  if(!config||busy)return
  if(action==="security-test"){
   if(!supported||offline||!current?.security)return
   if(Notification.permission!=="granted"){show("Allow notifications on this device first.");return}
   if(!window.confirm("Send one clearly labeled TEST security notification to this device? It may appear on your lock screen. No incident or emergency will be created."))return
  }
  wait(true);show("")
  try{
   if(action==="remove"||action==="all"){
    set(await api("push/"+(action==="all"?"all":id),undefined,"DELETE"))
    if(supported&&current)await existing().then(s=>s?.unsubscribe()).catch(()=>{})
    identify("");include(false);track(false);protect(false);show(action==="all"?"All devices disconnected.":"This browser is disconnected.")
   }else if(action==="enable"){
    if(await Notification.requestPermission()!=="granted"){show("Notifications are off. Allow them in your site settings and try again.");return}
    const reg=await registration()
    const key=Uint8Array.from(atob(config.publicKey.replace(/-/g,"+").replace(/_/g,"/")+"="),c=>c.charCodeAt(0))
    let sub=await reg.pushManager.getSubscription()
    const previous=sub?.options?.applicationServerKey
    if(sub&&previous&&new Uint8Array(previous).toString()!==key.toString()){await sub.unsubscribe();sub=null}
    sub??=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key})
    const state:Config=await api("push",{action,subscription:sub.toJSON(),calls,delivery,security})
    identify(await device(sub));set(state);show("Device connected. Send a test and check for a notification.")
   }else if(action==="security-test"){
    // Re-check the actual current browser before sending; do not choose another device.
    if(await existing().then(device)!==id)throw Error("Reconnect this browser before sending a test.")
    await api("push/security-test",{id,consent:true})
    show("Security TEST requested. Check this device for TrustCloud · SECURITY TEST. Delivery is not confirmed. You can retry in one minute.")
   }else{
    set(await api("push",{action,id}));show("Test requested. Look for a TrustCloud notification. You can retry in one minute.")
   }
  }catch(err){show(err instanceof Error&&!(err instanceof DOMException)?err.message:"Check this browser’s notification permissions and network.")}
  finally{wait(false)}
 }
 return <details className={styles.panel}>
  <summary><BellRing size={17} aria-hidden/> Background alerts {current?"· Connected":""}</summary>
  <p>Get generic notices about a missing camera signal or possible motion. These do not establish a security incident or emergency. Use a private device. Alerts can appear on the lock screen after sign-out.</p>
  {config&&!config.watchdog&&<p>Automatic missing-signal checks are unavailable here. Keep a dashboard open for detection.</p>}
  {!supported?<p>Browser push is unavailable. On iPhone, add this site to your Home Screen and open it there.</p>:
    enabled&&config?.enabled&&<>
     <label><input type="checkbox" checked={calls} disabled={busy} onChange={e=>include(e.target.checked)}/> Include incoming calls from friends</label>
     <label><input type="checkbox" checked={security} disabled={busy} onChange={e=>protect(e.target.checked)}/> Include upload expiry and recording verification warnings</label>
     <label><input type="checkbox" checked={delivery} disabled={busy} onChange={e=>track(e.target.checked)}/> Include test delivery updates</label>
     <button type="button" disabled={busy||offline} onClick={()=>void run("enable")}>{current?"Save and renew":"Enable background alerts"}</button>
     {current&&<button type="button" disabled={busy||offline} onClick={()=>void run("test")}>Test background alert</button>}
     {current?.security&&<>
      <p>This test uses the saved security-alert preference for this browser only. It checks notification transport, not detection of a security incident.</p>
      <button type="button" disabled={busy||offline||!security} onClick={()=>void run("security-test")}>Send test security notification</button>
     </>}
    </>}
  {current&&<><p>Connected until {new Date(current.until).toLocaleDateString("en-GB")}</p>
   <button type="button" disabled={busy||offline} onClick={()=>void run("remove")}>Disconnect this device</button></>}
  {!!config?.devices.length&&<button type="button" disabled={busy||offline} onClick={()=>void run("all")}>Disconnect all devices ({config.devices.length})</button>}
  <p role="status">{busy?"Updating…":message}</p>
  <small>Expires after 90 days. Your browser’s push service delivers alerts. Push can be delayed, grouped or missed. Keep the recording device awake. Use a separate alarm for emergencies.</small>
  <AlertReceiptPreview/>
  <SmsReadiness/>
 </details>
}
