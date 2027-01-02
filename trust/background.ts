import {createHash,ECDH} from "node:crypto"
import type {DatabaseSync} from "node:sqlite"
import {decrypt,encrypt,pair} from "./signing.ts"

export type Subscription={endpoint:string;keys:{auth:string;p256dh:string}}
export type Signal="security-test"|"test"|"call"|"camera"|"delivery"|"security"
export type Tick={owner:string;device:string;episode:string;issued:number}
export type Delivery={owner:string;subscription:Subscription;type:Signal;id:string;created:number}
const digest=(s:string)=>createHash("sha256").update(s).digest("hex")
const period=90*86400000
const fail=(status:number,message:string):never=>{throw {status,message}}
function valid(input:unknown,len:number){
 return typeof input==="string"&&input.length<100&&Buffer.from(input,"base64url").length===len&&Buffer.from(input,"base64url").toString("base64url")===input
}
export function subscription(input:Subscription){
 const endpoint=input?.endpoint,auth=input?.keys?.auth,p256dh=input?.keys?.p256dh
 // Exact HTTPS push origins only. Disallow ports, credentials, URL escapes and redirects.
 if(typeof endpoint!=="string"||endpoint.length>2048||
  !/^https:\/\/(?:fcm\.googleapis\.com\/(?:fcm\/send|wp\/[^/]+)|updates\.push\.services\.mozilla\.com\/wpush\/v[12]|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)\/[A-Za-z0-9_:=.-]{18,}$/.test(endpoint)||
  !valid(auth,16)||!valid(p256dh,65)||Buffer.from(p256dh,"base64url")[0]!==4)
  return fail(400,"Unsupported push subscription.")
 try{ECDH.convertKey(Buffer.from(p256dh,"base64url"),"prime256v1")}
 catch{return fail(400,"Invalid subscription key.")}
 return {endpoint,keys:{auth,p256dh}}
}
export function parseTick(secret:string,message:unknown,now=Date.now()):Tick|undefined{
 if(typeof message!=="string"||message.length>1500)return
 try{
  const t=decrypt(secret,"watch",message)
  if([t.owner,t.device,t.episode].every(x=>typeof x==="string"&&x.length>0)&&
     Number.isSafeInteger(t.issued)&&now-t.issued>=30000&&now-t.issued<=300000)return t
 }catch{/* Invalid, expired or from another environment. */}
}
type Row={id:string;body:string;created:number}
export function background(db:DatabaseSync,secret:string,enabled:boolean,deliver:(d:Delivery)=>void,
  schedule?: (message:string,key:string)=>void,now=Date.now()){
 const {publicKey}=pair(secret,"browser-alerts")
 const rows=(owner:string)=>db.prepare("SELECT id,body,created FROM records WHERE tenant=? AND kind='browser' AND created>?").all(owner,now-period) as unknown as Row[]
 const allowed=(owner:string)=>enabled&&!db.prepare("SELECT 1 FROM records WHERE tenant=? AND kind='settings' AND id='me' AND json_extract(body,'$.alerts')=0").get(owner)
 const save=(owner:string,kind:string,id:string,body:object)=>db.prepare("INSERT OR REPLACE INTO records(tenant,kind,id,body,created) VALUES(?,?,?,?,?)").run(owner,kind,id,JSON.stringify(body),now)
 const read=(owner:string,kind:string,id:string)=>db.prepare("SELECT body,created FROM records WHERE tenant=? AND kind=? AND id=?").get(owner,kind,id) as Row|undefined
 function send(owner:string,type:Signal,id?:string){
  if(!allowed(owner))return 0
  const rate=type==="security-test"?"test":type
  const last=read(owner,"push-rate",rate)
  if(last&&now-last.created<(type==="camera"?15000:60000))return 0
  let sent=0
  for(const row of rows(owner)){
   if(id&&row.id!==id)continue
   try{
    const data=decrypt(secret,"browser/"+owner,JSON.parse(row.body).box)
    if((type==="call"&&!data.calls)||(type==="delivery"&&!data.delivery)||((type==="security"||type==="security-test")&&data.security!==true))continue
    deliver({owner,type,id:row.id,created:row.created,subscription:subscription(data.sub)})
    sent++
   }catch{/* Unreadable registrations expire or can be removed and replaced. */}
  }
  if(sent)save(owner,"push-rate",rate,{})
  return sent
 }
 return {
  action(owner:string,method:string,data:any,id?:string){
   db.prepare("DELETE FROM records WHERE (kind='browser' AND created<=?) OR (kind IN ('push-rate','push-timer') AND created<=?)").run(now-period,now-300000)
   const state=()=>({publicKey,enabled:allowed(owner),watchdog:!!schedule,devices:rows(owner).map(r=>({id:r.id,until:r.created+period,calls:JSON.parse(r.body).calls===true,delivery:JSON.parse(r.body).delivery===true,security:JSON.parse(r.body).security===true}))})
   if(method==="GET"&&!id)return state()
   if(method==="DELETE"&&id){
    if(id==="all")db.prepare("DELETE FROM records WHERE tenant=? AND kind='browser'").run(owner)
    else db.prepare("DELETE FROM records WHERE tenant=? AND kind='browser' AND id=?").run(owner,id)
    return state()
   }
   if(method==="POST"&&id==="security-test"){
    if(!allowed(owner))return fail(403,"Enable alerts in settings first.")
    if(!data||Object.keys(data).length!==2||data.consent!==true||
       typeof data.id!=="string"||!(/^[a-f0-9]{64}$/).test(data.id))
      return fail(400,"Confirm the test for your current connected device.")
    if(!send(owner,"security-test",data.id))
      return fail(429,"Check your saved security alert preference and device, or retry in a minute.")
    return {requested:true}
   }
   if(method!=="POST"||id)return fail(405,"Invalid action.")
   if(!allowed(owner))return fail(403,"Enable alerts in settings first.")
   if(data.action==="test"){
    if(typeof data.id!=="string"||!send(owner,"test",data.id))return fail(429,"Check the connection and try again in a minute.")
    return state()
   }
   if(data.action!=="enable")return fail(400,"Select an action.")
   const sub=subscription(data.subscription),key=digest(sub.endpoint)
   if(!read(owner,"browser",key)&&rows(owner).length>=3)return fail(409,"Disconnect another device first. Up to three devices are supported.")
   const calls=data.calls===true,delivery=data.delivery===true,security=data.security===true
   // A shared browser only receives alerts for the last member who explicitly enabled it.
   db.prepare("DELETE FROM records WHERE kind='browser' AND id=?").run(key)
   save(owner,"browser",key,{calls,delivery,security,box:encrypt(secret,"browser/"+owner,{sub,calls,delivery,security})})
   return state()
  },
  event(owner:string,type:"call"|"camera"|"delivery"|"security"){send(owner,type)},
  watch(owner:string,device:string,episode:string){
   if(!schedule||!allowed(owner)||!rows(owner).length)return
   const prior=read(owner,"push-timer",device)
   if(prior&&now-prior.created<30000&&JSON.parse(prior.body).episode===episode)return
   const token=encrypt(secret,"watch",{owner,device,episode,issued:now})
   save(owner,"push-timer",device,{episode})
   schedule(token,digest(token))
  },
  active(t:Tick){
   const row=read(t.owner,"devices",t.device)
   if(!row||!allowed(t.owner)||!rows(t.owner).length)return false
   const d=JSON.parse(row.body)
   return !!d.armed&&!d.revoked&&d.episode===t.episode&&now-d.lastSeen>30000
  }
 }
}
