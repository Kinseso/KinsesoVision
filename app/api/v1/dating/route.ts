import {getServerSession} from "next-auth"
import {authOptions} from "@/app/lib/auth"
import {prisma} from "@/lib/prisma"
import {createHmac,randomUUID} from "node:crypto"
import {ZodError} from "zod"
import {act,empty,type Room} from "./engine"
export async function POST(req:Request){
 const fail=(status:number)=>Response.json({error:true},{status})
 if(req.headers.get("origin")!==new URL(req.url).origin)return fail(403)
 const session=await getServerSession(authOptions)
 const uid=(session?.user as {id?:string})?.id
 if(!uid||!authOptions.secret)return fail(401)
 if(!req.headers.get("content-type")?.startsWith("application/json"))return fail(415)
 if(Number(req.headers.get("content-length"))>32000)return fail(413)
 const a=await req.json().catch(()=>null)
 if(!a||typeof a!=="object")return fail(400)
 const creating=a.op==="join"&&!a.code
 const code=creating?randomUUID():a.code
 if(typeof code!=="string"||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(code))return fail(400)
 const hash=(value:string)=>createHmac("sha256",String(authOptions.secret)).update(value).digest("hex")
 const key=hash(code),id=hash(code+":"+uid)
 try{
  return await prisma.$transaction(async tx=>{
   await tx.$executeRaw`CREATE TABLE IF NOT EXISTS "DatingBeta" (key text PRIMARY KEY, data jsonb NOT NULL, expires timestamptz NOT NULL)`
   if(creating){
    const owner=hash("owner:"+uid)
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${owner}))`
    const [usage]=await tx.$queryRaw<{count:number}[]>`SELECT count(*)::int AS count FROM "DatingBeta" WHERE expires>now() AND data->>'owner'=${owner}`
    if(usage.count>=5)return fail(429)
    await tx.$executeRaw`DELETE FROM "DatingBeta" WHERE expires<now()`
    await tx.$executeRaw`INSERT INTO "DatingBeta" VALUES (${key},${JSON.stringify({...empty(),owner})}::jsonb,now()+interval '24 hours')`
   }
   const [row]=await tx.$queryRaw<{data:Room}[]>`SELECT data FROM "DatingBeta" WHERE key=${key} AND expires>now() FOR UPDATE`
   if(!row)return fail(404)
   const {view,report}=act(row.data,id,a)
   if(report){
    await tx.$executeRaw`CREATE TABLE IF NOT EXISTS "DatingReports" (room text, details jsonb, created timestamptz DEFAULT now())`
    await tx.$executeRaw`INSERT INTO "DatingReports"(room,details) VALUES (${key},${JSON.stringify(report)}::jsonb)`
   }
   if(!row.data.people.length)await tx.$executeRaw`DELETE FROM "DatingBeta" WHERE key=${key}`
   else if(a.op!=="read")await tx.$executeRaw`UPDATE "DatingBeta" SET data=${JSON.stringify(row.data)}::jsonb WHERE key=${key}`
   return Response.json({view,code})
  })
 }catch(e){return fail(e instanceof ZodError||(e instanceof Error&&e.message==="Unavailable")?400:503)}
}
