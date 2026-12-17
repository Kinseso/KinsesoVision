import {after} from "next/server"
import {accountName,nameHint} from "@/app/lib/accountName"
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
 await db.$executeRaw`CREATE TABLE IF NOT EXISTS "AccountRequests" (email text PRIMARY KEY,digest text UNIQUE NOT NULL,action text NOT NULL, display_name text, credential text,sent timestamptz NOT NULL DEFAULT now())`
 const signup=mode==="register"
 const validPassword=typeof d.password==="string"&&d.password.length>=12&&Buffer.byteLength(d.password)<=72
 if(d.token){
  if(typeof d.token!=="string"||!/^[a-f0-9]{64}$/.test(d.token)||(!signup&&!validPassword))return reply("Check link and password length.",400)
  const digest=hash(d.token)
  if(!await allowAttempt("link",digest,req.headers))return reply("Please wait 15 minutes and request a new link.",429)
  const ok=await db.$transaction(async tx=>{
    const rows=await tx.$queryRaw<{email:string,display_name:string,credential:string}[]>`DELETE FROM "AccountRequests" WHERE digest=${digest} AND action=${mode} AND sent>now()-interval '15 minutes' RETURNING email,display_name,credential`
    if(!rows.length)return false
    const email=rows[0].email
    const user=await tx.user.findFirst({where:{email:{equals:email,mode:"insensitive"}}})
    const {display_name:name,credential}=rows[0]
    if(signup&&!user&&credential&&name)await tx.user.create({data:{name,email,password:credential}})
    else if(mode==="reset"&&user?.password){
      const saved=await tx.user.updateMany({where:{id:user.id,password:user.password},data:{password:await bcrypt.hash(d.password,12)}})
      if(saved.count!==1)return false
    }
    else return false
    return true
  })
  return ok?reply(signup?"Email confirmed. Your account is ready. Sign in to continue.":"Password saved. Sign in to continue."):reply("Link invalid, expired, used or inapplicable. Check your account and request another.",400)
 }
 const email=z.string().trim().email().max(254).safeParse(d.email)
 if(!email.success)return reply("Enter a valid email.",400)
 const address=email.data.toLowerCase(),token=randomBytes(32).toString("hex"),digest=hash(token)
 if(!await allowAttempt("mail",address,req.headers))return reply("Please wait 15 minutes before requesting another link.",429)
 const name=accountName(d.name)
 if(signup&&!name)return reply(nameHint,400)
 if(signup&&(!name||name.length>100||!validPassword))return reply("Enter your name and a password of at least 12 characters, up to 72 bytes.",400)
 const credential=signup?await bcrypt.hash(d.password,12):null
 const user=await db.user.findFirst({where:{email:{equals:address,mode:"insensitive"},...(signup?{}:{password:{not:null}})},select:{id:true}})
 await db.$executeRaw`DELETE FROM "AccountRequests" WHERE sent<=now()-interval '15 minutes'`
 const ack=()=>reply(signup
  ?"If this address is new, check your inbox for a confirmation link. It expires in 15 minutes. Already registered? Sign in or reset your password."
  :"If you have an account, check your inbox for a reset link. It expires in 15 minutes. No email? Check spam or register if you’re new.")
 if(signup===Boolean(user))return ack()
 const count=await db.$executeRaw`INSERT INTO "AccountRequests"(email,digest,action,display_name,credential) VALUES(${address},${digest},${mode},${signup?name:null},${credential}) ON CONFLICT(email) DO UPDATE SET digest=excluded.digest,action=excluded.action,display_name=excluded.display_name,credential=excluded.credential,sent=now() WHERE "AccountRequests".sent<now()-interval '1 minute'`
 if(!count)return ack()
 after(async()=>{
 const subject=mode==="register"?"Confirm your Kinseso registration":"Reset your Kinseso password"
 const sent=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+RESEND_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({from:MAIL_FROM,to:[address],subject,text:subject+" within 15 minutes.\n"+origin+"/access?mode="+mode+"#"+token+"\nIgnore this message if you did not request it."}),signal:AbortSignal.timeout(6000)}).catch(()=>null)
 if(!sent?.ok){
   await db.$executeRaw`DELETE FROM "AccountRequests" WHERE digest=${digest}`
   console.error("Account email delivery failed",sent?.status)
 }
 })
 return ack()
}
