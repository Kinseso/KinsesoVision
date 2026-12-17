import {siteSecret,pair} from "@/trust/signing"
export const dynamic="force-dynamic"
export function GET(){
 const secret=siteSecret()
 if(!secret)return new Response(null,{status:503})
 return Response.json({publicKey:pair(secret,"case-report").publicKey,algorithm:"ECDSA P-256 SHA-256"},{headers:{"Cache-Control":"no-store"}})
}
