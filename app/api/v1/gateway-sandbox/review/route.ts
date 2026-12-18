import {getServerSession} from "next-auth"
import {authOptions,reference} from "@/app/lib/auth"
import {allowAttempt} from "@/app/lib/accountLimits"
import {rehearsal} from "@/app/lib/gateway-sandbox"
import {gatewayReview,reviewSlots,type Rehearsal} from "@/app/lib/gateway-review"
import {hostedReport} from "@/app/lib/bacs-monitor"
import {prisma} from "@/lib/prisma"

const reply=(data:object,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}})
export async function POST(req:Request){
 if(!rehearsal(process.env))return reply({error:"Sandbox unavailable."},404)
 if(req.headers.get("origin")!==new URL(req.url).origin||req.headers.get("content-type")!=="application/json")
  return reply({error:"Invalid origin or request."},403)
 const user=(await getServerSession(authOptions))?.user as {id?:string;staffVerified?:boolean;adminVerified?:boolean}|undefined
 if(!user?.id||!user.staffVerified||!user.adminVerified)return reply({error:"Administrator verification required."},403)
 const owner=reference(user.id)
 // Read-only loads on return or exit must not consume the quota for starting a test.
 if(!owner||!await allowAttempt("sandboxReview",owner,req.headers))return reply({error:"Please wait before checking again."},429)
 try{
  const slots=reviewSlots(owner)
  const [table]=await prisma.$queryRaw<{ready:boolean}[]>`SELECT to_regclass('public."GatewayRehearsal"') IS NOT NULL AS ready`
  const rows=table.ready?await prisma.$queryRaw<Rehearsal[]>`SELECT slot,ref,state FROM "GatewayRehearsal" WHERE slot=ANY(${slots}::text[])`:[]
  const [review,hosted]=await Promise.all([gatewayReview(process.env,owner,rows),hostedReport(process.env,prisma)])
  return reply({...review,hosted})
 }catch{return reply({error:"Could not read the sandbox history. Try again later."},502)}
}
