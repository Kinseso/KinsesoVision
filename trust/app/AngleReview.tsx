"use client"
import {useEffect,useRef,useState} from "react"
import {indexMjpeg} from "../lib/mjpeg"
import {formats} from "../lib/video-files"
import {overlap,pairNotes,type Pair} from "../lib/angle-review"
import type {Review} from "../lib/camera-review"
import css from "./AngleReview.module.css"

type Frame={image:CanvasImageSource;w:number;h:number;close:()=>void}
type Stream={duration:number;frame:(ms:number)=>Promise<Frame>}
function wait(v:HTMLVideoElement,event:string,signal:AbortSignal){
 return new Promise<void>((resolve,reject)=>{
  function end(){clearTimeout(id);v.removeEventListener(event,success);v.removeEventListener("error",error);signal.removeEventListener("abort",error)}
  function success(){end();resolve()}
  function error(){end();reject(Error("Frame unavailable"))}
  const id=window.setTimeout(error,8000)
  signal.addEventListener("abort",error,{once:true})
  v.addEventListener(event,success,{once:true})
  v.addEventListener("error",error,{once:true})
 })
}
async function source(c:Review,signal:AbortSignal):Promise<Stream>{
 if(c.ext==="avi"){
  const buffer=await c.file.arrayBuffer()
  signal.throwIfAborted()
  const {frames,seconds}=indexMjpeg(buffer)
  return {duration:Math.floor(frames.length*seconds*1000),async frame(ms){
    const [a,b]=frames[Math.min(frames.length-1,Math.floor(ms/(seconds*1000)))]
    const image=await createImageBitmap(c.file.slice(a,b,"image/jpeg"))
    return {image,w:image.width,h:image.height,close:()=>image.close()}
  }}
 }
 const v=document.createElement("video"),url=URL.createObjectURL(c.file.slice(0,c.file.size,formats[c.ext]))
 signal.addEventListener("abort",()=>{v.pause();v.removeAttribute("src");v.load();URL.revokeObjectURL(url)},{once:true})
 v.muted=true;v.playsInline=true;v.preload="auto"
 const loaded=wait(v,"loadeddata",signal)
 v.src=url;await loaded
 if(!v.videoWidth||!v.videoHeight||v.videoWidth*v.videoHeight>9000000)throw Error()
 return {duration:Math.floor(v.duration*1000),async frame(ms){
   if(Math.abs(v.currentTime-ms/1000)>0.00001){
    const done=wait(v,"seeked",signal)
    v.currentTime=ms/1000
    await done
   }
   return {image:v,w:v.videoWidth,h:v.videoHeight,close:()=>{}}
 }}
}
function paint(ctx:CanvasRenderingContext2D,f:Frame,x:number,y:number,w:number,h:number,title:string){
 const zoom=Math.min(w/f.w,(h-42)/f.h)
 ctx.fillStyle="#0b1e2c";ctx.fillRect(x,y,w,h)
 ctx.drawImage(f.image,x+(w-zoom*f.w)/2,y+(h-42-zoom*f.h)/2,f.w*zoom,f.h*zoom)
 ctx.fillStyle="#11354c";ctx.fillRect(x,y+h-42,w,42)
 ctx.fillStyle="white";ctx.font="bold 21px sans-serif";ctx.fillText(title,x+13,y+h-13,w-26)
}

function Compare({pair,save}:{pair:Pair;save:(data:Blob,name:string)=>void}){
 const canvas=useRef<HTMLCanvasElement>(null)
 const [at,seek]=useState(0),[inset,layout]=useState(false),[play,run]=useState(false)
 const [bounds,set]=useState<{first:number;last:number}>()
 const [failure,fail]=useState(false),[drawn,done]=useState("")
 const streams=useRef<Stream[]>([])
 const [a,b]=pair,from=a.from??0,to=b.from??0
 const id=at+"/"+inset
 useEffect(()=>{
  const abort=new AbortController(),signal=abort.signal
  function hidden(){if(document.hidden)run(false)}
  document.addEventListener("visibilitychange",hidden)
  Promise.all([source(a,signal),source(b,signal)]).then(ss=>{
    if(signal.aborted)return
    streams.current=ss
    set(overlap(from,to,ss[0].duration,ss[1].duration))
  }).catch(()=>{if(!signal.aborted){fail(true);abort.abort()}})
  return ()=>{document.removeEventListener("visibilitychange",hidden);abort.abort();streams.current=[]}
 },[a,b,from,to])
 useEffect(()=>{
  if(!bounds||failure)return
  let live=true
  async function render(){
   const ctx=canvas.current?.getContext("2d")
   if(!ctx)throw Error()
   const first=await streams.current[0].frame(from+at)
   let second:Frame|undefined
   try{
    if(!live)return
    second=await streams.current[1].frame(to+at)
    if(!live)return
    ctx.fillStyle="#0b1e2c";ctx.fillRect(0,0,1280,720)
    const label=(lane:string,c:Review,start:number)=>lane+"  /  "+c.view+"  ·  "+((start+at)/1000).toFixed(3)+" s  ·  "+c.sha256.slice(0,10)
    paint(ctx,first,0,0,inset?1280:638,656,label("A",a,from))
    if(inset)ctx.fillRect(814,14,452,276)
    paint(ctx,second,inset?818:642,inset?18:0,inset?444:638,inset?268:656,label("B",b,to))
    ctx.fillStyle="#92f1d8";ctx.font="bold 21px sans-serif"
    ctx.fillText("KINSESO   /   DERIVATIVE     •     Requested file offsets    /    Camera clocks unverified",16,696)
    done(id)
   }finally{first.close();second?.close()}
  }
  // Only seek once a previous pair has completed. The scrubber and layout are disabled during decode.
  render().catch(()=>{if(live){fail(true);run(false)}})
  return ()=>{live=false}
 },[bounds,id,at,inset,a,b,from,to,failure])
 const ready=!!bounds&&drawn===id&&!failure
 useEffect(()=>{
  if(!play||!ready||!bounds)return
  if(at>=bounds.last){run(false);return}
  const step=window.setTimeout(()=>seek(Math.min(at+200,bounds.last)),200)
  return ()=>clearTimeout(step)
 },[play,ready,bounds,at])
 if(failure)return <p role="alert">Cannot combine these clips. Check both codecs and start marks. You can still review the originals individually.</p>
 return <div className={css.work}>
  <canvas ref={canvas} width={1280} height={720} aria-label="Silent comparison of two local camera views"/>
  <p role="status">{ready?"A "+(from+at)+" ms · B "+(to+at)+" ms":"Preparing both views…"}</p>
  {bounds&&<>
   <label>Position relative to start marks
    <input aria-label="Comparison position" type="range" min={bounds.first} max={bounds.last} value={at} disabled={!ready||play}
     onChange={e=>seek(Number(e.target.value))}/>
   </label>
   <div className={css.tools}>
    <button type="button" disabled={!play&&!ready} onClick={()=>{if(!play&&at===bounds.last)seek(bounds.first);run(!play)}}>{play?"Pause comparison":"Play comparison"}</button>
    <button type="button" disabled={!ready||play} onClick={()=>layout(!inset)}>{inset?"Side by side":"Picture in picture"}</button>
    <button type="button" disabled={!ready||play} onClick={()=>seek(0)}>Go to marks</button>
    <button type="button" disabled={!ready||play} onClick={()=>{
      const node=canvas.current
      node?.toBlob(data=>{if(data&&node.isConnected)save(data,"Kinseso-comparison-"+(from+at)+"-"+(to+at)+".png")},"image/png")
    }}>Save comparison PNG</button>
    <button type="button" disabled={!ready||play} onClick={()=>save(new Blob([JSON.stringify(pairNotes(pair,at,inset),null,2)],{type:"application/json"}),"Kinseso-comparison.json")}>Save comparison notes</button>
   </div>
  </>}
 </div>
}
export default function AngleReview({clips,selected,pause,save}:{clips:Review[];selected:number;pause:()=>void;save:(data:Blob,name:string)=>void}){
 const [other,select]=useState(selected===0?1:0)
 const [shown,open]=useState(false)
 const pair:Pair=[clips[selected],clips[other]]
 return <div className={css.box}>
  <h3>Compare two views</h3>
  <p>Mark the same event as the start in each clip. Without a mark, the first frame is used. A is your selected clip. Choose B below.</p>
  <label>Second view
   <select value={other} onChange={e=>select(Number(e.target.value))}>
    {clips.map((v,i)=>i===selected?null:<option value={i} key={v.sha256}>{i+1} · {v.view}</option>)}
   </select>
  </label>
  <button type="button" onClick={()=>{pause();open(!shown)}}>{shown?"Close comparison":"Compare views"}</button>
  {shown&&<>
   <p>Silent preview in 0.2 second steps. Only shared coverage is shown. Decoder timing can vary. Inset mode covers part of A. Saved comparisons are labelled copies. Keep both originals.</p>
   <Compare key={other} pair={pair} save={save}/>
  </>}
 </div>
}
