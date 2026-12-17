"use client"
import {useEffect,useRef,useState} from "react"
import {Clapperboard,Download,ImagePlus,Plus,Check,Music} from "lucide-react"
import {references,blank,scene,looks,ratios,duration,projectSchema,subtitles,type Project,type Scene} from "../../lib/creative/project"
import {download,loadVisual,movie,paint,seek,type Asset} from "../render"
import {exclusiveExport,ExportBusy} from "../export-lock"
import CaptionReview from "../CaptionReview"
import Draft from "./Draft"
import Backup from "./Backup"
import type {LocalMedia} from "../../lib/creative/backup"
import styles from "../studio.module.css"

const presets=[
 ["Launch","A first look","Meet the collection","Explore the details","Shop the collection"],
 ["Event","Save the date","Join us for an evening together","What to expect","Reserve your place"],
 ["Story","A new chapter","Every story starts somewhere","Behind the scenes","What comes next"]
]
function template(n:number):Project{
 const [name,title,caption,detail,close]=presets[n]
 return {...blank(),name,scenes:[{...scene(title),caption},scene(detail,"Plum"),scene(close,"Forest")]}
}
export default function Editor(){
 const [p,set]=useState(()=>template(0)),[i,choose]=useState(0),[media,library]=useState<(Asset & LocalMedia)[]>([])
 const [session,newSession]=useState(0)
 const [note,say]=useState(""),[out,exported]=useState(""),[progress,report]=useState<number>()
 const [preview,ready]=useState<Scene>(),[rights,confirm]=useState(false)
 const canvas=useRef<HTMLCanvasElement>(null),abort=useRef<AbortController|null>(null),urls=useRef(new Set<string>())
 const s=p.scenes[i],asset=media.find(a=>a.id===s.media),busy=progress!==undefined
 const approved=p.scenes.every(x=>x.approved)
 useEffect(()=>{
  const files=urls.current
  return ()=>{abort.current?.abort();files.forEach(url=>URL.revokeObjectURL(url))}
 },[])
 useEffect(()=>()=>{if(out)URL.revokeObjectURL(out)},[out])
 useEffect(()=>{
  if(busy)return
  let active=true
  async function draw(){
   const v=asset?await loadVisual(asset):undefined
   if(v instanceof HTMLVideoElement)await seek(v,s.trim)
   if(active&&canvas.current){paint(canvas.current,p,s,v,0,true);ready(s)}
  }
  draw().catch(()=>{if(active)say("This preview could not load. Remove the file or check its start time.")})
  return ()=>{active=false}
 },[asset,s,p,busy])
 function update(next:Project,reset=false){
  if(reset)next={...next,scenes:next.scenes.map(x=>({...x,approved:false}))}
  const used=new Set(references(next))
  library(old=>old.every(a=>used.has(a.id))?old:old.filter(a=>used.has(a.id)))
  set(next);exported("");say("")
 }
 function edit(patch:Partial<Scene>){
  update({...p,scenes:p.scenes.map((v,n)=>n===i?{...v,approved:false,...patch}:v)})
 }
 function select(file:File|undefined,audio:false|"music"|"voice"=false){
  if(!file)return
  if(!rights||busy)return
  const types=audio?["audio/mpeg","audio/wav"]:["image/png","image/jpeg","video/mp4","video/webm"]
  if(file.size>12000000||!file.size||!types.includes(file.type)){say("Choose a supported file up to 12 MB.");return}
  const id=crypto.randomUUID(),local=URL.createObjectURL(file)
  urls.current.add(local)
  library(old=>[...old,{id,local,file,mime:file.type,generated:false}])
  if(audio==="music")update({...p,music:id},true)
  else if(audio==="voice")edit({voice:id})
  else edit({media:id,trim:0})
 }
 useEffect(()=>{
  const keep=new Set(media.map(a=>a.local))
  for(const url of urls.current){
   if(!keep.has(url)){URL.revokeObjectURL(url);urls.current.delete(url)}
  }
 },[media])
 function restore(next:Project,files:LocalMedia[]){
  const restored:(Asset & LocalMedia)[]=[]
  try{
   for(const {id,file} of files)restored.push({id,file,mime:file.type,generated:false,local:URL.createObjectURL(file)})
  }catch(error){restored.forEach(a=>URL.revokeObjectURL(a.local!));throw error}
  urls.current.forEach(url=>URL.revokeObjectURL(url))
  urls.current.clear();restored.forEach(a=>urls.current.add(a.local!))
  library(restored);choose(0);ready(undefined);update(next,true)
 }
 function reset(next:Project){
  if(!window.confirm("Replace your current timeline and remove its local media?"))return
  newSession(n=>n+1);restore(next,[])
 }
 async function render(){
  if(!canvas.current||!approved||!rights||busy||abort.current)return
  const target=canvas.current
  const control=abort.current=new AbortController()
  exported("");report(0);ready(undefined);say("Rendering in real time. Keep this tab visible.")
  try{
   const blob=await exclusiveExport(()=>movie(target,p,media,report,control.signal,true))
   exported(URL.createObjectURL(blob));say("Ready for review. Download your video before leaving.")
  }catch(error){say(error instanceof ExportBusy?error.message:control.signal.aborted?"Rendering stopped.":"Could not render. Check the media format and keep this tab active in a WebM browser.")}
  finally{report(undefined);abort.current=null}
 }
 const speech=media.find(a=>a.id===s.voice)
 const music=media.find(a=>a.id===p.music)
 return <main className={styles.studio} id="studio">
  <header><div><small><Clapperboard size={16}/> KINSESO &nbsp; / &nbsp; LOCAL EDITOR</small><h1>AI Creative Pilot</h1></div><a href="/trust/creators?view=design" target="_blank" rel="noreferrer">Social Hub ↗</a></header>
  <p>Build a scene sequence in this tab. Media stays on this device. AI generation and cloud saves are off. Download your work before leaving.</p>
  <div className={styles.grid}>
   <fieldset disabled={busy}>
    <h2>01 &nbsp; Start a project</h2>
    <div className={styles.bar}>{presets.map(([name],n)=><button key={name} onClick={()=>reset(template(n))}>{name}</button>)}</div>
    <Draft replace={reset}/>
    <label>Format<select value={p.ratio} onChange={e=>update({...p,ratio:e.target.value as Project["ratio"]},true)}>{ratios.map((x,n)=><option key={x} value={x}>{["Vertical","Landscape","Square"][n]} · {x}</option>)}</select></label>
    <label>Quality<select value={p.size} onChange={e=>update({...p,size:Number(e.target.value) as Project["size"]},true)}>{[540,720,1080].map(x=><option key={x} value={x}>{x}p</option>)}</select></label>
    <label><input type="checkbox" checked={rights} onChange={e=>confirm(e.target.checked)}/> I have rights and consent to use these materials. I am using sample content only.</label>
    <label className={styles.drop}><Music size={16}/>Background music<input disabled={!rights} type="file" accept="audio/mpeg,audio/wav" onChange={e=>{select(e.target.files?.[0],"music");e.target.value=""}}/></label>
    {music&&<><audio controls src={music.local}/><button onClick={()=>update({...p,music:null},true)}>Remove soundtrack</button></>}
    <p>Clips are muted. Music loops across the timeline. Narration stops at the end of each scene. Files up to 12 MB each.</p>
    <Backup key={session} project={p} assets={media} rights={rights} restore={restore}/>
    <button onClick={()=>download(new Blob([JSON.stringify({...p,music:null,scenes:p.scenes.map(x=>({...x,media:null,voice:null,trim:0,approved:false}))})],{type:"application/json"}),"storyboard.json")}>Save storyboard</button>
    <label>Open storyboard<input type="file" accept=".json" onChange={async e=>{
      const f=e.target.files?.[0];e.target.value=""
      if(!f)return
      try{if(f.size>100000)throw Error()
       const data=projectSchema.parse(JSON.parse(await f.text()))
       if(data.music||data.scenes.some(x=>x.media||x.voice))throw Error()
       reset(data)
      }catch{say("Select a storyboard saved by this editor.")}}}/></label>
    <p>Storyboard files contain text, timing and styling. Reattach your local media after opening.</p>
   </fieldset>
   <div className={styles.stack}>
    <section>
     <header><h2>Scene {i+1} of {p.scenes.length}</h2><small>{duration(p)}s · {p.ratio} · {p.size}p</small></header>
     <div className={styles.stage}><canvas ref={canvas} aria-label="Scene preview"/></div>
     <div className={styles.timeline}>{p.scenes.map((item,n)=><button key={n} disabled={busy} aria-pressed={i===n} onClick={()=>choose(n)}><small>{n+1} · {item.duration}s {item.approved?"✓":""}</small>{item.title||"Untitled"}</button>)}</div>
     <div className={styles.bar}>
      <button disabled={busy||p.scenes.length>=8||duration(p)>175} onClick={()=>{update({...p,scenes:[...p.scenes,scene("New scene")]});choose(p.scenes.length)}}><Plus size={15}/>Scene</button>
      <button disabled={busy||p.scenes.length>=8||duration(p)+s.duration>180} onClick={()=>{
       const scenes=p.scenes.slice()
       scenes.splice(i+1,0,{...s})
       update({...p,scenes},true);choose(i+1)
      }}>Duplicate scene</button>
      <button disabled={busy||i===p.scenes.length-1} onClick={()=>{
       const scenes=p.scenes.slice()
       scenes.splice(i,1);scenes.splice(i+1,0,s)
       update({...p,scenes},true);choose(i+1)
      }}>Move later</button>
      <button disabled={busy||!i} onClick={()=>{const list=p.scenes.slice();list.splice(i,1);list.splice(i-1,0,s);update({...p,scenes:list},true);choose(i-1)}}>Move earlier</button>
      <button disabled={busy||p.scenes.length===1} onClick={()=>{update({...p,scenes:p.scenes.filter(x=>x!==s)},true);choose(0)}}>Cut scene</button>
     </div>
    </section>
    <section>
     <h2>Export</h2>
     <CaptionReview project={p} select={choose} busy={busy} allowed={approved&&rights}/>
     <p>Approve each scene before rendering. Use 540p on slower devices.</p>
     <div className={styles.bar}>
      <button disabled={!rights||!s.approved||busy||preview!==s} onClick={()=>canvas.current?.toBlob(b=>{if(b)download(b,"scene.png")})}>Save PNG</button>
      <button disabled={!approved||!rights||busy} onClick={()=>download(new Blob([subtitles(p)],{type:"text/vtt"}),"captions.vtt")}>Captions</button>
      <button disabled={!approved||!rights||busy||!subtitles(p,"srt")} onClick={()=>download(new Blob([subtitles(p,"srt")],{type:"application/x-subrip"}),"captions.srt")}>Save SRT</button>
      <button className={styles.primary} disabled={!approved||!rights||busy||preview!==s} onClick={render}>Render WebM</button>
     </div>
     {busy&&<><progress value={progress} max={100}/><button onClick={()=>abort.current?.abort()}>Cancel · {progress}%</button></>}
     <output aria-live="polite">{note}</output>
     {out&&<><video controls src={out}/><a href={out} download="creative.webm"><Download size={16}/>Download video</a></>}
    </section>
   </div>
   <fieldset disabled={busy}>
    <h2>02 &nbsp; Edit scene</h2>
    <label>Headline<input maxLength={85} value={s.title} onChange={e=>edit({title:e.target.value})}/></label>
    <label>Shot direction<textarea rows={2} maxLength={400} value={s.visual} onChange={e=>edit({visual:e.target.value})}/></label>
    <label>Caption<textarea id="scene-caption" rows={3} maxLength={220} value={s.caption} onChange={e=>edit({caption:e.target.value})}/></label>
    <label>Narration script<textarea rows={3} maxLength={500} value={s.narration} onChange={e=>edit({narration:e.target.value})}/></label>
    <p>When the caption is empty, subtitle files use this script. Attach a recording for spoken audio.</p>
    <label className={styles.drop}>Scene narration<input disabled={!rights} type="file" accept="audio/mpeg,audio/wav" onChange={e=>{select(e.target.files?.[0],"voice");e.target.value=""}}/></label>
    {speech&&<><audio controls aria-label="Narration preview" src={speech.local}/><button onClick={()=>edit({voice:null})}>Remove narration</button></>}
    <label>Duration · {s.duration}s<input type="range" min={1} max={Math.min(30,180-duration(p)+s.duration)} value={s.duration} onChange={e=>edit({duration:+e.target.value})}/></label>
    <label>Palette<select value={s.look} onChange={e=>edit({look:e.target.value as Scene["look"]})}>{looks.map(x=><option key={x}>{x}</option>)}</select></label>
    <label className={styles.drop} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();select(e.dataTransfer.files[0])}}><ImagePlus size={17}/>Drop or choose a photo or clip
    <input disabled={!rights} type="file" accept="image/jpeg,image/png,video/mp4,video/webm" onChange={e=>{select(e.target.files?.[0]);e.target.value=""}}/></label>
    {asset&&<>
     <label>Effect<select value={s.effect} onChange={e=>edit({effect:e.target.value as Scene["effect"]})}>{["Natural","Mono","Enhance","Green screen"].map(x=><option key={x}>{x}</option>)}</select></label>
     {asset.mime.startsWith("video")&&<label>Start time in seconds<input type="number" value={s.trim} min={0} max={600} onChange={e=>edit({trim:Math.min(600,Math.max(0,+e.target.value))})}/></label>}
     <button onClick={()=>edit({media:null,trim:0})}>Remove visual</button></>}
    <button className={styles.primary} disabled={preview!==s||!rights} onClick={()=>edit({approved:!s.approved})}><Check size={16}/>{s.approved?"Reopen scene":"Approve scene"}</button>
   </fieldset>
  </div>
 </main>
}
