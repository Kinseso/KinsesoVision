"use client";
import {useState} from "react";
import {caseClipLimit, type CaseSources} from "../lib/case-timeline";
import {maxBundleBytes} from "../lib/recovery";
import styles from "./CaseBoard.module.css";

export type Option = {id:string;label:string;capture:number;bytes:number;device:string};
const size=(bytes:number)=>(bytes/1e6).toFixed(2)+" MB";

export default function TimelinePicker({item,options,disabled,save,onSelection}:{
  item:CaseSources; options:Option[]; disabled:boolean; save:(ids:string[])=>void; onSelection:(changed:boolean)=>void;
}) {
  const original=(item.context??[]).map(c=>c.id);
  const [ids,set]=useState(original);
  const differs=(next:string[])=>original.length!==next.length || next.some(id=>!original.includes(id));
  function setIds(next:string[]) {
    set(next);
    onSelection(differs(next));
  }
  const [query,search]=useState("");
  const primary=options.find(c=>c.id===item.clip);
  const anchor=item.recording?.capture??primary?.capture;
  const rows=options.filter(c=>c.id!==item.clip);
  for(const previous of item.context??[]){
    if(!rows.some(c=>c.id===previous.id)) rows.push({...previous,device:"",
      label:"Outside recent Vault list · "+new Date(previous.capture).toLocaleString("en-GB")+" · "+previous.id.slice(-6)});
  }
  const chosen=rows.filter(c=>ids.includes(c.id));
  const bytes=chosen.reduce((sum,c)=>sum+c.bytes,item.recording?.bytes??primary?.bytes??0);
  const changed=differs(ids);
  const invalid=ids.length>=caseClipLimit || bytes>maxBundleBytes;
  const shown=rows.filter(c=>ids.includes(c.id) || (c.label+" "+c.id).toLowerCase().includes(query.toLowerCase().trim()));
  shown.sort((a,b)=>Number(b.device===primary?.device)-Number(a.device===primary?.device) ||
    (anchor?Math.abs(a.capture-anchor)-Math.abs(b.capture-anchor):b.capture-a.capture));
  function nearby() {
    if(!primary)return;
    const same=rows.filter(c=>c.device===primary.device);
    const previous=same.filter(c=>c.capture<primary.capture).sort((a,b)=>b.capture-a.capture)[0];
    const next=same.filter(c=>c.capture>primary.capture).sort((a,b)=>a.capture-b.capture)[0];
    setIds([...new Set([...ids,...[previous,next].filter(Boolean).map(c=>c.id)])]);
    search("");
  }
  return <details className={styles.picker}>
    <summary>Add or manage supporting clips</summary>
    <p>The main clip stays linked. Changing the timeline reopens review. Removing a link leaves the recording in the Vault until it expires.</p>
    {primary && rows.some(c=>c.device===primary.device && c.capture!==primary.capture) &&
      <button type="button" className={styles.secondary} disabled={disabled} onClick={nearby}>Select previous and next from this camera</button>}
    <label>Find a supporting clip<input type="search" placeholder="Camera, time or clip ID" value={query} onChange={e=>search(e.target.value)}/></label>
    <div className={styles.choices}>
      {shown.map(c=>{
        const fixed=!!item.moments?.some(m=>m.clip===c.id);
        return <label key={c.id}>
          <input type="checkbox" checked={ids.includes(c.id)} disabled={fixed||disabled}
            onChange={e=>setIds(e.target.checked?[...ids,c.id]:ids.filter(id=>id!==c.id))}/>
          <span>{c.label}<small>{anchor?c.capture<anchor?"Before":c.capture>anchor?"After":"Same time":"Supporting"} · {size(c.bytes)}
          {fixed && " · Remove and save its marked moments before unlinking."}</small></span>
        </label>;
      })}
      {!shown.length && <p>No matching clips in the recent Vault list.</p>}
    </div>
    <p role="status">{ids.length+1} of {caseClipLimit} clips · {size(bytes)} of 16 MB including the main clip</p>
    {invalid && <p role="alert">Remove a selection to fit the timeline limits.</p>}
    {disabled && <p>Save or discard your review edits before changing clips.</p>}
    <div className="row">
      <button type="button" disabled={disabled||invalid||!changed} onClick={()=>save(ids)}>Save timeline</button>
      <button type="button" className={styles.secondary} disabled={!changed} onClick={()=>setIds(original)}>Reset selection</button>
    </div>
  </details>;
}
