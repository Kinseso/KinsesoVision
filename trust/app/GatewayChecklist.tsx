"use client"
import {useState} from "react"
import {gatewayTasks,type GatewayTaskId,type GatewayGroup} from "../lib/gateway-checklist"

type Status={task:GatewayTaskId;done:boolean}
export default function GatewayChecklist({items,busy,onToggle}:{items:Status[];busy:boolean;onToggle:(task:GatewayTaskId,done:boolean)=>void}){
 const [group,choose]=useState<GatewayGroup>("move")
 const tasks=gatewayTasks.filter(task=>task.group===group)
 const done=(id:GatewayTaskId)=>items.some(item=>item.task===id&&item.done===true)
 const count=tasks.filter(task=>done(task.id)).length
 const total=items.filter(item=>item.done===true).length
 return <section className="panel" aria-labelledby="gateway-life-heading">
  <h3 id="gateway-life-heading">Your life checklist</h3>
  <p>For people planning a move and residents already settled anywhere. Mark what you have reviewed; all steps are optional.</p>
  <p>Your account stores only completion checkmarks. Do not enter identity, health, immigration or financial information. Checkmarks do not verify your eligibility, documents, right to work or access to any service.</p>
  <div className="row" role="group" aria-label="Life checklist category">
   <button type="button" aria-pressed={group==="move"} onClick={()=>choose("move")}>Planning a move</button>
   <button type="button" aria-pressed={group==="resident"} onClick={()=>choose("resident")}>Already settled</button>
  </div>
  <p role="status">{count} of {tasks.length} reviewed in this list · {total} of {gatewayTasks.length} overall</p>
  {busy&&<p role="status">Saving your checkmark…</p>}
  <progress aria-label="Life checklist category progress" max={tasks.length} value={count} style={{width:"100%"}}/>
  <ul style={{paddingInlineStart:0,listStyle:"none",marginTop:12}}>
   {tasks.map(task=><li key={task.id} style={{marginBlock:12}}>
    <label style={{display:"flex",alignItems:"flex-start",gap:12,minHeight:44,overflowWrap:"anywhere"}}>
     <input type="checkbox" checked={done(task.id)} disabled={busy}
      style={{flex:"0 0 24px",width:24,minHeight:24,margin:0}}
      onChange={event=>onToggle(task.id,event.target.checked)}/>
     <span>{task.label}</span>
    </label>
   </li>)}
  </ul>
  <p>Review official information for your own location independently. No information is sent to an employer, border authority or partner. You can undo any checkmark.</p>
 </section>
}
