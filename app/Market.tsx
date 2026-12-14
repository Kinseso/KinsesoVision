"use client"
import {useEffect,useState,useRef} from "react"
import {useSession} from "next-auth/react"
import {catalog,calculate,type Line} from "../trust/lib/catalog"
import {Bike,Palette,Scissors,Shirt,Utensils,Briefcase,Heart,ShoppingBag} from "lucide-react"
import MediaGuide from "./MediaGuide"
const icons:Record<string,typeof Bike>={Logistics:Bike,Beauty:Palette,Salon:Scissors,Fashion:Shirt,Food:Utensils,Services:Briefcase}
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
 const [stripe,configure]=useState(false)
 const key="kv.shop."+user,token=useRef(""),working=useRef(false)
 const [opts,choose]=useState<Record<string,string>>({})
 const total=lines.length?calculate(lines).total:0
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
   try{if(items.length)sessionStorage.setItem(key,JSON.stringify({lines:items,token:token.current}));else sessionStorage.removeItem(key)}catch{say("Basket storage unavailable on this device.")}
 }
 async function run(task:()=>Promise<void>){
   if(working.current)return
   lock(true);working.current=true;say("")
   try{await task()}catch(e){say((e as Error).message)}finally{working.current=false;lock(false)}
 }
 const found=catalog.filter(p=>(tab!=="Saved"||saved.includes(p.id))&&(!category||category===p.category)&&[p.name,p.seller,p.detail,p.category].join(" ").toLowerCase().includes(term.toLowerCase().trim()))
 if(sort!=="featured")found.sort((a,b)=>sort==="low"?a.price-b.price:b.price-a.price)
 return <main className="suite">
 <small>KINSESO　/　SAMPLE CATALOGUE</small>
 <h1>{initial||"Marketplace"}</h1>
 <p>Trial orders in GBP. No charges, deliveries or appointments. All sellers, availability and prices are examples.</p>
 <a href="/logistics">Shopping Call · Request shopping or local pickup →</a>
 <MediaGuide name="shop"/>
 <div className="bar">{["Browse","Saved","Basket","Orders"].map(t=><button disabled={busy} key={t} aria-pressed={tab===t} onClick={()=>{show(t);say("");if(t==="Saved"){filter("");search("")}if(t==="Orders"&&user)void run(load)}}>{t==="Basket"&&<ShoppingBag size={17}/>}{t}{t==="Basket"?" · "+money(total):t==="Saved"?" · "+saved.length:""}</button>)}</div>
 {!user&&<a href="/login">Sign in to save items or try checkout →</a>}
 <output role="status">{notice}</output>
 {(tab==="Browse"||tab==="Saved")&&<>
 <div className="bar">
 <input type="search" placeholder="Search items and sellers" aria-label="Search items and sellers" value={term} onChange={e=>search(e.target.value)}/>
 <select value={category} onChange={e=>filter(e.target.value)} aria-label="Category"><option value="">All categories</option>{Object.keys(icons).map(c=><option key={c}>{c}</option>)}</select>
 <select aria-label="Sort" value={sort} onChange={e=>orderBy(e.target.value)}><option value="featured">Featured</option><option value="low">Lowest price</option><option value="high">Highest price</option></select>
 <button onClick={()=>{filter("");search("");orderBy("featured")}}>Clear filters</button></div>
 <p aria-live="polite">{found.length} results</p>
 <div className="cards">{found.map(p=>{
 const Icon=icons[p.category],option=opts[p.id]||p.choices[0],has=saved.includes(p.id)
 const match=lines.find(l=>l.id===p.id&&l.option===option)
 return <article key={p.id}>
 <div className="bar"><Icon size={26}/><small>{p.category}</small><button aria-label={"Save "+p.name} disabled={!ready||busy} aria-pressed={has} onClick={()=>void run(async()=>{const v=has?saved.filter(i=>i!==p.id):[...saved,p.id];await shop("/save",{items:v});save(v)})}><Heart size={17}/>{has?"Saved":"Save"}</button></div>
 <h2>{p.name}</h2><p>{p.seller}</p><strong>{money(p.price)} / {p.unit}</strong>
 <p>{p.detail}</p>
 <label>Option<select value={option} onChange={e=>choose({...opts,[p.id]:e.target.value})}>{p.choices.map(c=><option key={c}>{c}</option>)}</select></label>
 <button className="primary" disabled={!ready||busy||(match?.qty||0)>=10||(!match&&lines.length>=30)} onClick={()=>{
 change(match?lines.map(l=>l===match?{...l,qty:l.qty+1}:l):[...lines,{id:p.id,option,qty:1}]);say(p.name+" added to basket")
 }}>Add to basket {match?"("+match.qty+")":""}</button></article>
 })}</div></>}
 {tab==="Basket"&&<article><h2>Review your basket</h2>
 {!lines.length&&<p>Nothing added yet.</p>}
 {lines.map(l=><div className="bar" key={l.id+l.option}>
 <b>{catalog.find(p=>p.id===l.id)?.name} · {l.option}</b>
 <select disabled={busy} aria-label={"Quantity for "+l.id+" "+l.option} value={l.qty} onChange={e=>change(lines.map(x=>x===l?{...x,qty:Number(e.target.value)}:x))}>{Array.from({length:10},(_,i)=><option key={i}>{i+1}</option>)}</select>
 {money(calculate([l]).total)}<button disabled={busy} onClick={()=>change(lines.filter(x=>x!==l))}>Remove</button></div>)}
 <p>No extra test fees. Cancel submitted orders before starting a test payment.</p>
 <button className="primary" disabled={!lines.length||busy||!ready} onClick={()=>void run(async()=>{
 const receipt=await shop("/order",{lines,total,token:token.current})
 change([]);show("Orders");say("Trial order saved · "+receipt.id.slice(0,8));await load()
 })}>Place test order · {money(total)}</button></article>}
 {tab==="Orders"&&<><h2>My latest test orders</h2>
 {ready&&!orders.length&&<p>No test orders yet.</p>}
 {ready&&<p>{stripe?"Use Stripe test cards only. Checkout locks cancellation until expiry. Reopen Orders to refresh confirmation.":"Stripe test checkout needs provider configuration. Trial orders remain available."}</p>}
 {orders.map(o=><article key={o.id}><small>{new Date(o.created).toLocaleString()} · {o.id.slice(0,8)}</small>
 <h2>{o.status} · {money(o.total)}</h2>
 {o.items.map(l=><p key={l.id+l.option}>{l.qty} × {l.name} · {l.option} · {money(l.price*l.qty)}</p>)}
 {stripe&&["Submitted","Awaiting test payment"].includes(o.status)&&<button className="primary" disabled={busy} onClick={()=>void run(async()=>{
 const session=await shop("/checkout",{id:o.id})
 location.assign(session.url)
 })}>{o.status==="Submitted"?"Pay with Stripe · test only":"Resume test checkout"}</button>}
 {o.status==="Submitted"&&<button disabled={busy} onClick={()=>void run(async()=>{if(confirm("Cancel this test order?")){await shop("/cancel",{id:o.id});await load()}})}>Cancel order</button>}
 </article>)}</>}
 </main>
}
