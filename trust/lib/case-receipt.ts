type Row={id:string;role:string;result:string;timeSource?:string;capture?:number;sha256?:string;until?:number}
export type Receipt={caseId:string;version:number;checked:number;complete:boolean;changed:boolean;days:number;canExtend:boolean;rows:Row[];signature?:string}
const iso=(t?:number)=>t?new Date(t).toISOString():null
export function reportBody(r:Receipt,signed=false){
 return {
  description:"TrustCloud recording check. This "+(signed?"signed":"unsigned")+" report contains no footage and does not establish when or where a scene occurred.",
  caseId:r.caseId,version:r.version,checkedUTC:iso(r.checked),allMatched:r.complete,retentionExtended:r.changed,
  clips:r.rows.map(x=>({id:x.id,role:x.role,result:x.result,...(x.timeSource?{fileModifiedUTC:iso(x.capture)}:{captureUTC:iso(x.capture)}),expiryUTC:iso(x.until),sha256:x.sha256??null}))
 }
}
function bytes(input:string){
 if(!/^[a-zA-Z0-9_-]{86,87}$/.test(input))throw Error("Invalid encoding")
 const raw=Uint8Array.from(atob(input.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0))
 if(btoa(String.fromCharCode(...raw)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")!==input)throw Error("Invalid encoding")
 return raw
}
export async function verifyReport(raw:string,publicKey:string){
 if(raw.length>64000)return false
 try{
  const {signature,...body}=JSON.parse(raw)
  if(typeof signature!=="string"||typeof body.allMatched!=="boolean"||!Array.isArray(body.clips))return false
  const key=await crypto.subtle.importKey("raw",bytes(publicKey),{name:"ECDSA",namedCurve:"P-256"},false,["verify"])
  return await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},key,bytes(signature),new TextEncoder().encode(JSON.stringify(body)))
 }catch{return false}
}
