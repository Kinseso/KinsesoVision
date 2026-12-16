import {prisma} from "@/lib/prisma"
import {createHmac} from "node:crypto"
export type Role={ref:string,mode:"closed"|"member"|"invited"|"suspended"|"admin"|"chief",revision:number,salt:string}
let init:Promise<void>|undefined
export function ensureRoles(){
 return init??=(async()=>{
  await prisma.$executeRaw`CREATE TABLE IF NOT EXISTS "MemberAccess"(ref text PRIMARY KEY, mode text NOT NULL, revision integer NOT NULL, salt text NOT NULL)`
  await prisma.$executeRaw`CREATE TABLE IF NOT EXISTS "AccessHistory"(id bigserial PRIMARY KEY, actor text NOT NULL, subject text NOT NULL, action text NOT NULL, created timestamptz DEFAULT now())`
 })().catch(e=>{init=undefined;throw e})
}
export async function member(ref:string){
 await ensureRoles()
 const [row]=await prisma.$queryRaw<Role[]>`SELECT * FROM "MemberAccess" WHERE ref=${ref}`
 return row
}
export function staffInvite(row?:Role){
 if(!row||!["invited","admin","chief"].includes(row.mode))return null
 const secret=process.env.VERCEL_ENV==="preview"?process.env.TRUST_PREVIEW_SECRET:process.env.NEXTAUTH_SECRET
 if(!secret)throw Error("Staff configuration missing")
 const bytes=createHmac("sha256",secret).update("staff-totp-v1:"+row.ref+":"+row.salt).digest()
 return {ref:row.ref,key:Array.from(bytes,b=>"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"[b&31]).join("")}
}
