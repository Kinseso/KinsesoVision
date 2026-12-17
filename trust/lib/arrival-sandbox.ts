import {z} from "zod"
import {organisations,fields} from "./arrival-options.ts"
export const previewRequest=z.object({
 consent:z.string().uuid(),recipient:z.enum(organisations)
}).strict()
const allowed=z.array(z.enum(fields)).min(1).max(3)
export function previewFor(grant:Record<string,unknown>,recipient:string,now:number){
 const scope=allowed.safeParse(grant.attributes)
 if(!scope.success||!organisations.some(x=>x===recipient)||grant.recipient!==recipient||
   grant.purpose!=="Gateway referral"||grant.withdrawn||!Number.isSafeInteger(grant.expires)||
   Number(grant.expires)<=now)return null
 return {
  sandbox:true,recipient,purpose:"Gateway referral",expires:grant.expires,
  fields:scope.data,identityVerified:false,checkIn:false,borderClearance:false,
  transmission:"none"
 }
}
