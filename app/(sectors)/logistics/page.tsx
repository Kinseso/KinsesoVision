"use client"
import {useSession} from "next-auth/react"
import {useEffect,useRef,useState,type FormEvent} from "react"
type Job={reason?:string;history?:{state:string;time:number;total?:number}[];id:string;mine:boolean;state:string;kind:string;zone:string;limit:number;fee:number;total:number;from:string;to:string;items:string;name:string;paid:string;pin:string;invite:string;rev:number;created:number}
type Board={staff?:{name:string;area:string};approved:boolean;pool:Job[];jobs:Job[];stripe:boolean;account:string}
const gb=(v:number)=>"£"+(v/100).toFixed(2)
async function api(action="",data?:object){
 const r=await fetch("/api/v1/local"+(action?"/"+action:""),{cache:"no-store",method:data?"POST":"GET",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)})
 if(r.status===401)throw Error("Sign in to continue.")
 const result=await r.json()
 if(!r.ok)throw Error(result.message||"Refresh to retry.")
 return result.data
}
function fields(e:FormEvent<HTMLFormElement>){
 e.preventDefault()
 return Object.fromEntries(new FormData(e.currentTarget)) as Record<string,string>
}
function Zone({area=""}:{area?:string}){
 return <label>Local postcode district<input required name="zone" defaultValue={area} placeholder="BD7" pattern="[a-zA-Z]{1,2}[0-9][a-zA-Z0-9]?" maxLength={4}/></label>
}
export default function Logistics(){
  const {status,data}=useSession()
 return <main className="suite"><small>LOCAL LOGISTICS　/　BETA</small><h1>Shopping Call</h1>
 <p>Ask a local shopper to buy and deliver your list, or request collection of an item. Test accounts only. Use fictional locations and goods. No real purchases or dispatch.</p>
 <section aria-label="How Shopping Call works" className="grid gap-3 sm:grid-cols-3">
  {[["1 · Request","Choose shopping or pickup and enter a sample postcode district."],["2 · Review","Check the delivery fee and total. Ask for a new shopping quote before approval."],["3 · Handover","Track progress under My requests. Only give the code at delivery."]].map(([title,body])=><article key={title}><strong>{title}</strong><p>{body}</p></article>)}
 </section>
 {status==="loading"?<output>Checking account…</output>:status==="authenticated"?<MemberView key={data.user?.email||"member"} />:<a href="/login">Sign in to continue</a>}
 <div className="bar"><a href="/map">Route planner</a><a href="/marketplace">Marketplace</a><a href="/orders">Shop orders</a></div></main>
}
function MemberView(){
 const [tab,open]=useState("Shopping"),[board,set]=useState<Board>(),[note,say]=useState("Checking account…"),[busy,lock]=useState(false)
 const waiting=useRef(false),token=useRef(""),seq=useRef(0)
 async function refresh(){
  const id=++seq.current
  try{const r=await api();if(id===seq.current){set(r);say(s=>s==="Checking account…"||s==="Sign in to continue."?"":s)}}
  catch(e){if(id===seq.current){set(undefined);say((e as Error).message)}}
 }
 useEffect(()=>{
  void refresh()
  const timer=setInterval(()=>{if(!document.hidden&&!waiting.current)void refresh()},20000)
  return ()=>{clearInterval(timer);seq.current++}
 },[])
 async function run(action:string,data:object){
  if(waiting.current)return
  waiting.current=true;lock(true);say("");seq.current++
  try{
   const r=await api(action,data)
   if(r.url){location.assign(r.url);return}
   if(action==="create"){token.current="";open("My requests")}
   say(action==="register"?"Test courier profile saved.":"Request updated.")
   await refresh()
  }catch(e){say((e as Error).message);await refresh()}
  finally{waiting.current=false;lock(false)}
 }
 const shopping=tab==="Shopping"
 function card(j:Job){
  const call=(action:string,extra={})=>void run(action,{id:j.id,rev:j.rev,...extra})
  return <article key={j.id}><small>{j.zone} · {j.id.slice(0,8)} · {new Date(j.created).toLocaleString("en-GB")}</small>
  <h2>{j.kind} · {j.state}</h2>
  <details><summary>Request history</summary>
   <ol>{(j.history||[{state:"Created",time:j.created,total:undefined}]).map((entry,i)=><li key={i}><strong>{entry.state}</strong> {entry.total?gb(entry.total):""} · {new Date(entry.time).toLocaleString("en-GB")}</li>)}</ol>
  </details>
  <p>{j.from} → {j.to}</p><p style={{whiteSpace:"pre-wrap"}}>{j.items}</p>
  {j.name&&<p>Courier · {j.name}</p>}
  <p>{j.limit>0&&<>Shopping limit {gb(j.limit)} · </>}Delivery {gb(j.fee)}</p>
  {j.total>0&&<strong>Items {gb(j.total-j.fee)} + delivery {gb(j.fee)} = {gb(j.total)} {j.paid&&" · "+j.paid}</strong>}
  {j.mine&&j.state==="Open"&&<><p>Waiting for local personnel. To invite a registered tester in {j.zone}, share this private code with them only.</p>
  <input aria-label="Private invitation" readOnly value={j.id+"."+j.invite} onFocus={e=>e.target.select()}/>
  <button onClick={()=>navigator.clipboard.writeText(j.id+"."+j.invite).then(()=>say("Invitation copied."),()=>say("Select and copy the code manually."))}>Copy invitation</button></>}
  {j.reason&&j.state==="Accepted"&&<p>Price review requested · {j.reason}</p>}
  {j.mine&&j.state==="Quoted"&&j.kind==="Shopping"&&<details><summary>Ask for a revised price</summary>
   <form onSubmit={e=>call("reprice",{reason:fields(e).reason})}>
    <label>Reason<select name="reason"><option>Check the price</option><option>Remove unavailable items</option><option>Review substitutions</option></select></label>
    <button>Return quote to shopper</button>
   </form>
  </details>}
  {j.mine&&j.state==="Accepted"&&<p>Waiting for the shopper to confirm the exact price.</p>}
  {!j.mine&&j.state==="Accepted"&&<form onSubmit={e=>call("quote",{cost:Math.round(Number(fields(e).cost)*100)})}><label>Items total before delivery (£)<input name="cost" type="number" min=".01" max={j.limit/100} step=".01" required/></label><button>Send price for approval</button></form>}
  {j.mine&&j.state==="Quoted"&&<button className="primary" onClick={()=>{if(confirm("Approve "+gb(j.total)+" in test mode?"))call("approve",{total:j.total})}}>Approve {gb(j.total)} · {board?.stripe?"Stripe test checkout":"simulate payment"}</button>}
  {j.state==="Checkout"&&j.mine&&<button onClick={()=>call("resume")}>Resume Stripe test checkout</button>}
  {!j.mine&&["Quoted","Checkout"].includes(j.state)&&<p>Wait for payment approval before collecting.</p>}
  {!j.mine&&j.state==="Approved"&&<button className="primary" onClick={()=>call("collected")}>Confirm test collection</button>}
  {j.mine&&j.state==="On the way"&&<p>Give this code to the courier only at handover · <strong>{j.pin}</strong></p>}
  {!j.mine&&j.state==="On the way"&&<form onSubmit={e=>call("deliver",{pin:fields(e).pin.trim().toLowerCase()})}><label>Customer handover code<input required name="pin" maxLength={8}/></label><button>Confirm delivery</button></form>}
  {["Open","Accepted","Quoted"].includes(j.state)&&<button onClick={()=>{if(confirm("Cancel this request?"))call("cancel")}}>Cancel request</button>}
  <button type="button" onClick={()=>window.dispatchEvent(new CustomEvent("kinseso:request-help",{detail:j.id.slice(0,8)}))}>Get help with this request</button>
  </article>
 }
 return <>
 <output role="status">{note}</output>
 {!board&&<div className="bar"><a href="/login">Sign in</a><button onClick={()=>void refresh()}>Retry</button></div>}
 {board&&<fieldset disabled={busy} style={{minWidth:0}}><div className="bar">{["Shopping","Pickup","My requests","Courier desk"].map(x=><button key={x} aria-pressed={tab===x} onClick={()=>{open(x);say("")}}>{x}</button>)}<button onClick={()=>void refresh()}>Refresh</button></div>
 <p role="status">{board.jobs.filter(j=>j.mine&&j.state==="Quoted").length>0&&<button onClick={()=>open("My requests")}>Review pending quotes →</button>}</p>
 <p>{board.stripe?"Stripe test cards only. Save a test card at checkout if offered.":"Simulated payment only. Never enter card details here."} Updates every 20 seconds.</p>
 {shopping||tab==="Pickup"?<form key={tab} onChange={()=>token.current=""} onSubmit={e=>{
 const f=fields(e);token.current||=crypto.randomUUID()
 void run("create",{...f,kind:tab,id:token.current,limit:shopping?Math.round(Number(f.limit)*100):0})
 }}><article><h2>{shopping?"Shop for me":"Collect and deliver"}</h2>
 <Zone/><label>{shopping?"Shop or supermarket":"Collection point"}<input name="from" required maxLength={120} placeholder="Sample collection point"/></label>
 <label>Delivery point<input name="to" required maxLength={120} placeholder="Sample destination within the same district"/></label>
 <label>{shopping?"Shopping list, quantities and substitutions":"Item description and collection instructions"}<textarea name="items" required maxLength={600} rows={4}/></label>
 {shopping&&<label>Maximum spend on items (£)<input type="number" name="limit" min=".01" max="250" step=".01" required/></label>}
 <p>Example delivery fee · {shopping?"£4.99":"£2.99"}. Review the final amount after acceptance. Only the assigned courier can see the details.</p>
 <button className="primary">Request {shopping?"shopping":"pickup"}</button></article></form>:tab==="My requests"?<>
 {!board.jobs.some(j=>j.mine)&&<p>No requests yet.</p>}{board.jobs.filter(j=>j.mine).map(card)}</>:<>
 <article><h2>Local personnel</h2><form key={board.staff?.area} onSubmit={e=>void run("register",fields(e))}><label>Test display name<input name="name" required maxLength={40} defaultValue={board.staff?.name}/></label><Zone area={board.staff?.area}/><button>{board.staff?"Update area or name":"Register as test courier"}</button></form>
 <p>Staff account ID · {board.account}</p>
 {board.staff&&<><p>{board.approved?"Approved for the local test board.":"Invitation only. Staff approval is required for the open board."}</p>
 <form onSubmit={e=>{const [id,invite]=fields(e).code.trim().split(".");void run("accept",{id,invite})}}><label>Private invitation<input name="code" required/></label><button>Accept invited request</button></form></>}</article>
 {board.approved&&<><h2>Open calls in {board.staff?.area}</h2>{!board.pool.length&&<p>No open calls nearby.</p>}{board.pool.map(j=><article key={j.id}>{j.kind} · {j.zone} · delivery {gb(j.fee)} <button onClick={()=>void run("accept",{id:j.id})}>Accept call</button></article>)}</>}
 <h2>My deliveries</h2>{board.jobs.filter(j=>!j.mine).map(card)}</>}
 </fieldset>}
</>
}
