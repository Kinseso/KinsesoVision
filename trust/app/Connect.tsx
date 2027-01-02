"use client"
import {useEffect,useRef,useState} from "react"
import {Smartphone,Wifi,MemoryStick,Nfc,ArrowUpRight,CloudCheck,ChevronRight} from "lucide-react"
import {connectURL,useTagOnce,type Operation,type DeviceConstructor,type Outcome} from "../lib/connect-tag"
import s from "./Connect.module.css"
import CameraOnboarding from "./CameraOnboarding"

const choices=[
 {name:"This phone",icon:Smartphone,tag:"Phone or webcam",title:"Record with this device",
  text:"SecureStream automatically sends four-second video clips to the cloud while you record. Use a phone camera or webcam your browser can see. Set up while parked.",
  steps:["For cloud recording, sign in, register a device and select it in SecureStream.","Choose Find connected cameras, allow access, then Record continuously. Keep the tab open and device awake.","Check receipts in the Vault. Temporary upload failures retry while open. At 40 pending clips, capture stops."],
  link:"/trust/app/live",cta:"Open SecureStream",alt:"/trust/demo#camera",other:"Try local camera",note:"No WebM? Save a short local clip or choose a phone video, then use Card or file to back it up."},
 {name:"Card or file",icon:MemoryStick,tag:"Original recording",title:"Back up an existing video",
  text:"No camera Wi-Fi or remote controls needed. Use a compatible card reader, a USB data connection or a file already on your phone.",
  steps:["Stop the camera and power it down safely before removing a card. Keep the original.","Sign in to the Vault. Choose your card or file and select a supported sample up to 16 MB.","Confirm permission and choose Back up selected videos. Check the receipt and play the download."],
  link:"/trust/app/evidence#import",cta:"Import to Vault",alt:"/trust/demo#camera-check",other:"Review locally",note:"Keep larger originals intact. A short sample only protects the part it contains."},
 {name:"Wi-Fi camera",icon:Wifi,tag:"External camera",title:"Check your camera’s connection",
  text:"A camera can have its own Wi-Fi network without offering a video feed that Kinseso can read. No automatic camera discovery or remote control is enabled here.",
  steps:["Check your exact model and firmware for a supported video feed, file export or webcam mode.","If the camera guide requires it, join its network in your phone’s Wi-Fi settings while parked. Never enter the Wi-Fi password here.","If you lose internet, reconnect before cloud backup. For a GPLUSPR dashcam, use a card reader to import an original."],
  link:"/trust/demo#camera-fit",cta:"Check compatibility",alt:"/trust/app/evidence#import",other:"Use a card instead",note:"Direct GPLUSPR controls and live wireless retrieval are awaiting verification. Registering a camera label does not pair it."}
] as const

const messages:Record<Outcome,string>={
 written:"Your phone reported a write. Lift the tag away and use Check tag to confirm the link.",
 match:"The tag contains the exact Kinseso setup link. This checks the link only.",
 different:"This is not the expected single setup link. No link was opened.",
 failed:"Could not finish. Check NFC, browser permission and the tag. Use a blank writable NDEF tag for setup."
}
function NFCLink(){
 const [available,set]=useState(false),[ok,consent]=useState(false),[active,show]=useState<Operation|null>(null)
 const [status,say]=useState(""),[copied,copyStatus]=useState("")
 const current=useRef<AbortController|null>(null)
 function finish(message:string){
   const old=current.current;current.current=null;old?.abort()
   show(null);consent(false);say(message)
 }
 useEffect(()=>{
   set(window.isSecureContext&&window.top===window&&typeof (window as Window&{NDEFReader?:DeviceConstructor}).NDEFReader==="function")
   function cancel(){if(current.current)finish("NFC stopped. Check the tag before trying again.")}
   function hidden(){if(document.hidden)cancel()}
   window.addEventListener("pagehide",cancel)
   document.addEventListener("visibilitychange",hidden)
   return ()=>{
     window.removeEventListener("pagehide",cancel)
     document.removeEventListener("visibilitychange",hidden)
     current.current?.abort();current.current=null
   }
 },[])
 function start(mode:Operation){
   if(!available||current.current||document.hidden||(mode==="write"&&!ok))return
   const Reader=(window as Window&{NDEFReader?:DeviceConstructor}).NDEFReader
   if(!Reader)return
   const request=new AbortController()
   current.current=request;show(mode)
   say(mode==="write"?"Hold your blank tag against the back of this phone.":"Tap the tag to check its link.")
   const timeout=window.setTimeout(()=>finish("NFC timed out. Check the tag before retrying."),30000)
   request.signal.addEventListener("abort",()=>window.clearTimeout(timeout),{once:true})
   try{useTagOnce(new Reader(),mode,request.signal,result=>{if(current.current===request)finish(messages[result])})}
   catch{finish(messages.failed)}
 }
 return <article className={s.tag} aria-label="NFC setup">
   <div>
    <small>Tap or scan</small>
    <h2>Open Kinseso on a phone</h2>
    <p>Scan the QR code or tap a prepared NFC sticker and accept the phone’s prompt. Check the address before opening. Both lead to this setup page.</p>
    <code>{connectURL}</code>
    <button type="button" onClick={async()=>{
     try{await navigator.clipboard.writeText(connectURL);copyStatus("Setup link copied.")}
     catch{copyStatus("Select and copy the address above.")}
    }}>Copy setup link</button>
    <p role="status">{copied}</p>
    <p>Anyone can read this link. It carries no passwords or recording access. A tap will not pair a camera, start filming or sign you in.</p>
   </div>
   <div className={s.qr}>
    <img src="/trust-connect.png" width="196" height="196" alt="QR code for the public Kinseso device setup page"/>
    <a href="/trust-connect.png" download="Kinseso-setup.png">Save QR code</a>
   </div>
   <div className={s.writer}>
    <h3>Prepare an NFC sticker</h3>
    <p>Use a blank, writable NDEF tag that you own. A prepared sticker can open this page on compatible iPhones and Android phones. You can use the phone and file options without a sticker.</p>
    {available?<><p>This browser offers Web NFC. Your phone also needs NFC switched on. Keep only the intended tag near the phone.</p>
    <label><input type="checkbox" checked={ok} disabled={!!active} onChange={e=>consent(e.target.checked)}/> I own this blank tag and want to write the public link.</label>
    <div className={s.actions}>
     {active?<button type="button" onClick={()=>finish("NFC cancelled. Check the tag if writing had started.")}>Cancel NFC</button>:<>
      <button type="button" disabled={!ok} onClick={()=>start("write")}>Write blank tag</button>
      <button type="button" onClick={()=>start("verify")}>Check tag</button>
     </>}
    </div>
    <p role="status">{status}</p></>:<p>Tag writing is unavailable in this browser. Use Chrome on a compatible NFC Android phone to prepare one, or use the QR code.</p>}
   </div>
 </article>
}

function BrowserCheck(){
 const [ready,support]=useState<boolean|null>(null)
 useEffect(()=>{
   try{support(!!(window.isSecureContext&&typeof navigator.mediaDevices?.getUserMedia==="function"&&typeof MediaRecorder!=="undefined"&&MediaRecorder.isTypeSupported("video/webm")))}
   catch{support(false)}
 },[])
 return <p role="status">{ready===null?"Checking browser features…":ready?
   "Camera and WebM features detected. Permission, an available camera and recording access are still required.":
   "Continuous capture unavailable in this browser. You can still import a video."}</p>
}

export default function Connect(){
 const [index,pick]=useState(0)
 const item=choices[index]
 return <main className={s.page}>
  <div className={s.shell}>
   <div className={s.path}><a href="/trust">Kinseso TrustCloud</a><ChevronRight aria-hidden size={16}/> Setup</div>
   <h1>Connect a device</h1>
   <p className={s.lead}>Choose where the recording comes from. You can protect a readable video even if Kinseso cannot control the camera.</p>
   <div className={s.options} role="group" aria-label="Choose a connection">
    {[...choices,{name:"NFC & QR",icon:Nfc}].map(({icon:Icon,name},i)=>
      <button type="button" key={name} aria-pressed={index===i} onClick={()=>pick(i)}><Icon size={22} aria-hidden/>{name}</button>)}
   </div>
   {item?<section className={s.route} aria-live="polite">
    <div className={s.intro}>
     <small>{item.tag}</small><h2>{item.title}</h2><p>{item.text}</p>{index===0&&<BrowserCheck/>}
     <a className={s.primary} href={item.link}>{item.cta}<ArrowUpRight size={18} aria-hidden/></a>
     <a className={s.secondary} href={item.alt}>{item.other}</a>
    </div>
    <div className={s.steps}>
     <ol>{item.steps.map((t,i)=><li key={i}><span aria-hidden>{i+1}</span>{t}</li>)}</ol>
     <p>{item.note}</p>
    </div>
   </section>:<NFCLink/>}
   {index===2&&<CameraOnboarding/>}
   <section className={s.proof}><CloudCheck aria-hidden size={31}/><div><h3>Check your cloud copy</h3>
    <p>Keep the original until you have a verified receipt and can play the saved clip in the Vault. If a camera is lost, only previously backed-up footage still in storage can be recovered.</p>
    <a href="/trust/app/evidence#import">Open the Vault</a> · <a href="/trust/app/devices">Manage devices</a>
   </div></section>
  </div>
 </main>
}
