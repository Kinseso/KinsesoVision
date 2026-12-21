import {getServerSession} from "next-auth"
import {readFile} from "node:fs/promises"
import {join} from "node:path"
import {authOptions} from "@/app/lib/auth"
import {allowAttempt} from "@/app/lib/accountLimits"
import {answer,computerRequest,type Desktop} from "@/trust/desktop"
import {siteSecret} from "@/trust/signing"
import {preview} from "@/trust/storage"
import {partBytes} from "@/trust/lib/video-files"

export const runtime="nodejs"
export const dynamic="force-dynamic"
export async function GET(){
 const code=await readFile(join(process.cwd(),"scripts","trustcloud-backup.py"),"utf8")
 return new Response(code,{headers:{
  "Content-Type":"application/octet-stream","Content-Disposition":'attachment; filename="TrustCloud-Backup.py"',
  "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"
 }})
}
async function route(req:Request){
 const url=new URL(req.url)
 const action=url.searchParams.get("action")
 const denied=()=>answer({error:"Sign in or pair this computer again."},401)
 const size=Number(req.headers.get("content-length"))
 if(!Number.isSafeInteger(size)||size<=0||size>(action==="bytes"?partBytes:1024))return answer({error:"Invalid upload size."},413)
 try{
  let desktop:Desktop
  if(action==="status"||action==="issue"||action==="revoke"){
   if(req.method!=="POST"||req.headers.has("authorization")||req.headers.get("origin")!==url.origin)return answer({error:"Invalid origin."},403)
   const session=await getServerSession(authOptions)
   const member=(session?.user as {id?:string})?.id
   if(!member)return denied()
   if(action==="issue"&&!await allowAttempt("link","desktop:"+member,req.headers))return answer({error:"Please wait before creating another code."},429)
   desktop={action,member}
  }else{
   const access=computerRequest(req,siteSecret()||"")
   if(!access)return denied()
   desktop=access
  }
  const body=await req.arrayBuffer()
  if(body.byteLength!==size)return answer({error:"Incomplete request."},400)
  return await preview(new Request(req.url,{method:req.method,body}),undefined,{desktop})
 }catch{return answer({error:"Cannot confirm backup. Keep your original."},503)}
}
export {route as POST,route as PUT}
