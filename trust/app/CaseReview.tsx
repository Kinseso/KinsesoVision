"use client";
import {useState,type ReactNode} from "react";
import {timestamp,type Moment} from "./ReviewPlayer";
import {api} from "./site";
import InterruptionClips from "./InterruptionClips";
import type {Candidate} from "../lib/interruption-clips";
import TimelinePicker, {type Option} from "./TimelinePicker";
import {type Source} from "../lib/case-timeline";

type Decision = {
  rev:number; time:number; reviewer:string; severity:string; status:string; changes:string[];
};
export type Incident = {
  title:string; created:number; interruption?:boolean; capture?:number; model?:string; score?:number;
  clip?:string; context?:Source[]; recording?:{capture:number; bytes:number; sha256:string};
  id:string; rev:number; status:string; severity?:string; reviewer?:string;
  notes?:string; moments?:Moment[]; history?:Decision[];
};
type Fields = {moments:Moment[]; notes:string; reviewer:string; severity:string};
type Draft = {rev:number; changes:Partial<Fields>};
const values = (x:Incident):Fields => ({
  moments:x.moments ?? [], notes:x.notes ?? "", reviewer:x.reviewer ?? "Account owner", severity:x.severity ?? "Medium",
});

export function decisionLine(event:Decision) {
  return [
    "v"+(event.rev+1), new Date(event.time).toLocaleString("en-GB"),
    event.reviewer, event.status, event.severity, event.changes.join(", "),
  ].join(" · ");
}

export default function CaseReview({item, options, player, onUpdate, onDirty, remember}:{
  remember:(clips:Candidate[])=>void;
  player:(moments:Moment[],onChange:(next:Moment[])=>void)=>ReactNode;
  options:Option[]; onDirty:(changed:boolean)=>void;
  item:Incident; onUpdate:(updated:Incident)=>void;
}) {
  const [draft, setDraft] = useState<Draft>();
  const [clip, choose] = useState("");
  const [recovering, setRecovering] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [busy, lock] = useState(false);
  const [message, say] = useState("");
  const current = values(item);
  const fields = {...current,...draft?.changes};
  const stale = draft && draft.rev !== item.rev;
  function change(changes:Partial<Fields>) {
    say("");
    onDirty(true);
    setDraft(d => ({rev:d?.rev ?? item.rev, changes:{...d?.changes,...changes}}));
  }
  async function save(status:string,attach=false,supporting?:string[],main=clip) {
    if (busy || stale) return;
    const path="incidents/"+item.id;
    lock(true);
    say("");
    try {
      const saved=supporting
        ? await api(path+"/context",{rev:item.rev,supporting})
        : attach
        ? await api(path+"/evidence",{rev:item.rev,clip:main})
        : await api(path,{rev:item.rev,...draft?.changes,status},"PATCH");
      setSelecting(false);setRecovering(false);
      choose("");
      onDirty(false);
      setDraft(undefined);
      onUpdate(saved);
      say((supporting?"Timeline saved · ":"Review saved · ")+saved.status);
    } catch (error) {
      // Reconcile a stale version or a lost acknowledgement without destroying edits.
      try {
        const latest=await api(path);
        if(latest.rev!==item.rev){
          setSelecting(false);setRecovering(false);
          onDirty(true);
          setDraft(d=>d ?? {rev:item.rev,changes:{}});
          onUpdate(latest);
          return;
        }
      } catch { /* Retain the original failure and draft. */ }
      say(error instanceof Error ? error.message : "Unable to save your review.");
    } finally { lock(false); }
  }
  return <>
    <small>Version {item.rev+1} · {current.reviewer} · {current.severity} priority</small>
    <fieldset disabled={busy} style={{minWidth:0,border:0,padding:0}}>
      {item.interruption&&<InterruptionClips key={"recovery-"+item.rev} id={item.id} rev={item.rev}
        disabled={!!draft||selecting||!!clip} remember={remember}
        onChange={pending=>{setRecovering(pending);onDirty(pending);say("")}}
        link={ids=>item.clip
          ?void save("Review",false,[...(item.context??[]).map(c=>c.id),...ids])
          :void save("Review",true,undefined,ids[0])}/>}
      {item.clip && <fieldset disabled={selecting||recovering} style={{minWidth:0,border:0,padding:0}}>
        {player(fields.moments,moments=>change({moments}))}
      </fieldset>}
      {item.clip && !recovering && <TimelinePicker key={item.rev} item={item} options={options} disabled={!!draft}
        onSelection={pending=>{setSelecting(pending);onDirty(pending);say("");}}
        save={ids=>void save("Review",false,ids)}/>}
      {selecting && <p role="status">Save the timeline or reset your selection to continue reviewing.</p>}
      <fieldset disabled={selecting||recovering} style={{minWidth:0,border:0,padding:0}}>
      {!item.clip && <div>
        {options.length ? <>
          <label>Link a verified recording
            <select value={clip} onChange={e=>choose(e.target.value)}>
              <option value="">Choose a clip</option>
              {options.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </label>
          <button type="button" disabled={!clip||!!draft} onClick={()=>void save("Review",true)}>Attach recording</button>
          <p>Save any notes first. Linking is permanent and returns the case to review. The clip still expires on its original schedule.</p>
        </> : <p>No verified clips available. <a className="link" href="/trust/app/live">Record a test scene</a></p>}
      </div>}
      <div className="row">
        <label>Reviewer label
          <input maxLength={48} value={fields.reviewer}
            onChange={e=>change({reviewer:e.target.value})}/>
        </label>
        <label>Priority
          <select value={fields.severity} onChange={e=>change({severity:e.target.value})}>
            {["Low","Medium","High"].map(value=><option key={value}>{value}</option>)}
          </select>
        </label>
      </div>
      <small>Use a test name. Labels do not grant access or send invitations.</small>
      <label>Review notes
        <textarea maxLength={1500} value={fields.notes} name={"notes-"+item.id}
          onChange={e=>change({notes:e.target.value})}/>
      </label>
      {stale && <div role="alert" className="panel">
        <strong>This case changed. Compare the saved review with your draft above.</strong>
        <p>Saved version {item.rev+1} · {item.status} · {current.reviewer} · {current.severity}</p>
        <p style={{whiteSpace:"pre-wrap"}}>{current.notes || "No saved notes"}</p>
        {current.moments.map(m=><p key={(m.clip||"main")+m.ms}>{m.clip?.slice(-6)||"Main"} · {timestamp(m.ms)} · {m.note||"Marked moment"}</p>)}
        <div className="row">
          <button type="button" onClick={()=>{setDraft(undefined);onDirty(false);}}>Use saved review</button>
          <button type="button" onClick={()=>setDraft({...draft, rev:item.rev})}>Keep my edits for review</button>
        </div>
        <small>Keeping edits leaves them unsaved. Review the notes and choose a decision again.</small>
      </div>}
      {draft && !stale && <div className="row">
        <span>Unsaved edits. Reports use the last saved version.</span>
        <button type="button" onClick={()=>{setDraft(undefined);onDirty(false);say("");}}>Discard edits</button>
      </div>}
      {!fields.reviewer.trim() && <p>Enter a reviewer label to save.</p>}
      <div className="row">
        {[[item.status,"Save notes"],["Confirmed","Confirm"],["Rejected","Reject"],["Review","Reopen"]]
          .filter(([,label])=>label!=="Reopen" || item.status!=="Review")
          .map(([status,label])=><button key={label} type="button"
            disabled={!!stale || !fields.reviewer.trim() || (!draft && status===item.status)}
            onClick={()=>void save(status)}>{label}</button>)}
      </div>
      </fieldset>
      <output aria-live="polite">{busy?"Saving review…":message}</output>
    </fieldset>
    {!!item.history?.length && <details>
      <summary>Review history · last {item.history.length} updates</summary>
      <ol>{[...item.history].reverse().map(event=>
        <li key={event.rev}>{decisionLine(event)}</li>)}</ol>
    </details>}
  </>;
}
