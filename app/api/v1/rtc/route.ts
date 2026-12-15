import {getServerSession} from "next-auth"
import {allowAttempt} from "@/app/lib/accountLimits"
import {authOptions} from "@/app/lib/auth"
export const dynamic="force-dynamic"
export async function POST(req:Request){
 if(req.headers.get("origin")!==new URL(req.url).origin)return new Response(null,{status:403})
 const user=(await getServerSession(authOptions))?.user as {id?:string}|undefined
 if(!user?.id)return new Response(null,{status:401})
 const {TURN_KEY_ID,TURN_API_TOKEN}=process.env
 const iceServers:RTCIceServer[]=[{urls:"stun:stun.cloudflare.com:3478"}]
 if(TURN_KEY_ID&&TURN_API_TOKEN&&await allowAttempt("relay",user.id,req.headers)){
  try{
   const r=await fetch("https://rtc.live.cloudflare.com/v1/turn/keys/"+encodeURIComponent(TURN_KEY_ID)+"/credentials/generate-ice-servers",{
    method:"POST",redirect:"error",headers:{Authorization:"Bearer "+TURN_API_TOKEN,"Content-Type":"application/json"},
    body:JSON.stringify({ttl:2100}),cache:"no-store",signal:AbortSignal.timeout(4500)})
   if(r.ok){
    const data=await r.json()
    for(const server of [data.iceServers].flat()){
     const urls=[server.urls].flat().filter((u:unknown)=>typeof u==="string"&&/^turns?:turn\.cloudflare\.com:(3478|443|80|5349)\?transport=(tcp|udp)$/.test(u))
     if(urls.length&&typeof server.username==="string"&&server.username&&typeof server.credential==="string"&&server.credential)iceServers.push({urls,username:server.username,credential:server.credential})
    }
   }
  }catch{}
 }
 return Response.json({iceServers},{headers:{"Cache-Control":"private, no-store"}})
}
