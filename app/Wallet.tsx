"use client"
import {useState,useEffect,useRef} from "react"
type Provider={request:(arg:{method:string;params?:string[]})=>Promise<unknown>;on?:(event:string,f:()=>void)=>void;removeListener?:(event:string,f:()=>void)=>void}
const provider=()=>(window as Window & {ethereum?:Provider}).ethereum
export default function Wallet(){
 const [label,say]=useState(""),[busy,lock]=useState(false),seq=useRef(0)
 useEffect(()=>{
  const p=provider(),reset=()=>{seq.current++;lock(false);say("Wallet changed. Refresh to see the new balance.")}
  const names=["accountsChanged","chainChanged","disconnect"]
  names.forEach(n=>p?.on?.(n,reset))
  return ()=>{seq.current++;names.forEach(n=>p?.removeListener?.(n,reset))}
 },[])
 async function connect(){
  const p=provider()
  if(!p)return say("No browser wallet detected. Paper trading is available below.")
  const version=++seq.current
  lock(true);say("Waiting for wallet…")
  try{
   const accounts=await p.request({method:"eth_requestAccounts"})
   if(!Array.isArray(accounts)||!/^0x[a-f0-9]{40}$/i.test(accounts[0]))throw Error()
   if(await p.request({method:"eth_chainId"})!=="0x1")throw Error("network")
   const amount=await p.request({method:"eth_getBalance",params:[accounts[0],"latest"]})
   if(typeof amount!=="string"||!/^0x[a-f0-9]{1,64}$/i.test(amount)||await p.request({method:"eth_chainId"})!=="0x1")throw Error()
   const digits=BigInt(amount).toString().padStart(19,"0")
   if(version===seq.current)say(accounts[0].slice(0,6)+"…"+accounts[0].slice(-4)+" · "+digits.slice(0,-18)+"."+(digits.slice(-18).replace(/0+$/,"")||"0")+" ETH")
  }catch(e){if(version===seq.current)say((e as Error).message==="network"?"Select Ethereum Mainnet in your wallet and retry.":"Wallet unavailable or permission declined.")}
  finally{if(version===seq.current)lock(false)}
 }
 return <details className="py-3"><summary>Ethereum wallet · read only</summary>
 <p>Share your public address with this page to read your ETH balance. No signatures, transfers or deposits. Paper trades stay separate.</p>
 <button disabled={busy} className="p-2 text-teal-200" onClick={connect}>Connect or refresh</button>
 <button className="p-2" onClick={()=>{seq.current++;lock(false);say("")}}>Clear display</button>
 <output role="status">{label}</output></details>
}
