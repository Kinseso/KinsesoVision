import {createHmac,timingSafeEqual} from "node:crypto"
export function validStripeSignature(raw:string,header:string,secret:string,now=Date.now()){
 const fields=header.split(",").map(x=>x.trim().split("="))
 const stamps=fields.filter(x=>x[0]==="t")
 if(stamps.length!==1||!/^\d+$/.test(stamps[0][1]||""))return false
 const stamp=stamps[0][1]
 if(Math.abs(now/1000-Number(stamp))>300)return false
 const expected=createHmac("sha256",secret).update(stamp+"."+raw).digest()
 return fields.some(([k,v])=>k==="v1"&&/^[a-f0-9]{64}$/i.test(v||"")&&timingSafeEqual(expected,Buffer.from(v,"hex")))
}
