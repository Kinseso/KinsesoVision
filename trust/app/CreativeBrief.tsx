"use client"
import CreativeJobs from "./CreativeJobs"
import {useEffect,useState} from "react"

const endpoint="/api/v1/creative"
type Brief={idea:string,caption:string,format:string}

export default function CreativeBrief({idea,edit,draft}:{idea:string,edit:(s:string)=>void,draft:(s:string)=>void}){
 const [saved,setSaved]=useState<Brief|null>(null)
 const [caption,setCaption]=useState("")
 const [format,setFormat]=useState("Image")
 const [canSave,allow]=useState<boolean>()
 const [busy,lock]=useState(false)
 const [note,say]=useState("")
 useEffect(()=>{
  const controller=new AbortController()
  fetch(endpoint,{cache:"no-store",signal:controller.signal}).then(async response=>{
   if(!response.ok)return
   const {data}=await response.json()
   if(!controller.signal.aborted){allow(data.canSave);setSaved(data.draft)}
  }).catch(()=>{})
  return ()=>controller.abort()
 },[])
 async function change(remove=false){
  if(remove&&!confirm("Delete your private brief?"))return
  if(!remove&&saved&&!confirm("Replace the saved brief?"))return
  lock(true)
  try{
   const response=await fetch(endpoint,{method:remove?"DELETE":"POST",headers:{"Content-Type":"application/json"},
     body:remove?undefined:JSON.stringify({idea,caption,format})})
   const result=await response.json()
   if(!response.ok){say(result.message||"Unable to update your brief.");return}
   setSaved(remove?null:result.data)
   say(remove?"Brief deleted.":"Private brief saved.")
  }catch{say("Could not confirm the change. Reload before retrying.")}
  finally{lock(false)}
 }
 if(canSave===undefined)return null
 return <details>
  <summary>AI Creative Pilot · private brief</summary>
  <p>Plan one project with the headline above. Saving never publishes or sends your brief to an AI provider.</p>
  <label>Start with a template<select defaultValue="" onChange={e=>{
   const text=e.target.value
   if(text&&(!caption||confirm("Replace the current caption?")))setCaption(text)
   e.target.value=""
  }}>
   <option value="">Choose a template</option>
   <option value={"Audience — …\nProblem — …\nBenefit — …\nCall to action — …"}>Product announcement</option>
   <option value={"Opening shot — …\nVoice-over — …\nClosing caption — …"}>Short video</option>
   <option value={"Event — …\nWhen and where — …\nHow to take part — …"}>Community invitation</option>
  </select></label>
  <label>Format<select value={format} onChange={e=>setFormat(e.target.value)}>
   {["Image","Video","Script"].map(f=><option key={f}>{f}</option>)}
  </select></label>
  <label>Caption or script<textarea value={caption} maxLength={500} onChange={e=>setCaption(e.target.value)}/></label>
  <div className="row">
   {canSave?<button type="button" disabled={!idea.trim()||busy} onClick={()=>change()}>Save private brief</button>:<a href="/pricing">View plans to save a brief</a>}
   {saved&&<>
    <button type="button" disabled={busy} onClick={()=>{if((idea||caption)&&!confirm("Replace your current text with the saved brief?"))return
     edit(saved.idea);setCaption(saved.caption);setFormat(saved.format);say("Brief loaded.")}}>Load saved brief</button>
    <button type="button" disabled={busy} onClick={()=>change(true)}>Delete saved brief</button>
   </>}
   <button type="button" disabled={!caption.trim()||busy} onClick={()=>draft(caption.trim())}>Copy to New post for review</button>
  </div>
  <output>{note}</output>
  <CreativeJobs prompt={[idea,caption].join("\n").trim()} draft={draft}/>
 </details>
}
