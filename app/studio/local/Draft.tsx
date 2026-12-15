"use client"
import {useState} from "react"
import {blank,looks,plan,scene,type Project} from "../../lib/creative/project"

export default function Draft({replace}:{replace:(p:Project)=>void}){
 const [text,set]=useState(""),[script,mode]=useState(false)
 const lines=text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
 const seconds=lines.map(line=>Math.max(3,Math.ceil(Math.max(line.split(/\s+/).length/2.4,Array.from(line).length/14))))
 const invalid=script&&(lines.length>8||lines.some(l=>l.length>220)||seconds.reduce((n,v)=>n+v,0)>180)
 const idea=text.trim()
 const draft=script?{ratio:blank().ratio,scenes:lines.map((line,i)=>({
  ...scene("Scene "+(i+1),looks[i%4]),caption:line,narration:line,duration:seconds[i]
 }))}:plan(idea)
 return <details>
  <summary>Build a storyboard from a brief or script</summary>
  <p>Local templates and estimated reading times. No AI calls or credits. Review the draft before replacing your timeline.</p>
  <label>Starting point<select value={script?"script":"brief"} onChange={e=>mode(e.target.value==="script")}>
   <option value="brief">Brief · four template scenes</option><option value="script">My script · one scene per line</option>
  </select></label>
  <label>{script?"Script lines":"Project brief"}<textarea aria-label={script?"Script lines":"Project brief"} rows={4} maxLength={1200} placeholder={script?"Add up to eight short lines":"60 second clothing launch for YouTube"} value={text} onChange={e=>set(e.target.value)}/></label>
  {invalid?<p role="alert">Use up to eight lines of 220 characters each, within three minutes.</p>:idea&&<>
   <p role="status">{draft.ratio} · {draft.scenes.length} scenes · {draft.scenes.reduce((n,v)=>n+v.duration,0)} seconds</p>
   <ol>{draft.scenes.map((s,i)=><li key={i}><strong>{s.title} · {s.duration}s</strong> {s.narration}</li>)}</ol>
   <button type="button" onClick={()=>replace({...blank(),...draft,idea,name:script?"Script draft":"Brief draft"})}>Use this storyboard</button>
  </>}
 </details>
}
