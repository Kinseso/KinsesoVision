"use client"
import {useState,useEffect} from "react"
import {pounds} from "./lib/planning"
import {compareFees,demoRates,units,validQuote,type Coin} from "./lib/crypto-demo"
import type {calculate} from "../trust/lib/catalog"
import {reference} from "../trust/lib/references"

export default function CryptoDemo({estimate}:{estimate:ReturnType<typeof calculate>}){
 const [coin,select]=useState<Coin>("BTC")
 const [created,start]=useState<number|null>(null),[now,tick]=useState(0)
 const [ref,setRef]=useState("")
 const [done,complete]=useState(false)
 const active=created!==null&&validQuote(created,now)
 useEffect(()=>{
  if(!active||done)return
  const timer=setInterval(()=>tick(Date.now()),1000)
  return ()=>clearInterval(timer)
 },[active,done])
 return <details>
  <summary>Crypto payment simulator · no real payments</summary>
  <p>Rehearse checkout with a fixed fictional rate. No payment address, wallet request, network fee, order or receipt. Never send money for this demo.</p>
  <label>Demo currency<select value={coin} onChange={e=>{select(e.target.value as Coin);start(null);complete(false)}}>
   <option value="BTC">Bitcoin (BTC)</option><option value="ETH">Ethereum (ETH)</option>
  </select></label>
  <p>Example rate · £{(demoRates[coin]/100).toFixed(2)} per {coin}</p>
  {created===null||!active&&!done?<><p role="status">{created===null?"Review the amount before simulating.":"Quote expired. Review a new quote."}</p>
   <button onClick={()=>{const time=Date.now();tick(time);start(time);setRef(reference("PAY"))}}>Review simulated quote</button></>:<>
   <small className="kv-reference">Payment quote reference <b>{ref}</b></small>
   <ul>{estimate.items.map(i=><li key={i.id+i.option}>{i.qty} × {i.name} · {i.option} · £{(i.qty*i.price/100).toFixed(2)}</li>)}</ul>
   <p><strong>Demo total · £{(estimate.total/100).toFixed(2)} ≈ {units(estimate.total,coin)} {coin}</strong></p>
   {done?<output role="status">Simulation finished. No funds moved. Your selections are unchanged.</output>:
    <><small>Quote expires in {Math.ceil((created+120000-now)/1000)} seconds.</small>
    <button onClick={()=>{const time=Date.now();tick(time);if(validQuote(created,time))complete(true)}}>Confirm simulation</button></>}
   <button onClick={()=>{start(null);complete(false)}}>{done?"Reset simulation":"Cancel quote"}</button>
  </>}
 </details>
}

export function FeeComparison({total,budget}:{total:number,budget:number|null}){
 const [btc,bitcoin]=useState("1.50"),[eth,ether]=useState("2.00")
 const fees=[pounds(btc),pounds(eth)]
 return <details>
  <summary>Compare example network fees</summary>
  <p>Use your own assumptions. These fictional fees and rates do not come from a network. They won’t change the basket or simulated quote.</p>
  <div className="bar">
   <label>BTC fee (£)<input inputMode="decimal" maxLength={7} value={btc} onChange={e=>bitcoin(e.target.value)}/></label>
   <label>ETH fee (£)<input inputMode="decimal" maxLength={7} value={eth} onChange={e=>ether(e.target.value)}/></label>
  </div>
  {fees.some(f=>f===null||f>100000)?<p role="alert">Enter a fee between £0 and £1,000 with up to two decimal places.</p>:
   <div className="cards" aria-live="polite">{compareFees(total,fees[0]!,fees[1]!).map(row=><article key={row.coin}>
    <strong>{row.coin} · £{(row.cost/100).toFixed(2)} including fee</strong>
    <p>≈ {row.includingFee} {row.coin}</p>
    {budget!==null&&<p>£{(Math.abs(budget-row.cost)/100).toFixed(2)} {budget<row.cost?"over budget":"remaining"} after fees</p>}
   </article>)}</div>}
 </details>
}

export function OrderQuote({id,request}:{id:string,request:(path:string,data:object)=>Promise<{quoteReference:string;expires:number;rows:ReturnType<typeof compareFees>}>}){
 const [quote,set]=useState<Awaited<ReturnType<typeof request>>|null>(null)
 const [busy,wait]=useState(false),[message,say]=useState("")
 useEffect(()=>{
  if(!quote)return
  const timer=setTimeout(()=>{set(null);say("Example expired. Refresh to compare again.")},Math.max(0,quote.expires-Date.now()))
  return ()=>clearTimeout(timer)
 },[quote])
 return <>
  <button disabled={busy} onClick={async()=>{
   wait(true);say("");set(null)
   try{set(await request("/quote",{id}))}
   catch{say("Quote unavailable. Refresh Orders and check the order status.")}
   finally{wait(false)}
  }}>{busy?"Checking order…":"Compare BTC and ETH"}</button>
  <div role="status">{message}{quote&&<>
   <small className="kv-reference">Payment quote reference <b>{quote.quoteReference}</b></small>
   <p>Fictional rates until {new Date(quote.expires).toLocaleTimeString()}. Fees excluded. No payment or order change.</p>
   {quote.rows.map(row=><p key={row.coin}>{row.amount} {row.coin}</p>)}
  </>}</div>
 </>
}
