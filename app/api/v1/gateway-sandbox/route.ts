import {previewOrigin} from "@/app/lib/sandbox-return"
import {randomBytes} from "node:crypto"
import {getServerSession} from "next-auth"
import {z} from "zod"
import {authOptions,reference} from "@/app/lib/auth"
import {allowAttempt} from "@/app/lib/accountLimits"
import {checkConnection,gatewayKeys,rehearsal,readCollections,runTrial,type Trial} from "@/app/lib/gateway-sandbox"
import {prisma} from "@/lib/prisma"

const input=z.object({
 action:z.enum(["trial","collections","connect"]).default("trial"),
 method:z.enum(["paypal","gocardless"]),
 tier:z.enum(["essential","professional","premium"])
}).strict()
const reply=(result:object,status=200)=>Response.json(result,{status,headers:{"Cache-Control":"private, no-store"}})

export async function POST(req:Request){
 if(!rehearsal(process.env))return reply({error:"Sandbox unavailable."},404)
 if(req.headers.get("origin")!==new URL(req.url).origin||req.headers.get("content-type")?.split(";")[0]!=="application/json")
   return reply({error:"Invalid origin or request."},403)
 const user=(await getServerSession(authOptions))?.user as {id?:string;staffVerified?:boolean;adminVerified?:boolean}|undefined
 if(!user?.id||!user.staffVerified||!user.adminVerified)return reply({error:"Administrator verification required."},403)
 const owner=reference(user.id)
 const fields=input.safeParse(await req.json().catch(()=>null))
 if(!owner||!fields.success)return reply({error:"Choose a provider and test plan."},400)
 const {method,tier}=fields.data
 const origin=previewOrigin(process.env,new URL(req.url).origin)
 if(!gatewayKeys(process.env)[method]||!origin)return reply({error:"Sandbox credentials or preview address unavailable."},503)
 if(!await allowAttempt("readiness",owner,req.headers))return reply({error:"Please wait before checking again."},429)
 const slot=owner+"-"+method+"-"+tier
 const lease=randomBytes(16).toString("hex")
 try{
  if(fields.data.action==="connect")return reply(await checkConnection(process.env,method))
  if(fields.data.action==="collections"){
   const [table]=await prisma.$queryRaw<{ready:boolean}[]>`SELECT to_regclass('public."GatewayRehearsal"') IS NOT NULL AS ready`
   const [row]=table.ready?await prisma.$queryRaw<{ref:string;state:Trial}[]>`
     SELECT ref,state FROM "GatewayRehearsal" WHERE slot=${slot}`:[]
   if(!row?.state.subscription)return reply({error:"No test subscription for this plan yet."},404)
   return reply({collections:await readCollections(process.env,method,tier,row.ref,row.state)})
  }
  // Persist only sandbox object IDs and the approval URL. No financial details or access tokens.
  await prisma.$executeRaw`CREATE TABLE IF NOT EXISTS "GatewayRehearsal" (
   slot text PRIMARY KEY, ref text UNIQUE NOT NULL, state jsonb NOT NULL DEFAULT '{}', lease text,
   busy_until timestamptz, started timestamptz NOT NULL DEFAULT now())`
  const [row]=await prisma.$queryRaw<Array<{ref:string;state:Trial;stale:boolean}>>`
   INSERT INTO "GatewayRehearsal" (slot,ref,lease,busy_until)
   VALUES (${slot},${randomBytes(16).toString('hex')},${lease},now()+interval '90 seconds')
   ON CONFLICT(slot) DO UPDATE SET lease=excluded.lease,busy_until=excluded.busy_until
   WHERE "GatewayRehearsal".lease IS NULL OR "GatewayRehearsal".busy_until<now()
   RETURNING ref,state,started < now()-interval '5 hours' AS stale`
  if(!row)return reply({error:"A check is in progress. Wait for it to finish."},409)
  try{
   if(row.stale&&!row.state.subscription&&!(method==="gocardless"&&row.state.approval))return reply({error:"This incomplete test has expired. Reconcile the provider record before restarting."},409)
   const result=await runTrial(process.env,method,tier,row.ref,row.state,origin,async state=>{
     const n=await prisma.$executeRaw`UPDATE "GatewayRehearsal" SET state=${JSON.stringify(state)}::jsonb WHERE slot=${slot} AND lease=${lease}`
     if(n!==1)throw Error("Test already in progress")
   })
   return reply(result)
  }finally{
   await prisma.$executeRaw`UPDATE "GatewayRehearsal" SET lease=NULL WHERE slot=${slot} AND lease=${lease}`
  }
 }catch{return reply({error:"Could not confirm the test. Check the sandbox account before retrying."},502)}
}
