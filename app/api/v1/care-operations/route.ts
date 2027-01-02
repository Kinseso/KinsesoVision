import {getServerSession} from "next-auth"
import {authOptions} from "@/app/lib/auth"
import {preview} from "@/trust/storage"
export const runtime="nodejs"
export const dynamic="force-dynamic"
async function route(req:Request){
 const fail=(message:string,status:number)=>Response.json({message},{status,headers:{"Cache-Control":"private, no-store"}})
 const session=await getServerSession(authOptions)
 const member=session?.user as {id?:string;staffVerified?:boolean;adminVerified?:boolean;chiefVerified?:boolean}|undefined
 if(!member?.id)return fail("Sign in required",401)
 // Compare the currently rendered personal session, never use this value as the tenant selector.
 if(req.headers.get("x-kv-care-session")!==member.id)return fail("Session changed. Reload the rehearsal.",409)
 if(member.staffVerified||member.adminVerified||member.chiefVerified)return fail("Switch to your personal member session. Platform staff status grants no care-home access.",403)
 if(req.method!=="GET"&&req.headers.get("origin")!==new URL(req.url).origin)return fail("Invalid origin",403)
 if(req.method==="PUT"&&!req.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Use the fixed rehearsal form",415)
 const headers=new Headers(req.headers)
 // Never trust a tenant, worker identity or administrator supplied by the caller.
 headers.set("oai-authenticated-user-id",member.id)
 headers.delete("x-worker-key")
 headers.delete("x-kv-care-session")
 // Read and bound the body before handing it to the metadata transaction.
 try{
  let body:ArrayBuffer|undefined
  if(req.method==="PUT"){
   const stream=req.body?.getReader()
   if(!stream)return fail("Rehearsal choices required",400)
   const chunks:Uint8Array[]=[];let size=0
   while(true){
    const part=await stream.read()
    if(part.done)break
    size+=part.value.byteLength
    if(size>1024){await stream.cancel();return fail("Request too large",413)}
    chunks.push(part.value)
   }
   const bytes=new Uint8Array(size);let offset=0
   for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
   body=bytes.buffer
  }
  // Only the verified member's private record, no organisation or admin scope.
  return await preview(new Request(req.url,{method:req.method,headers,body}))
 }catch{return fail("Rehearsal storage unavailable. Try again later.",503)}
}
export {route as GET,route as PUT,route as DELETE}
