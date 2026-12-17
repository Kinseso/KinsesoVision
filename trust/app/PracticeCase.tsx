"use client";
import {useEffect,useState} from "react";
import {ArrowRight, Download, FileCheck2} from "lucide-react";
import {caseArchive,fingerprint} from "../lib/check-copy";
import {demoClips} from "../lib/demo-clips";
import ReviewPlayer,{type Moment} from "./ReviewPlayer";
import styles from "./PracticeCase.module.css";

const source=demoClips[0];
// Use the same staged original and sample capture time as training-case.zip.
const recording={bytes:source.size,sha256:source.sha256,capture:1797480605917};
const clip={...recording,id:"training-cabin",status:"Verified"};

export default function PracticeCase({onOpen}:{onOpen:()=>void}){
  const [open,setOpen]=useState(false);
  const [notes,write]=useState("");
  const [moments,mark]=useState<Moment[]>([]);
  const [status,decide]=useState("Review");
  const [severity,assign]=useState("Medium");
  const [busy,lock]=useState(false);
  const [error,warn]=useState("");
  const [hash,setHash]=useState("");
  const [playError,unavailable]=useState(false);
  const [session,reset]=useState(0);
  useEffect(()=>{
    function jump(){
      if(location.hash==="#practice"){
        setOpen(true);
        document.getElementById("practice")?.scrollIntoView({block:"start"});
      }
    }
    jump();
    window.addEventListener("hashchange",jump);
    return ()=>window.removeEventListener("hashchange",jump);
  },[]);
  function edited(){
    setHash("");
    warn("");
  }
  function clear(){
    edited();write("");mark([]);decide("Review");assign("Medium");unavailable(false);
    reset(n=>n+1);
  }
  async function save(){
    if(busy)return;
    lock(true);edited();
    try{
      const res=await fetch(source.url,{credentials:"same-origin",redirect:"error"});
      if(!res.ok)throw Error();
      const video=await res.blob();
      const item={
        id:"practice-"+crypto.randomUUID(),rev:0,title:"Practice · Parked car at dusk",
        simulation:true,scope:"Fictional training case created on this device",clip:clip.id,recording,
        created:Date.now(),status,severity,moments,notes:notes.trim()
      };
      const zip=await caseArchive(item,clip,video);
      const digest=await fingerprint(zip);
      const a=document.createElement("a");
      a.href=URL.createObjectURL(zip);
      a.download="kinseso-"+item.id+".zip";
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),60000);
      setHash(digest);
    }catch{
      warn("Could not load and verify the original training clip. Check your connection and try again. Your notes are still here.");
    }finally{lock(false);}
  }
  return <section className={styles.practice} id="practice" aria-labelledby="practice-title">
    <div className={styles.header}>
      <div>
        <small>HANDS-ON DEMO · NO SIGN-IN</small>
        <h2 id="practice-title">Review the break-in yourself</h2>
        <p>Mark the moment the glass breaks, add your observations and download the case with the original clip.</p>
        <a className={styles.timeline} href="/recording-check#timeline">Play a three-clip case timeline <ArrowRight size={17} aria-hidden/></a>
      </div>
      {!open && <button type="button" onClick={()=>{
        onOpen();setOpen(true);
        if(location.hash!=="#practice") location.hash="practice";
        else document.getElementById("practice")?.scrollIntoView({block:"start"});
      }}>Start a practice case <ArrowRight size={18} aria-hidden/></button>}
    </div>
    {open && <>
      <fieldset disabled={busy} className={styles.editor}>
        <div>
          <ReviewPlayer key={session} training src="/trustcloud/cabin.mp4" moments={moments}
            onChange={m=>{edited();mark(m);}} onError={()=>unavailable(true)}/>
          {playError && <p role="alert">The preview is unavailable. Check your connection and reload to try again.</p>}
        </div>
        <div>
          <div className={styles.choices}>
            <label>Decision<select value={status} onChange={e=>{edited();decide(e.target.value);}}>
              <option value="Review">Needs review</option><option>Confirmed</option><option>Rejected</option>
            </select></label>
            <label>Priority<select value={severity} onChange={e=>{edited();assign(e.target.value);}}>
              <option>Low</option><option>Medium</option><option>High</option>
            </select></label>
          </div>
          <label>Practice notes<textarea placeholder="Describe what you saw in the clip." autoComplete="off"
            maxLength={1500} value={notes} onChange={e=>{edited();write(e.target.value);}}/></label>
          <p>Use fictional details. Your edits stay in this tab until you reload or clear them. The ZIP is unencrypted.</p>
          <div className={styles.actions}>
            <button type="button" onClick={save}><Download size={16} aria-hidden/>{busy?"Verifying…":"Download practice ZIP"}</button>
            <button type="button" className={styles.clear} onClick={clear}>Clear practice</button>
          </div>
        </div>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {hash && <div role="status" className={styles.result}>
        <b><FileCheck2 size={21} aria-hidden/> Practice ZIP prepared</b>
        <p>Save this SHA-256 fingerprint separately. Paste it in the checker and select the ZIP you just downloaded.</p>
        <code>{hash}</code>
        <a href="/recording-check" target="_blank" rel="noreferrer">Check my practice ZIP ↗</a>
      </div>}
    </>}
  </section>;
}
