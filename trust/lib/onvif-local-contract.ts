// A pure policy contract for a future native/local gateway adapter.
// No network API, credentials, discovery, SOAP, socket or actual device support.
// Do not import this into a cloud route or execute a request from this contract.
export type LocalIdentity={model:string;firmware:string}
export type ReadOperation="preview-read"|"recording-list-read"|"recorded-media-read"
export type LocalPlan={origin:string;endpoint:string;model:string;firmware:string;operations:ReadOperation[];writes:readonly [];requiresVerifiedTLS:true}
export type Claim={
 identity:LocalIdentity
 profiles:readonly ("T"|"G")[]
 services:readonly ("media"|"recording"|"search"|"replay")[]
 tlsVerified:boolean
 peerOrigin:string
}
function privateOrigin(raw:string):{origin:string;endpoint:string}|null{
 // Only an explicit canonical RFC1918 IPv4 literal to a documented HTTPS path.
 // No DNS/rebinding, redirects, loopback, public/metadata IPs, credentials, query
 // fragments, traversal or encoded path reinterpretation in this first contract.
 if(typeof raw!=="string"||raw.length>240)return null
 const match=/^https:\/\/([0-9]{1,3}(?:\.[0-9]{1,3}){3})(?::([0-9]{1,5}))?(\/[A-Za-z0-9._/-]+)$/.exec(raw)
 if(!match)return null
 const parts=match[1].split(".")
 if(parts.some(p=>String(Number(p))!==p||Number(p)>255))return null
 const [a,b]=parts.map(Number)
 if(!(a===10||(a===172&&b>=16&&b<=31)||(a===192&&b===168)))return null
 const port=match[2]?Number(match[2]):443
 if(port<1||port>65535||match[3].includes("//")||match[3].split("/").some(p=>p==="."||p===".."))return null
 try{
  const url=new URL(raw)
  return {origin:url.origin,endpoint:url.href}
 }catch{return null}
}
const label=(v:string)=>typeof v==="string"&&v.length>0&&v.length<=48&&/^[A-Za-z0-9][A-Za-z0-9 ._()-]*$/.test(v)
export function negotiateLocalRead(input:{permission:boolean;identity:LocalIdentity;endpoint:string;claim:Claim}):LocalPlan|null{
 if(input.permission!==true||!label(input.identity.model)||!label(input.identity.firmware))return null
 const address=privateOrigin(input.endpoint)
 const claim=input.claim
 if(!address||claim.tlsVerified!==true||claim.peerOrigin!==address.origin||
    claim.identity.model!==input.identity.model||claim.identity.firmware!==input.identity.firmware)return null
 const operations:ReadOperation[]=[]
 if(claim.profiles.includes("T")&&claim.services.includes("media"))operations.push("preview-read")
 if(claim.profiles.includes("G")&&claim.services.includes("recording")&&claim.services.includes("search")&&claim.services.includes("replay"))operations.push("recording-list-read","recorded-media-read")
 return {...address,...input.identity,operations,writes:[],requiresVerifiedTLS:true}
}
