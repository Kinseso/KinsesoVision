"use client"
import {useEffect,useRef,useState} from "react"
export default function Trip({advanced}:{advanced:boolean}){
 const watch=useRef<number|null>(null)
 const [active,set]=useState(false),[note,say]=useState(""),[samples,record]=useState<{ts:number;speed:number|null;accuracy:number}[]>([])
 function stop(){
   if(watch.current!==null)navigator.geolocation.clearWatch(watch.current)
   watch.current=null;set(false)
 }
 useEffect(()=>{window.addEventListener("pagehide",stop);return ()=>{stop();window.removeEventListener("pagehide",stop)}},[])
 function start(){
  if(!navigator.geolocation){say("Location unavailable.");return}
  record([]);set(true);say("Waiting for a GPS fix…")
  watch.current=navigator.geolocation.watchPosition(({coords,timestamp})=>{
    if(watch.current===null)return
    if(coords.accuracy>50){say("Low accuracy. Sample skipped.");return}
    const speed=coords.speed==null||coords.speed<0?null:coords.speed*2.236936
    record(prev=>[...prev.slice(-3599),{ts:timestamp,speed,accuracy:coords.accuracy}])
    say(speed===null?"Device did not provide speed.":"Latest speed estimate "+speed.toFixed(1)+" mph")
  },err=>{say(err.code===1?"Location permission denied.":"GPS signal unavailable.");if(err.code===1)stop()},
  {enableHighAccuracy:true,maximumAge:0,timeout:15000})
 }
 const speeds=samples.flatMap(s=>s.speed===null?[]:[s.speed])
 return <details className="panel"><summary>Driving insights · optional GPS</summary>
 <p>Set up while parked. Location permission provides speed and accuracy. This panel keeps only the latest 3,600 samples in memory and discards coordinates. Estimates are for review after a trip.</p>
 <button type="button" onClick={active?stop:start}>{active?"Stop sampling":"Start new trip"}</button>
 <output>{note}</output>
 {samples.length>0&&<><p>{samples.length} samples · {speeds.length?"Peak estimate "+Math.max(...speeds).toFixed(1)+" mph":"Speed unavailable"}</p>
 {advanced&&speeds.length>0&&<p>Mean sampled speed {(speeds.reduce((sum,v)=>sum+v,0)/speeds.length).toFixed(1)} mph · {speeds.filter(v=>v<1).length} stationary samples · {samples.length-speeds.length} readings without speed</p>}
 <button type="button" onClick={()=>{
 const url=URL.createObjectURL(new Blob([["utc,speed_mph,accuracy_m",...samples.map(s=>[new Date(s.ts).toISOString(),s.speed,s.accuracy].join(","))].join("\n")],{type:"text/csv"}))
 const link=document.createElement("a");link.href=url;link.download="trip.csv";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
 }}>Export trip CSV</button>
 <button type="button" onClick={()=>{stop();record([]);say("")}}>Clear trip</button></>}
 </details>
}
