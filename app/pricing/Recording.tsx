"use client"
import {useState} from "react"
import {estimate,rateDefaults,type Rates} from "../lib/recording-cost"
import styles from "./compare.module.css"

type Plan={name:string,storageGB:number,days:number,cameras:number,eventMinutes:number}
const presets:Record<string,number>={"720p H.264":1,"1080p H.264":3,"1080p H.265":2,"4K H.265":8}
const gb=(n:number)=>n<0.01?"<0.01":n.toLocaleString("en-GB",{maximumFractionDigits:2})

export default function Recording({plans,rates,alert=80,reserve=rateDefaults.reservePercent}:{
 plans:Plan[],rates?:Rates,alert?:number,reserve?:number
}){
 const [index,choose]=useState(0)
 const plan=plans[index]??plans[0]
 const [mode,change]=useState("events")
 const [preset,select]=useState("720p H.264")
 const [values,set]=useState({cameras:"1",bitrate:"1",days:String(plan?.days),minutes:String(plan?.eventMinutes),hours:"24",playback:"5"})
 if(!plan)return null
 const {cameras,bitrate,days,minutes,hours,playback}=values
 let usage
 try{
  if(playback.trim()!=="")usage=estimate(+cameras,+bitrate,mode==="events"?+minutes:+hours*60,+days,+playback,rates??{...rateDefaults,reservePercent:reserve})
 }catch{/* Incomplete inputs cannot produce a quote. */}
 function number(key:keyof typeof values,label:string,min:number,max:number,step="any"){
  return <label>{label}<input type="number" value={values[key]} min={min} max={max} step={step}
   onChange={e=>set({...values,[key]:e.target.value})}/></label>
 }
 const style="rounded-lg bg-slate-950 text-white border p-2 w-full"
 const ratio=usage?usage.capacityGB/plan.storageGB*100:0
 return <section className={styles.compare} id="recording">
 <fieldset><legend>Recording storage estimator</legend>
 <p>Compare event clips with continuous recording. Planning only. Nothing here changes your plan, saves footage or removes evidence.</p>
 <div className={styles.inputs}>
 <label>Recording plan<select className={style} value={index} onChange={e=>{
  const n=Number(e.target.value),p=plans[n]
  choose(n)
  set({...values,cameras:String(p.cameras),days:String(p.days),minutes:String(p.eventMinutes)})
 }}>{plans.map((p,i)=><option value={i} key={i}>{p.name}</option>)}</select></label>
 <label>Capture schedule<select className={style} value={mode} onChange={e=>change(e.target.value)}>
 <option value="events">Event clips</option><option value="continuous">Continuous or scheduled</option></select></label>
 <label>Resolution and codec<select className={style} value={preset} onChange={e=>{
  select(e.target.value);set({...values,bitrate:String(presets[e.target.value])})
 }}>{Object.keys(presets).map(key=><option key={key}>{key}</option>)}</select></label>
 {number("cameras","Camera count",1,50,"1")}
 {number("bitrate","Encoded Mbps per camera",0.05,100)}
 {mode==="events"?number("minutes","Minutes per camera daily",0.01,1440):number("hours","Hours per camera daily",0.01,24)}
 {number("days","Days to store",1,365,"1")}
 {number("playback","Total playback hours per month",0,10000)}
 </div>
 <p>Presets are examples. Enter the measured bitrate including audio for better accuracy. Changing plans loads the full camera count and proposed event allowance.</p>
 <div role="status" className="mt-4 rounded-xl bg-slate-950 p-4">
 {!usage?<p>Check the figures. Use 1–50 whole cameras, 0.05–100 Mbps, 1–365 whole days, up to 24 hours or 1,440 minutes daily and 0–10,000 playback hours.</p>:<>
 <p className="text-xl font-semibold">{gb(usage.rawGB)} GB recorded · {gb(usage.capacityGB)} GB with {rates?.reservePercent??reserve}% headroom</p>
 <p>{gb(usage.playbackGB)} GB playback per month · {gb(ratio)}% of {plan.storageGB} GB</p>
 <p>{+cameras>plan.cameras||+days>plan.days?"Above the camera or retention limit. ":null}
 {ratio>100?"More storage needed.":ratio>=alert?"Close to the storage limit.":"Within the storage estimate."}</p>
 {mode==="events"&&+minutes>plan.eventMinutes&&<p>Above the proposed {plan.eventMinutes} event minutes per camera daily.</p>}
 {mode==="continuous"&&<p>Continuous recording requires a separate package. Sales are closed.</p>}
 {rates&&<p>Estimated monthly cost £{(usage.costPence/100).toFixed(2)} · standalone price for target margin £{(usage.pricePence/100).toFixed(2)} before VAT. {usage.writes} writes and {usage.reads} reads per 30 days. No free tier assumed.</p>}
 </>}
 </div></fieldset></section>
}
