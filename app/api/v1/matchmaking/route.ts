import {getServerSession} from "next-auth"
import {authOptions} from "@/app/lib/auth"
import {prisma} from "@/lib/prisma"
import {createCipheriv,createDecipheriv,createHmac,randomBytes} from "node:crypto"
import {ZodError} from "zod"
import {apply,empty,view,type Board} from "@/app/matchmaking/engine"

export const dynamic="force-dynamic"
// Separate from room keys, which are always a 64 character hex digest.
const slot="introductions:v1"
function seal(board:Board,key:Buffer){
 const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,iv)
 const payload=Buffer.concat([cipher.update(JSON.stringify(board)),cipher.final()])
 return JSON.stringify({box:Buffer.concat([iv,cipher.getAuthTag(),payload]).toString("base64")})
}
function unseal(box:string,key:Buffer):Board{
 const bytes=Buffer.from(box,"base64")
 const cipher=createDecipheriv("aes-256-gcm",key,bytes.subarray(0,12))
 cipher.setAuthTag(bytes.subarray(12,28))
 return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString())
}
export async function POST(req:Request){
 const fail=(status:number)=>Response.json({error:true},{status})
 if(req.headers.get("origin")!==new URL(req.url).origin)return fail(403)
 if(req.headers.get("content-type")?.split(";")[0]!=="application/json")return fail(415)
 if(Number(req.headers.get("content-length"))>4096)return fail(413)
 const session=await getServerSession(authOptions)
 const user=session?.user as {id?:string;adminVerified?:boolean;staffVerified?:boolean}|undefined
 if(!user?.id||!authOptions.secret)return fail(401)
 const input=await req.json().catch(()=>null)
 if(!input||typeof input.op!=="string"||JSON.stringify(input).length>4096)return fail(400)
 const admin=user.adminVerified===true&&user.staffVerified===true
 if(!admin&&["approve","remove","schedule","cancel","exclude","open","finish"].includes(input.op))return fail(403)
 const digest=(message:string)=>createHmac("sha256",String(authOptions.secret)).update(slot+":"+message).digest()
 const owner=digest("user:"+user.id).toString("hex"),key=digest("storage")
 try{
  return await prisma.$transaction(async tx=>{
   await tx.$executeRaw`CREATE TABLE IF NOT EXISTS "DatingBeta" (key text PRIMARY KEY, data jsonb NOT NULL, expires timestamptz NOT NULL)`
   const read=input.op==="read"
   if(!read)await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${slot}))`
   const [row]=await tx.$queryRaw<{box:string}[]>`SELECT data->>'box' AS box FROM "DatingBeta" WHERE key=${slot} AND expires>now()`
   const b=row?unseal(row.box,key):empty(),now=Date.now()
   if(!read){
    apply(b,owner,admin,input,now)
    await tx.$executeRaw`INSERT INTO "DatingBeta" (key,data,expires) VALUES (${slot},${seal(b,key)}::jsonb,now()+interval '14 days') ON CONFLICT (key) DO UPDATE SET data=excluded.data,expires=excluded.expires`
   }
   return Response.json(view(b,owner,admin,now),{headers:{"Cache-Control":"private, no-store"}})
  })
 }catch(error){
  return fail(error instanceof ZodError?400:error instanceof Error&&error.message==="Unavailable"?409:503)
 }
}
