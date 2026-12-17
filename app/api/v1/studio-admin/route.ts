import {getServerSession} from "next-auth"
import {authOptions,reference} from "@/app/lib/auth"
import {allowAttempt} from "@/app/lib/accountLimits"
import {prisma} from "@/lib/prisma"
import {categories} from "@/app/lib/creative/credits"
import {createHmac,timingSafeEqual} from "node:crypto"
import {z} from "zod"

export const dynamic="force-dynamic"
const reply=(data:object,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}})
const receipt=z.string().regex(/^[A-Za-z0-9.-]{6,72}$/)
const operation=z.discriminatedUnion("type",[
 z.object({type:z.literal("promo"),email:z.string().email().max(254),category:z.enum(categories),credits:z.number().int().min(1).max(500),receipt}).strict(),
 z.object({type:z.literal("charge"),reference:z.string().uuid(),pence:z.number().int().min(0).max(10000000),receipt}).strict()
])
async function manage(r:Request){
 const u=(await getServerSession(authOptions))?.user as {id?:string,adminVerified?:boolean,staffVerified?:boolean}
 if(!u?.id||!u.adminVerified||!u.staffVerified||!authOptions.secret)return reply({error:"Administrator verification required"},403)
 const actor=reference(u.id)
 if(!actor)return reply({error:"Unavailable"},503)
 if(r.method==="GET"){
  const [metrics]=await prisma.$queryRaw`SELECT count(*)::int AS jobs,count(DISTINCT j.owner)::int AS users,
   count(*) FILTER(WHERE state='failed')::int AS failures,
   count(*) FILTER(WHERE c.actual IS NULL)::int AS pending,
   coalesce(sum(j.pence),0)::int AS reserved,coalesce(sum(c.actual),0)::int AS actual,
   coalesce(sum(greatest(j.pence,coalesce(c.actual,0))),0)::int AS committed,
   (SELECT coalesce(sum(pence),0)::int FROM "StudioCredits" WHERE created>=date_trunc('month',now(),'UTC')) AS packages
   FROM "CreativeJobs" j LEFT JOIN "StudioUsage" u ON j.owner=u.owner AND j.id=u.job
   LEFT JOIN "StudioCharges" c ON c.reference=u.reference WHERE j.created>=date_trunc('month',now(),'UTC')` as object[]
  const jobs=await prisma.$queryRaw`SELECT u.reference,j.kind,u.model,j.pence,c.actual,j.created,
   CASE WHEN j.state='running' AND j.created<now()-interval '5 minutes' THEN 'interrupted' ELSE j.state END AS state
   FROM "StudioUsage" u JOIN "CreativeJobs" j ON j.owner=u.owner AND j.id=u.job
   LEFT JOIN "StudioCharges" c ON c.reference=u.reference ORDER BY u.created DESC LIMIT 60`
  return reply({metrics,jobs})
 }
 if(r.headers.get("origin")!==new URL(r.url).origin||r.headers.get("content-type")!=="application/json")return reply({error:"Invalid origin"},403)
 if(!await allowAttempt("configuration",actor,r.headers))return reply({error:"Rate limited"},429)
 const input=await r.json()
 const parsed=operation.safeParse(input?.op)
 if(!parsed.success)return reply({error:"Check reference, amount and recipient."},400)
 const op=parsed.data
 const owner=op.type==="promo"?(await prisma.user.findUnique({where:{email:op.email},select:{id:true}}))?.id:null
 if(op.type==="promo"&&(!owner||owner===u.id))return reply({error:"Choose a different existing account."},400)
 const expires=input.token?input.expires:Date.now()+120000
 const mac=createHmac("sha256",String(authOptions.secret)).update(JSON.stringify(["studio",actor,owner,op,expires])).digest()
 if(!input.token)return reply({expires,token:mac.toString("hex")})
 if(!Number.isSafeInteger(expires)||expires<=Date.now()||expires>Date.now()+120000||input.confirm!==op.type.toUpperCase()||
   typeof input.token!=="string"||!/^[0-9a-f]{64}$/.test(input.token)||!timingSafeEqual(mac,Buffer.from(input.token,"hex")))return reply({error:"Review and confirm again."},403)
 const n=await prisma.$transaction(async tx=>{
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(81233992)`
  if(op.type==="promo")return tx.$executeRaw`INSERT INTO "StudioCredits"(receipt,owner,category,credits,pence,actor)
    VALUES(${"promo:"+op.receipt},${owner},${op.category},${op.credits},0,${actor}) ON CONFLICT DO NOTHING`
  return tx.$executeRaw`INSERT INTO "StudioCharges"(reference,receipt,actual,actor)
    SELECT u.reference,${op.receipt},${op.pence},${actor} FROM "StudioUsage" u JOIN "CreativeJobs" j
    ON j.owner=u.owner AND j.id=u.job WHERE u.reference=${op.reference}::uuid AND (j.state<>'running' OR j.created<now()-interval '5 minutes')
    ON CONFLICT DO NOTHING`
 })
 return n?reply({recorded:true}):reply({error:"Already recorded or job unavailable."},409)
}
async function route(r:Request){try{return await manage(r)}catch{return reply({error:"Studio reporting unavailable"},503)}}
export {route as GET,route as POST}
