import {getServerSession} from "next-auth"
import {z} from "zod"
import {authOptions} from "@/app/lib/auth"
import {allowAttempt} from "@/app/lib/accountLimits"
import {customerCheckout,gatewayKeys} from "@/app/lib/gateway-sandbox"
import {customerInvite,customerRef,saveCustomerState} from "@/app/lib/member-bacs"
import {previewOrigin} from "@/app/lib/sandbox-return"
import {prisma} from "@/lib/prisma"

const input=z.object({action:z.enum(["start","status","close"])}).strict()
const reply=(data:object,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}})
export async function POST(req:Request){
 if(!gatewayKeys(process.env).gocardless)return reply({},404)
 const site=new URL(req.url).origin
 if(req.headers.get("origin")!==site||req.headers.get("content-type")!=="application/json")return reply({},403)
 const origin=previewOrigin(process.env,site)
 if(!origin||process.env.VERCEL==="1"&&origin!==site)return reply({},403)
 const ref=customerRef(process.env,(await getServerSession(authOptions))?.user)
 if(!ref)return reply({},403)
 const parsed=input.safeParse(await req.json().catch(()=>null))
 if(!parsed.success)return reply({},400)
 const {action}=parsed.data
 try{
   const invite=await customerInvite(prisma,ref)
   if(!invite)return reply({},403)
   if(!await allowAttempt(action==="status"?"sandboxReview":"readiness",ref,req.headers))return reply({},429)
   const data=await customerCheckout(process.env,invite,action,origin,
     (request,closed)=>saveCustomerState(prisma,ref,request,closed))
   return reply(data)
 }catch{return reply({},502)}
}
