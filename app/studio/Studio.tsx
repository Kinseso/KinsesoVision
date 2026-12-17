"use client"
import {exclusiveExport} from "./export-lock"
import CaptionReview from "./CaptionReview"
import Link from "next/link"
import Publishing from "./Publishing"
import Credits from "./Credits"
import {useEffect,useRef,useState} from "react"
import {Clapperboard,Download,Plus,Layers,LockKeyhole} from "lucide-react"
import CreativeJobs from "../../trust/app/CreativeJobs"
import {blank,duration,looks,plan,parseBoard,projectSchema,ratios,scene,subtitles,type Project,type Scene} from "../lib/creative/project"
import {download,loadVisual,movie,paint,seek,source,type Asset} from "./render"
import styles from "./studio.module.css"

type Row={body:Project,id:string,revision:number}
const endpoint="/api/v1/studio"
async function request(path="",init?:RequestInit){
 const r=await fetch(endpoint+path,{...init,cache:"no-store"})
 const data=await r.json()
 if(!r.ok)throw Error(data.error||"Studio unavailable")
 return data
}
const fresh=(body=blank()):Row=>({id:crypto.randomUUID(),body,revision:0})
const suggestions=["Product advert","Business promo","YouTube thumbnail","Video script","Social reel","Poster","Flyer","Banner","Logo concept","Brand palette"]
const edits=["Describe a scene","Enhance lighting and clarity","Remove the background","Replace the background","Write narration","Suggest music and publishing strategy"]

export default function Studio(){
 const [files,list]=useState<Row[]>([]),[row,open]=useState<Row>()
 const [library,store]=useState<Asset[]>([]),[index,focus]=useState(0)
 const [writable,allow]=useState(false),[status,say]=useState("Opening private projects…")
 const [dirty,mark]=useState(false),[saving,lock]=useState(false),[error,problem]=useState("")
 const [progress,report]=useState<number>(),[clip,show]=useState(""),[preview,ready]=useState(false)
 const [purpose,choose]=useState("Project brief"),[style,format]=useState(suggestions[0])
 const last=useRef<Project|undefined>(undefined)
 const canvas=useRef<HTMLCanvasElement>(null),cancel=useRef<AbortController|null>(null)
 const p=row?.body,s=p?.scenes[index]
 const asset=library.find(a=>a.id===s?.media)
 const audio=library.filter(a=>a.mime.startsWith("audio/"))
 const busy=progress!==undefined
 useEffect(()=>{
  const controller=new AbortController()
  request("",{signal:controller.signal}).then(data=>{
   if(controller.signal.aborted)return
   list(data.projects);store(data.library);allow(data.canEdit)
   open(data.projects[0]||fresh());say(data.projects.length?"Recovered latest save":"New project")
  }).catch(()=>{if(!controller.signal.aborted)say("Unable to load projects. Check your login and retry.")})
  return ()=>{controller.abort();cancel.current?.abort()}
 },[])
 useEffect(()=>()=>{if(clip)URL.revokeObjectURL(clip)},[clip])
 useEffect(()=>{
  if(!dirty)return
  const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true}
  window.addEventListener("beforeunload",warn)
  return ()=>window.removeEventListener("beforeunload",warn)
 },[dirty])
 useEffect(()=>{
  if(!dirty||!row||saving||error)return
  const timer=setTimeout(async()=>{
   lock(true)
   try{
    const saved=await request("",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(row)})
    const next={...row,revision:saved.revision}
    list(old=>[next,...old.filter(x=>x.id!==row.id)])
    open(latest=>latest?.id===row.id?{...latest,revision:next.revision}:latest)
    if(last.current===row.body)mark(false)
    say("Saved privately · v"+next.revision)
   }catch(e){problem((e as Error).message)}
   finally{lock(false)}
  },900)
  return ()=>clearTimeout(timer)
 },[row,dirty,saving,error])
 useEffect(()=>{
  if(!p||!s||busy)return
  let active=true
  async function draw(){
   if(!canvas.current||!p||!s)return
   if(s.media&&!asset)throw Error()
   const visual=asset?await loadVisual(asset):undefined
   if(visual instanceof HTMLVideoElement)await seek(visual,s.trim)
   if(active&&canvas.current){paint(canvas.current,p,s,visual);ready(true)}
  }
  draw().catch(()=>{if(active){ready(false);say("Media unavailable. Replace the source or check its trim.")}})
  return ()=>{active=false}
 },[asset,p,s,busy])
 if(!row||!p||!s)return <main className={styles.studio}><h1>AI Creative Pilot</h1><p>{status}</p></main>
 const total=duration(p)
 const approved=p.scenes.every(item=>item.approved)
 function update(patch:Partial<Project>,reset=false){
  if(!writable||busy||!row)return
  const body={...row.body,...patch}
  if(reset)body.scenes=body.scenes.map(item=>({...item,approved:false}))
  if(!projectSchema.safeParse(body).success){say("Check project limits. Maximum 16 scenes and 180 seconds.");return}
  last.current=body;open({...row,body});mark(true);ready(false);show("");say("Saving changes…")
 }
 function change(patch:Partial<Scene>){
  update({scenes:p!.scenes.map((item,i)=>i===index?{...item,approved:false,...patch}:item)})
 }
 function select(next:Row,save=false){
  if(!save&&dirty&&!confirm("Discard unsaved changes?"))return
  focus(0);open(next);ready(false);show("");mark(save);last.current=next.body;problem("");say(save?"Saving changes…":"Project opened")
 }
 function move(to:number){
  const scenes=[...p!.scenes]
  const [current]=scenes.splice(index,1);scenes.splice(to,0,current)
  update({scenes},true);focus(to)
 }
 async function upload(file?:File){
  if(!file||!writable||busy)return
  if(file.size>3500000){say("Use a file up to 3.5 MB.");return}
  if(!confirm("Upload a private creative copy? Confirm you hold the rights, have consent for identifiable people and voices, and this is not forensic evidence."))return
  try{
   const item=await request("",{method:"PUT",headers:{"Content-Type":file.type,"X-Media-Rights":"confirmed"},body:file})
   store(old=>[item,...old]);say("Added to private media. Choose it below.")
  }catch(e){say((e as Error).message)}
 }
 async function useJob(job:{id:string,mime:string,kind:string}){
  if(!writable||busy)return
  try{
   if(job.mime==="text/plain"){
    const res=await fetch("/api/v1/creative-jobs?id="+job.id)
    if(!res.ok)throw Error()
    const text=await res.text()
    if(job.kind==="storyboard"){
     const board=parseBoard(text)
     if(confirm("Replace the timeline with "+board.scenes.length+" unapproved scenes?")){update(board);focus(0)}
    }else if(job.kind==="caption"||job.kind==="advert")update({post:text.slice(0,470)})
    else change({narration:text.slice(0,500)})
   }else{
    const a={id:job.id,mime:job.mime,generated:true}
    store(items=>[a,...items.filter(x=>x.id!==job.id)])
    change(a.mime.startsWith("audio")?{voice:a.id}:{media:a.id,trim:0})
   }
  }catch{say("Cannot use this output. Check its format and download the original.")}
 }
 async function render(){
  if(!canvas.current||!p||cancel.current)return
  const target=canvas.current,project=p
  const controller=cancel.current=new AbortController()
  report(0);show("")
  try{
   const blob=await exclusiveExport(()=>movie(target,project,library,report,controller.signal))
   show(URL.createObjectURL(blob));say("Preview the finished video below.")
  }catch(e){say(controller.signal.aborted?"Export canceled":(e as Error).message)}
  finally{report(undefined);cancel.current=null}
 }
 const instruction=purpose==="Project brief"?style+" · "+p.idea:(purpose+" · "+[s.title,s.visual,s.narration].filter(Boolean).join("\n")).slice(0,1500)
 return <main className={styles.studio}>
  <header><div><small><Clapperboard size={15}/> KINSESO &nbsp; / &nbsp; PRIVATE STUDIO</small><h1>AI Creative Pilot</h1></div>
   <Link href="/trust/creators?view=design">Social Hub ↗</Link></header>
  <div className={styles.bar}>
   <select aria-label="Open project" value={row.id} disabled={busy||saving} onChange={e=>select(files.find(f=>f.id===e.target.value)!)}>
    {!files.some(f=>f.id===row.id)&&<option value={row.id}>New project</option>}
    {files.map(f=><option value={f.id} key={f.id}>{f.body.name} · v{f.revision}</option>)}
   </select>
   <button disabled={!writable||saving||busy} onClick={()=>select(fresh())}><Plus size={16}/>New</button>
   <button disabled={!writable||saving||busy} onClick={()=>select(fresh({...p,name:p.name.slice(0,73)+" copy"}),true)}>Duplicate</button>
   <button disabled={saving||busy||!row.revision} onClick={async()=>{
    if(!confirm("Delete this project and its saved timeline? Library files are managed separately."))return
    try{await request("?id="+row.id+"&revision="+row.revision,{method:"DELETE"})
     const remaining=files.filter(f=>f.id!==row.id);list(remaining);mark(false);open(remaining[0]||fresh());focus(0);problem("");show("");say("Deleted")
    }catch(e){say((e as Error).message)}
   }}>Delete</button>
   <output aria-live="polite"><LockKeyhole size={14}/> {saving?"Saving…":status}</output>
   {error&&<button onClick={()=>problem("")}>{error} · Retry</button>}
  </div>
  {!writable&&<p>Your saved projects are available for review and download. <a href="/pricing">Review plan access</a></p>}
  <div className={styles.grid}>
   <div className={styles.stack}>
   <fieldset disabled={!writable||busy}>
    <h2>01 &nbsp; Brief</h2>
    <label>Project name<input value={p.name} maxLength={80} onChange={e=>update({name:e.target.value||" "})}/></label>
    <label>Format<select value={style} onChange={e=>format(e.target.value)}>{suggestions.map(t=><option key={t}>{t}</option>)}</select></label>
    <label>Describe your idea<textarea rows={5} maxLength={1200} placeholder="A 60-second clothing launch for Instagram with warm narration…" value={p.idea} onChange={e=>update({idea:e.target.value})}/></label>
    <button className={styles.primary} disabled={!p.idea.trim()} onClick={()=>{
     if((p.scenes.length>1||s.media||s.title!=="Opening shot")&&!confirm("Replace the timeline with an editable local template?"))return
     update(plan(p.idea));focus(0)
    }}>Build local storyboard</button>
    <p>Offline template · no AI credits. {p.idea&&("Suggested "+plan(p.idea).ratio+" · "+duration(plan(p.idea))+"s. Lead with a close-up, add captions and close with one action.")}</p>
    <details><summary>AI assistant & generation</summary>
    <label>Use as prompt<select value={purpose} onChange={e=>choose(e.target.value)}>{["Project brief",...edits].map(x=><option key={x}>{x}</option>)}</select></label>
    <p>{instruction}</p>
    <CreativeJobs key={row.id} narration={s.narration} prompt={instruction} draft={text=>update({post:text.slice(0,470)})} apply={useJob}/>
    </details>
   </fieldset>
   <Credits/><section><h2><Layers size={17}/> Media library</h2>
    <label className={styles.drop} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();void upload(e.dataTransfer.files[0])}}>Drop or choose a file
     <input type="file" disabled={busy||!writable} accept="image/png,image/jpeg,video/webm,video/mp4,audio/mpeg,audio/wav" onChange={e=>{void upload(e.target.files?.[0]);e.target.value=""}}/>
    </label>
    <p>JPG, PNG, MP4, WebM, MP3 or WAV · 3.5 MB each · 16 MB total uploads</p>
    {library.map(a=><div className={styles.media} key={a.id}>
     <button disabled={busy||!writable} onClick={()=>change(a.mime.startsWith("audio")?{voice:a.id}:{media:a.id,trim:0})}>
      {/* Private API images require the account session cookie. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {a.mime.startsWith("image")?<img alt="Private asset" src={source(a)}/>:a.mime.split("/")[1].toUpperCase()} {a.generated?"AI":"Upload"} · {a.id.slice(0,5)} · Use</button>
     <a href={source(a)} download={"creative-"+a.id}><Download size={15} aria-label="Download media"/></a>
     {!a.generated&&<button disabled={busy||dirty} onClick={async()=>{
      if(!confirm("Remove this private upload?"))return
      try{await request("?asset="+a.id,{method:"DELETE"});store(old=>old.filter(item=>item.id!==a.id))}
      catch(e){say((e as Error).message)}
     }}>Remove</button>}
    </div>)}
   </section></div>
   <div className={styles.stack}>
    <section>
     <header><h2>Scene {index+1} / {p.scenes.length}</h2><small>{p.ratio} · {p.size}p · {total}s</small></header>
     <div className={styles.stage}><canvas ref={canvas} aria-label="Scene preview"/></div>
     {busy&&<><progress value={progress} max="100"/><button onClick={()=>cancel.current?.abort()}>Cancel render · {progress}%</button></>}
     <div className={styles.timeline}>
      {p.scenes.map((item,i)=><button key={i} disabled={busy} aria-pressed={i===index} onClick={()=>{if(index!==i){focus(i);ready(false)}}}>
       <small>{i+1} · {item.duration}s {item.approved?"✓":""}</small>{item.title||"Untitled"}</button>)}
     </div>
     <fieldset disabled={busy||!writable} className={styles.bar}>
      <button disabled={index===0} onClick={()=>move(index-1)}>← Earlier</button>
      <button disabled={index===p.scenes.length-1} onClick={()=>move(index+1)}>Later →</button>
      <button disabled={p.scenes.length>=16||total>175} onClick={()=>{update({scenes:[...p.scenes,scene("New scene")]});focus(p.scenes.length)}}>+ Scene</button>
      <button disabled={p.scenes.length===1} onClick={()=>{update({scenes:p.scenes.filter((_,i)=>i!==index)},true);focus(0)}}>Cut scene</button>
     </fieldset>
    </section>
    <section><h2>03 &nbsp; Review & export</h2>
     <CaptionReview project={p} busy={busy} allowed={approved} select={i=>{if(i!==index){focus(i);ready(false)}}}/>
     <p>{p.scenes.filter(x=>x.approved).length} of {p.scenes.length} scenes approved · Video uses the selected narration and music. Source clips are muted. Long narration is trimmed.</p>
     <div className={styles.bar}>
      <button disabled={busy||!s.approved||!preview} onClick={()=>canvas.current?.toBlob(b=>{if(b)download(b,"creative.png")})}>Save PNG</button>
      <button disabled={busy||!approved} onClick={()=>download(new Blob([subtitles(p)],{type:"text/vtt"}),"captions.vtt")}>Captions</button>
      <button disabled={busy||!approved||!subtitles(p,"srt")} onClick={()=>download(new Blob([subtitles(p,"srt")],{type:"application/x-subrip"}),"captions.srt")}>Save SRT</button>
      <button disabled={busy||!approved||!preview} className={styles.primary} onClick={render}>Render WebM</button>
     </div>
     {clip&&<><video controls src={clip}/><a download="creative.webm" href={clip}>Download video</a></>}
     <label>Social Hub draft<textarea maxLength={470} rows={3} disabled={!writable||busy} value={p.post} onChange={e=>update({post:e.target.value})}/></label>
     <button disabled={!writable||!approved||busy||!p.post.trim()} onClick={async()=>{
      if(!confirm("Approve this text and replace your Social Hub creative brief? Publishing is a separate action."))return
      const result=await fetch("/api/v1/creative",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({format:"Video",idea:p.name.trim()||"Creative Pilot",caption:"AI-assisted · "+p.post})}).catch(()=>null)
      say(result?.ok?"Saved to Social Hub. Load the private brief in Design a post.":"Cannot save brief.")
     }}>Approve text for Social Hub</button>
    </section>
    <Publishing post={p.post} enabled={approved&&writable&&!busy}/>
   </div>
   <fieldset disabled={!writable||busy}>
    <h2>02 &nbsp; Scene editor</h2>
    <label>Aspect ratio<select value={p.ratio} onChange={e=>update({ratio:e.target.value as Project["ratio"]},true)}>{ratios.map(r=><option key={r}>{r}</option>)}</select></label>
    <label>Export quality<select value={p.size} onChange={e=>update({size:Number(e.target.value) as Project["size"]},true)}>{[540,720,1080].map(n=><option key={n} value={n}>{n}p</option>)}</select></label>
    <label>Scene duration · {s.duration}s<input type="range" min={1} max={30} value={s.duration} onChange={e=>change({duration:+e.target.value})}/></label>
    <label>Headline<input maxLength={85} value={s.title} onChange={e=>change({title:e.target.value})}/></label>
    <label>Shot description<textarea rows={3} maxLength={400} value={s.visual} onChange={e=>change({visual:e.target.value})}/></label>
    <label>Narration script<textarea rows={3} maxLength={500} value={s.narration} onChange={e=>change({narration:e.target.value})}/></label>
    <button disabled={!s.narration} onClick={()=>change({caption:s.narration.slice(0,220)})}>Caption from script</button>
    <label>On-screen caption<textarea id="scene-caption" maxLength={220} value={s.caption} onChange={e=>change({caption:e.target.value})}/></label>
    <label>Palette<select value={s.look} onChange={e=>change({look:e.target.value as Scene["look"]})}>{looks.map(x=><option key={x}>{x}</option>)}</select></label>
    {s.media&&<>
     <label>Effect<select value={s.effect} onChange={e=>change({effect:e.target.value as Scene["effect"]})}>{["Natural","Mono","Enhance","Green screen"].map(e=><option key={e}>{e}</option>)}</select></label>
     {asset?.mime.startsWith("video")&&<label>Start at second<input type="number" min={0} max={600} value={s.trim} onChange={e=>change({trim:+e.target.value})}/></label>}
     <button onClick={()=>change({media:null,trim:0})}>Detach visual</button>
    </>}
    {(["voice","music"] as const).map(key=>{
     const id=key==="voice"?s.voice:p.music
     const track=audio.find(a=>a.id===id)
     return <label key={key}>{key==="voice"?"Narration audio":"Project music"}<select value={id||""} onChange={e=>key==="voice"?change({voice:e.target.value||null}):update({music:e.target.value||null},true)}>
      <option value="">None</option>{audio.map(a=><option key={a.id} value={a.id}>{a.generated?"AI":"Upload"} · {a.id.slice(0,5)}</option>)}
     </select>{track&&<audio controls src={source(track)}/>}</label>
    })}
    <button className={styles.primary} disabled={!preview} onClick={()=>change({approved:!s.approved})}>{s.approved?"Reopen scene":"Approve scene"}</button>
   </fieldset>
  </div>
 </main>
}
