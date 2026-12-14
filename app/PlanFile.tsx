"use client"
import {useState} from "react"
import {restorePlan,type Line} from "../trust/lib/catalog"

export default function PlanFile({lines,apply}:{lines:Line[],apply:(next:Line[])=>void}){
 const [preview,set]=useState<ReturnType<typeof restorePlan>|null>(null)
 const [error,warn]=useState("")
 const [loading,wait]=useState(false)
 function save(){
  const url=URL.createObjectURL(new Blob([JSON.stringify({format:"kinseso-plan-v1",lines:lines.map(({id,qty,option})=>({id,qty,option}))})],{type:"application/json"}))
  const a=document.createElement("a")
  a.href=url
  a.download="kinseso-plan.json"
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
 }
 return <details>
  <summary>Save or reopen a plan</summary>
  <p>Keep a copy on your device to use after signing in or on another visit. The file includes item choices and quantities only. Review current sample prices before replacing your selections.</p>
  {!!lines.length&&<button onClick={save}>Save plan file</button>}
  <label>Open plan file<input type="file" accept=".json" disabled={loading} onChange={async e=>{
   const file=e.target.files?.[0]
   e.target.value=""
   if(!file)return
   wait(true);set(null);warn("")
   try{
    if(file.size>16384)throw Error()
    set(restorePlan(await file.text()))
   }catch{warn("Choose a valid Kinseso plan up to 16 KB with available items. Your selections are unchanged.")}
   finally{wait(false)}
  }}/></label>
  {error&&<p role="alert">{error}</p>}
  {preview&&<>
   <h3>Review imported choices</h3>
   <ul>{preview.items.map(i=><li key={i.id+i.option}>{i.qty} × {i.name} · {i.option} · £{(i.qty*i.price/100).toFixed(2)}</li>)}</ul>
   <p>Current sample total · £{(preview.total/100).toFixed(2)}</p>
   <button onClick={()=>{apply(preview.items.map(({id,qty,option})=>({id,qty,option})));set(null)}}>{lines.length?"Replace current selections":"Use imported choices"}</button>
   <button onClick={()=>set(null)}>Discard preview</button>
  </>}
 </details>
}
