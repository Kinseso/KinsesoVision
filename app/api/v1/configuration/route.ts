import {getServerSession} from "next-auth"
import {authOptions,reference} from "@/app/lib/auth"
import {prisma} from "@/lib/prisma"
import {approvedForCheckout} from "@/app/lib/stripe-billing"
import {current,syncPrices} from "@/app/lib/config-store"
import {validate,tierKeys,defaults} from "@/app/lib/business-settings"
import {createHmac,timingSafeEqual} from "node:crypto"
import {allowAttempt} from "@/app/lib/accountLimits"

export const dynamic="force-dynamic"
const reply=(data:object,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}})
async function control(req:Request){
 const user=(await getServerSession(authOptions))?.user as {id?:string,staffVerified?:boolean,adminVerified?:boolean}|undefined
 if(!user?.id||!user.staffVerified||!user.adminVerified)return reply({error:"Administrator verification required."},403)
 const actor=reference(user.id)
 if(!actor||!authOptions.secret)return reply({error:"Unavailable"},503)
 const live=process.env.VERCEL_ENV==="production"
 const before=await current()
 if(req.method==="GET"){
  const history=await prisma.$queryRaw`SELECT revision,created,right(actor,8) AS actor,reason,restored FROM "BusinessConfig" ORDER BY revision DESC LIMIT 50`
  return reply({revision:before.revision,settings:before.settings,history,live})
 }
 if(req.headers.get("origin")!==new URL(req.url).origin||req.headers.get("content-type")?.split(";")[0]!=="application/json")return reply({error:"Invalid origin"},403)
 if(!await allowAttempt("configuration",actor,req.headers))return reply({error:"Please retry later."},429)
 const raw=await req.text()
 if(raw.length>20000)return reply({error:"Request too large"},413)
 const body=JSON.parse(raw)
 if(body.revision!==before.revision)return reply({error:"Settings changed. Refresh and review."},409)
 const restore=body.restore??null
 if(restore!==null&&(!Number.isSafeInteger(restore)||restore<0||restore>=before.revision))return reply({error:"Invalid version"},400)
 const source=restore===null?body.settings:restore===0?defaults(live):(await prisma.$queryRaw<{settings:unknown}[]>`SELECT settings FROM "BusinessConfig" WHERE revision=${restore}`)[0]?.settings
 let settings
 try{settings=validate(source,live)}catch{return reply({error:"Check the settings, limits and permitted values."},400)}
 // No ordinary save, rollback or client-provided revision can grant payment authority.
 settings.approvedRevision=0
 const activate=body.activate===true
 if(activate){
  if(!live||restore!==null||JSON.stringify(settings)!==JSON.stringify({...validate(before.settings,live),approvedRevision:0}))
   return reply({error:"Approval requires the unchanged production configuration."},403)
  settings.approvedRevision=before.revision+1
  if(!await approvedForCheckout(settings.approvedRevision,settings))
   return reply({error:"Release hold, commercial approval or Stripe eligibility checks did not pass."},403)
 }
 const reason=body.reason
 if(typeof reason!=="string"||reason.trim().length<5||reason.length>200||/(?:sk_|whsec_|postgresql:|password|bearer )/i.test(raw))return reply({error:"Enter a short reason without credentials."},400)
 const expires=body.token?body.expires:Date.now()+120000
 const signature=createHmac("sha256",String(authOptions.secret)).update(JSON.stringify(["configuration",actor,live,before.revision,settings,reason,restore,expires])).digest()
 if(!body.token)return reply({token:signature.toString("hex"),expires,settings})
 if(!Number.isSafeInteger(expires)||expires<=Date.now()||expires>Date.now()+120000||!/^([a-f0-9]{64})$/.test(body.token)||!timingSafeEqual(signature,Buffer.from(body.token,"hex"))||body.confirm!==`${activate?"ACTIVATE SUBSCRIPTIONS":"APPLY"} ${before.revision+1}`)return reply({error:"Review and confirm again."},403)
 const prices=await syncPrices(before,settings)
 const revision=before.revision+1
 await prisma.$transaction(async tx=>{
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(81233993)`
  const [latest]=await tx.$queryRaw<{n:number}[]>`SELECT coalesce(max(revision),0) AS n FROM "BusinessConfig"`
  if(latest.n!==before.revision)throw Error("Conflict")
  for(const k of tierKeys){
   const price=prices[k as keyof typeof prices]
   if(price)await tx.$executeRaw`INSERT INTO "BillingCatalog"(price,tier,pence,period,live) VALUES(${price},${k},${settings.plans[k].pence},${settings.plans[k].period},${live}) ON CONFLICT DO NOTHING`
  }
  await tx.$executeRaw`INSERT INTO "BusinessConfig"(revision,actor,reason,settings,prices,restored) VALUES(${revision},${actor},${reason},${JSON.stringify(settings)}::jsonb,${JSON.stringify(prices)}::jsonb,${restore||null})`
 })
 return reply({revision})
}
async function route(req:Request){try{return await control(req)}catch{return reply({error:"Could not confirm this change. Refresh before retrying."},503)}}
export {route as GET,route as POST}
