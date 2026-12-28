"use client"
import {useEffect,useImperativeHandle,useRef,useState,type Ref} from "react"
import {indexMjpeg,type FrameIndex} from "../lib/mjpeg"
import styles from "./ReviewPlayer.module.css"

export type Controls=Pick<HTMLVideoElement,"currentTime"|"duration"|"pause"|"play"|"scrollIntoView">
type Props={
  adjustable?:boolean;src:string|Blob;ref?:Ref<Controls>;label:string;autoPlay?:boolean;initialMS?:number
  onReady?:(duration:number)=>void;onEnded?:()=>void;onError?:()=>void
}
export default function MjpegPlayer({adjustable=false,src,ref,label,autoPlay=false,initialMS=0,onReady,onEnded,onError}:Props){
  const [speed,adjust]=useState(1)
  const box=useRef<HTMLDivElement>(null)
  const [index,loaded]=useState<(FrameIndex&{video:Blob})>()
  const [active,setActive]=useState(false)
  const [frame,select]=useState(0)
  const [failed,fail]=useState(false)
  const [image,show]=useState("")
  const events=useRef({onReady,onEnded,onError})
  useEffect(()=>{events.current={onReady,onEnded,onError}})
  const count=index?.frames.length??0
  const step=index?.seconds??0
  const duration=count*step
  function error(){
    setActive(false);fail(true);events.current.onError?.()
  }
  useEffect(()=>{
    const controller=new AbortController()
    const {signal}=controller
    async function load(){
      let video:Blob
      if(typeof src==="string"){
        const r=await fetch(src,{signal,cache:"no-store"})
        if(!r.ok)throw Error("Unavailable")
        video=await r.blob()
      }else video=src
      if(signal.aborted)return
      const data=indexMjpeg(await video.arrayBuffer())
      if(signal.aborted)return
      const seconds=data.seconds*data.frames.length
      if(initialMS>seconds*1000+1)throw Error("Time outside recording")
      select(Math.min(data.frames.length-1,Math.round(initialMS/1000/data.seconds)))
      loaded({...data,video});setActive(autoPlay);events.current.onReady?.(seconds)
    }
    load().catch(()=>{if(!signal.aborted)error()})
    return ()=>controller.abort()
  },[src,autoPlay,initialMS])
  useEffect(()=>{
    if(!index||failed)return
    const [start,stop]=index.frames[frame]
    const url=URL.createObjectURL(index.video.slice(start,stop,"image/jpeg"))
    show(url)
    return ()=>URL.revokeObjectURL(url)
  },[index,frame,failed])
  useEffect(()=>{
    if(!active||!index||failed)return
    let id=0
    const start=performance.now()
    const first=frame
    function tick(now:number){
      const next=first+Math.max(0,Math.floor((now-start)*speed/1000/step))
      if(next>=count){select(count-1);setActive(false);events.current.onEnded?.();return}
      select(next)
      id=requestAnimationFrame(tick)
    }
    id=requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(id)
  },[active,index,count,step,failed,speed])
  function jump(i:number){setActive(false);select(Math.min(count-1,Math.max(0,i)))}
  function start(){if(frame===count-1)select(0);setActive(true)}
  useImperativeHandle(ref,()=>({
    get currentTime(){return frame*step},
    set currentTime(t:number){if(index)jump(Math.round(t/step))},
    duration,pause(){setActive(false)},
    async play(){if(!index||failed)throw Error("Preview unavailable");start()},
    scrollIntoView(opts){box.current?.scrollIntoView(opts)}
  }))
  if(failed)return <p role="alert">AVI preview unavailable. Download the original to use a compatible player.</p>
  return <div className={styles.motion} ref={box} role="group" aria-label={label}>
    {!image?<p role="status">Loading AVI preview…</p>:<>
      <img src={image} alt={label+" preview"} onError={error}/>
      <p>Silent preview · Frame {frame+1} of {count} · {(step*frame).toFixed(2)} s</p>
      {adjustable&&<label style={{color:"#e7f5ff"}}>Playback speed <select style={{color:"#10283e",background:"white"}} value={speed} onChange={e=>adjust(Number(e.target.value))}>
        {[0.25,0.5,1,1.5,2].map(n=><option key={n} value={n}>{n}×</option>)}
      </select></label>}
      <input aria-label="Video frame" type="range" min={0} max={count-1} value={frame} onChange={e=>jump(Number(e.target.value))}/>
      <div>
        <button type="button" onClick={()=>active?setActive(false):start()}>{active?"Pause preview":"Play preview"}</button>
        <button type="button" disabled={!frame} onClick={()=>jump(frame-1)}>Previous frame</button>
        <button type="button" disabled={frame===count-1} onClick={()=>jump(frame+1)}>Next frame</button>
      </div>
    </>}
  </div>
}
