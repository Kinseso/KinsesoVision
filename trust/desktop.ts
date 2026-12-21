import {createHash,createHmac,randomBytes,timingSafeEqual} from "node:crypto"
import type {DatabaseSync} from "node:sqlite"
import {z} from "zod"
import {importBytes,isFormat,partBytes,partCount} from "./lib/video-files.ts"

const minute=60_000
const digest=(value:string)=>createHash("sha256").update(value).digest("hex")
const sign=(key:string,value:string)=>createHmac("sha256",key).update("vault-desktop-v1:"+value).digest()
export const answer=(body:object,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}})
const denied=()=>answer({error:"Connection ended. Pair this computer again."},401)
const bad=()=>answer({error:"Invalid backup request."},400)
type Web={action:"issue"|"status"|"revoke";member:string}
type Computer={action:"connect"|"stop"|"check"|"init"|"bytes"|"complete";credential:string}
export type Desktop=Web|Computer
type Grant={state:"pending"|"connected";expires:number;binding:string;lastSeen?:number;lastVerified?:number;pending?:string}

// Check the server signature before a request can reach storage. Only a digest
// of the current code or upload credential is retained under the account.
function issue(secret:string,kind:"pair"|"upload",expires:number){
 const value=[kind,expires,randomBytes(18).toString("base64url")].join(".")
 return value+"."+sign(secret,value).subarray(0,18).toString("base64url")
}
export function computerRequest(request:Request,secret:string):Computer|null{
 const query=new URL(request.url).searchParams
 const action=query.get("action")
 if(action!=="connect"&&action!=="stop"&&action!=="check"&&action!=="init"&&action!=="bytes"&&action!=="complete")return null
 if(request.headers.has("cookie")||request.headers.has("origin")||request.method!==(action==="bytes"?"PUT":"POST"))return null
 const token=request.headers.get("authorization")?.match(/^Bearer ((pair|upload)\.(\d{13})\.[\w-]{24})\.([\w-]{24})$/)
 if(!secret||!token||token[2]!== (action==="connect"?"pair":"upload")||Number(token[3])<=Date.now())return null
 const expected=sign(secret,token[1]).subarray(0,18).toString("base64url")
 if(!timingSafeEqual(Buffer.from(token[4]),Buffer.from(expected)))return null
 return {action,credential:digest(token[1]+"."+token[4])}
}
export function desktopOwner(db:DatabaseSync,access:Desktop){
 if("member" in access)return access.member
 const row=db.prepare("SELECT tenant FROM records WHERE kind='desktop-backup' AND id=?").get(access.credential)
 return typeof row?.tenant==="string"?row.tenant:null
}

const meta=z.object({
 sha256:z.string().regex(/^[a-f0-9]{64}$/),ext:z.string().refine(isFormat),
 bytes:z.number().int().min(32).max(importBytes),
 capture:z.number().int().positive().max(8640000000000000)
}).strict()

// Run under the same transaction lock as imports. Revocation and code exchange
// are serialized with every part. Never forward client paths or identity headers.
export async function desktopBackup(db:DatabaseSync,access:Desktop,user:string|null,secret:string,
 request:Request,enabled:boolean,account:()=>Promise<{password:string;revision:number}|null>,
 run:(request:Request)=>Promise<Response>){
 if(!user||!secret)return denied()
 const now=Date.now()
 const row=db.prepare("SELECT id,body FROM records WHERE tenant=? AND kind='desktop-backup'").get(user)
 const grant:Grant|undefined=row?JSON.parse(String(row.body)):undefined
 const remove=()=>db.prepare("DELETE FROM records WHERE tenant=? AND kind='desktop-backup'").run(user)
 const save=(id:string,item:Grant)=>{
  remove()
  db.prepare("INSERT INTO records(tenant,kind,id,body,created) VALUES(?,'desktop-backup',?,?,?)").run(user,id,JSON.stringify(item),now)
 }
 const owner=digest(user)
 const web="member" in access
 const action=access.action
 const inactive=()=>answer({state:"off"})
 if(web){
  const data=await request.json().catch(()=>null)
  if(data?.owner!==owner)return answer({error:"Account changed. Reload the Vault."},403)
  if(action==="revoke"){remove();return inactive()}
  if(action==="issue"&&data?.consent!==true)return bad()
 }else{
  if(!row||access.credential!==row.id||!grant||grant.expires<=now)return denied()
  if(action==="stop"){remove();return inactive()}
 }
 const current=await account()
 if(!current)return denied()
 const binding=sign(secret,JSON.stringify([user,current.password,current.revision])).toString("hex")
 if(!grant||grant.expires<=now||grant.binding!==binding){
  if(row)remove()
  if(!web)return denied()
  if(action==="status")return inactive()
 }else{
  if(action==="issue")return answer({error:"Disconnect the existing helper first."},409)
  if(action==="status")return answer({state:grant.state,expires:grant.expires,lastSeen:grant.lastSeen,lastVerified:grant.lastVerified})
 }
 if(!enabled)return answer({error:"Folder uploads are not available right now."},403)
 if(action==="issue"){
  const expires=now+10*minute
  const code=issue(secret,"pair",expires)
  save(digest(code),{state:"pending",expires,binding})
  return answer({state:"pending",expires,code})
 }
 if(web||!grant||!row)return denied()
 if(action==="connect"){
  if(grant.state!=="pending")return denied()
  const expires=now+24*60*minute
  const key=issue(secret,"upload",expires)
  save(digest(key),{state:"connected",expires,binding,lastSeen:now})
  return answer({key,expires})
 }
 if(grant.state!=="connected")return denied()
 const touch=()=>{
  grant.lastSeen=now
  db.prepare("UPDATE records SET body=? WHERE tenant=? AND kind='desktop-backup' AND id=?").run(JSON.stringify(grant),user,access.credential)
 }
 if(action==="check"){
  if(now-(grant.lastSeen||0)>=minute)touch()
  return answer({expires:grant.expires})
 }
 const headers=new Headers({"oai-authenticated-user-id":user,"content-type":"application/json"})
 let route:string,body:string|ArrayBuffer
 if(action==="init"){
  const result=meta.safeParse(await request.json().catch(()=>null))
  if(!result.success)return bad()
  body=JSON.stringify({...result.data,source:"Watched folder",owner,consent:true})
  route="init"
 }else{
  const query=new URL(request.url).searchParams
  const id=query.get("id")
  if(!id||id!==grant.pending||!z.string().uuid().safeParse(id).success)return bad()
  if(action==="bytes"){
   const part=query.get("part")
   if(!part||!/^\d$/.test(part)||Number(part)>=partCount(importBytes))return bad()
   body=await request.arrayBuffer()
   if(!body.byteLength||body.byteLength>partBytes)return bad()
   headers.set("content-type","application/octet-stream")
   headers.set("content-length",String(body.byteLength))
   route=id+"/bytes?part="+part
  }else if(action==="complete"){
   body="{}"
   route=id+"/complete"
  }else return bad()
 }
 const result=await run(new Request("https://vault.invalid/api/v1/imports/"+route,{
  method:action==="bytes"?"PUT":"POST",headers,body
 }))
 if(!result.ok)return answer({error:"Import could not be confirmed."},result.status)
 const {data}=await result.json()
 if(action==="bytes")return answer({parts:data.parts})
 const {id,status,parts,sha256,bytes,verified,until}=data
 if(status==="Verified"){delete grant.pending;grant.lastVerified=now}
 else grant.pending=id
 touch()
 return answer({id,status,parts,sha256,bytes,verified,until})
}
