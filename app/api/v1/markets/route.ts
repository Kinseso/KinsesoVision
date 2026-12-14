import {getServerSession} from "next-auth"
import {authOptions} from "@/app/lib/auth"
export const dynamic="force-dynamic"
export async function GET(){
 if(!(await getServerSession(authOptions))?.user)return Response.json({message:"Sign in required"},{status:401})
 try{
  const r=await fetch("https://api.coinbase.com/v2/exchange-rates?currency=GBP",{next:{revalidate:60},signal:AbortSignal.timeout(4000)})
  if(!r.ok)throw Error()
  const time=Date.parse(r.headers.get("date")||"")
  if(!Number.isFinite(time)||Math.abs(Date.now()-time)>120000)throw Error()
  const {data}=await r.json()
  if(data.currency!=="GBP")throw Error()
  const prices=Object.fromEntries(["BTC","ETH","SOL","XRP","ADA","DOGE"].map(symbol=>{
    const price=1/Number(data.rates[symbol])
    if(!Number.isFinite(price)||price<=0)throw Error()
    return [symbol,price]
  }))
  return Response.json({prices,source:"Coinbase",retrieved:new Date(time).toISOString()},{headers:{"Cache-Control":"private, no-store"}})
 }catch{return Response.json({message:"Market reference unavailable"},{status:503})}
}
