"use client"
import {useState} from "react"
import {summary,type Schedule} from "./plan"
import {pounds} from "../lib/planning"
const gbp=(p:number)=>new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"}).format(p/100)
export default function Costs({plan,offers,remove}:{plan:Schedule;offers:{agency:string;total:number|null}[];remove?:(index:number)=>void}){
 const [budget,set]=useState("")
 const limit=pounds(budget)
 const {count,visits}=summary(plan)
 const ordered=offers.map((o,index)=>({...o,index})).sort((a,b)=>(a.total??Infinity)-(b.total??Infinity))
 const low=ordered[0]?.total
 return <div>
  <p role="status">{ordered.filter(o=>o.total!==null).length} of {ordered.length} prices available</p>
  {low!=null&&<>
   <label>Budget for all dates (£) · optional<input autoComplete="off" inputMode="decimal" maxLength={10} value={budget} onChange={e=>set(e.target.value)}/></label>
   <p>Budget stays in this view. Averages include fees. Check staffing and exclusions with each agency.</p>
   {budget&&limit===null&&<p role="alert">Use a non-negative amount with up to two decimal places.</p>}
  </>}
  <ol>{ordered.map(({agency,total,index})=><li key={index} style={{overflowWrap:"anywhere"}}>
   <div><span dir="auto">{agency}</span> · {total===null?"Awaiting quote":<strong>{gbp(total)} total</strong>}</div>
   {total!==null&&<>
    <p>{gbp(Math.round(total/count))} per scheduled day{plan.visits?" · "+gbp(Math.round(total/visits))+" per visit":""}
    {low!=null&&total>low?" · "+gbp(total-low)+" above lowest":""}</p>
    {limit!==null&&<p>{total===limit?"On budget":gbp(Math.abs(limit-total))+(total>limit?" over budget":" under budget")}</p>}
   </>}
   {remove&&<button aria-label={"Remove quote "+agency} onClick={()=>remove(index)}>Remove</button>}
  </li>)}</ol>
 </div>
}
