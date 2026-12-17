"use client"
import {useState} from "react"
import {Clock3,FileVideo2,Play,Search,Square} from "lucide-react"
import {api} from "./site"
import {fitsCase,type ClipSearch,type Candidate} from "../lib/interruption-clips"
import {caseClipLimit} from "../lib/case-timeline"
import {maxBundleBytes} from "../lib/recovery"
import styles from "./InterruptionClips.module.css"

const at=(t:number)=>new Date(t).toLocaleString("en-GB",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",second:"2-digit"})
const mb=(size:number)=>(size/1e6).toFixed(2)+" MB"

export default function InterruptionClips({id,rev,disabled,remember,onChange,link}:{
  id:string;rev:number;disabled:boolean;remember:(items:Candidate[])=>void
  onChange:(pending:boolean)=>void;link:(ids:string[])=>void
}){
  const [result,show]=useState<ClipSearch>()
  const [ids,select]=useState<string[]>([])
  const [preview,play]=useState<{id:string;url:string}>()
  const [busy,wait]=useState(false)
  const [error,warn]=useState("")
  const selected=result?.clips.filter(x=>ids.includes(x.id))??[]
  function change(keys:string[]){
    select(keys)
    onChange(keys.length>0)
  }
  async function find(){
    if(busy||ids.length||disabled)return
    wait(true);warn("");play(undefined);show(undefined)
    try{
      const r:ClipSearch=await api("incidents/"+id+"/recovery")
      if(r.caseId!==id||r.rev!==rev)throw Error("This case has changed. Reload it before searching.")
      remember(r.clips)
      show(r)
    }catch(e){warn(e instanceof Error?e.message:"Unable to search. Try again.")}
    finally{wait(false)}
  }
  async function open(clip:string){
    if(busy)return
    warn("");play(undefined)
    if(preview?.id===clip)return
    wait(true)
    try{
      const grant=await api("evidence/"+clip+"/playback",{})
      play({id:clip,url:grant.url})
    }catch{warn("Could not open this recording. Check access and expiry in the Vault.")}
    finally{wait(false)}
  }
  return <div className={styles.panel} role="group" aria-label="Recordings around signal loss">
    <h3><FileVideo2 size={20} aria-hidden/>Recordings around signal loss</h3>
    <p>Look for clips from this camera that finished uploading after its last signal. Searching leaves your case unchanged.</p>
    <button type="button" onClick={()=>void find()} disabled={busy||disabled||!!ids.length}>
      <Search size={17} aria-hidden/>{busy&&!result?"Searching…":result?"Search again":"Find related clips"}
    </button>
    {disabled&&<p>Save or reset your other edits before choosing clips.</p>}
    {error&&<p role="alert">{error}</p>}
    {result&&<>
      <div className={styles.window}>
        <div><small>Last signal</small><b>{at(result.lastSeen)}</b></div>
        <div><small>{result.endReason==="return"?"Signal returned":result.endReason==="alert"?"Alert detected":"Checked up to"}</small><b>{at(result.end)}</b></div>
      </div>
      {result.endReason!=="return"&&<p>No return time was recorded. Check the Vault for later footage.</p>}
      <p role="status">{result.clips.length?
        (result.more?"Showing the first 40 matches":result.clips.length+" matching "+(result.clips.length===1?"clip":"clips")):
        "No new clips found. If the camera has pending uploads, reconnect it and search again."}</p>
      {result.clips.length>0&&<>
        <small>Camera clocks can differ. Results include clips starting up to four seconds before the last signal. Preview footage before linking it.</small>
        <div className={styles.list}>
          {result.clips.map(c=>{
            const chosen=ids.includes(c.id)
            const playing=preview?.id===c.id
            const next=result.linked?[...selected,c]:[c]
            return <div key={c.id} className={chosen?styles.chosen:styles.option}>
              <div className={styles.line}>
                <label>
                  <input type={result.linked?"checkbox":"radio"} name={"recovered-"+id} checked={chosen}
                    disabled={busy||disabled||(!chosen&&!fitsCase(result,next))}
                    onChange={()=>change(chosen?ids.filter(x=>x!==c.id):result.linked?[...ids,c.id]:[c.id])}/>
                  <span><b>Recorded {at(c.capture)}</b><small>Verified {at(c.verified)}</small>
                    <small>{mb(c.bytes)} · Clip {c.id.slice(-6)}</small></span>
                </label>
                <button type="button" aria-label={(playing?"Close preview ":"Preview clip ")+c.id.slice(-6)}
                  disabled={busy} onClick={()=>void open(c.id)}>
                  {playing?<Square size={14} aria-hidden/>:<Play size={15} aria-hidden/>}{playing?"Close":"Preview"}
                </button>
              </div>
              {playing&&<video key={preview.url} src={preview.url} controls playsInline preload="metadata"
                aria-label="Candidate recording" onError={()=>{play(undefined);warn("Playback failed. Try a fresh preview or check the original in the Vault.")}}/>}
            </div>
          })}
        </div>
        {result.mainUnavailable?<p>The main clip is unavailable. Open another recording in the Vault to start a separate case.</p>:<>
          <div className={styles.capacity} role="status">
            <Clock3 size={16} aria-hidden/>{result.linked+ids.length} of {caseClipLimit} clips · {mb(result.used+selected.reduce((s,c)=>s+c.bytes,0))} of {maxBundleBytes/1e6} MB
          </div>
          <small>{result.linked?"Adding clips keeps your existing timeline and reopens review.":"Choose one main recording. This link is permanent. You can add supporting clips afterwards."} Expiry dates stay the same.</small>
          {result.linked>=caseClipLimit&&<p>The timeline is full. Manage supporting clips below to make space.</p>}
          <div className={styles.actions}>
            <button type="button" disabled={busy||disabled||!ids.length||!fitsCase(result,selected)} onClick={()=>link(ids)}>
              {result.linked?"Add to timeline":"Link as main recording"}
            </button>
            {!!ids.length&&<button type="button" disabled={busy} onClick={()=>change([])}>Clear selection</button>}
          </div>
        </>}
      </>}
      <a className="link" href="/trust/app/evidence">Open Evidence Vault →</a>
    </>}
  </div>
}
