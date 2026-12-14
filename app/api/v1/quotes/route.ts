import {getServerSession} from "next-auth"
import {authOptions} from "@/app/lib/auth"
export const dynamic="force-dynamic"
export async function GET(){
 if(!(await getServerSession(authOptions))?.user)return Response.json({}, {status:401})
 try{
  const r=await fetch("https://api.kraken.com/0/public/Ticker?pair=XBTGBP,ETHGBP",{next:{revalidate:30},signal:AbortSignal.timeout(4500)})
  if(!r.ok)throw Error()
  const {result,error}=await r.json()
  const time=Date.parse(r.headers.get("date")||"")
  if(!Array.isArray(error)||error.length||!Number.isFinite(time)||Math.abs(Date.now()-time)>90000)throw Error()
  const quotes=["BTC","ETH"].map(symbol=>{
   const row=symbol==="BTC"?result.XXBTZGBP??result.XBTGBP:result.XETHZGBP??result.ETHGBP
   const bid=Number(row.b[0]),ask=Number(row.a[0])
   if(!(bid>0&&ask>=bid&&Number.isFinite(ask)))throw Error()
   return {symbol,bid,ask}
  })
  return Response.json({quotes,time},{headers:{"Cache-Control":"private, no-store"}})
 }catch{return Response.json({message:"Kraken quotes unavailable"},{status:503})}
}
