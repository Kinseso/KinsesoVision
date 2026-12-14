"use client"
import {useEffect,useState,useRef} from "react"
import {useSession} from "next-auth/react"
import {catalog,calculate,type Line} from "../trust/lib/catalog"
import {Bike,Palette,Scissors,Shirt,Utensils,Briefcase,Heart,ShoppingBag} from "lucide-react"
import {downloadCSV,pounds} from "./lib/planning"
import FashionLook from "./FashionLook"
import PlanFile from "./PlanFile"
import CryptoDemo,{FeeComparison,OrderQuote} from "./CryptoDemo"
import MediaGuide from "./MediaGuide"
const icons:Record<string,typeof Bike>={Logistics:Bike,Beauty:Palette,Salon:Scissors,Fashion:Shirt,Food:Utensils,Services:Briefcase}
const sections:Record<string,[string,string,string]>={
 Food:["Choose a meal","Compare serving options and prices. Sample ingredients are incomplete. Check allergens directly with a food provider.","Meal preference"],
 Fashion:["Build an outfit","Check the listed garment measurements and compare sizes or colours before adding an item.","Size or colour"],
 Beauty:["Plan a consultation","Compare session lengths and choose a styling preference for your test booking.","Consultation preference"],
 Salon:["Plan a salon visit","Choose a service and preferred UK time. A sample time does not reserve a slot.","Preferred time (UK)"],
 Logistics:["Compare deliveries","For a pickup address and handover code, use Shopping Call.","Delivery window"],
 Services:["Explore services","Compare sample project scopes, prices and billing units.","Project type"]
}
const money=(v:number)=>new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"}).format(v/100)
type Order=ReturnType<typeof calculate>&{id:string;status:string;created:number}
async function shop(path="",data?:object){
 const r=await fetch("/api/v1/shop"+path,{cache:"no-store",method:data?"POST":"GET",body:data?JSON.stringify(data):undefined,headers:{"Content-Type":"application/json"}})
 const result=await r.json()
 if(!r.ok)throw Error(result.message||"Please retry")
 return result.data
}
export default function Market({initial=""}:{initial?:string}){
 const {data,status}=useSession()
 const user=(data?.user as {id?:string})?.id
 if(status==="loading")return <p role="status">Loading shop…</p>
 return <Shop key={user||"visitor"} user={user} initial={initial}/>
}
function Shop({user,initial}:{user?:string;initial:string}){
 const [category,filter]=useState(initial==="Orders"?"":initial),[term,search]=useState(""),[sort,orderBy]=useState("featured"),[tab,show]=useState(initial==="Orders"?"Orders":"Browse")
 const [lines,set]=useState<Line[]>([]),[saved,save]=useState<string[]>([]),[orders,history]=useState<Order[]>([]),[notice,say]=useState(""),[busy,lock]=useState(false),[ready,enable]=useState(false)
 const [compare,mark]=useState<string[]>([]),[budget,limit]=useState("")
 const [target,setTarget]=useState("")
 const [stripe,configure]=useState(false)
 const key="kv.shop."+user,token=useRef(""),working=useRef(false)
 const [opts,choose]=useState<Record<string,string>>({})
 const estimate=lines.length?calculate(lines):{items:[],total:0}
 const total=estimate.total
 const planned=pounds(target)
 const maximum=pounds(budget)
 async function load(){
   const x=await shop();history(x.orders);save(x.saved);enable(true)
 }
 useEffect(()=>{
  if(!user)return
  try{const b=JSON.parse(sessionStorage.getItem(key)||"null");if(b){calculate(b.lines);set(b.lines);token.current=b.token}}catch{}
  void shop("/options").then(x=>configure(x.stripe)).catch(()=>configure(false))
  void load().catch(()=>say("Could not load your account. Refresh to retry."))
 },[user])
 function change(items:Line[]){
   token.current=crypto.randomUUID();set(items)
   if(!user)return
   try{if(items.length)sessionStorage.setItem(key,JSON.stringify({lines:items,token:token.current}));else sessionStorage.removeItem(key)}catch{say("Basket storage unavailable on this device.")}
 }
 async function run(task:()=>Promise<void>){
   if(working.current)return
   lock(true);working.current=true;say("")
   try{await task()}catch(e){say((e as Error).message)}finally{working.current=false;lock(false)}
 }
 const found=catalog.filter(p=>(tab!=="Saved"||saved.includes(p.id))&&(!category||category===p.category)&&(!budget||maximum!==null&&p.price<=maximum)&&term.toLowerCase().trim().split(/\s+/).every(w=>[p.name,p.seller,p.detail,p.category,...p.choices].join(" ").toLowerCase().includes(w)))
 if(sort!=="featured")found.sort((a,b)=>sort==="low"?a.price-b.price:b.price-a.price)
 return <main className="suite">
 <small>KINSESO　/　SAMPLE CATALOGUE</small>
 <h1>{tab==="Browse"?category||"Marketplace":!user&&tab==="Basket"?"My plan":tab}</h1>
 <p>Trial orders in GBP. No charges, deliveries or appointments. All sellers, availability and prices are examples.</p>
 <a href="/logistics">Shopping Call · Request shopping or local pickup →</a>
 <MediaGuide name="shop"/>
 <div className="bar">{["Browse","Saved","Basket","Orders"].map(t=><button disabled={busy} key={t} aria-pressed={tab===t} onClick={()=>{show(t);say("");if(t==="Saved"){filter("");search("");limit("")}if(t==="Orders"&&user)void run(load)}}>{t==="Basket"&&<ShoppingBag size={17}/>}{!user&&t==="Basket"?"My plan":t}{t==="Basket"?" · "+money(total):t==="Saved"?" · "+saved.length:""}</button>)}</div>
 {!user&&<a href="/login">Sign in to save items or try checkout →</a>}
 {!user&&tab==="Browse"&&<p>Add choices to a plan and compare the total with your budget. The plan clears when you leave this page or sign in.</p>}
 <output role="status">{notice}</output>
 {tab!=="Basket"&&lines.length>0&&<div className="bar">
  <strong>{user?"Basket":"Sample plan"} · {money(total)}</strong>
  <button onClick={()=>show("Basket")}>Review {user?"basket":"plan"}</button>
 </div>}
 {tab==="Saved"&&!user&&<p>Sign in to view your saved choices. You can build a sample plan in Browse without an account.</p>}
 {tab==="Orders"&&!user&&<p>Sign in to see your test orders. Sample plans do not create orders.</p>}
 {(tab==="Browse"||tab==="Saved")&&<>
 <div className="bar">
 <input type="number" aria-label="Maximum unit price in pounds" min="0" step="0.01" placeholder="Max price (£)" value={budget} onChange={e=>limit(e.target.value)}/>
 <input type="search" placeholder="Search items and sellers" aria-label="Search items and sellers" value={term} onChange={e=>search(e.target.value)}/>
 <select value={category} onChange={e=>filter(e.target.value)} aria-label="Category"><option value="">All categories</option>{Object.keys(icons).map(c=><option key={c}>{c}</option>)}</select>
 <select aria-label="Sort" value={sort} onChange={e=>orderBy(e.target.value)}><option value="featured">Featured</option><option value="low">Lowest price</option><option value="high">Highest price</option></select>
 <button onClick={()=>{filter("");search("");limit("");orderBy("featured")}}>Clear filters</button></div>
 {budget&&maximum===null&&<p role="alert">Use a positive amount or zero with up to two decimal places.</p>}
 {tab==="Browse"&&category==="Fashion"&&!term.trim()&&!budget&&<FashionLook
  options={opts} user={!!user} blocked={busy||!!user&&!ready}
  select={(id,value)=>choose(old=>({...old,[id]:value}))}
  add={pair=>{
   const next=lines.map(line=>({...line}))
   for(const choice of pair){
    const existing=next.find(l=>l.id===choice.id&&l.option===choice.option)
    if(existing)existing.qty++
    else next.push(choice)
   }
   try{calculate(next)}catch{say("This look would exceed the item or quantity limit. Review your selections.");return}
   change(next);say("City jacket and tote added.")
  }}/>}
 {sections[category]&&<article><h2>{sections[category][0]}</h2><p>{sections[category][1]}</p></article>}
 {compare.length>0&&<article><h2>Compare choices · {compare.length} of 3</h2>
 {compare.map(id=>{
 const item=catalog.find(x=>x.id===id)!
 return <div className="bar" key={id}><b>{item.name}</b><span>{opts[id]||item.choices[0]}</span><span>{money(item.price)} / {item.unit}</span><button aria-label={"Remove "+item.name+" from comparison"} onClick={()=>mark(compare.filter(v=>v!==id))}>Remove</button></div>
 })}<button onClick={()=>mark([])}>Clear comparison</button></article>}
 <p aria-live="polite">{found.length} results {found.length===0&&(tab==="Saved"&&!saved.length?"· Save an item in Browse to see it here.":"· Try another category or clear the filters.")}</p>
 <div className="cards">{found.map(p=>{
 const Icon=icons[p.category],option=opts[p.id]||p.choices[0],has=saved.includes(p.id)
 const match=lines.find(l=>l.id===p.id&&l.option===option)
 return <article key={p.id}>
 <div className="bar"><Icon size={26}/><small>{p.category}</small><button aria-label={"Save "+p.name} disabled={!ready||busy} aria-pressed={has} onClick={()=>void run(async()=>{const v=has?saved.filter(i=>i!==p.id):[...saved,p.id];await shop("/save",{items:v});save(v)})}><Heart size={17}/>{has?"Saved":"Save"}</button></div>
 <h2>{p.name}</h2><p>{p.seller}</p><strong>{money(p.price)} / {p.unit}</strong>
 <p>{p.detail}</p>
 <button aria-pressed={compare.includes(p.id)} disabled={compare.length>=3&&!compare.includes(p.id)} onClick={()=>mark(compare.includes(p.id)?compare.filter(v=>v!==p.id):[...compare,p.id])}>{compare.includes(p.id)?"In comparison":"Compare"}</button>
 <label>{sections[p.category]?.[2]||"Option"}<select aria-label={p.name+" option"} value={option} onChange={e=>choose({...opts,[p.id]:e.target.value})}>{p.choices.map(c=><option key={c}>{c}</option>)}</select></label>
 <button className="primary" disabled={(!!user&&!ready)||busy||(match?.qty||0)>=10||(!match&&lines.length>=30)} onClick={()=>{
 change(match?lines.map(l=>l===match?{...l,qty:l.qty+1}:l):[...lines,{id:p.id,option,qty:1}]);say(p.name+(user?" added to basket":" added to sample plan"))
 }}>{user?"Add to basket":"Add to plan"} {match?"("+match.qty+")":""}</button></article>
 })}</div></>}
 {tab==="Basket"&&<article><h2>{user?"Review your basket":"Sample budget planner"}</h2>
 {!user&&<p>Your plan stays in this page until you leave. Save a plan file below before signing in. No booking or order will be made.</p>}
 <fieldset disabled={busy||!!user&&!ready} style={{minWidth:0}}>
  <PlanFile lines={lines} apply={next=>{change(next);say("Plan restored at current sample prices.")}}/>
 </fieldset>
 <label>Spending limit (£)<input inputMode="decimal" maxLength={10} value={target} placeholder="Optional" onChange={e=>setTarget(e.target.value)}/></label>
 <output aria-live="polite">Estimated total · {money(total)}{target&&(planned===null?" · Enter pounds with up to two decimal places":total>planned?" · "+money(total-planned)+" over budget":" · "+money(planned-total)+" remaining")}</output>
 {!lines.length&&<p>Nothing added yet. <button onClick={()=>show("Browse")}>Browse the catalogue</button></p>}
 {lines.map(l=><div className="bar" key={l.id+l.option}>
 <b>{catalog.find(p=>p.id===l.id)?.name} · {l.option}</b>
 <select disabled={busy} aria-label={"Quantity for "+l.id+" "+l.option} value={l.qty} onChange={e=>change(lines.map(x=>x===l?{...x,qty:Number(e.target.value)}:x))}>{Array.from({length:10},(_,i)=><option key={i}>{i+1}</option>)}</select>
 {money(calculate([l]).total)}<button disabled={busy} onClick={()=>change(lines.filter(x=>x!==l))}>Remove</button></div>)}
 {lines.length>0&&<div className="bar">
  <button onClick={()=>downloadCSV("sample-plan",[["Item","Seller","Option","Quantity","Unit GBP","Total GBP"],
   ...estimate.items.map(item=>[item.name,item.seller,item.option,item.qty,(item.price/100).toFixed(2),(item.price*item.qty/100).toFixed(2)]),
   ["Estimated total","","","","",(total/100).toFixed(2)]])}>Download estimate</button>
  <button onClick={()=>show("Browse")}>Continue browsing</button>
  <button disabled={busy} onClick={()=>{if(confirm("Remove all selections?")){change([]);say("Selections cleared.")}}}>Clear selections</button>
 </div>}
 {lines.length>0&&<FeeComparison total={total} budget={planned}/>}
 {lines.length>0&&<CryptoDemo key={JSON.stringify(lines)} estimate={estimate}/>}
 {user&&<><p>No extra test fees. Cancel submitted orders before starting a test payment.</p>
 <button className="primary" disabled={!lines.length||busy||!ready} onClick={()=>void run(async()=>{
 const receipt=await shop("/order",{lines,total,token:token.current})
 change([]);show("Orders");say("Trial order saved · "+receipt.id.slice(0,8));await load()
 })}>Place test order · {money(total)}</button></>}</article>}
 {tab==="Orders"&&<><h2>My latest test orders</h2>
 {ready&&!orders.length&&<p>No test orders yet. <button onClick={()=>show("Browse")}>Browse items</button></p>}
 {ready&&<p>{stripe?"Use Stripe test cards only. Checkout locks cancellation until expiry. Reopen Orders to refresh confirmation.":"Stripe test checkout needs provider configuration. Trial orders remain available."}</p>}
 {orders.map(o=><article key={o.id}><small>{new Date(o.created).toLocaleString()} · {o.id.slice(0,8)}</small>
 <h2>{o.status} · {money(o.total)}</h2>
 {o.items.map(l=><p key={l.id+l.option}>{l.qty} × {l.name} · {l.option} · {money(l.price*l.qty)}</p>)}
 {o.status==="Submitted"&&<OrderQuote id={o.id} request={shop}/>}
 {stripe&&["Submitted","Awaiting test payment"].includes(o.status)&&<button className="primary" disabled={busy} onClick={()=>void run(async()=>{
 const session=await shop("/checkout",{id:o.id})
 location.assign(session.url)
 })}>{o.status==="Submitted"?"Pay with Stripe · test only":"Resume test checkout"}</button>}
 {o.status==="Submitted"&&<button disabled={busy} onClick={()=>void run(async()=>{if(confirm("Cancel this test order?")){await shop("/cancel",{id:o.id});await load()}})}>Cancel order</button>}
 </article>)}</>}
 </main>
}
