"use client"
import {useState,useEffect} from "react"
import {demoRates,units,validQuote,type Coin} from "./lib/crypto-demo"
import type {calculate} from "../trust/lib/catalog"

export default function CryptoDemo({estimate}:{estimate:ReturnType<typeof calculate>}){
 const [coin,select]=useState<Coin>("BTC")
 const [created,start]=useState<number|null>(null),[now,tick]=useState(0)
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
   <button onClick={()=>{const time=Date.now();tick(time);start(time)}}>Review simulated quote</button></>:<>
   <ul>{estimate.items.map(i=><li key={i.id+i.option}>{i.qty} × {i.name} · {i.option} · £{(i.qty*i.price/100).toFixed(2)}</li>)}</ul>
   <p><strong>Demo total · £{(estimate.total/100).toFixed(2)} ≈ {units(estimate.total,coin)} {coin}</strong></p>
   {done?<output role="status">Simulation finished. No funds moved. Your selections are unchanged.</output>:
    <><small>Quote expires in {Math.ceil((created+120000-now)/1000)} seconds.</small>
    <button onClick={()=>{const time=Date.now();tick(time);if(validQuote(created,time))complete(true)}}>Confirm simulation</button></>}
   <button onClick={()=>{start(null);complete(false)}}>{done?"Reset simulation":"Cancel quote"}</button>
  </>}
 </details>
}
