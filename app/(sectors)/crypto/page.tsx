"use client"
import Wallet from "@/app/Wallet"
import {useSession} from "next-auth/react"
import {useState} from "react"
export default function CryptoPage(){
 const {data,status}=useSession()
 const [message,show]=useState("Practice trades use sample prices. Market references are separate.")
 const [snapshot,setSnapshot]=useState("")
 async function quotes(){
  setSnapshot("Checking Kraken…")
  try{
   const r=await fetch("/api/v1/quotes")
   if(!r.ok)throw Error()
   const {quotes,time}=await r.json()
   const money=new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"})
   setSnapshot("Kraken snapshot · "+new Date(time).toLocaleString("en-GB")+" · "+quotes.map((q:{symbol:string,bid:number,ask:number})=>q.symbol+" bid "+money.format(q.bid)+" / ask "+money.format(q.ask)).join(" · "))
  }catch{setSnapshot("Kraken unavailable. Try Coinbase prices.")}
 }
 const id=(data?.user as {id?:string})?.id
 async function rates(){
   show("Checking prices…")
   try{
     const r=await fetch("/api/v1/markets")
     if(!r.ok)throw Error()
     const {prices,retrieved}=await r.json()
     show("Coinbase GBP reference · "+(retrieved||"Time unavailable")+" · "+Object.entries(prices).map(([k,v])=>k+" £"+Number(v).toFixed(3)).join(" · "))
   }catch{show("Market reference unavailable. Paper trading still works.")}
 }
 if(status==="loading")return <p>Checking account…</p>
 if(!id)return <p className="p-8"><a className="underline" href="/login">Sign in to open your practice portfolio</a></p>
 return <>
 <div className="p-4 text-sm bg-slate-900"><div className="flex flex-wrap gap-5 text-teal-300">
 <button onClick={rates}>Coinbase GBP prices</button><button onClick={quotes}>Kraken bid and ask</button><a href="/trust/creators?view=advertise">Fund a test campaign</a><a href="/payments">Payments</a></div>
 <p className="mt-2" role="status">{message}</p><p role="status">{snapshot}</p><Wallet/></div>
 <iframe key={id} title="Kinseso Crypto • Paper trading" src={"/terminal/index.html#"+encodeURIComponent(id)} style={{display:"block",width:"100%",height:"max(640px,80dvh)",border:0}}/>
 </>
}
