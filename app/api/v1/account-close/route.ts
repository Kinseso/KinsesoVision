import {getServerSession} from "next-auth"
import {authOptions,reference,invite} from "@/app/lib/auth"
import {allowAttempt} from "@/app/lib/accountLimits"
import {ensureRoles} from "@/app/lib/roles"
import {prisma as db} from "@/lib/prisma"
import {randomUUID} from "node:crypto"
import bcrypt from "bcrypt"

const reply=(message:string,status:number)=>Response.json({message},{status,headers:{"Cache-Control":"private, no-store"}})
const review="Use the manual deletion request. Staff access or billing must be reviewed before closing sign-in."

export async function POST(req:Request){
 if(req.headers.get("origin")!==new URL(req.url).origin||!req.headers.get("content-type")?.startsWith("application/json"))return reply("Request rejected.",403)
 const user=(await getServerSession(authOptions))?.user as {id?:string;staffVerified?:boolean;enrolledMember?:boolean}|undefined
 if(!user?.id)return reply("Sign in to continue.",401)
 const id=user.id,ref=reference(id)
 if(!ref||user.staffVerified||user.enrolledMember||invite()?.ref===ref||[process.env.KINSESO_CHIEF_REF,process.env.SUPPORT_STAFF_IDS,process.env.KINSESO_ADMIN_REFS].some(list=>list?.split(",").some(v=>v.trim()===ref)))return reply(review,409)
 const body=await req.json().catch(()=>null)
 if(body?.confirm!=="DELETE"||typeof body.email!=="string"||typeof body.password!=="string"||!body.password||Buffer.byteLength(body.password)>72)return reply("Enter your email, password and DELETE.",400)
 try{
  if(!await allowAttempt("closure",id,req.headers,true))return reply("Wait 15 minutes before trying again.",429)
  const account=await db.user.findUnique({where:{id},select:{email:true,password:true}})
  if(!account?.password||account.email.toLowerCase()!==body.email.trim().toLowerCase()||!await bcrypt.compare(body.password,account.password))return reply("Check your current sign-in details.",403)
  await ensureRoles()
  const closed=await db.$transaction(async tx=>{
   await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${ref}))`
   const [role]=await tx.$queryRaw<{mode:string}[]>`SELECT mode FROM "MemberAccess" WHERE ref=${ref} FOR UPDATE`
   if(role&&role.mode!=="member")return false
   const payment=await tx.billingAccount.findUnique({where:{userId:id}})
   if(payment&&(payment.checkoutReservedAt||payment.checkoutSessionId||payment.stripeSubscriptionId||payment.status!=="inactive"||payment.accessUntil))return false
   const changed=await tx.user.updateMany({where:{id,email:account.email,password:account.password},data:{password:null}})
   if(changed.count!==1)return false
   await tx.$executeRaw`INSERT INTO "MemberAccess"(ref,mode,revision,salt) VALUES(${ref},'closed',1,${randomUUID()}) ON CONFLICT(ref) DO UPDATE SET mode='closed',revision="MemberAccess".revision+1,salt=excluded.salt`
   await tx.$executeRaw`INSERT INTO "AccessHistory"(actor,subject,action) VALUES(${ref},${ref},'closure-erasure-request')`
   return true
  },{isolationLevel:"Serializable"})
  return closed?reply("Sign-in closed. Remaining data is pending erasure review.",200):reply(review,409)
 }catch{return reply("Could not confirm closure. Check your sign-in status before retrying.",503)}
}
