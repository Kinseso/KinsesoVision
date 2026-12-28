import {createHash} from "node:crypto"
import {readQuery,liveSearch} from "@/app/browser-engine/sources"

const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{
 "Cache-Control":"private, no-store","X-Robots-Tag":"noindex",
 ...(status===429?{"Retry-After":"60"}:{})
}})
// A bounded per-instance budget, independent of account state. No query history or raw IP logs.
const counts=new Map<string,number>()
let reset=0,total=0,pending=0
function allow(request:Request){
 if(Date.now()>=reset){counts.clear();total=0;reset=Date.now()+60000}
 const address=process.env.VERCEL?request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim():"local"
 const key=createHash("sha256").update(String(reset)+(address||"shared")).digest("hex")
 const used=counts.get(key)||0
 if(used>=30||total>=120||pending>=12)return false
 counts.set(key,used+1)
 total++
 return true
}
export async function POST(request:Request){
 const site=request.headers.get("sec-fetch-site")
 if((site&&site!=="same-origin")||request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"Origin denied"},403)
 if(request.headers.get("content-type")?.split(";")[0]!=="application/json")return reply({error:"Use JSON"},415)
 if(!allow(request))return reply({error:"Search limit reached. Try again in a minute."},429)
 pending++
 try{
  const query=await readQuery(request).catch(()=>null)
  if(!query)return reply({error:"Check your search text."},400)
  return reply(await liveSearch(query,request.signal))
 }finally{pending--}
}
