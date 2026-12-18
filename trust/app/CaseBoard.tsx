"use client";
import {useEffect, useRef, useState} from "react";
import {Archive, ChevronRight, FilePlus2, Video} from "lucide-react";
import {api} from "./site";
import ReviewPlayer, {type Moment,timestamp} from "./ReviewPlayer";
import CaseReview, {type Incident, decisionLine} from "./CaseReview";
import {caseArchive, fingerprint, timelineArchive} from "../lib/check-copy";
import CaseRetention from "./CaseRetention";
import ProtectCopy from "./ProtectCopy";
import {protectCopy} from "../lib/protected-copy";
import {sources,transitionLabel} from "../lib/case-timeline";
import styles from "./CaseBoard.module.css";

type Clip = {ext?:string;id:string; device:string; capture:number; until:number; sha256:string; bytes:number};
type Label = (clip:Clip)=>string;
const time = (value:number) => new Date(value).toLocaleString("en-GB");
const describe = (clip:Clip, name:Label) => name(clip)+" · "+time(clip.capture)+" · "+clip.id.slice(-6);
const message = (e:unknown) => e instanceof Error ? e.message : "Please try again.";
const validId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const casePath = "/trust/app/incidents";
const fileName = (x:Incident) => "kinseso-case-"+x.id+"-v"+(x.rev+1);

function download(data:Blob, filename:string) {
  const a=document.createElement("a");
  a.href=URL.createObjectURL(data);
  a.download=filename;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}

function printReport(item:Incident, clip?:Clip) {
  const w=window.open("","_blank");
  if (!w) return false;
  w.opener=null;
  w.document.title="Kinseso incident report";
  const lines=[
    "Kinseso TrustCloud · Incident report",item.title,"Case "+item.id+" · Version "+(item.rev+1),
    "Created "+new Date(item.created).toISOString(),item.status+" · "+(item.severity||"Medium")+" priority",
    "Reviewer label · "+(item.reviewer||"Account owner"),item.notes||"No saved notes",
    ...(item.context?.length ? sources(item).flatMap((row,i)=>[
      (i+1)+". "+(row.id===item.clip?"Main":"Supporting")+" clip · "+row.id,
      (row.view?row.view+" · ":"")+(row.ext?"Imported · File modified ":"Captured ")+new Date(row.capture).toISOString()+" · SHA-256 "+row.sha256,
      ...(item.moments||[]).filter(m=>(m.clip??item.clip)===row.id)
        .map(m=>timestamp(m.ms)+" · "+(m.note||"Marked moment"))
    ]) : ["Clip "+(item.clip||"None"),...(item.recording && "ext" in item.recording?["Imported · File modified "+new Date(item.recording.capture).toISOString()]:[]),"SHA-256 "+(item.recording?.sha256||clip?.sha256||"Unavailable"),
      ...(item.moments||[]).map(m=>timestamp(m.ms)+" · "+(m.note||"Marked moment"))]),
    ...(item.history||[]).map(decisionLine),"Generated "+new Date().toISOString()
  ];
  for (const line of lines) {
    const el=w.document.createElement("p");
    el.style.overflowWrap="anywhere";
    el.style.whiteSpace="pre-wrap";
    el.textContent=line;
    w.document.body.appendChild(el);
  }
  w.print();
  return true;
}

function CaseFiles({item,clip}:{item:Incident;clip?:Clip}) {
  const [busy,lock]=useState(false);
  const [error,warn]=useState("");
  const [hash,setHash]=useState("");
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);
  async function exportZip(passphrase?:string){
    if (busy) return false;
    lock(true); warn(""); setHash("");
    try {
      const current=await api("incidents/"+item.id);
      if(current.rev!==item.rev || current.clip!==item.clip)
        throw Error("This case changed. Reload the saved version before exporting.");
      async function original(id:string){
        const base="evidence/"+id;
        const response=await fetch((await api(base+"/playback",{})).url,{cache:"no-store"});
        if(!response.ok) throw Error("Cannot verify this recording. Keep your original and try again.");
        return response.blob();
      }
      let zip:Blob;
      if(current.context?.length){
        const videos=new Map<string,Blob>();
        for(const [i,row] of sources(current).entries()){
          try{videos.set(row.id,await original(row.id));}
          catch{throw Error("Clip "+(i+1)+" could not be retrieved. No partial ZIP was created. Check the Vault or your connection.");}
        }
        zip=await timelineArchive(current,videos);
      }else{
        zip=await caseArchive(current,await api("evidence/"+current.clip),await original(current.clip));
      }
      const digest=await fingerprint(zip);
      const file=passphrase?await protectCopy(zip,passphrase):zip;
      if((await api("incidents/"+item.id)).rev!==current.rev)
        throw Error("This case changed during the download. Refresh before exporting.");
      if(!mounted.current)return false;
      download(file,passphrase?"TrustCloud-case.ktc":fileName(item)+".zip");
      setHash(digest);
      return true;
    } catch(e) {warn(message(e));return false;}
    finally {lock(false);}
  }
  return <div className={styles.exports}>
    <h3>Saved files · v{item.rev+1}</h3>
    {item.clip && <ProtectCopy busy={busy} save={exportZip}/>}
    <p>The ZIP, PDF and case data below are unencrypted. Keep them in private storage.</p>
    <div className="row">
      {item.clip && <button disabled={busy} type="button" onClick={()=>void exportZip()}>
        <Archive size={17} aria-hidden/>{busy?"Checking recordings…":item.context?.length?"Download case and all clips":"Download case and recording"}
      </button>}
      <button type="button" className={styles.secondary} onClick={()=>{
        if(!printReport(item,clip)) warn("Allow pop-ups for this site to print the report.");
      }}>Print or save PDF</button>
      <button type="button" className={styles.secondary}
        onClick={()=>download(new Blob([JSON.stringify(item,null,2)],{type:"application/json"}),fileName(item)+".json")}>
        Export case
      </button>
    </div>
    {error && <p role="alert">{error}</p>}
    {hash && <div role="status">
      <p>Save this ZIP fingerprint separately to check the recording and saved review.</p>
      <code>{hash}</code>
      <a className="link" href="/recording-check" target="_blank" rel="noreferrer">Open a ZIP or encrypted file on this device ↗</a>
    </div>}
  </div>;
}

function Recording({item,clips,name,moments,onChange}:{
  item:Incident;clips:Clip[];name:Label;moments:Moment[];onChange:(next:Moment[])=>void;
}){
  const main=item.clip!;
  const [active,select]=useState(main);
  const [src,play]=useState("");
  const [error,warn]=useState("");
  const [busy,lock]=useState(false);
  const [continuous,follow]=useState(false);
  const [lengths,measure]=useState<Record<string,number>>({});
  const [notice,announce]=useState("");
  const rows=sources(item);
  const index=rows.findIndex(c=>c.id===active);
  const clip=clips.find(c=>c.id===active);
  const stamp=rows[index]??clip;
  const selected=moments.filter(m=>(m.clip??main)===active);
  function revise(next:Moment[]){
    const others=moments.filter(m=>(m.clip??main)!==active);
    onChange([...others,...next.map(({ms,note})=>active===main?{ms,note}:{ms,note,clip:active})]);
  }
  async function open(id:string,inOrder=false) {
    if(busy)return;
    lock(true);warn("");play("");select(id);follow(inOrder);announce("");
    try {play((await api("evidence/"+id+"/playback",{})).url);}
    catch(e) {follow(false);warn(message(e)+" Check the Vault for availability.");}
    finally {lock(false);}
  }
  function advance(){
    if(!continuous)return;
    if(index>=0 && index<rows.length-1)void open(rows[index+1].id,true);
    else {follow(false);announce("Timeline finished.");}
  }
  return <div className={styles.recording}>
    {rows.length>1 && <>
      <h3>Case timeline · {rows.length} clips</h3>
      <p>Playback skips gaps. Camera clocks can differ. We estimate gaps only between live captures. Imported files use their modification dates.</p>
      <div className={styles.sequence} role="group" aria-label="Case timeline">
        {rows.map((row,i)=>{
          const entry=clips.find(c=>c.id===row.id);
          const marked=moments.filter(m=>(m.clip??main)===row.id).length;
          const previous=rows[i-1];
          return <button key={row.id} type="button" disabled={busy} aria-pressed={active===row.id}
            onClick={()=>void open(row.id)}>
            {i+1}. {row.id===main?"Main clip":"Supporting clip"} · {entry?name(entry):row.id.slice(-6)}
            <small>{row.view&&row.view+" · "}{row.ext?"File modified · ":""}{time(row.capture)}{marked>0 && " · "+marked+" marked"}</small>
            {previous && !row.ext && !previous.ext && <small>{transitionLabel(previous.capture,row.capture,lengths[previous.id])}</small>}
          </button>;
        })}
      </div>
      <button type="button" onClick={()=>void open(rows[0].id,true)} disabled={busy}>Play in order</button>
      <p role="status">{notice || "Clip "+(index+1)+" of "+rows.length+(continuous?" · Playing in order":"")}</p>
    </>}
    <b>{clip ? name(clip) : "Linked recording"}</b>
    {clip && <p>{clip.ext?"File modified":"Captured"} {time(clip.capture)} · Available until {time(clip.until)}</p>}
    {!clip && <p>This recording is outside the recent list or no longer available. Saved notes remain accessible.</p>}
    <ReviewPlayer key={src||active} src={src} avi={stamp?.ext==="avi"} moments={selected} total={moments.length} onChange={revise}
      onLength={seconds=>measure(old=>old[active]===seconds?old:{...old,[active]:seconds})}
      onEnded={advance} onError={()=>{play("");follow(false);warn("Playback stopped. Request a fresh link or check the original in the Vault.");}}/>
    <button type="button" disabled={busy} onClick={src?()=>{play("");follow(false);announce("");}:()=>void open(active)}>
      <Video size={18} aria-hidden/>{src?"Close player":busy?"Opening…":"Review clip"}
    </button>
    {error && <p role="alert">{error}</p>}
    <details><summary>Recording details</summary>Clip {active}
      <code>SHA-256 {stamp?.sha256 || "Unavailable"}</code>
    </details>
  </div>;
}

export default function CaseBoard({initial, clips, name}:{initial:Incident[];clips:Clip[];name:Label}){
  const [items,setItems]=useState(initial);
  const [list,setList]=useState(clips);
  const [selected,select]=useState("");
  const [attach,choose]=useState("");
  const [query,search]=useState("");
  const [status,filter]=useState("All");
  const [error,warn]=useState("");
  const [busy,lock]=useState(false);
  const [dirty,mark]=useState(false);
  const form=useRef<HTMLFormElement>(null);
  const panel=useRef<HTMLElement>(null);
  const item=items.find(x=>x.id===selected);
  const clip=list.find(x=>x.id===item?.clip);
  const results=items.filter(x=>(status==="All"||x.status===status) &&
    [x.title,x.id,x.clip,...(x.context||[]).map(c=>c.id),x.notes,...(x.moments||[]).map(m=>m.note),x.reviewer||"Account owner",x.severity||"Medium"].join(" ")
      .toLowerCase().includes(query.toLowerCase().trim()));
  function focusPanel(){
    requestAnimationFrame(()=>{
      panel.current?.focus({preventScroll:true});
      panel.current?.scrollIntoView({block:"start"});
    });
  }
  useEffect(()=>{
    let active=true;
    const id=location.hash.startsWith("#case-")?location.hash.slice(6):"";
    const source=new URLSearchParams(location.search).get("clip");
    async function start(){
      if(source) {
        if(!validId.test(source)) throw Error("Invalid clip reference. Choose a verified clip in the Vault.");
        if(!clips.some(c=>c.id===source)) {
          const extra=await api("evidence/"+source);
          if(active) setList([extra,...clips]);
        }
        if(active) {choose(source);form.current?.querySelector("input")?.focus();}
      } else if(id) {
        if(!validId.test(id)) throw Error("Invalid case reference.");
        if(!initial.some(x=>x.id===id)) {
          const extra=await api("incidents/"+id);
          if(active) setItems([extra,...initial]);
        }
        if(active){select(id);focusPanel();}
      } else if(initial.length) select(initial[0].id);
    }
    start().catch(e=>{if(active) warn(message(e));});
    return ()=>{active=false;};
  },[initial,clips]);
  useEffect(()=>{
    if(!dirty)return;
    function prevent(e:BeforeUnloadEvent){e.preventDefault();e.returnValue=true;}
    window.addEventListener("beforeunload",prevent);
    return ()=>window.removeEventListener("beforeunload",prevent);
  },[dirty]);
  function changeAllowed(){
    return !dirty || window.confirm("Discard unsaved review edits and switch cases?");
  }
  function show(id:string){
    if(selected!==id)mark(false);
    select(id);
    window.history.replaceState(window.history.state,"",casePath+"#case-"+id);
    focusPanel();
  }
  async function create(){
    if(busy||!form.current||!changeAllowed())return;
    const title=String(new FormData(form.current).get("title")||"").trim();
    if(!title){warn("Enter an incident title.");return;}
    warn("");lock(true);
    try{
      const saved=await api("incidents",{title,...(attach?{clip:attach}:{})});
      setItems(old=>[saved,...old]);
      choose(""); form.current.reset(); search(""); filter("All");
      show(saved.id);
    }catch(e){warn(message(e));}
    finally{lock(false);}
  }
  function update(updated:Incident){
    setItems(old=>old.map(x=>x.id===updated.id && x.rev<=updated.rev?updated:x));
  }
  return <div className={styles.board}>
    <div className={styles.links}>
      <a href="/trust/app/evidence">Evidence Vault</a><a href="/report">Search reports</a>
      <a href="/ai">Motion review</a><a href="/trust/demo#practice">Try a sample case</a>
    </div>
    <form ref={form} className={styles.create} onSubmit={e=>{e.preventDefault();void create();}}>
      <label>Incident title<input required name="title" disabled={busy} placeholder="e.g. Parked car at dusk" maxLength={300}/></label>
      <label>Attach evidence<select name="clip" disabled={busy} value={attach} onChange={e=>choose(e.target.value)}>
        <option value="">No clip</option>
        {list.map(c=><option key={c.id} value={c.id}>{describe(c,name)}</option>)}
      </select></label>
      <button type="submit" disabled={busy}><FilePlus2 size={17} aria-hidden/>{busy?"Creating…":"Create incident"}</button>
    </form>
    {error && <p role="alert">{error}</p>}
    <div className={styles.layout}>
      <div className={styles.inbox}>
        <h2>Cases to review</h2>
        <small>{items.filter(x=>x.status==="Review").length} open · {items.length} recent cases</small>
        <input aria-label="Find an incident" type="search" value={query} onChange={e=>search(e.target.value)} placeholder="Search title, notes or ID"/>
        <select aria-label="Filter cases by status" value={status} onChange={e=>filter(e.target.value)}>
          {["All","Review","Confirmed","Rejected"].map(s=><option key={s} value={s}>{s==="All"?"All decisions":s}</option>)}
        </select>
        <div className={styles.list}>
          {results.map(x=><button key={x.id} type="button" disabled={busy} aria-pressed={selected===x.id}
            onClick={()=>{if(x.id===selected||changeAllowed())show(x.id);}}>
            <span><small>{x.status} · {x.severity||"Medium"} priority</small><b>{x.title}</b>
              <small>{time(x.capture||x.created)}</small></span><ChevronRight aria-hidden size={16}/>
          </button>)}
        </div>
        {!results.length && <p>{items.length?"No matches. Try a different filter.":"Create a case to start your review."}</p>}
      </div>
      {item?<section key={item.id} className={styles.case} ref={panel} tabIndex={-1} id={"case-"+item.id}>
        <div className={styles.badge}>{item.status}</div>
        <h2>{item.title}</h2><small>Case {item.id}</small>
        {item.model && <p>{item.model} · {Math.round((item.score||0)*100)}% of sampled pixels changed. Review the original before making a decision.</p>}
        <CaseReview item={item} onUpdate={update} onDirty={mark}
          remember={rows=>setList(old=>[...rows,...old.filter(c=>!rows.some(x=>x.id===c.id))])}
          player={(moments,onChange)=><Recording key={[item.clip,...(item.context??[]).map(c=>c.id)].join(":")} item={item} clips={list} name={name} moments={moments} onChange={onChange}/>}
          options={list.map(c=>({id:c.id,label:describe(c,name),bytes:c.bytes,capture:c.capture,device:c.device}))}/>
        {item.clip&&<CaseRetention key={"retention-"+item.rev} item={item} clips={list} dirty={dirty} onChecked={rows=>{
          setList(old=>old.map(c=>{
            const result=rows.find(row=>row.id===c.id)
            return result?.until?{...c,until:result.until}:c
          }))
        }}/>}
        <CaseFiles key={"files-"+item.rev} item={item} clip={clip}/>
      </section>:<div className={styles.case}>
        <h2>Review a recording</h2><p>Select a case or create one above. Use fictional details and test recordings only.</p>
        <a className="link" href="/trust/app/live">Record a test scene →</a>
      </div>}
    </div>
  </div>;
}
