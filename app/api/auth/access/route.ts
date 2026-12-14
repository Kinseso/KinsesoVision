import {allowAttempt} from "@/app/lib/accountLimits"
import {prisma as db} from "@/lib/prisma"
import {randomBytes,createHash} from "node:crypto"
import bcrypt from "bcrypt"
import {z} from "zod"
const hash=(s:string)=>createHash("sha256").update(s).digest("hex")
const reply=(message:string,status=200)=>Response.json({message},{status})
export async function POST(req:Request){
 const origin=new URL(req.url).origin
 if(req.headers.get("origin")!==origin)return reply("Invalid origin",403)
 const {RESEND_API_KEY,MAIL_FROM,ACCOUNT_ORIGIN}=process.env
 if(!RESEND_API_KEY||!MAIL_FROM||ACCOUNT_ORIGIN!==origin)return reply("Email delivery is not configured for this preview.",503)
 const d=await req.json().catch(()=>null)
 if(!d||!["register","reset"].includes(d.mode))return reply("Invalid request",400)
 const mode=String(d.mode)
 await db.$executeRaw`CREATE TABLE IF NOT EXISTS "AccountLinks" (email text PRIMARY KEY,digest text UNIQUE NOT NULL,action text NOT NULL,sent timestamptz NOT NULL DEFAULT now())`
 if(d.token){
  if(typeof d.token!=="string"||!/^[a-f0-9]{64}$/.test(d.token)||typeof d.password!=="string"||d.password.length<12||Buffer.byteLength(d.password)>72)return reply("Check link and password length.",400)
  const digest=hash(d.token),name=String(d.name||"").trim()
  if(mode==="register"&&(!name||name.length>100))return reply("Enter your name.",400)
  if(!await allowAttempt("link",digest,req.headers))return reply("Please wait 15 minutes and request a new link.",429)
  const ok=await db.$transaction(async tx=>{
    const rows=await tx.$queryRaw<{email:string}[]>`DELETE FROM "AccountLinks" WHERE digest=${digest} AND action=${mode} AND sent>now()-interval '15 minutes' RETURNING email`
    if(!rows.length)return false
    const email=rows[0].email
    const user=await tx.user.findFirst({where:{email:{equals:email,mode:"insensitive"}}})
    const password=await bcrypt.hash(d.password,12)
    if(mode==="register"&&!user)await tx.user.create({data:{name,email,password}})
    else if(mode==="reset"&&user)await tx.user.update({where:{id:user.id},data:{password}})
    else return false
    return true
  })
  return ok?reply("Password saved. Sign in to continue."):reply("Link invalid, expired, used or inapplicable. Check your account and request another.",400)
 }
 const email=z.string().trim().email().max(254).safeParse(d.email)
 if(!email.success)return reply("Enter a valid email.",400)
 const address=email.data.toLowerCase(),token=randomBytes(32).toString("hex"),digest=hash(token)
 if(!await allowAttempt("mail",address,req.headers))return reply("Please wait 15 minutes before requesting another link.",429)
 const ack=()=>reply("Check your inbox. Links expire after 15 minutes. Resend after one minute.")
 const count=await db.$executeRaw`INSERT INTO "AccountLinks"(email,digest,action) VALUES(${address},${digest},${mode}) ON CONFLICT(email) DO UPDATE SET digest=excluded.digest,action=excluded.action,sent=now() WHERE "AccountLinks".sent<now()-interval '1 minute'`
 if(!count)return ack()
 const subject=mode==="register"?"Confirm your Kinseso registration":"Reset your Kinseso password"
 const sent=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+RESEND_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({from:MAIL_FROM,to:[address],subject,text:subject+" within 15 minutes.\n"+origin+"/access?mode="+mode+"#"+token+"\nIgnore this message if you did not request it."}),signal:AbortSignal.timeout(6000)}).catch(()=>null)
 if(!sent?.ok){
   await db.$executeRaw`DELETE FROM "AccountLinks" WHERE digest=${digest}`
   return reply("Delivery failed. Try again later.",503)
 }
 return ack()
}
