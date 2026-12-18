import {createHmac} from "node:crypto"
import {prisma} from "@/lib/prisma"

type Scope="accountName"|"roleSwitch"|"closure"|"pilot"|"relay"|"sandboxReview"|"readiness"|"care"|"studio"|"configuration"|"login"|"signup"|"mail"|"link"
const limits:Record<Scope,[number,number]>={
 accountName:[10,60],roleSwitch:[6,30],closure:[5,25],pilot:[12,60],relay:[24,240],readiness:[6,30],sandboxReview:[6,30],
 care:[24,90],studio:[300,900],configuration:[20,60],login:[10,90],signup:[5,25],mail:[5,30],link:[8,35]
}
type HeadersLike=Headers|Record<string,string|string[]|undefined>|undefined
// Retry only a connection failure. Never replay a completed write or a timeout with an unknown outcome.
export async function onConnectionFailure<T>(run:()=>Promise<T>):Promise<T>{
 try{return await run()}catch(e){
  const err=e as {code?:string,errorCode?:string}
  if(err?.code!=="P1001"&&err?.errorCode!=="P1001")throw e
  await new Promise(resolve=>setTimeout(resolve,500))
  return run()
 }
}
// Keep counters across serverless instances. Store opaque identifiers only.
export async function allowAttempt(scope:Scope,identity:string,headers:HeadersLike,reportFailure=false){
 const secret=process.env.VERCEL_ENV==="preview"?process.env.TRUST_PREVIEW_SECRET:process.env.NEXTAUTH_SECRET
 if(!secret){if(reportFailure)throw Error("LoginUnavailable");return false}
 const raw=headers instanceof Headers?headers.get("x-vercel-forwarded-for"):headers?.["x-vercel-forwarded-for"]
 const address=typeof raw==="string"?raw.split(",")[0].trim():""
 const [perUser,perNetwork]=limits[scope]
 const digest=(value:string)=>createHmac("sha256",secret).update(scope+":"+value).digest("hex")
 try{
  return await onConnectionFailure(()=>prisma.$transaction(async tx=>{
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
  }))
 }catch{
  console.error("Account limiter unavailable",scope)
  if(reportFailure)throw Error("LoginUnavailable")
  return false
 }
}
