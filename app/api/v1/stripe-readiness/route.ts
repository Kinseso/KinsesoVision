import {getServerSession} from "next-auth"
import {authOptions} from "@/app/lib/auth"
import {allowAttempt} from "@/app/lib/accountLimits"
import {stripeConfig,stripeRequest} from "@/app/lib/stripe-billing"

export const dynamic="force-dynamic"
const reply=(body:object,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}})
export async function POST(req:Request){
 if(req.headers.get("origin")!==new URL(req.url).origin)return reply({error:"Origin required"},403)
 const user=(await getServerSession(authOptions))?.user as {id?:string;staffVerified?:boolean;adminVerified?:boolean}|undefined
 if(!user?.id||user.staffVerified!==true||user.adminVerified!==true)return reply({error:"Administrator required"},403)
 if(!await allowAttempt("readiness",user.id,req.headers))return reply({error:"Check unavailable. Retry later."},429)
 try{
  const {isLive}=stripeConfig()
  const a=await stripeRequest("account")
  const r=a?.requirements
  if(a?.object!=="account"||typeof a.charges_enabled!=="boolean"||typeof a.payouts_enabled!=="boolean"||
   !["currently_due","past_due","pending_verification"].every(k=>Array.isArray(r?.[k])))throw Error()
  return reply({mode:isLive?"Live":"Sandbox",charges:a.charges_enabled,payouts:a.payouts_enabled,
   due:r.currently_due.length,overdue:r.past_due.length,pending:r.pending_verification.length,
   checkedAt:new Date().toISOString()})
 }catch{return reply({error:"Status unavailable. Check Stripe directly."},503)}
}
