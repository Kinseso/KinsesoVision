import {handleCallback} from "@vercel/queue"
import {parseTick} from "@/trust/background"
import {siteSecret} from "@/trust/signing"
import {activeMember} from "@/trust/dispatch"
import {preview} from "@/trust/storage"
export const runtime="nodejs"

const consume=handleCallback(async message=>{
 const secret=siteSecret()
 const tick=secret&&parseTick(secret,message)
 if(!tick||!await activeMember(tick.owner))return
 const response=await preview(new Request("https://www.kinsesogroups.co.uk/api/v1/watch",{
  method:"POST",headers:{"oai-authenticated-user-id":tick.owner},body:"{}"
 }),undefined,{tick})
 if(response.status>=500)throw Error("Check unavailable")
},{retry:(_,meta)=>meta.deliveryCount>=3?{acknowledge:true}:{afterSeconds:15}})

export async function POST(req:Request){return consume(req)}
