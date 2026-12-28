"use client"
import {useEffect,useRef,useState} from "react"
import {CloudUpload,FolderSync,FileVideo2,ShieldCheck} from "lucide-react"
import {backUp,BackupError,UnsupportedVideo,scan,scanPeriod,maxDepth,type Directory,type Picker,type Source} from "../lib/file-backup"
import CameraDesk from "./CameraDesk"
import CameraReview from "./CameraReview"
import DesktopBackup from "./DesktopBackup"
import {extensions} from "../lib/video-files"
import s from "./FileBackup.module.css"

type Result={name:string;note:string;id?:string}
type Job={controller:AbortController;dir?:Directory;files?:File[];source:Source}
const getPicker=()=> (window as Window & {showDirectoryPicker?:Picker}).showDirectoryPicker
const mb=(bytes:number)=>(bytes/1e6).toFixed(2)+" MB"
const sources:Source[]=["Memory card","USB drive","Phone or computer"]

export default function FileBackup({owner,used,capacity,refresh}:{
  owner:string;used:number;capacity:number;refresh:()=>Promise<void>
}){
  const [recordHere,workspace]=useState(false)
  const [source,setSource]=useState<Source>("Memory card")
  const [folder,enableFolder]=useState(false)
  const [nested,includeNested]=useState(false)
  const [agree,consent]=useState(false)
  const [state,notify]=useState("")
  const [running,run]=useState(false)
  const [watching,watch]=useState(false)
  const [results,report]=useState<Result[]>([])
  const [summary,summarise]=useState("")
  const [pending,setPending]=useState<File[]>([])
  const [error,problem]=useState("")
  const current=useRef<Job|null>(null)
  const selector=useRef<HTMLInputElement>(null)
  useEffect(()=>{
    enableFolder(typeof getPicker()==="function")
    const stopOnLeave=()=>{current.current?.controller.abort();current.current=null}
    window.addEventListener("pagehide",stopOnLeave)
    const onReturn=(ev:PageTransitionEvent)=>{if(ev.persisted){run(false);watch(false);includeNested(false);notify("Session ended. Select a folder or videos again.")}}
    window.addEventListener("pageshow",onReturn)
    return ()=>{stopOnLeave();window.removeEventListener("pagehide",stopOnLeave);window.removeEventListener("pageshow",onReturn)}
  },[])
  function stop(){
    current.current?.controller.abort()
    current.current=null
    run(false);watch(false);includeNested(false);setPending([])
    notify("Stopped. Confirmed copies stay in the Vault. Select unfinished files again to resume.")
  }
  async function start(fromFolder:boolean){
    if(!agree||current.current||!capacity)return
    const job:Job={controller:new AbortController(),source:fromFolder?"Watched folder":source}
    current.current=job
    const {signal}=job.controller
    run(true);watch(fromFolder);problem("");summarise("");report([])
    let verified=0,failed=0,previous=new Map<string,string>()
    const saved=new Map<string,string>()
    function wait(ms:number){
      return new Promise<void>(resolve=>{
        const finish=()=>{clearTimeout(timer);signal.removeEventListener("abort",finish);resolve()}
        const timer=setTimeout(finish,ms)
        signal.addEventListener("abort",finish,{once:true})
      })
    }
    const add=(item:Result)=>report(list=>[item,...list].slice(0,12))
    try{
      if(fromFolder){
        notify("Choose a folder containing only sample recordings.")
        const pick=getPicker()
        if(!pick)throw new BackupError("Folder access unavailable. Choose files instead.")
        job.dir=await pick.call(window)
      }else job.files=pending
      while(!signal.aborted){
        let queue=job.files??[]
        let paths:string[]=[]
        if(job.dir){
          const snapshot=await scan(job.dir,previous,saved,{includeSubfolders:nested,signal})
          if(signal.aborted)return
          previous=snapshot.versions
          queue=snapshot.ready
          paths=snapshot.paths
          summarise([
            nested?snapshot.folders+" subfolders checked":"Selected folder only",
            snapshot.skipped?snapshot.skipped+" folders skipped":"",
            snapshot.unreadable?snapshot.unreadable+" unreadable items. Check access.":"",
            snapshot.settling+" settling",snapshot.large+" over 16 MB",snapshot.other+" other files skipped"
          ].filter(Boolean).join(" · "))
        }
        let changed=false
        const remaining:File[]=[]
        for(let i=0;i<queue.length&&!signal.aborted;i++){
          const f=queue[i],name=paths[i]??f.name
          const progress=(note:string)=>{if(!signal.aborted)notify((i+1)+" of "+queue.length+" · "+name+" · "+note)}
          for(let attempt=0;!signal.aborted;attempt++){
            try{
              const done=await backUp(f,job.source,owner,signal,progress)
              if(signal.aborted)return
              verified++;changed=true
              add({name,id:done.id,note:(done.existing?"Already verified":"Verified")+" · until "+new Date(done.until).toLocaleDateString("en-GB")})
              break
            }catch(err){
              if(signal.aborted)return
              if(err instanceof TypeError || err instanceof BackupError&&err.retry){
                const seconds=Math.min(60,5*2**attempt)
                progress("Unconfirmed. Retrying in "+seconds+"s")
                await wait(seconds*1000)
                continue
              }
              if(!(err instanceof UnsupportedVideo))throw err
              failed++;remaining.push(f)
              add({name,note:err.message})
              break
            }
          }
          if(job.dir)saved.set(name,previous.get(name)!)
        }
        if(signal.aborted)return
        if(changed)await refresh().catch(()=>problem("List refresh failed. Reload the Vault to see confirmed files."))
        if(signal.aborted)return
        const counts=verified+" verified · "+failed+" skipped"
        if(!job.dir){
          setPending(remaining);notify(counts);break
        }
        notify("Watching folder · "+counts+" · checked "+new Date().toLocaleTimeString("en-GB"))
        await wait(scanPeriod)
      }
    }catch(err){
      if(signal.aborted)return
      notify("")
      if(err instanceof DOMException&&err.name==="AbortError")notify("Folder selection cancelled.")
      else problem(err instanceof BackupError?err.message:"Backup stopped. Check the card, connection and folder permission, then select again.")
      await refresh().catch(()=>{})
    }finally{
      if(current.current===job){current.current=null;run(false);watch(false);includeNested(false)}
    }
  }
  return <section className={s.card} id="import" aria-labelledby="backup-title">
    <div className={s.heading}><CloudUpload aria-hidden size={27}/><h2 id="backup-title">Back up recordings</h2></div>
    <p>Use a memory card, a USB drive or an exported phone video. No camera app or pairing required.</p>
    <p className={s.meta}>Up to 16 MB per file · {mb(Math.max(0,capacity-used))} account space available · Shared pilot limits apply</p>
    <details><summary>Connect a memory card or phone</summary>
      <p>Stop recording and switch off the camera before removing the card. Connect a card reader to your computer or phone. On iPhone, choose Browse and look in Locations, or select the original video in Files.</p>
      <p>Supported containers include MP4, MOV, AVI, M4V, WebM, MKV, TS, MTS and M2TS. Playback depends on your browser. For larger files, keep the original and export a short sample separately.</p>
    </details>
    <a href="/trust/demo#camera-fit" target="_blank" rel="noreferrer">Check camera requirements (new tab)</a>
    {capacity>0&&(recordHere?<CameraDesk key={owner} busy={running||!!pending.length} queue={file=>{
      if(running||pending.length)return
      setSource("Phone or computer");setPending([file]);consent(false);report([]);problem("");summarise("")
      notify("Original selected locally. Confirm permission and choose Back up selected videos.")
    }}/>:<p><button className={s.outline} type="button" onClick={()=>workspace(true)}>Record here with Kinseso</button></p>)}
    <CameraReview insideVault busy={running||!!pending.length} queue={capacity>0?files=>{
      setSource("Memory card");setPending(files);consent(false);report([]);problem("");summarise("")
      notify("Files queued locally. Confirm the source and grant permission below, then start the backup.")
    }:undefined}/>
    {capacity>0?<><label className={s.agree}><input type="checkbox" checked={agree} disabled={running} onChange={e=>consent(e.target.checked)}/>
      <span>I have permission to back up these sample videos, including any audio, to my private Vault.</span></label>
    <div className={s.paths}>
      <div>
        <h3><FileVideo2 size={20} aria-hidden/> Choose recordings</h3>
        <label>Source<select aria-label="Source" value={source} disabled={running} onChange={e=>setSource(e.target.value as Source)}>
          {sources.map(x=><option key={x}>{x}</option>)}</select></label>
        <input hidden ref={selector} type="file" aria-label="Choose video files" multiple disabled={running}
          accept={"video/*,"+extensions.map(x=>"."+x).join(",")} onChange={e=>{
            const files=Array.from(e.target.files??[])
            e.target.value=""
            setPending(files.length>100?[]:files);report([]);notify("");summarise("")
            problem(files.length>100?"Choose up to 100 files at once.":"")
          }}/>
        <button type="button" className={s.outline} disabled={running} onClick={()=>selector.current?.click()}>Choose videos</button>
        {pending.length>0&&<><small>{pending.length} selected · {mb(pending.reduce((a,f)=>a+f.size,0))}</small>
          <button type="button" disabled={running} className={s.outline} onClick={()=>{setPending([]);consent(false);notify("");problem("");summarise("")}}>Clear selection</button>
          <button type="button" disabled={running||!agree} onClick={()=>void start(false)}>Back up selected videos</button></>}
      </div>
      <div>
        <h3><FolderSync size={20} aria-hidden/> Automatic folder backup</h3>
        {folder?<><p>Back up existing and new videos. Leave the card connected and this tab open and awake.</p>
          <label>Folders to watch<select disabled={running} value={nested?"nested":"single"} onChange={e=>includeNested(e.target.value==="nested")}>
            <option value="single">Selected folder only</option>
            <option value="nested">Include subfolders</option>
          </select></label>
          <small>{nested?"Choose a sample folder only. This includes videos up to "+maxDepth+" levels below it, including new camera folders. Folders starting with a dot and common system folders are skipped.":"Choose one sample folder. To cover separate camera views together, select Include subfolders."} Up to 1,000 entries.</small>
          <button type="button" disabled={!agree||running||!!pending.length} onClick={()=>void start(true)}>Choose folder and start</button></>:
          <p>Use Chrome or Edge on a computer for browser folder backup. You can also use the desktop helper below.</p>}
      </div>
    </div>
    {pending.length>0&&!running&&<button type="button" className={s.outline} onClick={()=>setPending([])}>Clear selection</button>}
    {running&&<button type="button" className={s.outline} onClick={stop}>{watching?"Stop watching":"Stop backup"}</button>}
    <div role="status" className={s.state}>{state}{summary&&<small>{summary}</small>}</div>
    {error&&<p role="alert">{error}</p>}
    {results.length>0&&<ul className={s.results} aria-label="Latest file results">{results.map((item,i)=>
      <li key={i}><b>{item.name}</b> · {item.note} {item.id&&<a className="link" href={"/trust/app/incidents?clip="+item.id}>Create case</a>}</li>)}</ul>}
    </>:<p>New recording storage is unavailable on this account.</p>}
    <DesktopBackup key={owner} owner={owner} capacity={capacity} refresh={refresh}/>
    <p className={s.foot}><ShieldCheck size={19} aria-hidden/>Only verified files are backed up. Keep the originals. An offline camera cannot send footage or live alerts by itself.</p>
  </section>
}
