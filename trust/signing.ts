import {createCipheriv,createDecipheriv,createECDH,createPrivateKey,hkdfSync,randomBytes,sign} from "node:crypto"
import {reportBody,type Receipt} from "./lib/case-receipt.ts"

export function siteSecret(){
 return process.env.VERCEL_ENV==="preview"?process.env.TRUST_PREVIEW_SECRET:process.env.NEXTAUTH_SECRET
}
function key(secret:string,purpose:string){
 if(!secret)throw Error("Key unavailable")
 return Buffer.from(hkdfSync("sha256",secret,"kinseso/trustcloud/v1",purpose,32))
}
export function pair(secret:string,purpose:string){
 const curve=createECDH("prime256v1")
 const bytes=key(secret,purpose)
 curve.setPrivateKey(bytes)
 return {publicKey:curve.getPublicKey().toString("base64url"),privateKey:bytes.toString("base64url")}
}
export function encrypt(secret:string,context:string,data:unknown){
 const iv=randomBytes(12)
 const cipher=createCipheriv("aes-256-gcm",key(secret,"envelope/"+context),iv)
 const content=Buffer.concat([cipher.update(JSON.stringify(data)),cipher.final()])
 return Buffer.concat([iv,cipher.getAuthTag(),content]).toString("base64url")
}
export function decrypt(secret:string,context:string,token:string){
 const bytes=Buffer.from(token,"base64url")
 const cipher=createDecipheriv("aes-256-gcm",key(secret,"envelope/"+context),bytes.subarray(0,12))
 cipher.setAuthTag(bytes.subarray(12,28))
 return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString())
}
export function signReceipt(secret:string,r:Receipt){
 const {publicKey,privateKey}=pair(secret,"case-report")
 const point=Buffer.from(publicKey,"base64url")
 const signer=createPrivateKey({format:"jwk",key:{kty:"EC",crv:"P-256",d:privateKey,
   x:point.subarray(1,33).toString("base64url"),y:point.subarray(33).toString("base64url")}})
 const content=JSON.stringify(reportBody(r,true))
 return sign("sha256",Buffer.from(content),{key:signer,dsaEncoding:"ieee-p1363"}).toString("base64url")
}
