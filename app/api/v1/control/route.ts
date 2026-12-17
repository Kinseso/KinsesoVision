import {subscriptionSummary} from "@/app/lib/subscription-summary"
import {getServerSession} from "next-auth"
import {authOptions,reference,invite} from "@/app/lib/auth"
import {ensureRoles,member} from "@/app/lib/roles"
import {prisma as db} from "@/lib/prisma"
import {billing} from "@/app/payments/receipts"
import {allowAttempt} from "@/app/lib/accountLimits"
import {createHmac,timingSafeEqual,randomUUID} from "node:crypto"
export const dynamic="force-dynamic"
const fail=(error:string,status=403)=>Response.json({error},{status})
const actions:Record<string,string>={admin:"admin",chief:"chief",support:"invited",invite:"invited",suspend:"suspended",restore:"member",revoke:"member"}
async function control(req:Request){
 const session=await getServerSession(authOptions)
 const me=session?.user as {adminVerified?:boolean,chiefVerified?:boolean,roleRevision?:number,id?:string}|undefined
 if(!me?.id||me.adminVerified!==true)return fail("Administrator access required.")
 const actor=reference(me.id)
 if(!actor)return fail("Unavailable",503)
 await ensureRoles()
 const root=process.env.KINSESO_CHIEF_REF
 if(req.method==="POST"){
  if(!me.chiefVerified)return fail("Chief administrator approval required.")
  if(req.headers.get("origin")!==new URL(req.url).origin||!req.headers.get("content-type")?.startsWith("application/json"))return fail("Invalid origin.")
  const input=await req.json().catch(()=>null)
  if(!input||typeof input.email!=="string"||!input.email.trim()||input.email.length>254)return fail("Enter a complete email address.",400)
  if(!await allowAttempt("configuration",actor,req.headers))return fail("Please retry later.",429)
  const rows=await db.user.findMany({where:{email:{equals:input.email.trim(),mode:"insensitive"}},select:{id:true,email:true,createdAt:true},take:2})
  if(rows.length!==1)return fail("No unique account found.",404)
  const user=rows[0],ref=reference(user.id)!
  const protectedAccount=actor===ref||ref===root||invite()?.ref===ref||[process.env.KINSESO_ADMIN_REFS,process.env.SUPPORT_STAFF_IDS].some(s=>s?.split(",").some(x=>x.trim()===ref))
  if(input.action!=="lookup"){
   if(protectedAccount||input.ref!==ref||typeof input.action!=="string"||!Object.hasOwn(actions,input.action))return fail("This change is unavailable.")
   if(!authOptions.secret||!Number.isSafeInteger(input.revision)||input.revision<0)return fail("Look up the account again.")
   const expires=input.token?input.expires:Date.now()+120000
   const signature=createHmac("sha256",String(authOptions.secret))
    .update(JSON.stringify(["access-v2",actor,me.roleRevision,ref,input.action,input.revision,expires])).digest()
   if(!input.token)return Response.json({token:signature.toString("hex"),expires},{headers:{"Cache-Control":"private, no-store"}})
   if(!Number.isSafeInteger(expires)||expires<=Date.now()||expires>Date.now()+120000||
      typeof input.token!=="string"||!/[a-f0-9]{64}/.test(input.token)||input.token.length!==64||
      !timingSafeEqual(signature,Buffer.from(input.token,"hex"))||input.confirm!==input.action.toUpperCase())return fail("Review and confirm again.")
   const success=await db.$transaction(async tx=>{
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${ref}))`
    // Recheck a delegated chief inside the transaction so a revocation wins over stale review tokens.
    if(actor!==root){
     const [grant]=await tx.$queryRaw<{mode:string,revision:number}[]>`SELECT mode,revision FROM "MemberAccess" WHERE ref=${actor} FOR UPDATE`
     if(grant?.mode!=="chief"||grant.revision!==me.roleRevision)return false
    }
    const [old]=await tx.$queryRaw<{revision:number,mode:string}[]>`SELECT revision,mode FROM "MemberAccess" WHERE ref=${ref} FOR UPDATE`
    const mode=old?.mode||"member"
    if((old?.revision||0)!==input.revision||!(mode==="member"?["invite","suspend"]:mode==="suspended"?["restore"]:["invited","admin","chief"].includes(mode)?["support","admin","chief","revoke","suspend"]:[]).includes(input.action))return false
    const next=actions[input.action]
    if(next===mode)return false
    if(["admin","chief","support"].includes(input.action)){
     // Keep the existing authenticator. Role changes revoke sessions by revision.
     const count=await tx.$executeRaw`UPDATE "MemberAccess" SET mode=${next},revision=revision+1 WHERE ref=${ref} AND EXISTS (SELECT 1 FROM "StaffEnrolment" WHERE ref=${ref})`
     if(count!==1)return false
    }else{
    await tx.$executeRaw`INSERT INTO "MemberAccess"(ref,mode,revision,salt) VALUES(${ref},${next},1,${randomUUID()}) ON CONFLICT(ref) DO UPDATE SET mode=excluded.mode,revision="MemberAccess".revision+1,salt=excluded.salt`
    await tx.$executeRaw`CREATE TABLE IF NOT EXISTS "StaffEnrolment" (ref text PRIMARY KEY, stamp text NOT NULL)`
    await tx.$executeRaw`DELETE FROM "StaffEnrolment" WHERE ref=${ref}`
    }
    await tx.$executeRaw`INSERT INTO "AccessHistory"(actor,subject,action) VALUES(${actor},${ref},${input.action})`
    return true
   })
   if(!success)return fail("Check authenticator enrolment and look up the account again.",409)
  }
  const record=await member(ref)
  return Response.json({ref,email:user.email,joined:user.createdAt,mode:protectedAccount?"protected":record?.mode||"member",revision:record?.revision||0})
 }
 const [tables]=await db.$queryRaw<{support:boolean,limits:boolean,receipts:boolean,staff:boolean}[]>`SELECT to_regclass('"SupportDesk"') IS NOT NULL AS support,to_regclass('"AccountLimits"') IS NOT NULL AS limits,to_regclass('"CheckoutReceipts"') IS NOT NULL AS receipts,to_regclass('"StaffEnrolment"') IS NOT NULL AS staff`
 const [users]=await db.$queryRaw<object[]>`SELECT count(*)::int AS total,count(*) FILTER(WHERE "createdAt">now()-interval '7 days')::int AS recent FROM "User"`
 const [roles]=await db.$queryRaw<object[]>`SELECT count(*) FILTER(WHERE mode='suspended')::int AS suspended,count(*) FILTER(WHERE mode IN ('invited','admin','chief'))::int AS invitations FROM "MemberAccess"`
 const [staff]=tables.staff?await db.$queryRaw<{n:number}[]>`SELECT count(*)::int AS n FROM "StaffEnrolment"`:[{n:0}]
 const [support]=tables.support?await db.$queryRaw<object[]>`SELECT count(*)::int AS total,count(*) FILTER(WHERE NOT closed AND messages->-1->>'staff'='false')::int AS waiting,count(*) FILTER(WHERE closed)::int AS closed FROM "SupportDesk"`:[{total:0,waiting:0,closed:0}]
 const [limits]=tables.limits?await db.$queryRaw<{n:number}[]>`SELECT count(*)::int AS n FROM "AccountLimits" WHERE attempts>=10 AND expires>now()`:[{n:0}]
 const history=await db.$queryRaw`SELECT right(actor,8) AS actor,right(subject,8) AS subject,action,created FROM "AccessHistory" ORDER BY id DESC LIMIT 15`
 const receipts=tables.receipts?await db.$queryRaw`SELECT currency,sum(amount)::text AS units,count(*)::int AS total FROM "CheckoutReceipts" GROUP BY currency`:[]
 const pay=billing(process.env)
 const subscriptions=await db.$queryRaw<{plan:string,status:string,current:boolean,total:number}[]>`SELECT plan,status,coalesce("accessUntil">now() AT TIME ZONE 'UTC',false) AS current,count(*)::int AS total FROM "BillingAccount" WHERE "stripeSubscriptionId" IS NOT NULL GROUP BY 1,2,3`
   .then(subscriptionSummary).catch(()=>null)
 return Response.json({chief:!!me.chiefVerified,bootstrap:!root?actor:undefined,subscriptions,sandbox:process.env.VERCEL_ENV!=="production",users,roles,staff:staff.n,support,alerts:limits.n,history,receipts,checkout:!!pay.checkout,portal:!!pay.portal})
}
export {control as GET,control as POST}
