"use client"
import {useEffect,useState} from "react"
import type {Kind} from "../../app/lib/creative/policy"

const path="/api/v1/creative-jobs"
const modes:Record<Kind,string>={story:"Story",subtitles:"Subtitles",image:"Image",edit:"Edit image",script:"Script",caption:"Caption",hashtags:"Hashtags",advert:"Advertising copy",brief:"Creative brief",video:"Video",voice:"Voice-over"}
type Job={id:string,kind:Kind,state:string,pence:number,mime:string}
type Summary={enabled:boolean,rates:Partial<Record<Kind,number>>,jobs:Job[],imagesUsed:number,imageLimit:number,videoCredits:number}
const asset=(id:string)=>path+"?id="+encodeURIComponent(id)
export default function CreativeJobs({prompt,draft}:{prompt:string,draft:(text:string)=>void}){
 const [summary,set]=useState<Summary>()
 const [mode,choose]=useState<Kind>("image")
 const [image,attach]=useState<string>()
 const [note,say]=useState("")
 const [busy,lock]=useState(false)
 const [approved,consent]=useState<{prompt:string,mode:Kind,image?:string}>()
 const rights=approved?.prompt===prompt&&approved.mode===mode&&approved.image===image
 const [preview,select]=useState<{id:string,text:string}>()
 async function refresh(){
  const r=await fetch(path,{cache:"no-store"})
  if(!r.ok)throw Error()
  set(await r.json())
 }
 const pending=summary?.jobs.some(j=>j.state==="running")
 useEffect(()=>{
  const update=()=>refresh().catch(()=>{set(undefined);say("Creative service unavailable.")})
  void update()
  if(pending){const timer=setInterval(update,8000);return ()=>clearInterval(timer)}
 },[pending])
 const price=summary?.rates[mode]
 async function submit(){
  if(!rights||!price||!summary?.enabled||!confirm("Send this material to OpenAI for private generation and moderation?"))return
  lock(true)
  try{
   const response=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({kind:mode,prompt,image,consent:true,rights,requestId:crypto.randomUUID()})})
   const data=await response.json()
   if(!response.ok){say(data.error);return}
   consent(undefined);say("Job submitted. Review the result before use.");await refresh()
  }catch{say("Submission uncertain. Refresh your jobs before retrying.")}
  finally{lock(false)}
 }
 return <section>
  <h4>Private AI workspace</h4>
  {summary&&<p>Image credits used this month {summary.imagesUsed} / {summary.imageLimit} · Purchased video credits {summary.videoCredits}</p>}
  <label>Output<select value={mode} onChange={e=>{choose(e.target.value as Kind);attach(undefined)}}>
    {Object.entries(modes).map(([k,label])=><option value={k} key={k}>{label}</option>)}
  </select></label>
  {(mode==="edit"||mode==="video")&&<label>Source photo · PNG or JPEG up to 1.9 MB<input type="file" accept="image/png,image/jpeg" disabled={!summary?.enabled} onChange={e=>{
   attach(undefined)
   const f=e.target.files?.[0]
   if(!f)return
   if(f.size>1900000){say("Photo exceeds 1.9 MB.");return}
   const reader=new FileReader()
   reader.onload=()=>attach(String(reader.result));reader.readAsDataURL(f)
  }}/></label>}
  {summary?.enabled&&price?<><p>Maximum budget reservation £{(price/100).toFixed(2)}. Uses the headline and caption above. Interrupted jobs retain the reservation.</p>
  <label><input type="checkbox" checked={rights} onChange={e=>consent(e.target.checked?{prompt,mode,image}:undefined)}/> I own this material and have permission for every person’s likeness and voice.</label>
  <button type="button" disabled={busy||!rights||!prompt.trim()||(mode==="edit"&&!image)||(mode==="video"&&!summary.videoCredits)} onClick={submit}>Generate private draft</button></>:<p>Generation is off for this format. You can still prepare a brief.</p>}
  <output>{note}</output>
  {summary?.jobs.map(j=><article key={j.id}>
   <p>AI-generated {modes[j.kind]} · {j.state} · £{(j.pence/100).toFixed(2)} reserved</p>
   {j.state==="ready"&&<>
    {/* Same-origin private assets require the active session cookie. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {j.mime==="image/png"?<img alt="AI-generated preview" style={{maxWidth:"100%"}} src={asset(j.id)}/>:
     j.mime==="audio/mpeg"?<audio controls src={asset(j.id)}/>:j.mime==="video/mp4"?<video controls style={{maxWidth:"100%"}} src={asset(j.id)}/>:
     <button type="button" onClick={async()=>{const r=await fetch(asset(j.id));if(r.ok)select({id:j.id,text:await r.text()})}}>Review text</button>}
    {preview?.id===j.id&&<><p style={{whiteSpace:"pre-wrap"}}>{preview.text}</p>
     <button type="button" disabled={preview.text.length>1780} onClick={()=>{if(confirm("Approve this AI-generated draft for the post editor? Publishing requires another action."))draft("AI-generated · "+preview.text)}}>Approve for New post</button></>}
    <a href={asset(j.id)} download={"AI-generated-"+j.id}>Download</a>
   </>}
   <button type="button" onClick={async()=>{
    if(!confirm("Remove this private result? Usage remains recorded."))return
    const res=await fetch(asset(j.id),{method:"DELETE"})
    if(res.ok){select(undefined);await refresh()}else say("Could not remove result.")
   }}>Remove</button>
  </article>)}
 </section>
}
