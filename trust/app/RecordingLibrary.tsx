"use client"
import {useRef,useState} from "react"
import {api} from "./site"
import MjpegPlayer,{type Controls} from "./MjpegPlayer"
import {views} from "../lib/video-files"
import {maxBundleBytes} from "../lib/recovery"
import {caseClipLimit} from "../lib/case-timeline"
import s from "./FileBackup.module.css"

type Clip={id:string;capture:number;view?:string;bytes:number;sha256:string;saved?:boolean;ext?:string}
type Selected=Clip&{label:string}
const localDay=(t:number)=>{
  const d=new Date(t)
  return new Date(t-d.getTimezoneOffset()*60000).toISOString().slice(0,10)
}
const date=(t:number)=>new Date(t).toLocaleString("en-GB")
export const emptyFilter={text:"",day:"",view:"",kind:""}
type Filter=typeof emptyFilter
export function matchClip(c:Clip,label:string,f:Filter){
  return (!f.day||localDay(c.capture)===f.day)&&(!f.view||(c.view||"Unlabelled")===f.view)&&
    (!f.kind||(f.kind==="Kept"?c.saved:f.kind==="Imported"?c.ext:!c.ext))&&
    [label,c.id,c.sha256,date(c.capture)].join(" ").toLowerCase().includes(f.text.trim().toLowerCase())
}
function Compare({rows}:{rows:Selected[]}){
  const players=useRef<Controls[]>([])
  const [urls,show]=useState<string[]>([])
  const [error,warn]=useState("")
  const [busy,lock]=useState(false)
  async function open(){
    lock(true);warn("")
    try{
      const grants=await Promise.all(rows.map(c=>api("evidence/"+c.id+"/playback",{})))
      show(grants.map(g=>g.url))
    }catch{warn("Could not load both clips. Check access and expiry dates.")}
    finally{lock(false)}
  }
  async function restart(){
    try{
      await Promise.all(players.current.map(p=>{p.currentTime=0;return p.play()}))
    }catch{
      players.current.forEach(p=>p.pause())
      warn("Use the individual controls, or download the originals for a compatible player.")
    }
  }
  return <div>
    {!urls.length?<button type="button" disabled={busy} onClick={()=>void open()}>Compare two views</button>:<>
      <p>Playback starts at the beginning of each file. The camera clocks may differ.</p>
      <div className={s.paths}>{rows.map((c,i)=><div key={c.id}>
        <b>{c.label}</b><small>{c.ext?"File modified":"Captured"} {date(c.capture)}</small>
        {c.ext==="avi"?<MjpegPlayer label={c.label} src={urls[i]} ref={p=>{if(p)players.current[i]=p}}/>:
        <video aria-label={c.label} preload="metadata" ref={p=>{if(p)players.current[i]=p}} controls playsInline muted src={urls[i]}
          onError={()=>warn("Preview unavailable. Download the originals for a compatible player.")}/>}
      </div>)}</div>
      <div className="row">
        <button type="button" onClick={()=>void restart()}>Play both from start</button>
        <button type="button" onClick={()=>players.current.forEach(p=>p.pause())}>Pause both</button>
        <button type="button" onClick={()=>{players.current=[];show([]);warn("")}}>Close comparison</button>
      </div>
    </>}
    {error&&<p role="alert">{error}</p>}
  </div>
}

export function LibraryTools({filter,change,count,rows,remove,refresh}:{
  filter:Filter;change:(f:Filter)=>void;count:number;rows:Selected[];remove:(id?:string)=>void;refresh:()=>Promise<void>
}){
  const [title,setTitle]=useState("")
  const [busy,lock]=useState(false)
  const [error,warn]=useState("")
  const [created,link]=useState("")
  const bytes=rows.reduce((n,x)=>n+x.bytes,0)
  const eligible=rows.length>0&&rows.length<=caseClipLimit&&bytes<=maxBundleBytes
  async function create(){
    if(!eligible||busy||!title.trim())return
    lock(true);warn("");link("")
    try{
      const c=await api("incidents",{title:title.trim(),clip:rows[0].id,
        ...(rows.length>1?{supporting:rows.slice(1).map(x=>x.id)}:{})})
      link(c.id);setTitle("");remove()
      await refresh().catch(()=>warn("Reload the Vault to see the link."))
    }catch(e){warn(e instanceof Error?e.message:"Unable to create the case.")}
    finally{lock(false)}
  }
  return <section className={s.library} id="library">
    <h2>Recording library</h2>
    <div className={s.filters}>
      <label>Search verified clips<input type="search" value={filter.text} placeholder="Source, date or checksum" onChange={e=>change({...filter,text:e.target.value})}/></label>
      <label>Date<input type="date" value={filter.day} onChange={e=>change({...filter,day:e.target.value})}/></label>
      <label>Camera view<select aria-label="Camera view" value={filter.view} onChange={e=>change({...filter,view:e.target.value})}>
        <option value="">All views</option>{views.map(v=><option key={v}>{v}</option>)}</select></label>
      <label>Show<select value={filter.kind} onChange={e=>change({...filter,kind:e.target.value})}>
        <option value="">All recordings</option><option>Imported</option><option>Live capture</option><option>Kept</option></select></label>
    </div>
    <p>{count} matching loaded clips · Imports use the file’s modified date.</p>
    {Object.values(filter).some(Boolean)&&<button type="button" onClick={()=>change(emptyFilter)}>Clear filters</button>}
    {rows.length>0&&<div className={s.group}>
      <h3>Selected recordings</h3>
      <p>{rows.length} of {caseClipLimit} clips · {(bytes/1e6).toFixed(2)} MB of 16 MB. The first selection is the main clip.</p>
      {rows.map(c=><div className={s.chosen} key={c.id}>
        <span>{c.label} · {date(c.capture)}</span>
        <button type="button" disabled={busy} onClick={()=>remove(c.id)}>Remove</button>
      </div>)}
      {rows.length===2&&<Compare key={rows.map(x=>x.id).join("-")} rows={rows}/>}
      {!eligible&&<p role="alert">Remove a clip to fit the case size limit. The Vault keeps your recordings.</p>}
      <form onSubmit={e=>{e.preventDefault();void create()}}>
        <label>New incident title<input value={title} maxLength={300} required onChange={e=>setTitle(e.target.value)} placeholder="Parked vehicle test"/></label>
        <button type="submit" disabled={busy||!eligible||!title.trim()}>Create case with selected clips</button>
      </form>
    </div>}
    {created&&<p role="status"><a className="link" href={"/trust/app/incidents#case-"+created}>Open new case · {created.slice(-6)}</a> · Check the timeline and save a verification report.</p>}
    {error&&<p role="alert">{error}</p>}
  </section>
}

export function LibraryRow({clip,selected,toggle,refresh}:{clip:Clip;selected:boolean;toggle:()=>void;refresh:()=>Promise<void>}){
  const [busy,lock]=useState(false)
  const [error,warn]=useState("")
  async function assign(view:string){
    lock(true);warn("")
    try{await api("evidence/"+clip.id+"/view",{view});await refresh()}
    catch{warn("Could not confirm this view. Reload before trying again.")}
    finally{lock(false)}
  }
  return <div className={s.chosen}>
    <label>Label camera view<select disabled={busy} value={clip.view||"Unlabelled"} onChange={e=>void assign(e.target.value)}>
      {views.map(v=><option key={v}>{v}</option>)}</select></label>
    <button type="button" aria-pressed={selected} onClick={toggle}>{selected?"Deselect clip":"Select clip"}</button>
    {selected&&<a className="link" href="#library">Review selection</a>}
    {error&&<p role="alert">{error}</p>}
  </div>
}
