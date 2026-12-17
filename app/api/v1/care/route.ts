import {getServerSession} from "next-auth"
import {authOptions,reference} from "@/app/lib/auth"
import {allowAttempt} from "@/app/lib/accountLimits"
import {prisma} from "@/lib/prisma"
import {createCipheriv,createDecipheriv,createHmac,randomBytes} from "node:crypto"
import {z} from "zod"
import {schedule,type Schedule} from "@/app/health-care/plan"

export const dynamic="force-dynamic"
const area=z.string().regex(/^[A-Z]{1,2}$/)
const agency=z.object({ref:z.string().regex(/^[a-f0-9]{32}$/),name:z.string().trim().min(2).max(80),areas:z.array(area).min(1).max(150)}).strict()
const directory=z.array(agency).min(1).max(100).refine(v=>new Set(v.map(a=>a.ref)).size===v.length&&new Set(v.map(a=>a.name)).size===v.length)
const id=z.string().uuid().toLowerCase()
const command=z.discriminatedUnion("action",[
 z.object({action:z.literal("request"),id,consent:z.literal(true),area,plan:schedule,agencies:z.array(z.string().regex(/^[a-f0-9]{32}$/)).min(1).max(5)}).strict(),
 z.object({action:z.literal("quote"),id,total:z.number().int().positive().max(100000000),available:z.literal(true)}).strict(),
 z.object({action:z.literal("withdraw"),id}).strict()
])
type RecordBody={plan:Schedule;area:string;quotes:Record<string,number>}
type Row={id:string;owner:string;recipients:string[];payload:Uint8Array;expires:Date}
function reply(body:object,status=200){return Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}})}
const disabled={enabled:false}
async function handle(req:Request){
 // Only isolated development accounts may exchange synthetic examples.
 if(process.env.VERCEL_ENV!=="preview"||process.env.VERCEL_GIT_COMMIT_REF!=="trustcloud-development"||process.env.CARE_QUOTES_MODE!=="sandbox")
  return reply(disabled,req.method==="GET"?200:403)
 const uid=((await getServerSession(authOptions))?.user as {id?:string}|undefined)?.id
 if(!uid)return reply(disabled,401)
 const ref=reference(uid),secret=process.env.CARE_DATA_KEY
 if(!ref||!secret||!/^[a-f0-9]{64}$/.test(secret))return reply(disabled,503)
 const key=Buffer.from(secret,"hex")
 const opaque=(ref:string)=>createHmac("sha256",key).update("care:"+ref).digest("hex").slice(0,32)
 const actor=opaque(ref)
 const agencies=directory.parse(JSON.parse(process.env.CARE_AGENCIES_JSON||"[]")).map(a=>({name:a.name,areas:a.areas,id:opaque(a.ref)}))
 const own=agencies.find(a=>a.id===actor)
 const name=(id:string)=>agencies.find(a=>a.id===id)?.name||"Former agency"
 function seal(value:RecordBody,id:string){
  const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,iv)
  cipher.setAAD(Buffer.from(id))
  return Buffer.concat([iv,cipher.update(JSON.stringify(value)),cipher.final(),cipher.getAuthTag()])
 }
 function open(row:Row):RecordBody{
  const bytes=Buffer.from(row.payload)
  const cipher=createDecipheriv("aes-256-gcm",key,bytes.subarray(0,12))
  cipher.setAAD(Buffer.from(row.id))
  cipher.setAuthTag(bytes.subarray(-16))
  return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(12,-16)),cipher.final()]).toString())
 }
 if(req.method==="GET"){
  const rows=await prisma.$queryRaw<Row[]>`SELECT id,owner,recipients,payload,expires FROM "CareRequests"
   WHERE expires>now() AND (owner=${actor} OR (${!!own} AND recipients @> ARRAY[${actor}]::text[])) ORDER BY created DESC LIMIT 100`
  const requests=rows.flatMap(row=>{
   const data=open(row),mine=row.owner===actor
   if(!mine&&!own?.areas.includes(data.area))return []
   return [{id:row.id,mine,expires:row.expires,plan:data.plan,area:data.area,
    offers:(mine?row.recipients:[actor]).map(id=>({agency:name(id),total:data.quotes[id]??null}))}]
  })
  return reply({enabled:true,requests,agencies:agencies.filter(a=>a.id!==actor),agency:own?.name})
 }
 if(req.headers.get("origin")!==new URL(req.url).origin)return reply(disabled,403)
 if(!req.headers.get("content-type")?.startsWith("application/json")||Number(req.headers.get("content-length"))>8192)return reply(disabled,400)
 if(!await allowAttempt("care",actor,req.headers))return reply(disabled,429)
 const parsed=command.safeParse(await req.json().catch(()=>null))
 if(!parsed.success)return reply(disabled,400)
 const cmd=parsed.data
 return prisma.$transaction(async tx=>{
  await tx.$executeRaw`DELETE FROM "CareRequests" WHERE expires<=now()`
  if(cmd.action==="request"){
   if(new Set(cmd.agencies).size!==cmd.agencies.length||cmd.agencies.some(i=>i===actor||!agencies.some(a=>a.id===i&&a.areas.includes(cmd.area))))return reply(disabled,403)
   if(cmd.plan.start<new Date().toISOString().slice(0,10))return reply(disabled,400)
   const payload=seal({area:cmd.area,plan:cmd.plan,quotes:{}},cmd.id)
   const count=await tx.$executeRaw`INSERT INTO "CareRequests" (id,owner,recipients,payload) VALUES (${cmd.id}::uuid,${actor},${cmd.agencies}::text[],${payload}) ON CONFLICT DO NOTHING`
   return reply({ok:!!count},count?201:409)
  }
  if(cmd.action==="withdraw"){
   const n=await tx.$executeRaw`DELETE FROM "CareRequests" WHERE id=${cmd.id}::uuid AND owner=${actor}`
   return reply({ok:!!n},n?200:404)
  }
  if(!own)return reply(disabled,403)
  const [row]=await tx.$queryRaw<Row[]>`SELECT id,owner,recipients,payload,expires FROM "CareRequests" WHERE id=${cmd.id}::uuid
   AND owner<>${actor} AND recipients @> ARRAY[${actor}]::text[] AND expires>now() FOR UPDATE`
  if(!row)return reply(disabled,404)
  const data=open(row)
  if(!own.areas.includes(data.area))return reply(disabled,403)
  if(data.plan.start<new Date().toISOString().slice(0,10))return reply(disabled,409)
  data.quotes[actor]=cmd.total
  await tx.$executeRaw`UPDATE "CareRequests" SET payload=${seal(data,cmd.id)} WHERE id=${cmd.id}::uuid`
  return reply({ok:true})
 })
}
async function route(req:Request){try{return await handle(req)}catch{return reply(disabled,503)}}
export {route as GET,route as POST}
