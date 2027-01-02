"use client"
import {useEffect,useRef,useState} from "react"
import {ArrowUpRight,AudioLines,Camera,ChevronDown,Clock3,RefreshCw,Volume2,VolumeX,Wifi,WifiOff} from "lucide-react"
import {newInterruptions,recordingGap,signalBack,type CameraSignal,type Interruption,type Observation} from "../lib/camera-alerts"
import PushAlerts from "./PushAlerts"
import EmergencyAssist from "./EmergencyAssist"
import EvidenceAlerts from "./EvidenceAlerts"
import type {Attention} from "../lib/evidence-alerts"
import styles from "./CameraMonitor.module.css"

type Monitor=Observation & Attention & {moreDeadlines?:boolean;cameras:CameraSignal[];alerts:boolean}
const time=(n:number)=>new Date(n).toLocaleTimeString("en-GB")
const date=(n:number)=>new Date(n).toLocaleString("en-GB",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",second:"2-digit"})

// A pair of short, gently faded notes. The context is created only by a
// button press and is discarded when this dashboard or its alert panel closes.
function chime(ctx:AudioContext){
  for(const [offset,freq] of [[0,660],[0.19,880]]){
    const start=ctx.currentTime+offset
    const note=ctx.createOscillator()
    const level=ctx.createGain()
    note.frequency.value=freq
    level.gain.setValueAtTime(0,start)
    level.gain.linearRampToValueAtTime(0.13,start+0.018)
    level.gain.exponentialRampToValueAtTime(0.0001,start+0.28)
    note.connect(level).connect(ctx.destination)
    note.start(start)
    note.stop(start+0.29)
  }
}

function Sound({monitor,offline}:{monitor:Monitor;offline:boolean}){
  const player=useRef<AudioContext|null>(null)
  const last=useRef<Observation>(monitor)
  const [state,change]=useState<"off"|"starting"|"on"|"paused"|"blocked">("off")
  const [message,announce]=useState("")
  function close(){
    const ctx=player.current
    player.current=null
    if(ctx){
      ctx.onstatechange=null
      if(ctx.state!=="closed")void ctx.close().catch(()=>{})
    }
  }
  useEffect(()=>()=>close(),[])
  useEffect(()=>{
    if(offline)return
    const fresh=newInterruptions(last.current,monitor)
    last.current=monitor
    if(!fresh.length)return
    announce(fresh.length===1?"New alert. "+fresh[0].title:"New camera interruptions · "+fresh.length)
    const ctx=player.current
    if(!ctx||ctx.state!=="running")return
    try{chime(ctx)}catch{close();change("blocked")}
  },[monitor,offline])
  async function toggle(){
    if(state==="starting")return
    close()
    if(state==="on"){change("off");return}
    change("starting")
    let ctx:AudioContext|undefined
    try{
      ctx=new AudioContext()
      player.current=ctx
      await ctx.resume()
      if(player.current!==ctx)return
      if(ctx.state!=="running")throw Error()
      chime(ctx)
      ctx.onstatechange=()=>{
        if(player.current===ctx)change(ctx?.state==="running"?"on":"paused")
      }
      change("on")
    }catch{
      if(ctx&&ctx!==player.current)return
      close()
      change("blocked")
    }
  }
  return <div className={styles.sound}>
    <button type="button" disabled={state==="starting"||(offline&&state!=="on")} onClick={()=>void toggle()}>
      {state==="on"?<VolumeX size={17} aria-hidden/>:<Volume2 size={17} aria-hidden/>}
      {state==="on"?"Mute sound":state==="starting"?"Starting…":state==="paused"?"Resume sound":"Turn on sound"}
    </button>
    <small role="status">{state==="blocked"?"Sound unavailable. Check your browser’s audio settings. Visual alerts are still on.":
      state==="paused"?"Browser audio paused. Resume to hear alerts.":
      state==="on"?"Sound on in this tab. Keep it open and your device awake.":
      "Plays a test chime, then sounds for new interruptions in this tab."}</small>
    <span className={styles.sr} role="status">{message}</span>
  </div>
}

function Clip({item}:{item:Interruption}){
  if(item.clipState!=="listed"||!item.until)return <span className={styles.missing}>
    {item.clipState==="expired"?"Main clip expired":item.clipState==="none"?"No recording linked":"Main clip unavailable"}
  </span>
  const gap=recordingGap(item.capture,item.lastSeen)
  return <div className={styles.clip}>
    <span><Clock3 size={15} aria-hidden/> Main clip · expires {date(item.until)}</span>
    {gap&&<small>{gap} by camera time</small>}
  </div>
}

function History({monitor,offline}:{monitor:Monitor;offline:boolean}){
  const [pending,filter]=useState(false)
  const [count,more]=useState(3)
  const all=monitor.interruptions
  const unresolved=all.filter(item=>item.status==="Review")
  const items=pending?unresolved:all
  if(!all.length)return null
  return <div className={styles.history}>
    <div className={styles.heading}>
      <h4>Recent interruptions</h4>
      <div className={styles.filters} role="group" aria-label="Filter recent interruptions">
        {[false,true].map(value=><button type="button" key={String(value)} aria-pressed={pending===value}
          onClick={()=>{filter(value);more(3)}}>{value?"Needs review · "+unresolved.length:"All · "+all.length}</button>)}
      </div>
    </div>
    {items.length===0&&<p>No recent interruptions need review.</p>}
    <div className={styles.cards}>
      {items.slice(0,count).map(item=>{
        const camera=monitor.cameras.find(c=>c.id===item.device)
        const back=!offline&&signalBack(camera,item,monitor.checked)
        return <article key={item.id} className={styles.event}>
          <div className={styles.meta}>
            <span className={item.status==="Review"?styles.pending:styles.done}>{item.status==="Review"?"Needs review":item.status}</span>
            {back&&<span className={styles.back}><Wifi size={15} aria-hidden/> Signal back</span>}
          </div>
          <a href={"/trust/app/incidents#case-"+item.id} className={styles.link}>
            <span>{item.title}</span><ArrowUpRight size={19} aria-hidden/>
          </a>
          <small>Detected {date(item.created)}</small>
          <Clip item={item}/>
        </article>
      })}
    </div>
    {items.length>count&&<button type="button" className={styles.more} onClick={()=>more(n=>n+3)}>
      <ChevronDown size={17} aria-hidden/>Show more interruptions</button>}
    <small>{all.length===20?"Latest 20 interruptions. ":""}Open a case to find related clips after reconnection or check its saved recordings.</small>
  </div>
}

export default function CameraMonitor({monitor,cameras,checking,offline,check}:{
  monitor?:Monitor;cameras:CameraSignal[];checking:boolean;offline:boolean;check:()=>void
}){
  return <section className={styles.monitor} aria-labelledby="monitor-heading">
    <div className={styles.heading}>
      <h3 id="monitor-heading"><AudioLines size={23} aria-hidden/>Camera alerts</h3>
      <button type="button" disabled={checking} onClick={check}><RefreshCw size={16} aria-hidden/>Check now</button>
    </div>
    <p className={offline?styles.offline:styles.checked} role="status">
      {offline?"Monitor offline. The last camera status may be out of date.":!monitor?"Checking cameras…":"Last checked "+time(monitor.checked)}
    </p>
    <div className={styles.signals}>
      {cameras.map(camera=>{
        const unknown=offline||!monitor
        const lost=!unknown&&!camera.armed&&camera.status==="Interrupted"
        const live=!unknown&&camera.armed
        const Icon=lost?WifiOff:live?Wifi:Camera
        return <div className={styles.signal} key={camera.id}>
          <div><b>{camera.label}</b><small>{camera.lastSeen?"Last signal · "+date(camera.lastSeen):"No signal received yet"}</small></div>
          <span className={live?styles.back:lost?styles.lost:styles.done}>
            <Icon size={16} aria-hidden/>{unknown?"Status unknown":live?"Signal received":lost?"Signal lost":camera.status||"Not recording"}
          </span>
        </div>
      })}
    </div>
    {!cameras.length&&<a className="link" href="/trust/app/devices">Register a camera</a>}
    {monitor&&(monitor.alerts?
      <Sound monitor={monitor} offline={offline}/>:
      <p>Alerts are off. <a className="link" href="/trust/app/settings">Review settings</a></p>)}
    <small>Keep this dashboard open on a second device. It checks every 10 seconds and flags a missing signal after 30 seconds. Browser sleep can delay alerts.</small>
    {monitor&&<PushAlerts enabled={monitor.alerts} offline={offline}/>}
    {monitor?.alerts&&<EvidenceAlerts monitor={monitor} offline={offline}/>}
    {monitor?.alerts&&<History monitor={monitor} offline={offline}/>}
    <EmergencyAssist/>
  </section>
}
