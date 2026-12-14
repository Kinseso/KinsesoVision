import {createHmac} from "node:crypto"
import {prisma} from "@/lib/prisma"

type Scope="login"|"signup"|"mail"|"link"
const limits:Record<Scope,[number,number]>={
 login:[10,90],signup:[5,25],mail:[5,30],link:[8,35]
}
type HeadersLike=Headers|Record<string,string|string[]|undefined>|undefined
// Keep counters across serverless instances. Store opaque identifiers only.
export async function allowAttempt(scope:Scope,identity:string,headers:HeadersLike,reportFailure=false){
 const secret=process.env.VERCEL_ENV==="preview"?process.env.TRUST_PREVIEW_SECRET:process.env.NEXTAUTH_SECRET
 if(!secret){if(reportFailure)throw Error("LoginUnavailable");return false}
 const raw=headers instanceof Headers?headers.get("x-vercel-forwarded-for"):headers?.["x-vercel-forwarded-for"]
 const address=typeof raw==="string"?raw.split(",")[0].trim():""
 const [perUser,perNetwork]=limits[scope]
 const digest=(value:string)=>createHmac("sha256",secret).update(scope+":"+value).digest("hex")
 try{
  return await prisma.$transaction(async tx=>{
   await tx.$executeRaw`CREATE TABLE IF NOT EXISTS "AccountLimits" (bucket text PRIMARY KEY, attempts integer NOT NULL, expires timestamptz NOT NULL)`
   await tx.$executeRaw`DELETE FROM "AccountLimits" WHERE expires<now()-interval '1 day'`
   async function take(key:string,maximum:number){
    const rows=await tx.$queryRaw<{attempts:number}[]>`INSERT INTO "AccountLimits" (bucket,attempts,expires)
      VALUES (${digest(key)},1,now()+interval '15 minutes')
      ON CONFLICT (bucket) DO UPDATE SET
       attempts=CASE WHEN "AccountLimits".expires<=now() THEN 1 ELSE "AccountLimits".attempts+1 END,
       expires=CASE WHEN "AccountLimits".expires<=now() THEN now()+interval '15 minutes' ELSE "AccountLimits".expires END
      WHERE "AccountLimits".expires<=now() OR "AccountLimits".attempts<${maximum}
      RETURNING attempts`
    return rows.length===1
   }
   if(address&&!await take("network:"+address,perNetwork))return false
   return take("user:"+identity.trim().toLowerCase(),perUser)
  })
 }catch{
  console.error("Account limiter unavailable",scope)
  if(reportFailure)throw Error("LoginUnavailable")
  return false
 }
}
